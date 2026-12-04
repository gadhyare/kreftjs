'use strict';
// End-to-end full-stack type generation (`kreft types`) and frontend↔backend contract checks (`kreft check`).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const KREFT = path.join(ROOT, 'bin', 'kreftjs.js');
const fullstack = require(path.join(ROOT, 'bin', 'fullstack.js'));

function makeFullStackApp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-fullstack-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const w = (rel, text) => {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, text);
  };
  w('package.json', JSON.stringify({ name: 'shop-app', version: '1.0.0' }, null, 2));
  w('frontend/index.html', '<!doctype html><div id="app"></div><script src="kreftjs.js"></script>');
  w('backend/routes/api.js', `const { Route } = require('kreftjs/server');
Route.apiResource('posts', 'PostController');
Route.get('/stats', 'StatsController@index');
`);
  w('backend/database/migrations/2026_01_01_000001_create_posts_table.js', `exports.up = (schema) => {
  schema.create('posts', (t) => {
    t.id();
    t.string('title');
    t.boolean('published');
    t.integer('views');
    t.timestamps();
  });
};
exports.down = (schema) => schema.dropIfExists('posts');
`);
  w('backend/app/Models/Post.js', `const { Model } = require('kreftjs/server');
class Post extends Model {
  static fillable = ['title', 'published', 'views'];
}
module.exports = Post;
`);
  w('backend/app/Actions/Posts.js', `const { action } = require('kreftjs/server');
exports.create = action({
  rules: {
    title: 'required|max:120',
    status: 'in:draft,published',
    views: 'integer|min:0',
    featured: 'boolean',
    tags: 'array',
    note: 'nullable|string',
  },
}, async (input) => ({ ok: true, input }));

exports.latest = action({ public: true }, async () => []);
`);
  w('backend/app/Actions/Admin/UserRoles.js', `const { action } = require('kreftjs/server');
exports.list = action(async () => ['admin']);
`);
  return { dir, w };
}

test('kreft types generates frontend/kreft-api.d.ts from backend actions, rules, routes, models, and migrations', (t) => {
  const { dir } = makeFullStackApp(t);
  const r = spawnSync(process.execPath, [KREFT, 'types'], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);

  const dtsFile = path.join(dir, 'frontend', 'kreft-api.d.ts');
  assert.ok(fs.existsSync(dtsFile), 'frontend/kreft-api.d.ts created');
  const dts = fs.readFileSync(dtsFile, 'utf8');

  // Models inferred from migrations
  assert.match(dts, /Post: \{ id: number; title: string; published: boolean; views: number; created_at: string; updated_at: string \};/);
  assert.match(dts, /export type PostModel = KreftModels\["Post"\];/);

  // Actions inferred with exact rule types (required, union, number, boolean, array, nullable)
  assert.match(dts, /create\(input: \{ title: string; status\?: "draft" \| "published"; views\?: number; featured\?: boolean; tags\?: unknown\[\]; note\?: string \| null \}/);
  assert.match(dts, /latest\(input\?: Record<string, unknown>/);
  assert.match(dts, /"user-roles": \{\s*\/\*\*.*\*\/\s*list\(/s);

  // API routes expanded from apiResource + Route.get
  assert.match(dts, /GET: "\/api\/posts" \| "\/api\/posts\/:id" \| "\/api\/stats";/);
  assert.match(dts, /POST: "\/api\/posts";/);
  assert.match(dts, /DELETE: "\/api\/posts\/:id";/);

  // --check passes when up to date and fails when stale
  const okCheck = spawnSync(process.execPath, [KREFT, 'types', '--check'], { cwd: dir, encoding: 'utf8' });
  assert.equal(okCheck.status, 0, okCheck.stdout + okCheck.stderr);

  fs.writeFileSync(dtsFile, '// stale\n');
  const staleCheck = spawnSync(process.execPath, [KREFT, 'types', '--check'], { cwd: dir, encoding: 'utf8' });
  assert.equal(staleCheck.status, 1, 'stale kreft-api.d.ts fails --check');

  // --json returns structured contract for AI agents
  const jsonRun = spawnSync(process.execPath, [KREFT, 'types', '--json'], { cwd: dir, encoding: 'utf8' });
  assert.equal(jsonRun.status, 0, jsonRun.stderr);
  const payload = JSON.parse(jsonRun.stdout);
  assert.ok(payload.actions.some((a) => a.key === 'posts/create'));
  assert.ok(payload.routes.includes('GET /api/stats'));
  assert.ok(payload.models.some((m) => m.name === 'Post'));
});

test('kreft check catches unknown actions, missing/extra action fields, and mismatched static API routes', (t) => {
  const { dir, w } = makeFullStackApp(t);
  w('frontend/pages/Home.kreft', [
    'action async submit() {',
    '  await Kreftjs.actions.posts.create({ title: "Valid", views: 1 })',          // OK
    '  await Kreftjs.actions.posts.create({ views: 2 })',                          // missing required "title"
    '  await Kreftjs.actions.posts.create({ title: "Hi", isAdmin: true })',        // unknown field "isAdmin"
    '  await Kreftjs.actions.posts.remove({ id: 1 })',                             // unknown action
    '  await Kreftjs.action("posts/missing")()',                                   // unknown action string
    '  await Kreftjs.actions.admin["user-roles"].list()',                          // OK nested kebab
    '  await Kreftjs.api.get("/api/posts/42")',                                    // OK matches /api/posts/:id
    '  await Kreftjs.api.post("/api/stats", {})',                                  // wrong verb (only GET)
    '  await Kreftjs.api.get("/api/does-not-exist")',                              // unknown route
    '}',
    '<view><button @click={submit}>Save</button></view>',
  ].join('\n'));

  const r = spawnSync(process.execPath, [KREFT, 'check', '--json'], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  const problems = JSON.parse(r.stdout).problems.filter((p) => p.kind === 'fullstack');
  const msgs = problems.map((p) => `${p.line}: ${p.message}`);

  assert.equal(problems.length, 6, msgs.join('\n'));
  assert.match(msgs[0], /^3: Server action "posts\/create" is missing required field: title/);
  assert.match(msgs[1], /^4: Server action "posts\/create" does not accept field "isAdmin"/);
  assert.match(msgs[2], /^5: Kreftjs\.actions\.posts\.remove does not match any server action/);
  assert.match(msgs[3], /^6: Kreftjs\.action\('posts\/missing'\) does not match any server action/);
  assert.match(msgs[4], /^9: POST \/api\/stats is not defined on the backend \(available: GET\)/);
  assert.match(msgs[5], /^10: No backend route matches GET \/api\/does-not-exist/);
});

test('fullstackProblems ignores dynamic spreads and valid calls with zero false positives', (t) => {
  const { dir, w } = makeFullStackApp(t);
  w('frontend/pages/Clean.kreft', [
    'action async ok(form) {',
    '  await Kreftjs.actions.posts.create({ ...form })',
    '  await Kreftjs.actions.posts.latest()',
    '  await Kreftjs.api.get("/api/posts?page=2")',
    '  await Kreftjs.api.get("/api/health")',
    '}',
    '<view><p>Clean</p></view>',
  ].join('\n'));
  const problems = fullstack.fullstackProblems(dir, path.join(dir, 'frontend'));
  assert.deepEqual(problems, []);
});
