'use strict';
// Enterprise ORM capabilities beyond Laravel Eloquent:
// polymorphic relations (morphOne/morphMany/morphTo + morphMap), optimistic locking (OptimisticLockError 409),
// UUID & monotonic ULID primary keys, encrypted & custom value casts, built-in field-level audit trail,
// global scopes, default eager loads + loadMissing, strict lazy-loading guard (N+1 prevention),
// withWhereHas / whereRelation, hasOneThrough, sole / firstWhere, getChanges / wasChanged, and Model.prune().
const test = require('node:test');
const assert = require('node:assert/strict');
const { connect } = require('../bin/db.js');
const { DB, setConnection } = require('../bin/backend/query.js');
const {
  Model,
  ModelNotFoundError,
  OptimisticLockError,
  MultipleRecordsFoundError,
  LazyLoadingViolationError,
  generateUlid,
  forgetTables,
} = require('../bin/backend/model.js');

test('ORM: polymorphic morphMany/morphOne/morphTo with morphMap, eager loading, and withCount', async (t) => {
  const db = await connect('sqlite::memory:');
  t.after(async () => { Model.clearMorphMap(); await db.close(); });
  await db.exec(`
    CREATE TABLE posts (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL);
    CREATE TABLE videos (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL);
    CREATE TABLE comments (id INTEGER PRIMARY KEY AUTOINCREMENT, commentable_type TEXT NOT NULL, commentable_id INTEGER NOT NULL, body TEXT NOT NULL, approved INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE images (id INTEGER PRIMARY KEY AUTOINCREMENT, imageable_type TEXT NOT NULL, imageable_id INTEGER NOT NULL, url TEXT NOT NULL);
  `);
  setConnection(db);
  forgetTables();

  class Comment extends Model {
    static table = 'comments';
    static timestamps = false;
    static fillable = ['commentable_type', 'commentable_id', 'body', 'approved'];
    static casts = { approved: 'boolean' };
    commentable() { return this.morphTo('commentable'); }
  }
  class Image extends Model {
    static table = 'images';
    static timestamps = false;
    static fillable = ['imageable_type', 'imageable_id', 'url'];
  }
  class Post extends Model {
    static table = 'posts';
    static timestamps = false;
    static fillable = ['title'];
    comments() { return this.morphMany(Comment, 'commentable'); }
    cover() { return this.morphOne(Image, 'imageable'); }
  }
  class Video extends Model {
    static table = 'videos';
    static timestamps = false;
    static fillable = ['title'];
    comments() { return this.morphMany(Comment, 'commentable'); }
  }

  Model.morphMap({ post: Post, video: Video }, false);

  const post = await Post.create({ title: 'Kreft ORM' });
  const video = await Video.create({ title: 'Kreft Demo' });
  await post.comments().create({ body: 'Awesome!', approved: true });
  await post.comments().create({ body: 'Pending', approved: false });
  await video.comments().create({ body: 'Great video', approved: true });
  await post.cover().create({ url: '/img/cover.png' });

  const posts = await Post.with('comments', 'cover').withCount('comments').get();
  assert.equal(posts[0].comments.length, 2);
  assert.equal(posts[0].cover.url, '/img/cover.png');
  assert.equal(Number(posts[0].comments_count), 2);

  // Batch morphTo eager load across both Post and Video in 2 queries total (1 per type)
  const comments = await Comment.with('commentable').orderBy('id', 'asc').get();
  assert.equal(comments[0].commentable.title, 'Kreft ORM');
  assert.equal(comments[2].commentable.title, 'Kreft Demo');

  // withWhereHas & whereRelation
  const withApproved = await Post.withWhereHas('comments', (q) => q.where('approved', 1)).get();
  assert.equal(withApproved.length, 1);
  assert.equal(withApproved[0].comments.length, 1);
  assert.equal(withApproved[0].comments[0].body, 'Awesome!');

  const byRel = await Post.whereRelation('comments', 'body', 'Pending').get();
  assert.equal(byRel.length, 1);
});

test('ORM: optimistic locking prevents lost updates with OptimisticLockError (409)', async (t) => {
  const db = await connect('sqlite::memory:');
  t.after(async () => { await db.close(); });
  await db.exec(`
    CREATE TABLE accounts (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, balance INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 1);
  `);
  setConnection(db);
  forgetTables();

  class Account extends Model {
    static table = 'accounts';
    static timestamps = false;
    static optimisticLock = true;
    static fillable = ['name', 'balance'];
  }

  const created = await Account.create({ name: 'Main', balance: 100 });
  assert.equal(created.version, 1);

  const copyA = await Account.find(created.id);
  const copyB = await Account.find(created.id);

  await copyA.update({ balance: 150 });
  assert.equal(copyA.version, 2);
  assert.equal(copyA.wasChanged('balance'), true);
  assert.deepEqual(copyA.getChanges(), { balance: 150 });

  await assert.rejects(
    () => copyB.update({ balance: 200 }),
    (err) => err instanceof OptimisticLockError && err.status === 409 && err.expectedVersion === 1
  );
});

