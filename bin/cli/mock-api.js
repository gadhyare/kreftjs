// JSON-backed REST API server for `kreft dev --api <file.json>`.
// Changes are written back to the file unless `--no-save` is passed.
'use strict';

const fs = require('fs');

function createMockApi(file, delay, save) {
  let db;
  try { db = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { console.error(`  Could not read the API file ${file}: ${e.message}`); process.exit(1); }
  const required = db.$required || {};
  const rules = db.$rules || {};
  const { validate: check } = require('../../kreftjs.js');
  let saveTimer = null;
  const persist = () => {
    if (!save) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { fs.writeFileSync(file, JSON.stringify(db, null, 2) + '\n'); }
      catch (e) { console.error(`  Could not save ${file}: ${e.message}`); }
    }, 50);
  };
  const send = (res, status, data) => {
    const body = data === undefined ? '' : JSON.stringify(data);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY' });
    setTimeout(() => res.end(body), delay);
  };
  const MAX_MOCK_BODY = 1024 * 1024;
  const readBody = (req) => new Promise((resolve) => {
    let raw = '', size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_MOCK_BODY) { req.destroy(); resolve(null); }
      else raw += c;
    });
    req.on('end', () => { try { resolve(raw ? require('../safe-json.js').parseJson(raw) : {}); } catch (_) { resolve(null); } });
  });
  const validate = (name, item, partial) => {
    const errors = {};
    for (const f of required[name] || []) {
      const v = item[f];
      if ((!partial || f in item) && (v === undefined || v === null || String(v).trim() === '')) errors[f] = [`The ${f} field is required.`];
    }
    if (rules[name]) {
      const found = check(item, rules[name], { only: partial ? Object.keys(item) : null });
      for (const k of Object.keys(found)) if (!errors[k]) errors[k] = found[k];
    }
    return Object.keys(errors).length ? { message: Object.values(errors)[0][0], errors } : null;
  };

  const handler = async (req, res, urlPath) => {
    const url = new URL(req.url, 'http://x');
    const [, , name, id, extra] = urlPath.split('/');
    if (!name) return send(res, 200, Object.keys(db).filter((k) => !k.startsWith('$')));
    if (extra !== undefined || !Array.isArray(db[name])) return send(res, 404, { message: `Nothing at /api/${name}${id ? '/' + id : ''}` });
    const list = db[name];
    const find = () => list.findIndex((x) => String(x.id) === id);
    const method = req.method.toUpperCase();

    if (method === 'GET' && !id) {
      let items = list;
      for (const [k, v] of url.searchParams) {
        if (k === 'q') items = items.filter((x) => JSON.stringify(x).toLowerCase().includes(v.toLowerCase()));
        else items = items.filter((x) => String(x[k]) === v);
      }
      return send(res, 200, items);
    }
    if (method === 'POST' && !id) {
      const body = await readBody(req);
      if (!body || typeof body !== 'object' || Array.isArray(body)) return send(res, 400, { message: 'Send a JSON object.' });
      const bad = validate(name, body, false);
      if (bad) return send(res, 422, bad);
      const item = { id: list.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1, ...body };
      list.push(item);
      persist();
      return send(res, 201, item);
    }
    if (!id) return send(res, 405, { message: `${method} needs an id: /api/${name}/1` });
    const at = find();
    if (at < 0) return send(res, 404, { message: `No item ${id} in ${name}.` });
    if (method === 'GET') return send(res, 200, list[at]);
    if (method === 'DELETE') { list.splice(at, 1); persist(); return send(res, 204); }
    if (method === 'PUT' || method === 'PATCH') {
      const body = await readBody(req);
      if (!body || typeof body !== 'object' || Array.isArray(body)) return send(res, 400, { message: 'Send a JSON object.' });
      const bad = validate(name, body, method === 'PATCH');
      if (bad) return send(res, 422, bad);
      list[at] = method === 'PUT' ? { ...body, id: list[at].id } : { ...list[at], ...body, id: list[at].id };
      persist();
      return send(res, 200, list[at]);
    }
    return send(res, 405, { message: `${method} is not supported.` });
  };
  handler.collections = () => Object.keys(db).filter((k) => !k.startsWith('$') && Array.isArray(db[k]));
  return handler;
}

module.exports = { createMockApi };
