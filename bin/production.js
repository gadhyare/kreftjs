/*
 * Production checks for kreft serve and kreft deploy:check.
 *
 *   inspect({ project, backendDir, hasBackend, dbUrl, dbRoot }) → { errors, warnings, needs }
 *       every missing or wrong setting at once: APP_KEY, APP_URL, DATABASE_URL and its driver (mysql2 / pg),
 *       Node.js 22.5+, a writable backend/storage. kreft serve stops with all of them in one message
 *       (KREFT_ENV_CHECK=off skips it), instead of crash-looping on the first one.
 *   migrateOnStart()                 KREFT_MIGRATE_ON_START=true: run new migrations when kreft serve starts
 *   healthCheck({ db, version })     GET /up (HEALTH_PATH=/healthz, or off) → 200 { status, version, database }
 *   deployCheck(args)                kreft deploy:check [folder]: what the server will need, without starting it
 *
 * Messages name settings, never their values: they end up in host logs.
 */
const fs = require('fs');
const path = require('path');
const { cleanValue, normalizeEnv } = require('./env.js');
const { urlFromEnv } = require('./db.js');

const MIN_NODE = [22, 5];
const isOn = (v) => /^(1|true|yes|on)$/i.test(cleanValue(String(v || '')));
const isOff = (v) => /^(0|false|no|off)$/i.test(cleanValue(String(v || '')));

function nodeOk(version = process.versions.node) {
  const [a, b] = version.split('.').map(Number);
  return a > MIN_NODE[0] || (a === MIN_NODE[0] && b >= MIN_NODE[1]);
}

// the database kind and the npm package it needs, or an error for an address Kreft can't use
function dbKind(url) {
  if (!url) return null;
  try {
    const cfg = require('./db.js').parseUrl(url);
    return { kind: cfg.kind, file: cfg.file, driver: cfg.kind === 'mysql' ? 'mysql2' : cfg.kind === 'postgres' ? 'pg' : null };
  } catch (_) { return { error: 'DATABASE_URL is not an address Kreft knows. Use sqlite:file.db, mysql://… or postgres://…' }; }
}

// where the database layer looks for a driver (bin/db.js): the project first, then the current folder, then next to kreft
function driverInstalled(name, dirs) {
  try { require.resolve(name + '/package.json', { paths: dirs.filter(Boolean) }); return true; } catch (_) {}
  try { require.resolve(name, { paths: dirs.filter(Boolean) }); return true; } catch (_) { return false; }
}

// a folder this process can write in, or make (its nearest existing parent is writable)
function writable(dir) {
  for (let d = dir; ; d = path.dirname(d)) {
    if (fs.existsSync(d)) {
      try { fs.accessSync(d, fs.constants.W_OK); return true; } catch (_) { return false; }
    }
    if (d === path.dirname(d)) return false;
  }
}

const hasFiles = (dir, re) => { try { return fs.readdirSync(dir).some((f) => re.test(f)); } catch (_) { return false; } };

function keyBytes(k) {
  if (!k) return 0;
  return k.startsWith('base64:') ? Buffer.from(k.slice(7), 'base64').length : Buffer.byteLength(k);
}

/*
 * → { errors: [text], warnings: [text], needs: [text] }
 *   project:    the folder with .env and package.json (deploy/ on a server)
 *   backendDir: backend/ (routes/api.js, database/migrations, storage/)
 *   dbUrl:      the database address in use (DATABASE_URL, --db or kreftjs.config.json)
 *   dbRoot:     the folder a relative sqlite: path starts from
 */
