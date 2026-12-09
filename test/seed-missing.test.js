'use strict';
// kreft db:seed with a seeder that is not there: no database file is made, and the error says
// which folder was searched and which --backend has the seeder.   Run: node --test test/seed-missing.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const KREFT = path.join(__dirname, '..', 'bin', 'kreftjs.js');

function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-seed-missing-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function kreft(cwd, ...args) {
  const env = { ...process.env, DATABASE_URL: '', DB_CONNECTION: '', DB_DATABASE: '', NO_COLOR: '1' };
  return spawnSync(process.execPath, [KREFT, 'db:seed', ...args], { cwd, encoding: 'utf8', env });
}
function seeder(dir, name) {
  fs.mkdirSync(path.join(dir, 'database', 'seeders'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'database', 'seeders', name + '.js'),
    `const { Seeder } = require('kreftjs/server');\nmodule.exports = class ${name} extends Seeder { async run() {} };\n`);
}

test('a missing seeder makes no database file, and the error names the folder searched', (t) => {
  const dir = folder(t);
  const r = kreft(dir, '--class', 'ContentSeeder', '--db', 'sqlite:backend/database/site.db');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /No ContentSeeder\.js in database\/seeders\//);
  assert.match(r.stderr, /kreft make:seeder ContentSeeder/);
  assert.equal(fs.existsSync(path.join(dir, 'backend')), false, 'no backend/database/site.db was made');
});

test('a missing seeder is reported before the database is asked for', (t) => {
  const dir = folder(t);
  const r = kreft(dir, '--class', 'ContentSeeder');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /No ContentSeeder\.js/);
  assert.doesNotMatch(r.stderr, /Which database\?/);
});

test('a seeder in a subfolder is named with the --backend that finds it', (t) => {
  const dir = folder(t);
  seeder(path.join(dir, 'demo'), 'ContentSeeder');
  const r = kreft(dir, '--class', 'ContentSeeder', '--db', 'sqlite:site.db');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /demo\/database\/seeders\/ContentSeeder\.js has it: add --backend demo/);
  assert.equal(fs.existsSync(path.join(dir, 'site.db')), false);
});

test('--db with an empty value says so, instead of asking which database', (t) => {
  const dir = folder(t);
  seeder(dir, 'DatabaseSeeder');
  const r = kreft(dir, '--db', '');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /--db has no value/);
  assert.match(r.stderr, /DATABASE_URL is not set in this terminal/);
});

test('a seeder that is there still runs', (t) => {
  const dir = folder(t);
  seeder(dir, 'DatabaseSeeder');
  fs.mkdirSync(path.join(dir, 'node_modules'), { recursive: true });
  fs.symlinkSync(path.join(__dirname, '..'), path.join(dir, 'node_modules', 'kreftjs'), 'junction');
  const r = kreft(dir, '--db', 'sqlite:app.db');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Seeded\./);
  assert.ok(fs.existsSync(path.join(dir, 'app.db')));
});
