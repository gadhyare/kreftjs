/*
 * Kreft database layer — one small interface over SQLite, MySQL / MariaDB and PostgreSQL.
 *
 *   sqlite:database/app.db         (or just a file name ending in .db / .sqlite / .sqlite3)
 *   mysql://user:password@localhost:3306/shop
 *   postgres://user:password@localhost:5432/shop
 *
 * SQLite is built into Node.js 22.5+ — nothing to install.
 * MySQL needs `npm i mysql2` and PostgreSQL needs `npm i pg`, in your project.
 *
 * Every adapter gives:
 *   db.kind                       'sqlite' | 'mysql' | 'postgres'
 *   await db.query(sql, params)   rows, with ? placeholders in every dialect
 *   await db.run(sql, params)     { changes, insertId }
 *   await db.tables()             [{ name, key, columns: [{ name, type, required, auto, text, bool }] }]
 *   db.q(name)                    a quoted identifier
 *   await db.transaction(fn)      fn(trx) with the same interface; COMMIT when it returns, ROLLBACK when it throws
 *   await db.close()
 */
const path = require('path');
const fs = require('fs');
const { cleanValue } = require('./env.js');
const { keepStatements } = require('./sqlite-statements.js');

function parseUrl(url) {
  const cleaned = cleanValue(url);
  if (!cleaned) throw new Error('No database given. Use for example: --db sqlite:database/app.db');
  if (/^sqlite:/i.test(cleaned)) return { kind: 'sqlite', file: cleaned.replace(/^sqlite:(\/\/)?/i, '') || ':memory:' };
  if (/\.(db|sqlite3?)$/i.test(cleaned) || cleaned === ':memory:') return { kind: 'sqlite', file: cleaned };
  const m = cleaned.match(/^(mysql|mariadb|postgres|postgresql|pg):\/\//i);
  if (!m) throw new Error(`Unknown database "${cleaned}". Use sqlite:file.db, mysql://… or postgres://…`);
  return { kind: /^(mysql|mariadb)$/i.test(m[1]) ? 'mysql' : 'postgres', url: cleaned.replace(/^(mariadb|pg|postgresql):/i, (x) => (/^mariadb/i.test(x) ? 'mysql:' : 'postgres:')) };
}

// Build a database URL from DATABASE_URL or Laravel-style DB_CONNECTION / DB_HOST / DB_PORT / DB_DATABASE / DB_USERNAME / DB_PASSWORD.
function urlFromEnv(env = process.env) {
  const direct = cleanValue(env.DATABASE_URL || '');
  if (direct) return direct;
  const rawKind = cleanValue(env.DB_CONNECTION || '').toLowerCase();
  const host = cleanValue(env.DB_HOST || '');
  const database = cleanValue(env.DB_DATABASE || '');
  if (!rawKind && !database && !host) return null;
  const kind = rawKind || (host && database ? 'mysql' : '');
  if (!kind) return null;
  if (kind === 'sqlite' || kind === 'sqlite3') {
    if (!database) return null;
    return /^sqlite:/i.test(database) || database === ':memory:' ? database : `sqlite:${database}`;
  }
  const isMysql = kind === 'mysql' || kind === 'mariadb';
  const isPg = kind === 'postgres' || kind === 'postgresql' || kind === 'pgsql' || kind === 'pg';
  if (!isMysql && !isPg) return `${kind}://`;
  if (!database && !host) return null;
  const user = cleanValue(env.DB_USERNAME || env.DB_USER || '');
  const pass = cleanValue(env.DB_PASSWORD || '');
  const port = cleanValue(env.DB_PORT || '');
  const ssl = cleanValue(env.DB_SSL || '').toLowerCase() === 'true';
  const auth = user ? `${encodeURIComponent(user)}${pass ? ':' + encodeURIComponent(pass) : ''}@` : '';
  const rawHost = host || '127.0.0.1';
  const dbHost = rawHost.includes(':') && !rawHost.startsWith('[') ? `[${rawHost}]` : rawHost;
  const portPart = `:${port || (isMysql ? '3306' : '5432')}`;
  const dbPath = database ? '/' + encodeURIComponent(database) : '';
  return `${isMysql ? 'mysql' : 'postgres'}://${auth}${dbHost}${portPart}${dbPath}${isPg && ssl ? '?sslmode=require' : ''}`;
}

// load a driver from the project first (that's where `npm i mysql2` puts it), then from here
function driver(name, root) {
  const paths = [root || process.cwd(), process.cwd(), __dirname];
  try { return require(require.resolve(name, { paths })); }
  catch (_) {
    // 'mysql2/promise' is a file of the mysql2 package: the package is what gets installed
    const pkg = name.startsWith('@') ? name.split('/').slice(0, 2).join('/') : name.split('/')[0];
    throw new Error(`To use this database, install its driver in your project:\n\n    npm install ${pkg}\n`);
  }
}

const TEXT = /char|text|clob|string|uuid|enum|json/i;
// a Date is stored as UTC 'YYYY-MM-DD HH:MM:SS' on every database (what the models read back as UTC)
const dateOut = (d) => d.toISOString().slice(0, 19).replace('T', ' ');
const BOOL = /^bool/i;

// a missing table nearly always means a migration has not been run yet, so say so
const MISSING_TABLE = /no such table|doesn't exist|does not exist|ER_NO_SUCH_TABLE/i;
function hintMissingTable(e) {
  if (e && typeof e.message === 'string' && MISSING_TABLE.test(e.message) && /table|relation/i.test(e.message) && !e.message.includes('kreft migrate')) {
    e.message += '\n  Hint: the table is missing. Run `kreft migrate` to create it.';
  }
  return e;
}

async function connect(url, opts = {}) {
  const { root } = opts;
  const cfg = parseUrl(url);
  const db = cfg.kind === 'sqlite' ? await sqlite(cfg, root, opts) : cfg.kind === 'mysql' ? await mysql(cfg, root, opts) : await postgres(cfg, root, opts);
  for (const m of ['query', 'run']) {
    const fn = db[m];
    if (typeof fn === 'function') db[m] = async (...a) => { try { return await fn.apply(db, a); } catch (e) { throw hintMissingTable(e); } };
  }
  if (typeof db.ping !== 'function') {
    db.ping = async () => { await db.query('SELECT 1 AS ok'); return true; };
  }
  return db;
}

const RETRYABLE_DB_ERR = /SQLITE_BUSY|database is locked|deadlock|ER_LOCK_DEADLOCK|40P01|40001|could not serialize/i;
function isRetryableDbError(err) {
  if (!err) return false;
  const code = String(err.code || err.errno || '');
  if (code === 'SQLITE_BUSY' || code === 'ER_LOCK_DEADLOCK' || code === '1213' || code === '40P01' || code === '40001') return true;
  return RETRYABLE_DB_ERR.test(String(err.message || ''));
}

/* ---------------------------------------------------------------- SQLite (node:sqlite / bun:sqlite) */
// The settings every SQLite connection starts with. busy_timeout comes first, so the others wait for a lock too.
const sqliteSettings = (busyTimeout) => `PRAGMA busy_timeout = ${busyTimeout}; PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; `
  + 'PRAGMA synchronous = NORMAL; PRAGMA temp_store = MEMORY; PRAGMA cache_size = -16000;';

// Several server copies (pm2 cluster mode) open the file at the same moment. SQLite does not wait by itself for some
// locks it takes while opening (switching a new file to WAL, recovering the WAL another copy left), so a copy could
// stop with "database is locked". The settings are safe to run again, so try for up to busyTimeout.
async function applySqliteSettings(conn, file, busyTimeout) {
  const started = Date.now();
  for (;;) {
    try {
      conn.exec(sqliteSettings(busyTimeout));
      return;
    } catch (error) {
      if (!isRetryableDbError(error)) throw error;
      if (Date.now() - started >= busyTimeout) {
        throw new Error(`${file} stayed locked for ${busyTimeout} ms while opening it (${error.message}). Another program `
          + 'is writing to it: wait for it, or set DB_BUSY_TIMEOUT in .env (milliseconds) to wait longer.');
      }
      await new Promise((resume) => setTimeout(resume, 10 + Math.random() * 40)); // apart, so the copies take turns
    }
  }
}

async function sqlite(cfg, root, opts = {}) {
  let DatabaseCtor;
  // node:sqlite prints an "experimental" warning once; Kreft users don't need to see it
  const emit = process.emitWarning;
  process.emitWarning = (w, ...a) => (String(w).includes('SQLite') ? undefined : emit.call(process, w, ...a));
  try {
    if (typeof Bun !== 'undefined') {
      try { ({ Database: DatabaseCtor } = require('bun:sqlite')); } catch (_) {}
    }
    if (!DatabaseCtor) ({ DatabaseSync: DatabaseCtor } = require('node:sqlite'));
  } catch (_) {
    throw new Error(`SQLite needs Node.js 22.5+ or Bun (you have ${process.version}).`);
  } finally {
    process.emitWarning = emit;
  }
  const file = cfg.file === ':memory:' ? ':memory:' : path.resolve(root || process.cwd(), cfg.file);
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const conn = new DatabaseCtor(file);
  const busyTimeout = Math.max(0, Number(opts.busyTimeout ?? process.env.DB_BUSY_TIMEOUT ?? 5000) || 5000);
  await applySqliteSettings(conn, file, busyTimeout);
  const statements = keepStatements(conn);
  const bind = (params = []) => params.map((v) => (typeof v === 'boolean' ? (v ? 1 : 0) : v === undefined ? null : v instanceof Date ? dateOut(v) : v));
  const db = {
    kind: 'sqlite', file,
    q: (n) => '"' + String(n).replace(/\0/g, '').replace(/"/g, '""') + '"',
    async query(sql, params) { return statements.forRows(sql).all(...bind(params)); },
    async run(sql, params) {
      const r = statements.forChange(sql).run(...bind(params));
      return { changes: Number(r.changes), insertId: r.lastInsertRowid == null ? null : Number(r.lastInsertRowid) };
    },
    async exec(sql) {
      statements.forget();
      conn.exec(sql);
    },
    // The engine itself decides what a query may read, however the SQL is written (quoted names, parentheses, aliases):
    // decide(table, column) returns 'deny' (the statement fails), 'null' (that column reads as NULL) or anything else (allowed).
    // Returns a function that removes the guard, or null when this Node.js has no authorizer. The guard is connection-wide,
    // so it must be removed before anything else can run on the connection (use it around one synchronous statement).
    guardReads(decide) {
      let constants;
      try { ({ constants } = require('node:sqlite')); } catch (_) { return null; }
      if (typeof conn.setAuthorizer !== 'function' || !constants) return null;
      statements.pause();
      conn.setAuthorizer((code, table, column) => {
        if (code !== constants.SQLITE_READ) return constants.SQLITE_OK;
        const verdict = decide(String(table || ''), String(column || ''));
        return verdict === 'deny' ? constants.SQLITE_DENY : verdict === 'null' ? constants.SQLITE_IGNORE : constants.SQLITE_OK;
      });
      return () => {
        conn.setAuthorizer(null);
        statements.resume();
      };
    },
    // one connection: nested transactions become savepoints
    async transaction(fn) {
      const depth = (db.__depth = (db.__depth || 0) + 1);
      const sp = 'kreft_sp_' + depth;
      conn.exec(depth === 1 ? 'BEGIN' : `SAVEPOINT ${sp}`);
      try {
        const r = await fn(db);
        conn.exec(depth === 1 ? 'COMMIT' : `RELEASE ${sp}`);
        return r;
      } catch (e) {
        statements.forget(); // the undone part may have changed a table, and its schema version is used again
        conn.exec(depth === 1 ? 'ROLLBACK' : `ROLLBACK TO ${sp}`);
        throw e;
      } finally { db.__depth = depth - 1; }
    },
    async tables() {
      const names = conn.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((r) => r.name);
      return names.map((name) => {
        const cols = conn.prepare(`PRAGMA table_info(${db.q(name)})`).all();
        const pks = cols.filter((c) => c.pk > 0);
        const key = pks.length === 1 ? pks[0].name : null;
        return {
          name, key,
          columns: cols.map((c) => {
            const auto = c.name === key && /^integer$/i.test(c.type); // INTEGER PRIMARY KEY gets its own id
            return { name: c.name, type: c.type || '', required: !!c.notnull && c.dflt_value == null && !auto, nullable: !c.notnull && !c.pk, auto, text: TEXT.test(c.type || '') || !c.type, bool: BOOL.test(c.type || '') };
          }),
        };
      });
    },
    async close() { conn.close(); },
  };
  return db;
}

/* ---------------------------------------------------------------- MySQL / MariaDB (mysql2) */
async function mysql(cfg, root, opts = {}) {
  const m = driver('mysql2/promise', root);
  const connectionLimit = Math.max(1, Number(opts.poolMax ?? process.env.DB_POOL_MAX ?? 15) || 15);
  const connectTimeout = Math.max(1000, Number(opts.connectTimeout ?? process.env.DB_CONNECT_TIMEOUT ?? 10000) || 10000);
  const pool = m.createPool({ uri: cfg.url, connectionLimit, connectTimeout, waitForConnections: true, queueLimit: 0, enableKeepAlive: true, dateStrings: true, supportBigNumbers: true, bigNumberStrings: false });
  const conv = (params = []) => params.map((v) => (v instanceof Date ? dateOut(v) : v !== null && typeof v === 'object' && !Buffer.isBuffer(v) ? JSON.stringify(v) : v === undefined ? null : v));
  const db = {
    kind: 'mysql',
    q: (n) => '`' + String(n).replace(/\0/g, '').replace(/`/g, '``') + '`',
    async query(sql, params) { const [rows] = await pool.query(sql, conv(params)); return rows; },
    async run(sql, params) { const [r] = await pool.query(sql, conv(params)); return { changes: r.affectedRows, insertId: r.insertId || null }; },
    // a transaction keeps one connection from the pool until it ends
    async transaction(fn) {
      const c = await pool.getConnection();
      const trx = {
        ...db, __trx: true,
        async query(sql, params) { const [rows] = await c.query(sql, conv(params)); return rows; },
        async run(sql, params) { const [r] = await c.query(sql, conv(params)); return { changes: r.affectedRows, insertId: r.insertId || null }; },
        async exec(sql) { for (const stmt of splitSql(sql)) await c.query(stmt); },
        async transaction(inner) { // nested: a savepoint
          const sp = 'kreft_sp_' + Math.random().toString(36).slice(2, 8);
          await c.query(`SAVEPOINT ${sp}`);
          try { const r = await inner(trx); await c.query(`RELEASE SAVEPOINT ${sp}`); return r; } catch (e) { await c.query(`ROLLBACK TO SAVEPOINT ${sp}`); throw e; }
        },
      };
      await c.beginTransaction();
      try { const r = await fn(trx); await c.commit(); return r; }
      catch (e) { await c.rollback(); throw e; }
      finally { c.release(); }
    },
    async exec(sql) {
      const c = await pool.getConnection();
      try { for (const stmt of splitSql(sql)) await c.query(stmt); } finally { c.release(); }
    },
    async tables() {
      const cols = await db.query(
        `SELECT table_name AS t, column_name AS c, data_type AS type, column_type AS ctype, is_nullable AS nullable,
                column_default AS dflt, extra, column_key AS ckey
           FROM information_schema.columns WHERE table_schema = DATABASE() ORDER BY table_name, ordinal_position`);
      return group(cols, (r) => {
        const auto = /auto_increment/i.test(r.extra || '');
        return { name: r.c, type: r.type, key: r.ckey === 'PRI', required: r.nullable === 'NO' && r.dflt == null && !auto && !/DEFAULT_GENERATED|GENERATED/i.test(r.extra || ''),
          nullable: r.nullable === 'YES', auto, text: TEXT.test(r.type), bool: /^tinyint\(1\)/i.test(r.ctype || '') };
      });
    },
    async close() { await pool.end(); },
  };
  return db;
}

/* ---------------------------------------------------------------- PostgreSQL (pg) */
async function postgres(cfg, root, opts = {}) {
  const pg = driver('pg', root);
  // the same values as SQLite and MySQL give: big ids as numbers (when they fit), times as written ('2026-10-28 21:05:00')
  const base = pg.types;
  const types = { getTypeParser: (oid, format) => {
    if (oid === 20) return (v) => { const n = Number(v); return Number.isSafeInteger(n) ? n : v; };   // BIGINT / BIGSERIAL
    if (oid === 1114 || oid === 1082 || oid === 1083) return (v) => v;                                // TIMESTAMP, DATE, TIME
    return base.getTypeParser(oid, format);
  } };
  const max = Math.max(1, Number(opts.poolMax ?? process.env.DB_POOL_MAX ?? 15) || 15);
  const idleTimeoutMillis = Math.max(1000, Number(opts.idleTimeout ?? process.env.DB_IDLE_TIMEOUT ?? 30000) || 30000);
  const connectionTimeoutMillis = Math.max(1000, Number(opts.connectTimeout ?? process.env.DB_CONNECT_TIMEOUT ?? 10000) || 10000);
  const pool = new pg.Pool({ connectionString: cfg.url, max, idleTimeoutMillis, connectionTimeoutMillis, types });
  // write ? placeholders everywhere; turn them into $1, $2 … here (not inside quotes)
  const numbered = (sql) => { let i = 0; return sql.replace(/'(?:[^']|'')*'|"(?:[^"]|"")*"|\?/g, (m) => (m === '?' ? '$' + ++i : m)); };
  const conv = (params = []) => params.map((v) => (v instanceof Date ? dateOut(v) : v !== null && typeof v === 'object' && !Buffer.isBuffer(v) ? JSON.stringify(v) : v === undefined ? null : v));
  const db = {
    kind: 'postgres',
    q: (n) => '"' + String(n).replace(/\0/g, '').replace(/"/g, '""') + '"',
    async query(sql, params) { return (await pool.query(numbered(sql), conv(params))).rows; },
    async run(sql, params) { const r = await pool.query(numbered(sql), conv(params)); return { changes: r.rowCount, insertId: null, rows: r.rows }; },
    async exec(sql) { await pool.query(sql); },
    async transaction(fn) {
      const c = await pool.connect();
      const trx = {
        ...db, __trx: true,
        async query(sql, params) { return (await c.query(numbered(sql), conv(params))).rows; },
        async run(sql, params) { const r = await c.query(numbered(sql), conv(params)); return { changes: r.rowCount, insertId: null, rows: r.rows }; },
        async exec(sql) { await c.query(sql); },
        async transaction(inner) {
          const sp = 'kreft_sp_' + Math.random().toString(36).slice(2, 8);
          await c.query(`SAVEPOINT ${sp}`);
          try { const r = await inner(trx); await c.query(`RELEASE SAVEPOINT ${sp}`); return r; } catch (e) { await c.query(`ROLLBACK TO SAVEPOINT ${sp}`); throw e; }
        },
      };
      await c.query('BEGIN');
      try { const r = await fn(trx); await c.query('COMMIT'); return r; }
      catch (e) { await c.query('ROLLBACK'); throw e; }
      finally { c.release(); }
    },
    async tables() {
      const cols = await db.query(
        `SELECT c.table_name AS t, c.column_name AS c, c.data_type AS type, c.is_nullable AS nullable, c.column_default AS dflt,
                c.is_identity AS ident, c.is_generated AS gen,
                EXISTS (SELECT 1 FROM information_schema.table_constraints tc
                          JOIN information_schema.key_column_usage k ON k.constraint_name = tc.constraint_name AND k.table_schema = tc.table_schema
                         WHERE tc.constraint_type = 'PRIMARY KEY' AND tc.table_schema = c.table_schema AND tc.table_name = c.table_name AND k.column_name = c.column_name) AS pk
           FROM information_schema.columns c
           JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema AND t.table_type = 'BASE TABLE'
          WHERE c.table_schema = current_schema() ORDER BY c.table_name, c.ordinal_position`);
      return group(cols, (r) => {
        const auto = r.ident === 'YES' || /^nextval\(/i.test(r.dflt || '');
        return { name: r.c, type: r.type, key: r.pk, required: r.nullable === 'NO' && r.dflt == null && !auto && r.gen !== 'ALWAYS', nullable: r.nullable === 'YES', auto, text: TEXT.test(r.type), bool: BOOL.test(r.type) };
      });
    },
    async close() { await pool.end(); },
  };
  return db;
}

function group(rows, column) {
  const map = new Map();
  rows.forEach((r) => {
    const t = r.t || r.TABLE_NAME;
    if (!map.has(t)) map.set(t, []);
    map.get(t).push(column(r));
  });
  return [...map].map(([name, cols]) => {
    const keys = cols.filter((c) => c.key);
    return { name, key: keys.length === 1 ? keys[0].name : null, columns: cols.map(({ key, ...c }) => c) };
  });
}

// split a .sql file into statements (for MySQL, which runs one at a time); respects quotes and comments
function splitSql(sql) {
  const out = [];
  let cur = '', i = 0;
  while (i < sql.length) {
    const c = sql[i], n = sql[i + 1];
    if (c === '-' && n === '-') { const e = sql.indexOf('\n', i); i = e < 0 ? sql.length : e; continue; }
    if (c === '/' && n === '*') { const e = sql.indexOf('*/', i + 2); i = e < 0 ? sql.length : e + 2; continue; }
    if (c === "'" || c === '"' || c === '`') {
      let j = i + 1;
      while (j < sql.length && sql[j] !== c) j += sql[j] === '\\' ? 2 : 1;
      cur += sql.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (c === ';') { if (cur.trim()) out.push(cur.trim()); cur = ''; i++; continue; }
    cur += c;
    i++;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/* ---------------------------------------------------------------- migrations
 * database/migrations/001_create_posts.sql, 002_add_likes.sql …  run once each, in name order,
 * remembered in the table kreft_migrations .
 * database/seed.sql fills in starting data.
 */
async function migrate(db, dir, log = () => {}) {
  if (!fs.existsSync(dir)) return [];
  const idType = db.kind === 'postgres' ? 'TEXT' : 'VARCHAR(255)';
  await db.exec(`CREATE TABLE IF NOT EXISTS kreft_migrations (name ${idType} PRIMARY KEY, ran_at ${idType} NOT NULL)`);
  const done = new Set((await db.query('SELECT name FROM kreft_migrations')).map((r) => r.name));
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const ran = [];
  for (const f of files) {
    if (done.has(f)) continue;
    const sql = fs.readFileSync(path.join(dir, f), 'utf8');
    try { await db.exec(sql); }
    catch (e) { throw new Error(`Migration ${f} failed: ${e.message}`); }
    await db.run('INSERT INTO kreft_migrations (name, ran_at) VALUES (?, ?)', [f, new Date().toISOString()]);
    log(f);
    ran.push(f);
  }
  return ran;
}

module.exports = { connect, parseUrl, urlFromEnv, migrate, splitSql, isRetryableDbError };