function inspect({ project, backendDir, hasBackend, dbUrl, dbRoot, env = process.env } = {}) {
  const errors = [], warnings = [], needs = [];
  needs.push(`Node.js ${MIN_NODE.join('.')} or newer`);
  if (!nodeOk()) errors.push(`Node.js ${process.versions.node} is too old: Kreft needs ${MIN_NODE.join('.')} or newer (choose it in the host's Node.js settings).`);

  const appKey = cleanValue(env.APP_KEY || '');
  const appUrl = cleanValue(env.APP_URL || '');
  const appDebug = cleanValue(env.APP_DEBUG || '');
  const appEnv = cleanValue(env.APP_ENV || '');
  const effectiveDbUrl = cleanValue(dbUrl || '') || urlFromEnv(env);

  if (hasBackend) {
    needs.push('APP_KEY (make one: npx kreft key:generate --show)');
    const n = keyBytes(appKey);
    if (!appKey) errors.push('APP_KEY is not set. Make one with `npx kreft key:generate --show` and add it as APP_KEY=base64:… (keep it the same on every restart and server).');
    else if (n < 16) errors.push(`APP_KEY is too short (${n} bytes; at least 16, best 32). Make a new one with \`npx kreft key:generate --show\`.`);
    else if (n < 32) warnings.push(`APP_KEY has ${n} bytes; 32 is better (npx kreft key:generate --show).`);

    needs.push('APP_URL (the address of the site, https://…)');
    if (!appUrl) errors.push('APP_URL is not set. Set it to the address of the site, for example APP_URL=https://example.com (links in emails start with it).');
    else {
      let u = null;
      try { u = new URL(appUrl); } catch (_) {}
      if (!u || !/^https?:$/.test(u.protocol)) errors.push('APP_URL is not a web address. Use for example APP_URL=https://example.com');
      else {
        if (/^(localhost|127\.|\[::1\]$|0\.0\.0\.0$)/.test(u.hostname)) warnings.push(`APP_URL points at this computer (${u.host}): links in emails will not work for your users.`);
        else if (u.protocol === 'http:') warnings.push('APP_URL starts with http://. Use https:// once the site has a certificate (logins send passwords).');
      }
    }
  }

  const migrations = backendDir ? path.join(backendDir, 'database', 'migrations') : null;
  const hasMigrations = migrations && hasFiles(migrations, /\.(c?js|[cm]?ts|sql)$/i);
  if (!effectiveDbUrl) {
    if (hasMigrations) {
      needs.push('DATABASE_URL');
      errors.push('DATABASE_URL is not set, and the app has migrations (backend/database/migrations). Set it, for example DATABASE_URL=mysql://user:password@localhost:3306/name or DATABASE_URL=sqlite:backend/database/app.db');
    }
  } else {
    needs.push('DATABASE_URL');
    const d = dbKind(effectiveDbUrl);
    if (d && d.error) errors.push(d.error);
    else if (d && d.driver) {
      needs.push(`the ${d.driver} package (for ${d.kind === 'mysql' ? 'MySQL / MariaDB' : 'PostgreSQL'})`);
      const dirs = [dbRoot, project, process.cwd(), __dirname];
      if (!driverInstalled(d.driver, dirs)) errors.push(`DATABASE_URL is ${d.kind === 'mysql' ? 'MySQL' : 'PostgreSQL'}, but its driver is not installed. Run: npm install ${d.driver}`);
    } else if (d && d.kind === 'sqlite' && d.file && d.file !== ':memory:') {
      const file = path.resolve(dbRoot || project || process.cwd(), d.file);
      needs.push(`write access to ${path.relative(project || process.cwd(), path.dirname(file)) || '.'}/ (the SQLite database)`);
      if (!writable(path.dirname(file)) || (fs.existsSync(file) && !canWrite(file))) errors.push(`The SQLite database (${path.relative(project || process.cwd(), file)}) can not be written by this process. Give it write access (chmod), or use MySQL / PostgreSQL.`);
    }
  }
  if (hasMigrations && effectiveDbUrl && !isOn(env.KREFT_MIGRATE_ON_START)) needs.push('the tables: npm run migrate (or KREFT_MIGRATE_ON_START=true)');

  if (hasBackend && backendDir) {
    const storage = path.join(backendDir, 'storage');
    needs.push(`write access to ${path.relative(project || process.cwd(), storage) || 'storage'}/ (logs, sessions, cache, uploads)`);
    if (!writable(storage)) errors.push(`${path.relative(project || process.cwd(), storage)}/ can not be written by this process (logs, sessions, cache and uploads go there). Give it write access.`);
  }

  if (isOn(appDebug)) warnings.push('APP_DEBUG=true: error pages would show code and settings to visitors. Set APP_DEBUG=false.');
  if (appEnv && appEnv !== 'production') warnings.push(`APP_ENV=${appEnv}: set APP_ENV=production on a server.`);
  const usesRedis = ['QUEUE_CONNECTION', 'CACHE_STORE', 'BROADCAST_CONNECTION', 'SESSION_DRIVER'].filter((k) => cleanValue(String(env[k] || '')).toLowerCase() === 'redis');
  if (usesRedis.length && !cleanValue(env.REDIS_URL || '') && !cleanValue(env.REDIS_HOST || '')) warnings.push(`${usesRedis.join(', ')}=redis, but neither REDIS_URL nor REDIS_HOST is set: Kreft will try 127.0.0.1:6379.`);
  return { errors, warnings, needs };
}
function canWrite(f) { try { fs.accessSync(f, fs.constants.W_OK); return true; } catch (_) { return false; } }

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function report({ errors, warnings }, { envFile, where } = {}) {
  const out = [];
  if (errors.length) {
    out.push(`  Kreft can not start: ${plural(errors.length, 'setting')} ${errors.length === 1 ? 'is' : 'are'} missing or wrong.`);
    out.push(`  Set ${errors.length === 1 ? 'it' : 'them'} in ${envFile ? envFile : '.env' + (where ? ' (in ' + where + ')' : '')} or in the host's environment settings, then start again.\n`);
    for (const e of errors) out.push('    ✗ ' + e);
  }
  if (warnings.length) {
    if (out.length) out.push('');
    for (const w of warnings) out.push('    ! ' + w);
  }
  return out.join('\n');
}

