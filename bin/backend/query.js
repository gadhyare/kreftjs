/*
 * The query builder and the DB facade.
 *
 *   await DB.table('posts').where('published', true).orderBy('id', 'desc').limit(10).get()
 *   await DB.table('posts').join('users', 'users.id', '=', 'posts.user_id').select('posts.*', 'users.name as author').get()
 *   await DB.table('orders').select('status').selectRaw('COUNT(*) AS total').groupBy('status').having('total', '>', 5).get()
 *   await DB.transaction(async () => { … every query in here is one transaction … })
 *   await DB.select('SELECT * FROM posts WHERE id = ?', [5])
 *
 * Values always travel as ? parameters, never inside the SQL text.
 */
const { AsyncLocalStorage } = require('async_hooks');
const crypto = require('crypto');
const { Collection } = require('./collection.js');
const { isRetryableDbError } = require('../db.js');

const OPS = new Set(['=', '!=', '<>', '<', '>', '<=', '>=', 'like', 'not like', 'ilike']);

let connection = null;
const namedConnections = new Map();
let readReplicas = [];
let replicaCursor = 0;
const tx = new AsyncLocalStorage(); // inside DB.transaction(): the transaction's connection
const connScope = new AsyncLocalStorage(); // inside DB.using('analytics', fn): the active named connection

// Query logging, listeners, slow-query hooks & TTL result cache
const queryListeners = new Set();
const slowQueryHooks = [];
let queryLogEnabled = false;
const queryLog = [];
const queryCache = new Map(); // key -> { expiresAt, value }

function instrumentConnection(db, name = 'default') {
  if (!db || typeof db !== 'object' || db.__kreftInstrumented) return db;
  const wrap = (method) => {
    const orig = db[method];
    if (typeof orig !== 'function') return;
    db[method] = async function (sql, params = []) {
      const track = queryLogEnabled || queryListeners.size > 0 || slowQueryHooks.length > 0;
      const start = track ? performance.now() : 0;
      const res = await orig.call(this, sql, params);
      if (track) {
        const durationMs = Number((performance.now() - start).toFixed(2));
        const entry = {
          sql: String(sql),
          params: Array.isArray(params) ? [...params] : [],
          durationMs,
          connection: name,
          method,
          rows: Array.isArray(res) ? res.length : (res && typeof res.changes === 'number' ? res.changes : 0),
        };
        if (queryLogEnabled) {
          queryLog.push(entry);
          if (queryLog.length > 5000) queryLog.shift();
        }
        for (const fn of queryListeners) { try { fn(entry); } catch (_) {} }
        for (const hook of slowQueryHooks) { if (durationMs >= hook.ms) { try { hook.fn(entry); } catch (_) {} } }
      }
      return res;
    };
  };
  wrap('query');
  wrap('run');
  Object.defineProperty(db, '__kreftInstrumented', { value: true });
  return db;
}

function setConnection(db, name = 'default') {
  const inst = instrumentConnection(db, name);
  if (name === 'default') connection = inst;
  if (inst) namedConnections.set(name, inst);
  else namedConnections.delete(name);
  return inst;
}

function getConnection(name = null, { read = false } = {}) {
  const inTx = tx.getStore();
  if (inTx && (!name || inTx.__connName === name)) return inTx;
  const targetName = name || connScope.getStore() || 'default';
  if (targetName === 'default') {
    if (read && readReplicas.length) {
      const picked = readReplicas[replicaCursor % readReplicas.length];
      replicaCursor = (replicaCursor + 1) % readReplicas.length;
      return picked;
    }
    if (!connection) throw Object.assign(new Error('No database. Set DATABASE_URL in .env (for example sqlite:database/app.db), or start with --db.'), { status: 500 });
    return connection;
  }
  const found = namedConnections.get(targetName);
  if (!found) throw Object.assign(new Error(`Unknown database connection "${targetName}". Register it with DB.addConnection('${targetName}', db).`), { status: 500 });
  return found;
}
// DB.raw('COUNT(*)') — a piece of SQL used as it is (never put user input in it)
class Raw { constructor(sql, params = []) { this.sql = sql; this.params = params; } toString() { return this.sql; } }
const raw = (sql, params) => new Raw(sql, params);

