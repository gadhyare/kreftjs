/*
 * Server actions: functions of your backend that pages call directly, with no route or fetch to write.
 *
 *   // backend/app/Actions/Posts.js   (kreft make:action Posts)
 *   const { action } = require('kreftjs/server')
 *   const Post = require('../Models/Post')
 *
 *   exports.create = action({ rules: { title: 'required|max:120', body: 'required' } }, async (input, { user }) => {
 *     return Post.create({ ...input, user_id: user.id })
 *   })
 *   exports.latest = action({ public: true }, async () => Post.latest().limit(5).get())   // no sign-in needed
 *   exports.remove = action({ authorize: (user, input) => user.is_admin }, async ({ id }) => { await Post.destroy(id) })
 *
 *   // in a page
 *   const post = await Kreftjs.actions.posts.create({ title, body })     // or Kreftjs.action('posts/create')(…)
 *   await form.$submit(Kreftjs.actions.posts.create)                     // a 422 fills the form's errors
 *
 * Each action is a POST route, /api/_actions/<file>/<name> (kreft route:list shows them), so it goes through the same
 * middleware as every route: the global ones of app/Http/Kernel.js (throttle), then the action's own.
 *
 * Safe by default:
 *   - only functions wrapped in action() can be called; any other export of the file stays on the server;
 *   - an action needs a signed-in user ('auth' middleware: session cookie + XSRF header, or an API token) unless it
 *     says public: true;
 *   - rules: the input is checked first (422 with errors) and the action only gets the checked fields;
 *   - without rules it gets the request body, with keys like __proto__ removed.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ACTION = Symbol.for('kreft.action');

// action(fn) or action({ rules, messages, middleware, public, authorize }, fn)
function action(options, fn) {
  if (typeof options === 'function') { fn = options; options = {}; }
  if (typeof fn !== 'function') throw new TypeError('action(options, fn): give the function that does the work.');
  const run = (input, ctx) => fn(input, ctx);
  Object.defineProperty(run, ACTION, { value: { ...(options || {}) } });
  Object.defineProperty(run, 'name', { value: fn.name || 'action' });
  return run;
}
const isAction = (f) => typeof f === 'function' && Boolean(f[ACTION]);

const kebab = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([A-Z])([A-Z][a-z])/g, '$1-$2').toLowerCase();

// app/Actions/Posts.js → 'posts', app/Actions/Admin/UserRoles.js → 'admin/user-roles'
function actionFiles(baseDir) {
  const dir = path.join(baseDir, 'app', 'Actions');
  const out = [];
  if (!fs.existsSync(dir)) return out;
  const { EXTS } = require('./typescript.js');
  const walk = (d, parts) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (e.name.startsWith('.') || e.name.startsWith('_') || e.isSymbolicLink()) continue;
      const full = path.join(d, e.name);
      if (e.isDirectory()) { walk(full, [...parts, kebab(e.name)]); continue; }
      const ext = path.extname(e.name);
      if (!EXTS.includes(ext) || e.name.endsWith('.d.ts')) continue;
      out.push({ file: full, name: [...parts, kebab(path.basename(e.name, ext))].join('/') });
    }
  };
  walk(dir, []);
  return out;
}

// adds a POST route for every action of app/Actions/ (called by createBackend while it loads the routes)
async function registerActions(Route, baseDir, { load, log = console } = {}) {
  const http = require('./http.js');
  const { cleanObject } = require('../safe-json.js');
  const added = [];
  for (const { file, name } of actionFiles(baseDir)) {
    let mod;
    try { mod = await load(file); } catch (e) { log.error(`  Error in ${path.relative(process.cwd(), file)}: ${e && e.message}`); continue; }
    if (!mod || (typeof mod !== 'object' && typeof mod !== 'function')) continue;
    for (const [key, fn] of Object.entries(mod)) {
      if (!isAction(fn) || !/^[A-Za-z_$][\w$]*$/.test(key)) continue;
      const opts = fn[ACTION];
      const uri = `/_actions/${name}/${key}`;
      const handler = async (req) => {
        const raw = cleanObject(req.all());
        if (typeof opts.authorize === 'function' && !(await opts.authorize(req.user || null, raw, req))) http.abort(403, 'This action is not allowed.');
        const input = opts.rules ? await req.validate(opts.rules, opts.messages, opts.names) : raw;
        const result = await fn(input, { user: req.user || null, req });
        return result === undefined ? http.noContent() : result;
      };
      const middleware = [].concat(opts.public ? [] : ['auth'], opts.middleware || []);
      const route = Route.post(uri, handler).name(`actions.${name.replace(/\//g, '.')}.${key}`);
      if (middleware.length) route.middleware(middleware);
      added.push({ name: `${name}/${key}`, uri: '/api' + uri, public: Boolean(opts.public) });
    }
  }
  return added;
}

module.exports = { action, isAction, actionFiles, registerActions, ACTION };