/*
 * kreft serve, before it listens: print every problem at once and exit 1 (not a crash on the first request).
 * The same text goes to backend/storage/logs/startup.log, for hosts that hide the output (cPanel, GoDaddy).
 */
function startupCheck(opts, { exit = (c) => process.exit(c), log = console } = {}) {
  if (isOff(process.env.KREFT_ENV_CHECK)) { log.warn('  KREFT_ENV_CHECK=off: the settings were not checked.'); return true; }
  const result = inspect(opts);
  const text = report(result, { envFile: opts.envFile, where: opts.project });
  if (result.errors.length) {
    log.error('\n' + text + '\n');
    if (opts.backendDir) {
      try {
        const dir = path.join(opts.backendDir, 'storage', 'logs');
        fs.mkdirSync(dir, { recursive: true });
        fs.appendFileSync(path.join(dir, 'startup.log'), `[${new Date().toISOString()}]\n${text}\n\n`);
      } catch (_) { /* the log is only a copy */ }
    }
    exit(1);
    return false;
  }
  if (result.warnings.length) log.warn('\n  Warnings:\n' + text + '\n');
  return true;
}

// KREFT_MIGRATE_ON_START=true: new migrations run before the server answers, each one logged
async function migrateOnStart({ db, dir, log = console.log }) {
  if (!isOn(process.env.KREFT_MIGRATE_ON_START) || !dir || !fs.existsSync(dir)) return null;
  // pm2 (WEB_INSTANCES, cluster mode) and kreft serve --workers start several copies of the website and number them from 0 in
  // NODE_APP_INSTANCE: only copy 0 migrates, so two copies never change the same table together.
  const copy = process.env.NODE_APP_INSTANCE;
  if (copy !== undefined && copy !== '' && copy !== '0') {
    if (process.env.KREFT_WORKER === undefined) log(`  KREFT_MIGRATE_ON_START: pm2 copy ${copy} leaves the migrations to copy 0.`);
    return null;
  }
  const { migrator } = require('./backend/index.js');
  log('  KREFT_MIGRATE_ON_START: running new migrations…');
  const ran = await migrator.migrate(db, dir, (f) => log(`  migrated  ${f}`));
  log(ran.length ? `  ${plural(ran.length, 'migration')} ran.` : '  Nothing to migrate.');
  return ran;
}

/*
 * GET /up → 200 {"status":"ok","version":"1.2.3","database":"ok"}; 503 with "database":"error" when the database
 * does not answer within 3 seconds. HEALTH_PATH changes the address; HEALTH_PATH=off turns it off.
 * Answered before the HTTPS redirect: a load balancer or Docker asks over plain HTTP, and nothing in it is secret.
 */
function healthCheck({ db, version }) {
  const setting = cleanValue(String(process.env.HEALTH_PATH || '/up'));
  if (isOff(setting) || setting === '') return null;
  const at = '/' + setting.replace(/^\/+/, '').replace(/\/+$/, '');
  const ping = () => new Promise((resolve) => {
    const timer = setTimeout(() => resolve('error'), 3000);
    Promise.resolve().then(() => db.query('SELECT 1')).then(() => resolve('ok'), () => resolve('error')).finally(() => clearTimeout(timer));
  });
  const handler = async (req, res, urlPath) => {
    if (urlPath !== at && urlPath !== at + '/') return false;
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); res.end(); return true; }
    const database = db ? await ping() : 'none';
    const body = JSON.stringify({ status: database === 'error' ? 'error' : 'ok', version: version || null, database });
    res.writeHead(database === 'error' ? 503 : 200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : body);
    return true;
  };
  handler.path = at;
  return handler;
}