test('ORM: UUID & monotonic ULID primary keys, encrypted & custom casts, and built-in audit trail', async (t) => {
  const prevKey = process.env.APP_KEY;
  process.env.APP_KEY = 'base64:' + Buffer.alloc(32, 7).toString('base64');
  const db = await connect('sqlite::memory:');
  t.after(async () => {
    Model.clearAuditListeners();
    if (prevKey === undefined) delete process.env.APP_KEY;
    else process.env.APP_KEY = prevKey;
    await db.close();
  });

  await db.exec(`
    CREATE TABLE secrets (id TEXT PRIMARY KEY, email TEXT NOT NULL, token TEXT, payload TEXT, price_cents INTEGER, password TEXT);
    CREATE TABLE audit_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, model TEXT, record_id TEXT, event TEXT, old_values TEXT, new_values TEXT, created_at TEXT);
  `);
  setConnection(db);
  forgetTables();

  const centsCaster = {
    get: (v) => Number(v) / 100,
    set: (v) => Math.round(Number(v) * 100),
  };

  class Secret extends Model {
    static table = 'secrets';
    static timestamps = false;
    static usesUlids = true;
    static auditable = true;
    static hidden = ['password'];
    static fillable = ['email', 'token', 'payload', 'price_cents', 'password'];
    static casts = {
      email: 'lowercase',
      token: 'encrypted',
      payload: 'encrypted:json',
      price_cents: centsCaster,
    };
  }

  // Monotonic ULID ordering even within same millisecond
  const u1 = generateUlid(1700000000000);
  const u2 = generateUlid(1700000000000);
  assert.equal(u1.length, 26);
  assert.ok(u2 > u1, 'ULIDs generated in the same millisecond remain strictly sorted');

  const events = [];
  Model.onAudit((entry) => events.push(entry));

  const rec = await Secret.create({
    email: 'ALICE@EXAMPLE.COM',
    token: 'sk-live-secret-123',
    payload: { scopes: ['admin'] },
    price_cents: 19.99,
    password: 'super-secret-password',
  });

  assert.equal(rec.id.length, 26);
  assert.equal(rec.email, 'alice@example.com');
  assert.equal(rec.token, 'sk-live-secret-123');
  assert.deepEqual(rec.payload, { scopes: ['admin'] });
  assert.equal(rec.price_cents, 19.99);

  // Verify raw DB values are actually encrypted and stored in cents
  const rawRow = await DB.table('secrets').where('id', rec.id).first();
  assert.notEqual(rawRow.token, 'sk-live-secret-123');
  assert.equal(rawRow.price_cents, 1999);

  await rec.update({ price_cents: 29.5 });
  await rec.delete();

  // Audit trail captured created, updated, deleted — and scrubbed password!
  assert.deepEqual(events.map((e) => e.event), ['created', 'updated', 'deleted']);
  assert.equal(events[0].new_values.password, undefined);
  assert.equal(events[1].old_values.price_cents, 19.99);
  assert.equal(events[1].new_values.price_cents, 29.5);

  const persistedLogs = await DB.table('audit_logs').orderBy('id', 'asc').get();
  assert.equal(persistedLogs.length, 3);
});

test('ORM: global scopes, default eager loads + loadMissing, preventLazyLoading (N+1 guard), sole, firstWhere, hasOneThrough, and prune', async (t) => {
  const db = await connect('sqlite::memory:');
  t.after(async () => { Model.preventLazyLoading(false); await db.close(); });
  await db.exec(`
    CREATE TABLE orgs (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL);
    CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, org_id INTEGER NOT NULL, name TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE profiles (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, bio TEXT NOT NULL);
  `);
  setConnection(db);
  forgetTables();

  class Profile extends Model {
    static table = 'profiles';
    static timestamps = false;
    static fillable = ['user_id', 'bio'];
  }
  class User extends Model {
    static table = 'users';
    static timestamps = false;
    static fillable = ['org_id', 'name', 'active'];
    static casts = { active: 'boolean' };
    static defaultWith = ['profile'];
    static globalScopes = { active: (q) => q.where('active', 1) };
    static prunable(q) { q.withoutGlobalScopes().where('active', 0); }
    profile() { return this.hasOne(Profile, 'user_id'); }
  }
  class Org extends Model {
    static table = 'orgs';
    static timestamps = false;
    static fillable = ['name'];
    leadProfile() { return this.hasOneThrough(Profile, User, 'org_id', 'user_id'); }
  }

  const org = await Org.create({ name: 'Acme' });
  const u1 = await User.create({ org_id: org.id, name: 'ActiveUser', active: true });
  await Profile.create({ user_id: u1.id, bio: 'Lead Engineer' });
  await User.create({ org_id: org.id, name: 'InactiveUser', active: false });

  // Global scope filters inactive users by default
  assert.equal(await User.count(), 1);
  assert.equal(await User.withoutGlobalScope('active').count(), 2);

  // Default static with = ['profile'] eager-loads automatically; without('profile') skips it
  const soleActive = await User.sole();
  assert.equal(soleActive.name, 'ActiveUser');
  assert.equal(soleActive.profile.bio, 'Lead Engineer');

  await assert.rejects(() => User.withoutGlobalScopes().sole(), MultipleRecordsFoundError);
  await assert.rejects(() => User.where('name', 'Nobody').sole(), ModelNotFoundError);

  const byFirstWhere = await User.without('profile').firstWhere('name', 'ActiveUser');
  assert.equal(typeof byFirstWhere.profile, 'function'); // not loaded yet

  // Strict N+1 lazy loading guard blocks lazy .get() / .first(), while loadMissing() succeeds
  Model.preventLazyLoading(true);
  await assert.rejects(() => byFirstWhere.profile().first(), LazyLoadingViolationError);
  await byFirstWhere.loadMissing('profile');
  assert.equal(byFirstWhere.profile.bio, 'Lead Engineer');
  Model.preventLazyLoading(false);

  // hasOneThrough
  const loadedOrg = await Org.with('leadProfile').find(org.id);
  assert.equal(loadedOrg.leadProfile.bio, 'Lead Engineer');

  // Model.prune() deletes inactive users
  const pruned = await User.prune();
  assert.equal(pruned, 1);
  assert.equal(await User.withoutGlobalScopes().count(), 1);
});