class Builder {
  constructor(table, db) {
    this._db = typeof db === 'string' ? null : (db || null);
    this._connName = typeof db === 'string' ? db : null;
    this._table = table;
    this._ctes = [];     // { name, sql, params, recursive }
    this._wheres = [];   // { bool: 'and'|'or', sql, params }
    this._joins = [];    // { sql, params }
    this._orders = [];
    this._groups = [];
    this._havings = [];
    this._unions = [];   // { all: boolean, sql, params }
    this._columns = ['*'];
    this._distinct = false;
    this._limit = null;
    this._offset = null;
    this._unlimited = false;
    this._lock = null;   // 'update' | 'share' | null
    this._cache = null;  // { ttlMs, key } | null
  }
  from(table) { this._table = table; return this; }
  withoutLimit() { this._unlimited = true; return this; }
  connection(name) { this._connName = name; this._db = null; return this; }
  get db() { return this._db || getConnection(this._connName); }
  get readDb() { return this._db || getConnection(this._connName, { read: !this._lock }); }
  q(name) {
    if (name instanceof Raw) return name.sql;
    if (name === '*') return '*';
    const s = String(name).trim();
    if (/[\0\r\n;'"`\\]/.test(s)) throw new Error('Invalid characters in SQL identifier');
    const as = s.match(/^([a-zA-Z0-9_.*]+)\s+as\s+([a-zA-Z0-9_]+)$/i); // 'users.name as author'
    if (as) return `${this.q(as[1])} AS ${this.db.q(as[2])}`;
    if (!/^[a-zA-Z0-9_]+(\.[a-zA-Z0-9_*]+)*$/.test(s)) throw new Error(`Invalid SQL identifier "${s}"`);
    return s.split('.').map((p) => (p === '*' ? p : this.db.q(p))).join('.');
  }
  clone() {
    // One object literal: Object.create() and Object.assign() take twice as long, and every find() copies the query
    return {
      __proto__: Object.getPrototypeOf(this),
      ...this,
      _ctes: [...this._ctes],
      _wheres: [...this._wheres],
      _joins: [...this._joins],
      _orders: [...this._orders],
      _groups: [...this._groups],
      _havings: [...this._havings],
      _unions: [...this._unions],
      _columns: [...this._columns],
    };
  }
  newQuery(table) { return new Builder(table || this._table, this._db || this._connName); }

  // ---- CTEs (WITH / WITH RECURSIVE)
  withExpression(name, queryOrFn, recursive = false) {
    const sub = typeof queryOrFn === 'function' ? (() => { const b = this.newQuery(); queryOrFn(b); return b; })() : queryOrFn;
    const { sql, params } = sub instanceof Builder ? sub.toSql() : (sub instanceof Raw ? sub : { sql: String(sub), params: [] });
    this._ctes.push({ name: this.db.q(name), sql, params, recursive });
    return this;
  }
  withRecursive(name, queryOrFn) { return this.withExpression(name, queryOrFn, true); }

  // ---- Unions & row locks
  union(other, all = false) {
    const sub = typeof other === 'function' ? (() => { const b = this.newQuery(); other(b); return b; })() : other;
    const { sql, params } = sub.toSql();
    this._unions.push({ all, sql, params });
    return this;
  }
  unionAll(other) { return this.union(other, true); }
  lockForUpdate() { this._lock = 'update'; return this; }
  sharedLock() { this._lock = 'share'; return this; }
  remember(seconds = 60, key = null) {
    this._cache = { ttlMs: Math.max(1, Number(seconds) || 60) * 1000, key };
    return this;
  }

  // ---- what to read
  select(...columns) { this._columns = columns.flat(); return this; }
  addSelect(...columns) { if (this._columns.length === 1 && this._columns[0] === '*') this._columns = [`${this._table}.*`]; this._columns.push(...columns.flat()); return this; }
  selectRaw(sql, params = []) { if (this._columns.length === 1 && this._columns[0] === '*') this._columns = [`${this._table}.*`]; this._columns.push(raw(sql, params)); return this; }
  distinct() { this._distinct = true; return this; }

  // ---- joins: join('users', 'users.id', '=', 'posts.user_id') or join('users', 'users.id', 'posts.user_id')
  _join(type, table, a, op, b) {
    if (b === undefined) { b = op; op = '='; }
    if (!OPS.has(String(op).toLowerCase())) throw new Error(`Unknown operator "${op}" in join()`);
    this._joins.push({ sql: `${type} JOIN ${this.q(table)} ON ${this.q(a)} ${op} ${this.q(b)}`, params: [] });
    return this;
  }
  join(table, a, op, b) { return this._join('INNER', table, a, op, b); }
  leftJoin(table, a, op, b) { return this._join('LEFT', table, a, op, b); }
  rightJoin(table, a, op, b) { return this._join('RIGHT', table, a, op, b); }
  crossJoin(table) { this._joins.push({ sql: `CROSS JOIN ${this.q(table)}`, params: [] }); return this; }

  // ---- where
  _push(bool, sql, params = []) { this._wheres.push({ bool, sql, params }); return this; }
  where(column, op, value, bool = 'and') {
    if (typeof column === 'function') { // where((q) => q.where(…).orWhere(…))  →  ( … )
      const sub = this.newQuery();
      column(sub);
      const { sql, params } = sub._whereSql();
      return sql ? this._push(bool, `(${sql})`, params) : this;
    }
    if (column && typeof column === 'object' && !(column instanceof Raw)) { // where({ status: 'live', user_id: 2 })
      Object.entries(column).forEach(([k, v]) => this.where(k, '=', v, bool));
      return this;
    }
    if (value === undefined) { value = op; op = '='; }
    op = String(op).toLowerCase();
    if (!OPS.has(op)) throw new Error(`Unknown operator "${op}" in where()`);
    if (value === null) return this._push(bool, `${this.q(column)} IS ${op === '=' ? '' : 'NOT '}NULL`);
    if (value instanceof Raw) return this._push(bool, `${this.q(column)} ${op.toUpperCase()} ${value.sql}`, value.params);
    if (op === 'ilike' && this.db.kind !== 'postgres') return this._push(bool, `LOWER(${this.q(column)}) LIKE LOWER(?)`, [value]);
    return this._push(bool, `${this.q(column)} ${op.toUpperCase()} ?`, [value]);
  }
  orWhere(column, op, value) { return this.where(column, op, value, 'or'); }
  whereNot(column, value) { return this.where(column, '!=', value); }
  whereColumn(a, op, b, bool = 'and') {
    if (b === undefined) { b = op; op = '='; }
    if (!OPS.has(String(op).toLowerCase())) throw new Error(`Unknown operator "${op}" in whereColumn()`);
    return this._push(bool, `${this.q(a)} ${op} ${this.q(b)}`);
  }
  whereIn(column, values, bool = 'and', not = false) {
    if (values instanceof Builder) { const { sql, params } = values.toSql(); return this._push(bool, `${this.q(column)} ${not ? 'NOT ' : ''}IN (${sql})`, params); }
    values = [...values];
    if (!values.length) return this._push(bool, not ? '1 = 1' : '1 = 0');
    return this._push(bool, `${this.q(column)} ${not ? 'NOT ' : ''}IN (${values.map(() => '?').join(', ')})`, values);
  }
  whereNotIn(column, values) { return this.whereIn(column, values, 'and', true); }
  orWhereIn(column, values) { return this.whereIn(column, values, 'or'); }
  orWhereNotIn(column, values) { return this.whereIn(column, values, 'or', true); }
  whereNull(column, bool = 'and') { return this._push(bool, `${this.q(column)} IS NULL`); }
  whereNotNull(column, bool = 'and') { return this._push(bool, `${this.q(column)} IS NOT NULL`); }
  orWhereNull(column) { return this.whereNull(column, 'or'); }
  orWhereNotNull(column) { return this.whereNotNull(column, 'or'); }
  whereBetween(column, [a, b], bool = 'and', not = false) { return this._push(bool, `${this.q(column)} ${not ? 'NOT ' : ''}BETWEEN ? AND ?`, [a, b]); }
  whereNotBetween(column, range) { return this.whereBetween(column, range, 'and', true); }
  orWhereBetween(column, range) { return this.whereBetween(column, range, 'or'); }
  whereLike(column, value) { return this.where(column, 'ilike', value); } // without caring about case
  orWhereLike(column, value) { return this.where(column, 'ilike', value, 'or'); }
  // Multi-column conditions: whereAny(['title', 'body'], 'ilike', '%kreft%')
  whereAny(columns, op, value, bool = 'and') {
    if (value === undefined) { value = op; op = '='; }
    const cols = [].concat(columns).filter(Boolean);
    if (!cols.length) return this;
    return this.where((q) => { cols.forEach((c, i) => (i === 0 ? q.where(c, op, value) : q.orWhere(c, op, value))); }, undefined, undefined, bool);
  }
  whereAll(columns, op, value, bool = 'and') {
    if (value === undefined) { value = op; op = '='; }
    const cols = [].concat(columns).filter(Boolean);
    if (!cols.length) return this;
    return this.where((q) => { cols.forEach((c) => q.where(c, op, value)); }, undefined, undefined, bool);
  }
  // Smart multi-term search across columns: every whitespace-separated term must match at least one column
  search(columns, term) {
    const terms = String(term || '').trim().split(/\s+/).filter(Boolean);
    const cols = [].concat(columns).filter(Boolean);
    if (!terms.length || !cols.length) return this;
    for (const t of terms) this.whereAny(cols, 'ilike', `%${t}%`);
    return this;
  }
  // Cross-dialect JSON querying: whereJson('meta->theme', 'dark') or whereJson('meta->author->name', 'like', '%Ada%')
  _jsonExpr(columnPath) {
    const parts = String(columnPath).split('->').map((s) => s.trim()).filter(Boolean);
    const col = this.q(parts[0]);
    const pathParts = parts.slice(1);
    for (const seg of pathParts) if (!/^[A-Za-z0-9_]+$/.test(seg)) throw new Error(`Invalid JSON path segment "${seg}"`);
    const k = this.db.kind;
    if (!pathParts.length) return col;
    const jsonPath = '$.' + pathParts.join('.');
    if (k === 'postgres') return `(${col}::jsonb #>> '{${pathParts.join(',')}}')`;
    if (k === 'mysql') return `JSON_UNQUOTE(JSON_EXTRACT(${col}, '${jsonPath}'))`;
    return `json_extract(${col}, '${jsonPath}')`;
  }
  whereJson(columnPath, op, value, bool = 'and') {
    if (value === undefined) { value = op; op = '='; }
    op = String(op).toLowerCase();
    if (!OPS.has(op)) throw new Error(`Unknown operator "${op}" in whereJson()`);
    const expr = this._jsonExpr(columnPath);
    if (value === null) return this._push(bool, `${expr} IS ${op === '=' ? '' : 'NOT '}NULL`);
    if (op === 'ilike' && this.db.kind !== 'postgres') return this._push(bool, `LOWER(${expr}) LIKE LOWER(?)`, [value]);
    return this._push(bool, `${expr} ${op.toUpperCase()} ?`, [value]);
  }
  whereJsonContains(columnPath, value, bool = 'and') {
    const parts = String(columnPath).split('->').map((s) => s.trim()).filter(Boolean);
    const col = this.q(parts[0]);
    const pathParts = parts.slice(1);
    for (const seg of pathParts) if (!/^[A-Za-z0-9_]+$/.test(seg)) throw new Error(`Invalid JSON path segment "${seg}"`);
    const k = this.db.kind;
    const encoded = JSON.stringify(value);
    if (k === 'postgres') {
      const target = pathParts.length ? `(${col}::jsonb #> '{${pathParts.join(',')}}')` : `${col}::jsonb`;
      return this._push(bool, `${target} @> ?::jsonb`, [encoded]);
    }
    if (k === 'mysql') {
      return pathParts.length
        ? this._push(bool, `JSON_CONTAINS(${col}, ?, '$.${pathParts.join('.')}')`, [encoded])
        : this._push(bool, `JSON_CONTAINS(${col}, ?)`, [encoded]);
    }
    const target = pathParts.length ? `json_extract(${col}, '$.${pathParts.join('.')}')` : col;
    return this._push(bool, `EXISTS (SELECT 1 FROM json_each(${target}) WHERE json_each.value = ?)`, [typeof value === 'boolean' ? (value ? 1 : 0) : value]);
  }
  whereJsonLength(columnPath, op, value, bool = 'and') {
    if (value === undefined) { value = op; op = '='; }
    if (!OPS.has(String(op).toLowerCase())) throw new Error(`Unknown operator "${op}" in whereJsonLength()`);
    const parts = String(columnPath).split('->').map((s) => s.trim()).filter(Boolean);
    const col = this.q(parts[0]);
    const pathParts = parts.slice(1);
    for (const seg of pathParts) if (!/^[A-Za-z0-9_]+$/.test(seg)) throw new Error(`Invalid JSON path segment "${seg}"`);
    const k = this.db.kind;
    let expr;
    if (k === 'postgres') expr = `jsonb_array_length(${pathParts.length ? `(${col}::jsonb #> '{${pathParts.join(',')}}')` : `${col}::jsonb`})`;
    else if (k === 'mysql') expr = pathParts.length ? `JSON_LENGTH(${col}, '$.${pathParts.join('.')}')` : `JSON_LENGTH(${col})`;
    else expr = pathParts.length ? `json_array_length(${col}, '$.${pathParts.join('.')}')` : `json_array_length(${col})`;
    return this._push(bool, `${expr} ${op} ?`, [Number(value)]);
  }
  // dates and parts of them, the same way on every database
  whereDate(column, op, value) { if (value === undefined) { value = op; op = '='; } return this._datePart('date', column, op, value); }
  whereYear(column, op, value) { if (value === undefined) { value = op; op = '='; } return this._datePart('year', column, op, value); }
  whereMonth(column, op, value) { if (value === undefined) { value = op; op = '='; } return this._datePart('month', column, op, value); }
  _datePart(part, column, op, value) {
    if (!OPS.has(String(op).toLowerCase())) throw new Error(`Unknown operator "${op}"`);
    const c = this.q(column), k = this.db.kind;
    const sql = part === 'date' ? (k === 'postgres' ? `CAST(${c} AS DATE)` : `DATE(${c})`)
      : k === 'sqlite' ? `CAST(strftime('${part === 'year' ? '%Y' : '%m'}', ${c}) AS INTEGER)`
        : k === 'postgres' ? `EXTRACT(${part.toUpperCase()} FROM ${c})` : `${part.toUpperCase()}(${c})`;
    return this._push('and', `${sql} ${op} ?`, [part === 'date' && value instanceof Date ? value.toISOString().slice(0, 10) : value]);
  }
  whereExists(fn, bool = 'and', not = false) {
    const sub = typeof fn === 'function' ? (() => { const b = this.newQuery(); fn(b); return b; })() : fn;
    const { sql, params } = sub.toSql();
    return this._push(bool, `${not ? 'NOT ' : ''}EXISTS (${sql})`, params);
  }
  whereNotExists(fn) { return this.whereExists(fn, 'and', true); }
  whereRaw(sql, params = []) { return this._push('and', `(${sql})`, params); }
  orWhereRaw(sql, params = []) { return this._push('or', `(${sql})`, params); }
  when(condition, fn, otherwise) { if (condition) fn(this, condition); else if (otherwise) otherwise(this); return this; }
  unless(condition, fn, otherwise) { return this.when(!condition, fn, otherwise); }
  tap(fn) { fn(this); return this; }

  // ---- group and order
  groupBy(...columns) { this._groups.push(...columns.flat()); return this; }
  having(column, op, value, bool = 'and') {
    if (value === undefined) { value = op; op = '='; }
    if (!OPS.has(String(op).toLowerCase())) throw new Error(`Unknown operator "${op}" in having()`);
    this._havings.push({ bool, sql: `${this.q(column)} ${op} ?`, params: [value] });
    return this;
  }
  orHaving(column, op, value) { return this.having(column, op, value, 'or'); }
  havingRaw(sql, params = []) { this._havings.push({ bool: 'and', sql: `(${sql})`, params }); return this; }
  orderBy(column, direction = 'asc') {
    const dir = String(direction).toLowerCase() === 'desc' ? 'DESC' : 'ASC';
    this._orders.push({ sql: `${this.q(column)} ${dir}`, params: [] });
    return this;
  }
  orderByDesc(column) { return this.orderBy(column, 'desc'); }
  orderByRaw(sql, params = []) { this._orders.push({ sql, params }); return this; }
  latest(column = 'created_at') { return this.orderBy(column, 'desc'); }
  oldest(column = 'created_at') { return this.orderBy(column, 'asc'); }
  inRandomOrder() { this._orders.push({ sql: this.db.kind === 'mysql' ? 'RAND()' : 'RANDOM()', params: [] }); return this; }
  reorder() { this._orders = []; return this; }
  limit(n) { this._limit = Math.max(0, parseInt(n, 10) || 0); return this; }
  take(n) { return this.limit(n); }
  offset(n) { this._offset = Math.max(0, parseInt(n, 10) || 0); return this; }
  skip(n) { return this.offset(n); }
  forPage(page, perPage = 15) { return this.offset((Math.max(1, page) - 1) * perPage).limit(perPage); }

  // ---- SQL
  _whereSql() {
    if (!this._wheres.length) return { sql: '', params: [] };
    const params = [];
    const sql = this._wheres.map((w, i) => { params.push(...w.params); return (i ? w.bool.toUpperCase() + ' ' : '') + w.sql; }).join(' ');
    return { sql, params };
  }
  _from() {
    const params = [];
    let sql = this.q(this._table);
    this._joins.forEach((j) => { sql += ' ' + j.sql; params.push(...j.params); });
    return { sql, params };
  }
  _tail() {
    let sql = '';
    const params = [];
    if (this._groups.length) sql += ' GROUP BY ' + this._groups.map((g) => this.q(g)).join(', ');
    if (this._havings.length) {
      sql += ' HAVING ' + this._havings.map((h, i) => { params.push(...h.params); return (i ? h.bool.toUpperCase() + ' ' : '') + h.sql; }).join(' ');
    }
    if (this._orders.length) { sql += ' ORDER BY ' + this._orders.map((o) => { params.push(...o.params); return o.sql; }).join(', '); }
    if (this._limit != null) sql += ' LIMIT ' + this._limit;
    if (this._offset) sql += (this._limit == null ? (this.db.kind === 'mysql' ? ' LIMIT 18446744073709551615' : this.db.kind === 'sqlite' ? ' LIMIT -1' : '') : '') + ' OFFSET ' + this._offset;
    return { sql, params };
  }
  _select() {
    const params = [];
    const cols = this._columns.map((c) => { if (c instanceof Raw) { params.push(...c.params); return c.sql; } return this.q(c); }).join(', ');
    return { sql: `SELECT ${this._distinct ? 'DISTINCT ' : ''}${cols}`, params };
  }
  toSql() {
    const s = this._select(), f = this._from(), w = this._whereSql(), t = this._tail();
    let prefix = '';
    const cteParams = [];
    if (this._ctes.length) {
      const rec = this._ctes.some((c) => c.recursive) ? 'RECURSIVE ' : '';
      prefix = `WITH ${rec}${this._ctes.map((c) => { cteParams.push(...c.params); return `${c.name} AS (${c.sql})`; }).join(', ')} `;
    }
    let unionSql = '';
    const unionParams = [];
    if (this._unions.length) {
      unionSql = this._unions.map((u) => { unionParams.push(...u.params); return ` UNION${u.all ? ' ALL' : ''} ${u.sql}`; }).join('');
    }
    let lockSql = '';
    if (this._lock && this.db.kind !== 'sqlite') {
      lockSql = this._lock === 'update' ? ' FOR UPDATE' : (this.db.kind === 'mysql' ? ' LOCK IN SHARE MODE' : ' FOR SHARE');
    }
    return {
      sql: `${prefix}${s.sql} FROM ${f.sql}${w.sql ? ' WHERE ' + w.sql : ''}${unionSql}${t.sql}${lockSql}`,
      params: [...cteParams, ...s.params, ...f.params, ...w.params, ...unionParams, ...t.params],
    };
  }

  // ---- reading
  async get() {
    const { sql, params } = this.toSql();
    if (this._cache) {
      const cacheKey = this._cache.key || crypto.createHash('sha1').update(`${this._connName || 'default'}:${sql}:${JSON.stringify(params)}`).digest('hex');
      const hit = queryCache.get(cacheKey);
      if (hit && hit.expiresAt > Date.now()) return Collection.from(hit.value.map((r) => ({ ...r })));
      const rows = await this.readDb.query(sql, params);
      queryCache.set(cacheKey, { expiresAt: Date.now() + this._cache.ttlMs, value: rows.map((r) => ({ ...r })) });
      return Collection.from(rows);
    }
    const rows = await this.readDb.query(sql, params);
    if (this._limit == null && !this._unlimited) this._checkRowCount(rows);
    return Collection.from(rows);
  }
  // a query without limit() that returned very many rows: a warning, and in production an error above the hard limit
  _checkRowCount(rows) {
    const maxWarn = Number(process.env.MAX_QUERY_ROWS) || 10000;
    if (!rows || rows.length < maxWarn) return;
    const isCliOrMigrate = process.env.KREFT_CLI === '1' || process.argv.some((a) => /artisan|migrate|seed/i.test(a));
    const hardLimit = isCliOrMigrate ? 0 : (Number(process.env.HARD_QUERY_LIMIT) || (process.env.NODE_ENV === 'production' ? 50000 : 0));
    console.warn(`[Kreft Query Warning] Query on "${this._table}" returned ${rows.length} rows without an explicit limit(). Consider using paginate(), chunk(), or limit() to prevent high memory usage.`);
    if (hardLimit > 0 && rows.length > hardLimit) {
      throw Object.assign(new Error(`Query on table "${this._table}" exceeded HARD_QUERY_LIMIT (${hardLimit} rows). Use chunk(), explicit pagination, or .withoutLimit().`), { status: 500 });
    }
  }
  async explain() {
    const { sql, params } = this.toSql();
    const prefix = this.db.kind === 'sqlite' ? 'EXPLAIN QUERY PLAN ' : 'EXPLAIN ';
    return Collection.from(await this.readDb.query(prefix + sql, params));
  }
  async first() { const rows = await this.clone().limit(1).get(); return rows[0] || null; }
  async firstOrFail() { const r = await this.first(); if (!r) throw Object.assign(new Error('No query results.'), { status: 404 }); return r; }
  async sole() { const rows = await this.clone().limit(2).get(); if (rows.length !== 1) throw Object.assign(new Error(rows.length ? 'More than one row matches.' : 'No query results.'), { status: rows.length ? 500 : 404 }); return rows[0]; }
  async find(id, key = 'id') { return this.clone().where(key, id).first(); }
  async value(column) { const row = await this.clone().select(column).first(); return row ? row[String(column).split('.').pop()] : null; }
  // pluck('title') → ['A', 'B'];  pluck('title', 'id') → { 1: 'A', 2: 'B' }
  async pluck(column, key) {
    const col = String(column).split('.').pop(), k = key && String(key).split('.').pop();
    const rows = await this.clone().select(...[column, key].filter(Boolean)).get();
    return key ? Object.fromEntries(rows.map((r) => [r[k], r[col]]).filter(([kn]) => !/^(?:__proto__|constructor|prototype)$/.test(String(kn)))) : Collection.from(rows.map((r) => r[col]));
  }
  async exists() { return !!(await this.clone().reorder().limit(1).first()); }
  async doesntExist() { return !(await this.exists()); }
  async _aggregate(fn, column = '*') {
    const f = this._from(), w = this._whereSql();
    const base = this._groups.length || this._distinct
      ? (() => { const inner = this.clone(); inner._orders = []; inner._limit = null; inner._offset = null; const s = inner.toSql(); return { sql: `SELECT ${fn}(${column === '*' ? '*' : this.db.q(String(column).split('.').pop())}) AS ${this.db.q('aggregate')} FROM (${s.sql}) kreft_sub`, params: s.params }; })()
      : { sql: `SELECT ${fn}(${column === '*' ? '*' : this.q(column)}) AS ${this.db.q('aggregate')} FROM ${f.sql}${w.sql ? ' WHERE ' + w.sql : ''}`, params: [...f.params, ...w.params] };
    const rows = await this.db.query(base.sql, base.params);
    const v = rows[0] ? rows[0].aggregate : null;
    return v == null ? (fn === 'COUNT' ? 0 : null) : Number(v);
  }
  count(column) { return this._aggregate('COUNT', column); }
  max(column) { return this._aggregate('MAX', column); }
  min(column) { return this._aggregate('MIN', column); }
  sum(column) { return this._aggregate('SUM', column).then((v) => v || 0); }
  avg(column) { return this._aggregate('AVG', column); }
  average(column) { return this.avg(column); }
  // Pagination shape: { data, total, per_page, current_page, last_page, from, to }
  async paginate(perPage = 15, page = 1) {
    perPage = Math.max(1, Math.min(1000, parseInt(perPage, 10) || 15));
    page = Math.max(1, parseInt(page, 10) || 1);
    const counter = this.clone(); counter._orders = [];
    const total = await counter.count();
    const data = await this.clone().forPage(page, perPage).get();
    return { data, total, per_page: perPage, current_page: page, last_page: Math.max(1, Math.ceil(total / perPage)), from: total ? (page - 1) * perPage + 1 : null, to: total ? (page - 1) * perPage + data.length : null };
  }
  // no total (one query less): { data, per_page, current_page, has_more }
  async simplePaginate(perPage = 15, page = 1) {
    perPage = Math.max(1, Math.min(1000, parseInt(perPage, 10) || 15));
    page = Math.max(1, parseInt(page, 10) || 1);
    const rows = await this.clone().offset((page - 1) * perPage).limit(perPage + 1).get();
    return { data: Collection.from(rows.slice(0, perPage)), per_page: perPage, current_page: page, has_more: rows.length > perPage };
  }
  // O(1) keyset / cursor pagination (no OFFSET slowdown on huge tables): { data, per_page, next_cursor, has_more }
  async cursorPaginate(perPage = 15, cursor = null, { column = 'id', direction = null } = {}) {
    perPage = Math.max(1, Math.min(1000, parseInt(perPage, 10) || 15));
    const q = this.clone();
    let dir = direction;
    if (!dir) {
      const ord = q._orders[0] && /DESC$/i.test(q._orders[0].sql) ? 'desc' : 'asc';
      dir = q._orders.length ? ord : 'asc';
    }
    if (!q._orders.length) q.orderBy(column, dir);
    if (cursor) {
      let decoded = null;
      try { decoded = JSON.parse(Buffer.from(String(cursor), 'base64url').toString('utf8')); } catch (_) { decoded = null; }
      if (decoded && decoded.v !== undefined) q.where(column, dir === 'desc' ? '<' : '>', decoded.v);
    }
    const rows = await q.limit(perPage + 1).get();
    const hasMore = rows.length > perPage;
    const data = Collection.from(rows.slice(0, perPage));
    const colName = String(column).split('.').pop();
    const last = data.length ? data[data.length - 1] : null;
    const next_cursor = hasMore && last && last[colName] !== undefined
      ? Buffer.from(JSON.stringify({ v: last[colName] })).toString('base64url')
      : null;
    return { data, per_page: perPage, next_cursor, has_more: hasMore };
  }
  // Async generator streaming without loading the whole table into memory
  async *lazy(size = 200) {
    size = Math.max(1, parseInt(size, 10) || 200);
    let page = 1;
    for (;;) {
      const rows = await this.clone().forPage(page, size).get();
      if (!rows.length) return;
      for (const r of rows) yield r;
      if (rows.length < size) return;
      page++;
    }
  }
  async *lazyById(size = 200, column = 'id') {
    size = Math.max(1, parseInt(size, 10) || 200);
    const colName = String(column).split('.').pop();
    let lastId = null;
    for (;;) {
      const q = this.clone().reorder().orderBy(column, 'asc').limit(size);
      if (lastId !== null) q.where(column, '>', lastId);
      const rows = await q.get();
      if (!rows.length) return;
      for (const r of rows) yield r;
      lastId = rows[rows.length - 1][colName];
      if (rows.length < size) return;
    }
  }
  // chunk(100, async (rows) => { … }) — big tables a piece at a time; return false to stop
  async chunk(size, fn) {
    size = Math.max(1, parseInt(size, 10) || 100);
    let page = 1;
    for (;;) {
      const rows = await this.clone().forPage(page, size).get();
      if (!rows.length) return true;
      if ((await fn(rows, page)) === false) return false;
      if (rows.length < size) return true;
      page++;
    }
  }
  async each(fn, size = 100) { return this.chunk(size, async (rows) => { for (const r of rows) if ((await fn(r)) === false) return false; }); }

  // ---- writing
  async insert(values) {
    const rows = [].concat(values);
    if (!rows.length) return null;
    const db = this.db;
    const firstKeys = Object.keys(rows[0] || {});
    const canBatch = rows.length > 1
      && firstKeys.length > 0
      && rows.every((r) => {
        const k = Object.keys(r || {});
        return k.length === firstKeys.length && k.every((col, i) => col === firstKeys[i]);
      });

    if (canBatch) {
      const colsSql = firstKeys.map((k) => this.q(k)).join(', ');
      const rowPlaceholder = `(${firstKeys.map(() => '?').join(', ')})`;
      const chunkSize = Math.max(1, Math.floor(900 / firstKeys.length));
      let lastId = null;
      for (let i = 0; i < rows.length; i += chunkSize) {
        const slice = rows.slice(i, i + chunkSize);
        const placeholders = slice.map(() => rowPlaceholder).join(', ');
        const sql = `INSERT INTO ${this.q(this._table)} (${colsSql}) VALUES ${placeholders}${db.kind === 'postgres' ? ' RETURNING *' : ''}`;
        const params = slice.flatMap((row) => firstKeys.map((k) => row[k]));
        const r = await db.run(sql, params);
        lastId = r.insertId != null ? r.insertId : r.rows && r.rows.length ? r.rows[r.rows.length - 1].id ?? null : lastId;
      }
      return lastId;
    }

    let lastId = null;
    for (const row of rows) {
      const keys = Object.keys(row || {});
      let sql;
      if (!keys.length) {
        sql = db.kind === 'mysql'
          ? `INSERT INTO ${this.q(this._table)} () VALUES ()`
          : `INSERT INTO ${this.q(this._table)} DEFAULT VALUES${db.kind === 'postgres' ? ' RETURNING *' : ''}`;
      } else {
        sql = `INSERT INTO ${this.q(this._table)} (${keys.map((k) => this.q(k)).join(', ')}) VALUES (${keys.map(() => '?').join(', ')})${db.kind === 'postgres' ? ' RETURNING *' : ''}`;
      }
      const r = await db.run(sql, keys.map((k) => row[k]));
      lastId = r.insertId != null ? r.insertId : r.rows && r.rows[0] ? r.rows[0].id ?? null : null;
    }
    return lastId; // the new id (of the last row)
  }
  insertGetId(values) { return this.insert(values); }
  // Atomic INSERT OR IGNORE across SQLite, MySQL, and PostgreSQL
  async insertOrIgnore(values) {
    const rows = [].concat(values).filter(Boolean);
    if (!rows.length) return 0;
    const db = this.db;
    const keys = Object.keys(rows[0]);
    if (!keys.length) return 0;
    const colsSql = keys.map((k) => this.q(k)).join(', ');
    const rowPh = `(${keys.map(() => '?').join(', ')})`;
    const chunkSize = Math.max(1, Math.floor(900 / keys.length));
    let changes = 0;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const slice = rows.slice(i, i + chunkSize);
      const ph = slice.map(() => rowPh).join(', ');
      const sql = db.kind === 'mysql'
        ? `INSERT IGNORE INTO ${this.q(this._table)} (${colsSql}) VALUES ${ph}`
        : db.kind === 'postgres'
          ? `INSERT INTO ${this.q(this._table)} (${colsSql}) VALUES ${ph} ON CONFLICT DO NOTHING`
          : `INSERT OR IGNORE INTO ${this.q(this._table)} (${colsSql}) VALUES ${ph}`;
      const r = await db.run(sql, slice.flatMap((row) => keys.map((k) => row[k])));
      changes += r.changes || 0;
    }
    return changes;
  }
  // Atomic cross-dialect UPSERT (ON CONFLICT DO UPDATE on SQLite/Postgres, ON DUPLICATE KEY UPDATE on MySQL)
  async upsert(values, uniqueBy, updateColumns = null) {
    const rows = [].concat(values).filter(Boolean);
    if (!rows.length) return 0;
    const db = this.db;
    const keys = Object.keys(rows[0]);
    if (!keys.length) return 0;
    const conflictCols = [].concat(uniqueBy || []).filter(Boolean);
    if (!conflictCols.length) throw new Error('upsert() requires uniqueBy column(s), e.g. upsert(rows, ["email"], ["name"])');
    const updates = updateColumns ? [].concat(updateColumns).filter(Boolean) : keys.filter((k) => !conflictCols.includes(k));
    const colsSql = keys.map((k) => this.q(k)).join(', ');
    const rowPh = `(${keys.map(() => '?').join(', ')})`;
    const chunkSize = Math.max(1, Math.floor(900 / keys.length));
    let changes = 0;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const slice = rows.slice(i, i + chunkSize);
      const ph = slice.map(() => rowPh).join(', ');
      let sql;
      if (db.kind === 'mysql') {
        const setSql = updates.length
          ? updates.map((c) => `${this.q(c)} = VALUES(${this.q(c)})`).join(', ')
          : `${this.q(conflictCols[0])} = ${this.q(conflictCols[0])}`;
        sql = `INSERT INTO ${this.q(this._table)} (${colsSql}) VALUES ${ph} ON DUPLICATE KEY UPDATE ${setSql}`;
      } else {
        const conflictSql = conflictCols.map((c) => this.q(c)).join(', ');
        const actionSql = updates.length
          ? `DO UPDATE SET ${updates.map((c) => `${this.q(c)} = EXCLUDED.${this.q(c)}`).join(', ')}`
          : 'DO NOTHING';
        sql = `INSERT INTO ${this.q(this._table)} (${colsSql}) VALUES ${ph} ON CONFLICT (${conflictSql}) ${actionSql}`;
      }
      const r = await db.run(sql, slice.flatMap((row) => keys.map((k) => row[k])));
      changes += r.changes || 0;
    }
    return changes;
  }
  async update(values) {
    const keys = Object.keys(values);
    if (!keys.length) return 0;
    const w = this._whereSql();
    const sets = keys.map((k) => (values[k] instanceof Raw ? `${this.q(k)} = ${values[k].sql}` : `${this.q(k)} = ?`));
    const params = keys.flatMap((k) => (values[k] instanceof Raw ? values[k].params : [values[k]]));
    const sql = `UPDATE ${this.q(this._table)} SET ${sets.join(', ')}${w.sql ? ' WHERE ' + w.sql : ''}`;
    return (await this.db.run(sql, [...params, ...w.params])).changes;
  }
  async updateOrInsert(match, values = {}) {
    const q = this.clone().where(match);
    if (await q.exists()) { await q.update(values); return false; }
    await this.insert({ ...match, ...values });
    return true;
  }
  async increment(column, by = 1, extra = {}) {
    const w = this._whereSql();
    const keys = Object.keys(extra);
    const sets = [`${this.q(column)} = ${this.q(column)} + ?`, ...keys.map((k) => `${this.q(k)} = ?`)];
    return (await this.db.run(`UPDATE ${this.q(this._table)} SET ${sets.join(', ')}${w.sql ? ' WHERE ' + w.sql : ''}`, [by, ...keys.map((k) => extra[k]), ...w.params])).changes;
  }
  decrement(column, by = 1, extra) { return this.increment(column, -by, extra); }
  async delete() {
    const w = this._whereSql();
    return (await this.db.run(`DELETE FROM ${this.q(this._table)}${w.sql ? ' WHERE ' + w.sql : ''}`, w.params)).changes;
  }
  async truncate() {
    const k = this.db.kind;
    if (k === 'sqlite') return this.db.run(`DELETE FROM ${this.q(this._table)}`);
    return this.db.exec(`TRUNCATE TABLE ${this.q(this._table)}${k === 'postgres' ? ' RESTART IDENTITY CASCADE' : ''}`);
  }
}

// DB.table('posts')…  DB.select(sql, params)  DB.statement(sql)  DB.transaction(fn, { retries })  DB.raw(sql)
// Multi-connection: DB.addConnection('analytics', db) · DB.on('analytics').table('events') · DB.using('analytics', fn)
// Read/Write split: DB.configureReadWrite({ write: primary, read: [replica1, replica2] })
// Telemetry: DB.listen(fn) · DB.enableQueryLog() · DB.getQueryLog() · DB.onSlowQuery(100, fn)
const DB = {
  table: (name, connName) => new Builder(name, connName),
  query: (name, connName) => new Builder(name, connName),
  on: (connName) => ({
    table: (name) => new Builder(name, connName),
    query: (name) => new Builder(name, connName),
    select: async (sql, params = []) => Collection.from(await getConnection(connName, { read: true }).query(sql, params)),
    selectOne: async (sql, params = []) => (await getConnection(connName, { read: true }).query(sql, params))[0] || null,
    insert: (sql, params = []) => getConnection(connName).run(sql, params),
    update: async (sql, params = []) => (await getConnection(connName).run(sql, params)).changes,
    delete: async (sql, params = []) => (await getConnection(connName).run(sql, params)).changes,
    statement: (sql, params) => (params ? getConnection(connName).run(sql, params) : getConnection(connName).exec(sql)),
    transaction: (fn, opts = {}) => DB.transaction(fn, { ...opts, connection: connName }),
    ping: () => getConnection(connName).ping(),
  }),
  raw,
  select: async (sql, params = []) => Collection.from(await getConnection(null, { read: true }).query(sql, params)),
  selectOne: async (sql, params = []) => (await getConnection(null, { read: true }).query(sql, params))[0] || null,
  insert: (sql, params = []) => getConnection().run(sql, params),
  update: async (sql, params = []) => (await getConnection().run(sql, params)).changes,
  delete: async (sql, params = []) => (await getConnection().run(sql, params)).changes,
  statement: (sql, params) => (params ? getConnection().run(sql, params) : getConnection().exec(sql)),
  // DB.transaction(async (trx) => { ... }, { retries: 3, delayMs: 25, connection: 'default' })
  async transaction(fn, { retries = 0, delayMs = 25, connection: connName = null } = {}) {
    const conn = getConnection(connName);
    const maxAttempts = Math.max(1, (Number(retries) || 0) + 1);
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        if (!conn.transaction) return await fn(conn);
        return await conn.transaction((trx) => {
          trx.__connName = connName || connScope.getStore() || 'default';
          return tx.run(trx, () => fn(trx));
        });
      } catch (err) {
        if (attempt < maxAttempts && isRetryableDbError(err)) {
          await new Promise((r) => setTimeout(r, delayMs * attempt));
          continue;
        }
        throw err;
      }
    }
  },
  // Named connections & read/write replicas
  async addConnection(name, dbOrUrl, opts = {}) {
    const db = typeof dbOrUrl === 'string' ? await require('../db.js').connect(dbOrUrl, opts) : dbOrUrl;
    return setConnection(db, name);
  },
  getConnection,
  connections: () => [...namedConnections.keys()],
  async disconnect(name = null) {
    if (name) {
      const c = namedConnections.get(name);
      namedConnections.delete(name);
      if (name === 'default') connection = null;
      if (c && typeof c.close === 'function') await c.close();
      return;
    }
    for (const c of new Set([connection, ...namedConnections.values(), ...readReplicas].filter(Boolean))) {
      if (typeof c.close === 'function') await c.close();
    }
    connection = null;
    namedConnections.clear();
    readReplicas = [];
  },
  using: (connName, fn) => connScope.run(connName, fn),
  configureReadWrite({ write, read = [] } = {}) {
    if (write) setConnection(write, 'default');
    readReplicas = [].concat(read).filter(Boolean).map((r, i) => instrumentConnection(r, `read:${i}`));
    replicaCursor = 0;
  },
  clearReadReplicas() { readReplicas = []; replicaCursor = 0; },
  // Telemetry & query cache
  listen(fn) { queryListeners.add(fn); return () => queryListeners.delete(fn); },
  onSlowQuery(ms, fn) { const h = { ms: Number(ms) || 100, fn }; slowQueryHooks.push(h); return () => { const i = slowQueryHooks.indexOf(h); if (i >= 0) slowQueryHooks.splice(i, 1); }; },
  enableQueryLog() { queryLogEnabled = true; },
  disableQueryLog() { queryLogEnabled = false; },
  getQueryLog() { return [...queryLog]; },
  flushQueryLog() { queryLog.length = 0; },
  clearQueryCache(key = null) { if (key) queryCache.delete(key); else queryCache.clear(); },
  ping: (connName = null) => getConnection(connName).ping(),
  get connection() { return getConnection(); },
};

module.exports = { Builder, DB, Raw, raw, setConnection, getConnection };