/* ------------------------------------------------------------------ kreft deploy:check [folder] */
function envKeys(file) {
  try { return Object.keys(require('./env.js').parse(fs.readFileSync(file, 'utf8'))); } catch (_) { return []; }
}

function deployCheck(args = []) {
  const folder = path.resolve(args.find((a) => !a.startsWith('-')) || '.');
  const json = args.includes('--json');
  if (!fs.existsSync(folder)) { console.error(`  ${folder} does not exist.`); process.exitCode = 1; return null; }
  // a deploy/ folder (public/ + backend/ + package.json), or a project whose deploy/ is checked as the server would see it
  const isDeploy = (d) => fs.existsSync(path.join(d, '.kreft-deploy')) || (fs.existsSync(path.join(d, 'public', 'index.html')) && fs.existsSync(path.join(d, 'backend')));
  let dir = folder, kind = 'deploy';
  if (!isDeploy(dir)) {
    if (isDeploy(path.join(folder, 'deploy'))) dir = path.join(folder, 'deploy');
    else kind = 'project';
  }
  const lay = require('./layout.js').layout(kind === 'deploy' ? path.join(dir, 'public') : dir);
  const project = kind === 'deploy' ? dir : lay.project;
  const backendDir = kind === 'deploy' ? path.join(dir, 'backend') : lay.backend;
  const hasBackend = Boolean(require('./backend/typescript.js').findFile(path.join(backendDir, 'routes', 'api')));
  // the settings: the real environment wins, then .env of the folder; the project's own .env when checking deploy/ from it
  const env = require('./env.js');
  const envFile = env.loadEnv(project, { production: true }) || (dir !== folder ? env.loadEnv(folder, { production: true }) : null);
  normalizeEnv();
  const config = require('./kreftjs-config.js').readConfig(kind === 'deploy' ? path.join(dir, 'public') : project);
  const dbUrl = urlFromEnv() || config.db || null;
  const result = inspect({ project, backendDir, hasBackend, dbUrl, dbRoot: config.dir || project });

  // the names the app's .env.example lists that have no value here
  const example = path.join(project, '.env.example');
  const listed = envKeys(example);
  const empty = listed.filter((k) => !process.env[k]);
  let start = 'npm start';
  try { start = JSON.parse(fs.readFileSync(path.join(project, 'package.json'), 'utf8')).scripts.start || start; } catch (_) {}
  const hasServerJs = fs.existsSync(path.join(project, 'server.js'));

  if (json) {
    console.log(JSON.stringify({ folder: project, kind, start: hasServerJs ? 'node server.js' : start, envFile, needs: result.needs, errors: result.errors, warnings: result.warnings, emptySettings: empty }, null, 2));
  } else {
    const rel = path.relative(process.cwd(), project) || '.';
    console.log(`\n  Kreft deploy check: ${rel}/ (${kind === 'deploy' ? 'the deploy folder' : 'a project; run kreft build to make deploy/'})`);
    console.log(`  Settings read from: ${envFile ? path.relative(process.cwd(), envFile) : 'the environment only (no .env here)'}\n`);
    console.log('  The server needs:');
    for (const n of result.needs) console.log('    · ' + n);
    console.log(`    · start file: ${hasServerJs ? 'server.js (node server.js, or npm start)' : start}`);
    if (empty.length) console.log(`\n  Also in .env.example, not set here (their defaults apply): ${empty.join(', ')}`);
    console.log('');
    const text = report(result, { envFile: envFile && path.relative(process.cwd(), envFile), where: rel });
    if (result.errors.length) console.log(text.replace('Kreft can not start', 'The server would not start') + '\n');
    else console.log((result.warnings.length ? text + '\n\n' : '') + '  ✓ Nothing is missing.\n');
  }
  if (result.errors.length) process.exitCode = 1;
  return result;
}

module.exports = { inspect, report, startupCheck, migrateOnStart, healthCheck, deployCheck, nodeOk, isOn };
