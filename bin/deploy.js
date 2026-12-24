/*
 * deploy/: the whole app, ready to upload to a Node.js host, in the same folders as the project (like a Laravel app).
 * kreft build writes it next to dist/ for a project with a backend (frontend/ + backend/routes/api.js):
 *
 *   deploy/
 *   ├── public/          the built website (dist/): the only folder a browser can reach
 *   ├── backend/         app/, routes/, config/, database/migrations + seeders, lang/ … as they are (not one file)
 *   │   └── storage/     empty folders: logs, cache, framework, app/public (uploads stay on the server)
 *   ├── lang/  server/  kreftjs.config.json   when the project has them
 *   ├── server.js        the start file hosts find by themselves (cPanel/Passenger, Hostinger, GoDaddy, node server.js):
 *   │                    the same as kreft serve public, from any working folder
 *   ├── package.json     main + npm start = server.js; npm run migrate; the project's dependencies + kreftjs
 *   ├── .env.example     the settings to fill in (never your .env: it holds your secrets)
 *   ├── .htaccess        when the whole folder lands in an Apache public_html: the site comes from public/ and
 *   │                    backend/, package.json, .env … are refused (backend/, lang/, server/ get their own deny-all too)
 *   ├── Dockerfile  .dockerignore  ecosystem.config.cjs (pm2: web + queue worker + scheduler)
 *   └── README.md        how to start it on each kind of host
 *
 * Never copied: .env files, node_modules, the SQLite database of your computer, storage/ contents (logs, uploads,
 * cache), hidden files, keys and certificates. `kreft build --no-deploy` skips this folder.
 */
const fs = require('fs');
const path = require('path');

const MARKER = '.kreft-deploy';
// files and folders that stay on this computer
const SKIP_NAME = /^(node_modules|\.git|\.env(\..*)?|\.DS_Store|Thumbs\.db|storage|dist|deploy|tests?)$/i;
const SKIP_FILE = /\.(db|sqlite3?|db-wal|db-shm|db-journal|sqlite-wal|sqlite-shm|log|pem|key|crt|p12|pfx|jks|keystore)$/i;

// plain: the built site, copied as it is (kreft build already kept secrets out of it); otherwise source folders
function copyTree(from, to, { plain = false } = {}, depth = 0) {
  if (!fs.existsSync(from)) return 0;
  let n = 0;
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    if (e.isSymbolicLink()) continue;                     // a link could point anywhere on this computer
    if (!plain) {
      if (e.name.startsWith('.') && e.name !== '.gitkeep' && e.name !== '.htaccess') continue;
      if (SKIP_NAME.test(e.name) && !(e.name === 'storage' && depth > 0)) continue;
    }
    const src = path.join(from, e.name), dst = path.join(to, e.name);
    if (e.isDirectory()) { n += copyTree(src, dst, { plain }, depth + 1); continue; }
    if (!e.isFile() || (!plain && SKIP_FILE.test(e.name))) continue;
    fs.mkdirSync(to, { recursive: true });
    if (process.platform !== 'win32') { try { fs.chmodSync(to, 0o755); } catch (_) {} }
    fs.copyFileSync(src, dst);
    if (process.platform !== 'win32') { try { fs.chmodSync(dst, 0o644); } catch (_) {} }
    n++;
  }
  return n;
}

// .env.example of the project, or one made from .env with only safe values kept (never a secret)
const SAFE_KEYS = /^(APP_NAME|APP_ENV|APP_DEBUG|APP_URL|PUBLIC_[A-Z0-9_]+|QUEUE_CONNECTION|QUEUE_NAMES|CACHE_STORE|BROADCAST_CONNECTION|BROADCAST_PATH|FILESYSTEM_DISK|SESSION_LIFETIME|SESSION_SAME_SITE|AUTH_TOKEN_DAYS|LOG_LEVEL|SHIELD|TRUSTED_PROXIES)$/;
function envExample(project) {
  const own = path.join(project, '.env.example');
  let text;
  if (fs.existsSync(own)) text = fs.readFileSync(own, 'utf8');
  else if (fs.existsSync(path.join(project, '.env'))) {
    text = fs.readFileSync(path.join(project, '.env'), 'utf8').split('\n').map((line) => {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/);
      if (!m) return line;
      return SAFE_KEYS.test(m[1]) ? line : `${m[1]}=`;
    }).join('\n');
  } else text = '';
  // a server runs in production
  if (/^APP_ENV=/m.test(text)) text = text.replace(/^APP_ENV=.*$/m, 'APP_ENV=production');
  else text = 'APP_ENV=production\n' + text;
  if (/^APP_DEBUG=/m.test(text)) text = text.replace(/^APP_DEBUG=.*$/m, 'APP_DEBUG=false');
  return text;
}

const DRIVERS = { mysql: { name: 'mysql2', version: '^3.11.0' }, postgres: { name: 'pg', version: '^8.13.0' } };
function driversFor(project) {
  const { parse, cleanValue } = require('./env.js');
  const { urlFromEnv } = require('./db.js');
  let spec = urlFromEnv(process.env) || cleanValue(process.env.DB_CONNECTION || '');
  for (const f of ['.env', '.env.example']) {
    if (spec) break;
    try {
      const parsed = parse(fs.readFileSync(path.join(project, f), 'utf8'));
      const fileEnv = Object.fromEntries(Object.entries(parsed).map(([k, v]) => [k, cleanValue(v.value)]));
      spec = urlFromEnv(fileEnv) || fileEnv.DB_CONNECTION || '';
    } catch (_) {}
  }
  const kind = /^(mysql|mariadb)\b/i.test(spec) ? 'mysql' : /^(postgres|postgresql|pgsql|pg)\b/i.test(spec) ? 'postgres' : null;
  if (!kind) return [];
  const d = { ...DRIVERS[kind] };
  // the version this project already uses, when it has one installed
  try { d.version = '^' + JSON.parse(fs.readFileSync(path.join(project, 'node_modules', d.name, 'package.json'), 'utf8')).version; } catch (_) {}
  return [d];
}

function lockfileMatches(project, deployPkg) {
  let own;
  try { own = JSON.parse(fs.readFileSync(path.join(project, 'package.json'), 'utf8')); } catch (_) { return false; }
  for (const field of ['devDependencies', 'optionalDependencies', 'peerDependencies']) {
    if (own[field] && Object.keys(own[field]).length > 0) return false;
  }
  const a = own.dependencies || {};
  const b = (deployPkg && deployPkg.dependencies) || {};
  const keysA = Object.keys(a).sort();
  const keysB = Object.keys(b).sort();
  if (keysA.length !== keysB.length) return false;
  return keysA.every((k, i) => k === keysB[i] && a[k] === b[k]);
}

function packageJson(project, kreftVersion) {
  let own = {};
  try { own = JSON.parse(fs.readFileSync(path.join(project, 'package.json'), 'utf8')); } catch (_) {}
  const deps = { ...(own.dependencies || {}) };
  if (!deps.kreftjs) deps.kreftjs = kreftVersion; // the kreft command on the server
  // the database driver DATABASE_URL needs (mysql2 / pg): it may only be on this computer (installed globally,
  // or next to kreft), and the server would stop with "install its driver"
  for (const d of driversFor(project)) if (!deps[d.name]) deps[d.name] = d.version;
  const pkg = {
    name: own.name || path.basename(project),
    version: own.version || '0.1.0',
    private: true,
    description: own.description,
    main: 'server.js',
    scripts: {
      build: "node -e \"if(!require('fs').existsSync('public/index.html')){console.error('public/index.html is missing');process.exit(1)}\"",
      start: 'node server.js',
      serve: 'kreft serve public',
      'deploy:check': 'kreft deploy:check',
      migrate: 'kreft migrate',
      'db:seed': 'kreft db:seed',
      'queue:work': 'kreft queue:work --queue=high,default,low',
      'schedule:work': 'kreft schedule:work',
    },
    engines: own.engines || { node: '>=22.5' },
    dependencies: deps,
  };
  if (own.type) pkg.type = own.type;
  return JSON.stringify(pkg, null, 2) + '\n';
}

// server.js: hosts look for it (cPanel "Setup Node.js App" / Passenger, Hostinger, GoDaddy) and start it from a folder
// of their choosing, sometimes with require() instead of node. It goes to its own folder and runs kreft serve public with
// the kreftjs package installed next to it. "type": "module" projects get the same file as an ES module.
function serverJs(esm) {
  const head = esm
    ? `import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const selfFile = fileURLToPath(import.meta.url);
const dir = path.dirname(selfFile);
const require = createRequire(import.meta.url);
`
    : `'use strict';
const fs = require('fs');
const path = require('path');

const selfFile = __filename;
const dir = __dirname;
`;
  const isMainExpr = esm ? 'Boolean(process.argv[1]) && samePath(process.argv[1], selfFile)' : 'require.main === module';
  return `// The start file of this app: the same as \`npx kreft serve public\`, from any working folder.
// Hosts find it by themselves (cPanel / GoDaddy / Hostinger "Node.js app": startup file server.js), or: node server.js
// PORT and HOST come from the environment or .env. Made by kreft build: do not edit it, build again instead.
${head}
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 5)) {
  console.error('\\n  This app needs Node.js 22.5 or newer, and the server runs ' + process.version + '.\\n  Choose a newer Node.js version in the host\\'s Node.js settings.\\n');
  process.exit(1);
}
try { process.chdir(dir); } catch (_) {} // .env, public/ and backend/ are found from here, whatever folder the host started in

const webDir = ['public', 'dist'].find((d) => fs.existsSync(path.join(dir, d, 'index.html')));
if (!webDir) {
  console.error('\\n  public/ (or dist/) is missing: run \`npm run build\` first, or upload the whole deploy/ folder.\\n');
  process.exit(1);
}

const searchPaths = [dir, ...String(process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean)];
let cli;
try {
  cli = path.join(path.dirname(require.resolve('kreftjs/package.json', { paths: searchPaths })), 'bin', 'kreftjs.js');
} catch (_) {
  console.error('\\n  The kreftjs package is not installed in ' + dir + '.\\n  Run: npm install --omit=dev   (in cPanel, GoDaddy or Hostinger: the "Run NPM Install" button)\\n');
  process.exit(1);
}

const samePath = (a, b) => {
  try { return fs.realpathSync(a) === fs.realpathSync(b); } catch (_) { return path.resolve(a) === path.resolve(b); }
};
const serveArgs = (raw) => {
  const withVal = new Set(['--port', '-p', '--db', '--migrations', '--server', '--backend', '--host', '--workers']);
  const flags = new Set(['--share', '--force', '--no-hot']);
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    if (withVal.has(a) && raw[i + 1] != null) { out.push(a, raw[++i]); continue; }
    if (/^--(port|db|migrations|server|backend|host)=/i.test(a) || flags.has(a) || /^\\d+$/.test(a)) out.push(a);
  }
  return out;
};
const extra = ${isMainExpr} ? serveArgs(process.argv.slice(2)) : [];
const serveDir = samePath(process.cwd(), dir) ? webDir : path.join(dir, webDir);
process.argv = [process.argv[0], cli, 'serve', serveDir, ...extra];
require(cli);
`;
}

// Apache 2.2 and 2.4: refuse a request (the same two forms as public/.htaccess)
const DENY = `  <IfModule mod_authz_core.c>
    Require all denied
  </IfModule>
  <IfModule !mod_authz_core.c>
    Order allow,deny
    Deny from all
  </IfModule>`;
const denyAll = `# Written by kreft build: this folder is server code, never a web page
${DENY.replace(/^ {2}/gm, '')}
`;
const reEsc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// deploy/.htaccess: someone uploads the whole deploy/ folder into public_html of an Apache host. The site is served from
// public/ (every address is rewritten there), and the server's own files are refused even if the rewrite does not run.
// Names public/ has itself (a page folder called lang/) are not refused: their requests go to public/.
function rootHtaccess(publicNames) {
  const own = new Set(publicNames.map((n) => n.toLowerCase()));
  const dirs = ['backend', 'lang', 'server', 'node_modules'].filter((d) => !own.has(d));
  const files = ['package.json', 'package-lock.json', 'README.md', 'AGENTS.md', 'CLAUDE.md', 'deploy-manifest.json', 'server.js', 'ecosystem.config.cjs', 'Dockerfile', 'kreftjs.config.json', 'tsconfig.json'].filter((f) => !own.has(f.toLowerCase()));
  return `# Written by kreft build. This folder is a Node.js app: start it with node server.js (see README.md).
# If it was uploaded whole into public_html of an Apache host, these rules serve the website from public/
# and refuse every request for the server's own files (backend/, .env, package.json …).
# Better: upload public/ alone into public_html, and the rest outside it.

# the server's files, by name (also without mod_rewrite): hidden files (.env, .env.example …) and the app's own files
<FilesMatch "^(\\.|(${files.map(reEsc).join('|')})$)">
${DENY}
</FilesMatch>

# installed packages (node_modules/ has no .htaccess of its own), also without mod_rewrite
<IfModule mod_alias.c>
  RedirectMatch 403 (^|/)node_modules(/|$)
</IfModule>

<IfModule mod_rewrite.c>
  RewriteEngine On
  # already rewritten into public/: public/.htaccess takes over (this only runs when public/ has none)
  RewriteRule ^public/ - [L]
  # the server's folders and hidden files: 403
${dirs.length ? `  RewriteRule ^(${dirs.map(reEsc).join('|')})(/|$) - [F,L,NC]\n` : ''}  RewriteRule (^|/)\\.(?!well-known(/|$)) - [F,L]
  RewriteRule ^(${files.map(reEsc).join('|')})$ - [F,L,NC]
  # everything else is the website in public/
  RewriteRule ^(.*)$ public/$1 [L]
</IfModule>
`;
}

const dockerfile = () => `# Made by kreft build. docker build -t my-app . && docker run --env-file .env -p 8000:8000 my-app
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production APP_ENV=production PORT=8000 HOST=0.0.0.0

# the packages first, so a code change does not install them again
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force

COPY --chown=node:node . .
# storage/ (logs, sessions, uploads) and database/ (SQLite) are written while the app runs: mount volumes on them
RUN mkdir -p backend/storage/logs backend/storage/cache backend/storage/framework backend/storage/app/public backend/database \\
  && chown -R node:node backend/storage backend/database
USER node

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \\
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8000)+(process.env.HEALTH_PATH||'/up')).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server.js"]
`;

const dockerignore = () => `# Made by kreft build: what never goes into the image
node_modules
.env
.env.*
!.env.example
backend/storage/logs/*
backend/storage/app/*
backend/storage/framework/*
backend/storage/cache/*
!backend/storage/**/.gitkeep
backend/database/*.db
backend/database/*.db-*
backend/database/*.sqlite*
**/*.db
**/*.db-*
**/*.sqlite*
Dockerfile
.dockerignore
.kreft-deploy
`;

// pm2: the website, the queue worker and the scheduler as separate processes. The website does not run the queue or the
// scheduler itself (QUEUE_WORKER=off, SCHEDULER=off), or every job would run twice. The website may run as several
// copies (one per CPU core) once Redis carries the broadcasts; the worker and the scheduler stay one each.
const ecosystem = (name) => `// Made by kreft build. pm2 start ecosystem.config.cjs && pm2 save   (pm2 startup: start them again after a reboot)
const fs = require('fs');
const path = require('path');

let kreft; // the kreft command of the kreftjs package installed here
try { kreft = path.join(path.dirname(require.resolve('kreftjs/package.json', { paths: [__dirname] })), 'bin', 'kreftjs.js'); }
catch (_) { kreft = path.join(__dirname, 'node_modules', 'kreftjs', 'bin', 'kreftjs.js'); }

// A setting from the host's environment, or else from .env (or .env.production), as server.js reads them.
// pm2 does not read .env itself.
function setting(name) {
  if (process.env[name]) return process.env[name].trim();
  for (const file of ['.env', '.env.production']) {
    let text;
    try { text = fs.readFileSync(path.join(__dirname, file), 'utf8'); } catch (_) { continue; } // no such file
    const line = text.split(/\\r?\\n/).find((l) => l.trim().startsWith(name + '='));
    if (line === undefined) return '';
    return line.slice(line.indexOf('=') + 1).trim().replace(/^(["'])(.*)\\1$/, '$2');
  }
  return '';
}

// How many copies of the website pm2 runs. WEB_INSTANCES: a number, or max (one per CPU core).
// Without it: one per core with BROADCAST_CONNECTION=redis, else one, because the memory driver only reaches the
// browsers connected to the same copy. With several copies, also set CACHE_STORE=redis and QUEUE_CONNECTION=redis.
function webInstances() {
  const asked = setting('WEB_INSTANCES').toLowerCase();
  if (asked === 'max') return 'max';
  if (/^[1-9][0-9]*$/.test(asked)) return Number(asked);
  if (asked) throw new Error('WEB_INSTANCES=' + asked + ' in .env: use a number (4) or max (one per CPU core).');
  return setting('BROADCAST_CONNECTION').toLowerCase() === 'redis' ? 'max' : 1;
}

// pm2's cluster mode lets the copies share one port. One copy keeps pm2's plain mode, as before.
const instances = webInstances();
const copies = instances === 1 ? {} : { instances, exec_mode: 'cluster' };

const common = { cwd: __dirname, autorestart: true, restart_delay: 5000, max_restarts: 10, min_uptime: 10000 };
const env = { NODE_ENV: 'production', APP_ENV: 'production' };

module.exports = {
  apps: [
    { ...common, ...copies, name: ${JSON.stringify(name + '-web')}, script: 'server.js', env: { ...env, QUEUE_WORKER: 'off', SCHEDULER: 'off' } },
    { ...common, name: ${JSON.stringify(name + '-queue')}, script: kreft, args: 'queue:work --queue=high,default,low', env },
    { ...common, name: ${JSON.stringify(name + '-scheduler')}, script: kreft, args: 'schedule:work', env },
  ],
};
`;

const readme = (name) => `# ${name}: deploy

This folder is the whole app, ready for a Node.js host. \`kreft build\` made it: do not edit it, build again instead.

\`\`\`
public/              the website (the only folder a browser may reach)
backend/             the server: routes, controllers, models, migrations, storage/
server.js            the start file: hosts find it by themselves (or: node server.js)
package.json         npm start = node server.js; npm run migrate creates the tables
.env.example         the settings: copy it to .env, or paste them in the host's settings
ecosystem.config.cjs pm2: website + queue worker + scheduler
Dockerfile           a container image
.htaccess            a guard, only for the wrong upload (see "Not on a static host" below)
\`\`\`

## The settings

The app reads \`.env\` in this folder, and the host's environment settings (those win). At the least:

\`\`\`
APP_ENV=production
APP_DEBUG=false
APP_KEY=base64:…              make one on your computer: npx kreft key:generate --show
APP_URL=https://example.com
DATABASE_URL=mysql://user:password@localhost:3306/name
\`\`\`

When something is missing, \`npm start\` stops at once and lists every missing or wrong setting (also written to
\`backend/storage/logs/startup.log\`, for hosts that hide the output). \`npx kreft deploy:check\` reports the same
without starting the server. \`KREFT_MIGRATE_ON_START=true\` runs new migrations at every start (with pm2 copies, copy 0 runs them).
\`GET /up\` answers \`{"status":"ok","version":"…","database":"ok"}\` for uptime monitors (\`HEALTH_PATH\` changes it,
\`HEALTH_PATH=off\` turns it off).

Node.js 22.5 or newer is needed (SQLite is built into it). MySQL needs the \`mysql2\` package and PostgreSQL \`pg\`:
\`package.json\` lists the one your DATABASE_URL uses.

## cPanel: "Setup Node.js App" (also GoDaddy and Namecheap cPanel hosting)

1. Upload this folder (zip it, then extract it in File Manager) to a folder **outside** public_html, for example \`~/${name}\`.
2. cPanel → Setup Node.js App → Create Application: Node.js version 22 or newer, Application mode Production,
   Application root \`${name}\`, Application URL your domain, Application startup file \`server.js\`.
3. Add the settings under "Environment variables" (APP_KEY, APP_URL, DATABASE_URL, APP_ENV=production …),
   or put a \`.env\` file in the application root.
4. Click "Run NPM Install", then run the migrations once: copy the "Enter to the virtual environment" command at the top
   of the page into Terminal, then \`npm run migrate\` (or set KREFT_MIGRATE_ON_START=true).
5. Restart. The host gives the app its port itself (Passenger): do not set PORT.

## GoDaddy: Node.js hosting

Point the app at this folder with the start command \`node server.js\` (or startup file \`server.js\`). Settings are pasted
as one per line, NAME=value, no quotes and no spaces around =:

\`\`\`
APP_ENV=production
APP_DEBUG=false
APP_KEY=base64:paste-your-key-here
APP_URL=https://example.com
DATABASE_URL=mysql://user:password@host:3306/name
\`\`\`

The \`mysql2\` driver must be in package.json (it is, when your DATABASE_URL was MySQL at build time; otherwise
\`npm install mysql2\` here). A missing setting stops the app with a clear message in the app's log, instead of restarting
over and over.

## Hostinger: Node.js app (hPanel → Websites → Node.js / hbuilds)

1. Create a Node.js app, Node.js 22 or newer, and upload this folder (or connect the Git repository that holds it).
2. Framework preset: **Other** (if auto-detection says unsupported framework). Root directory: \`/\` (or the folder holding \`package.json\`).
3. Entry file: \`server.js\`. Build command: \`npm run build\` (or leave blank when uploading \`deploy/\` directly). Install command: \`npm install --omit=dev\`.
4. Add the settings under "Environment variables": \`APP_ENV=production\`, \`APP_DEBUG=false\`, \`APP_KEY\`, \`APP_URL\`, and either \`DATABASE_URL\` or \`DB_CONNECTION\` / \`DB_HOST\` / \`DB_PORT\` / \`DB_DATABASE\` / \`DB_USERNAME\` / \`DB_PASSWORD\`. Set \`TRUSTED_PROXIES=*\` if behind a proxy. Hostinger sets PORT itself.
5. Run \`npm run migrate\` once from the SSH terminal in the app's folder (or set \`KREFT_MIGRATE_ON_START=true\`).

## A VPS with pm2

\`\`\`bash
npm install --omit=dev
cp .env.example .env              # then fill it in
npm run migrate
npm install -g pm2
pm2 start ecosystem.config.cjs    # website + queue worker + scheduler
pm2 save && pm2 startup           # start them again after a reboot
\`\`\`

Put nginx or Caddy in front for HTTPS (proxy to 127.0.0.1:8000), and set TRUSTED_PROXIES=127.0.0.1 in .env.

One copy of the website uses one CPU core. To use them all, set BROADCAST_CONNECTION=redis, CACHE_STORE=redis
and QUEUE_CONNECTION=redis in .env: pm2 then runs one copy per core (WEB_INSTANCES=4 picks the number, WEB_INSTANCES=1
keeps one). With Redis the copies share the broadcasts, the cache and the throttle limits. Without it each copy would
count its own limits and reach only its own browsers, so the website stays one copy.

## Docker

\`\`\`bash
docker build -t ${name} .
docker run -d --env-file .env -p 8000:8000 \\
  -v ${name}-storage:/app/backend/storage -v ${name}-db:/app/backend/database ${name}
docker exec <container> npm run migrate     # or KREFT_MIGRATE_ON_START=true in .env
\`\`\`

The image answers its health check at /up.

## Not on a static host

Do not upload this whole folder into public_html of a host that only serves files (no Node.js app): the website would
not run (it needs Node.js for logins and data), and on a host that ignores .htaccess anyone could download
\`backend/\` (your code) and \`.env\` (your passwords). If the folder lands there by mistake, \`.htaccess\` serves the site
from \`public/\` and refuses backend/, lang/, node_modules/, package.json, README.md, server.js and every hidden file.
For a site without a backend, upload the contents of \`public/\` only.

## Updates

Build again, upload the new folder over the old one, \`npm install --omit=dev\`, \`npm run migrate\`, restart.
On the server, keep \`.env\`, the database file (SQLite) and \`backend/storage/\` (customer uploads): do not upload over them.
A build on the server itself (\`npm run build\`) keeps them by itself, with \`node_modules/\` and \`public/.well-known/\`.
`;

// What a running app writes into deploy/, and what the host or the developer set up there: a build never deletes it.
// The settings (.env), the databases, backend/storage/ (customer uploads, sessions, cache, logs, queued jobs), the
// installed packages, the SSL check folder and the public/storage link. Paths are relative to deploy/, with /.
const DATA_FILE = /\.(db|sqlite3?)(-wal|-shm|-journal)?$/i;
function keptOnRebuild(rel, isDir) {
  const top = rel.split('/')[0];
  if (rel === top && /^\.env(\..+)?$/i.test(top) && top.toLowerCase() !== '.env.example') return true; // .env, .env.production …
  if (rel === 'node_modules') return true;
  if (rel === 'backend/storage') return true;
  if (rel === 'public/.well-known' || rel === 'public/storage') return true;
  if (!isDir && top !== 'public' && DATA_FILE.test(rel)) return true; // SQLite: backend/database/app.db, or wherever DATABASE_URL points
  return false;
}

// empties deploy/ for the new build, except what keptOnRebuild() names; → the paths that were kept
function clearForRebuild(target) {
  const kept = [];
  (function walk(dir, rel) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = rel ? rel + '/' + e.name : e.name;
      const full = path.join(dir, e.name);
      const isDir = e.isDirectory(); // a symbolic link is never followed: it is kept or removed as a link
      if (keptOnRebuild(r, isDir)) { kept.push(r); continue; }
      if (isDir) {
        walk(full, r);
        if (!fs.readdirSync(full).length) fs.rmdirSync(full);
      } else fs.rmSync(full, { force: true });
    }
  })(target, '');
  return kept;
}

// Machine-readable, zero-secret manifest so AI agents and ops tools understand the deployed app in one read.
function deployManifest({ project, target, pkg, kreftVersion, seoInfo }) {
  const { parse } = require('./env.js');
  let mapData = null;
  try { mapData = require('./map.js').build(project); } catch (_) { mapData = null; }
  let envKeys = [];
  try { envKeys = Object.keys(parse(fs.readFileSync(path.join(target, '.env.example'), 'utf8'))); } catch (_) {}
  const pub = (f) => (fs.existsSync(path.join(target, 'public', f)) ? `public/${f}` : null);
  const migrationsDir = path.join(target, 'backend', 'database', 'migrations');
  const hasMigrations = fs.existsSync(migrationsDir) && fs.readdirSync(migrationsDir).some((f) => /\.(c?js|[cm]?ts|sql)$/i.test(f));
  return JSON.stringify({
    schema: 'kreft-deploy/v1',
    name: pkg.name,
    version: pkg.version,
    kreft: kreftVersion,
    builtAt: new Date().toISOString(),
    runtime: {
      node: (pkg.engines && pkg.engines.node) || '>=22.5',
      entry: 'server.js',
      start: 'npm start',
      publicDir: 'public',
      backendDir: 'backend',
      healthPath: '/up',
    },
    seo: {
      sitemap: pub('sitemap.xml'),
      robots: pub('robots.txt'),
      llms: pub('llms.txt'),
      publicPages: seoInfo && Array.isArray(seoInfo.pages) ? seoInfo.pages : [],
    },
    api: mapData && Array.isArray(mapData.api)
      ? mapData.api.map((r) => `${r.method} ${r.path}${r.handler ? ' ' + r.handler : ''}${r.middleware ? ' mw=' + r.middleware.join(',') : ''}`)
      : [],
    models: mapData && Array.isArray(mapData.models) ? mapData.models.map((m) => `${m.name} (${m.table})`) : [],
    tables: mapData && mapData.tables ? Object.fromEntries(Object.entries(mapData.tables).map(([t, cols]) => [t, cols.join(',')])) : {},
    requiredEnv: hasMigrations ? ['APP_KEY', 'APP_URL', 'DATABASE_URL (or DB_CONNECTION/DB_HOST/DB_DATABASE/DB_USERNAME/DB_PASSWORD)'] : ['APP_KEY', 'APP_URL'],
    envKeys,
    maintenance: {
      check: 'npx kreft deploy:check --json',
      migrate: 'npm run migrate',
      seed: 'npm run db:seed',
      logs: 'backend/storage/logs/kreft.log',
      startupLog: 'backend/storage/logs/startup.log',
      preservedOnRebuild: ['.env', '.env.*', 'backend/storage/', 'node_modules/', '*.db', '*.sqlite*', 'public/.well-known', 'public/storage'],
    },
  }, null, 2) + '\n';
}

const deployAgentsMd = (name) => `# AGENTS.md — ${name} (Production Deploy Bundle)

This folder is a production Kreft app built by \`kreft build\`. Start by reading \`deploy-manifest.json\` for routes, database tables, required environment variable names, SEO files, and maintenance commands.

## Quick maintenance

- Verify settings before starting: \`npx kreft deploy:check --json\`
- Run database migrations: \`npm run migrate\` (or set \`KREFT_MIGRATE_ON_START=true\` for a single-process host)
- Start the production server: \`npm start\` (\`node server.js\`, entry file for Hostinger \`hbuilds\`, GoDaddy, cPanel, pm2, Docker)
- Health check endpoint: \`GET /up\` → \`{"status":"ok","version":"…","database":"ok"}\`
- Inspect logs: \`npx kreft log --lines 50\` (startup failures are also written to \`backend/storage/logs/startup.log\`)
- Clear caches / SSR pages: \`npx kreft optimize:clear\` (\`cache:clear\` + \`view:clear\`)
- Maintenance mode: \`npx kreft down\` / \`npx kreft up\`

## Public SEO & AI discovery

- \`public/sitemap.xml\`, \`public/robots.txt\`, and \`public/llms.txt\` are generated automatically at build time.
- When served via \`node server.js\` with a real \`APP_URL\`, local build URLs (\`http://localhost:8000\`) are rewritten to \`APP_URL\` automatically.

## Rules

- Never edit compiled files in \`public/\`: rebuild from the source project with \`kreft build\`.
- Never print, commit, or expose \`.env\`, \`backend/storage/\`, or database files (\`*.db\`, \`*.sqlite\`).
- Never delete \`.env\`, \`backend/storage/\`, \`node_modules/\`, or live SQLite databases during redeploys.
`;

// → { dir, files } or null when there is nothing to deploy (no backend)
function writeDeploy({ project, frontend, backend, dist, out, kreftVersion, seoInfo = null, log = console.log }) {
  const target = out || path.join(project, 'deploy');
  const inside = (a, b) => a === b || a.startsWith(b + path.sep);
  if (inside(target, frontend) || inside(target, backend) || inside(dist, target) || target === project) {
    throw new Error(`The deploy folder (${target}) must not be the project, or inside frontend/, backend/ or dist/.`);
  }
  // only ever clear a folder this command made, and never the app's settings and data (see keptOnRebuild)
  let kept = [];
  if (fs.existsSync(target)) {
    if (!fs.existsSync(path.join(target, MARKER))) throw new Error(`${path.relative(process.cwd(), target) || target}/ exists and was not made by kreft build. Move it away, or skip this step with --no-deploy.`);
    kept = clearForRebuild(target);
  }
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(target, MARKER), 'Made by kreft build: every build writes this folder again, and keeps .env, the databases, backend/storage/, node_modules/, public/.well-known/ and public/storage.\n');

  let files = 0;
  // public/: the built site as it is
  files += copyTree(dist, path.join(target, 'public'), { plain: true });
  // backend/: as it is, without what stays on this computer
  files += copyTree(backend, path.join(target, 'backend'));
  for (const d of ['app/public', 'framework', 'logs', 'cache']) {
    const dir = path.join(target, 'backend', 'storage', d);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, '.gitkeep'), '');
  }
  // the project's other server-side parts
  for (const d of ['lang', 'server']) if (fs.existsSync(path.join(project, d)) && !inside(path.join(project, d), frontend)) files += copyTree(path.join(project, d), path.join(target, d));
  const pkgText = packageJson(project, kreftVersion);
  const deployPkg = JSON.parse(pkgText);
  for (const f of ['kreftjs.config.json', 'tsconfig.json']) {
    if (fs.existsSync(path.join(project, f))) { fs.copyFileSync(path.join(project, f), path.join(target, f)); files++; }
  }
  if (fs.existsSync(path.join(project, 'package-lock.json')) && lockfileMatches(project, deployPkg)) {
    fs.copyFileSync(path.join(project, 'package-lock.json'), path.join(target, 'package-lock.json'));
    files++;
  }
  fs.writeFileSync(path.join(target, 'package.json'), pkgText);
  fs.writeFileSync(path.join(target, '.env.example'), envExample(project));
  const name = (() => { try { return JSON.parse(fs.readFileSync(path.join(target, 'package.json'), 'utf8')).name; } catch (_) { return null; } })() || path.basename(project);
  const safe = String(name).replace(/^@[^/]+\//, '').replace(/[^A-Za-z0-9._-]+/g, '-') || 'app';
  const esm = /"type"\s*:\s*"module"/.test(fs.readFileSync(path.join(target, 'package.json'), 'utf8'));
  fs.writeFileSync(path.join(target, 'README.md'), readme(safe));
  fs.writeFileSync(path.join(target, 'AGENTS.md'), deployAgentsMd(safe));
  fs.writeFileSync(path.join(target, 'CLAUDE.md'), '@AGENTS.md\n');
  fs.writeFileSync(path.join(target, 'deploy-manifest.json'), deployManifest({ project, target, pkg: deployPkg, kreftVersion, seoInfo }));
  fs.writeFileSync(path.join(target, 'server.js'), serverJs(esm));
  fs.writeFileSync(path.join(target, '.htaccess'), rootHtaccess(fs.existsSync(path.join(target, 'public')) ? fs.readdirSync(path.join(target, 'public')) : []));
  for (const d of ['backend', 'lang', 'server']) if (fs.existsSync(path.join(target, d))) fs.writeFileSync(path.join(target, d, '.htaccess'), denyAll);
  fs.writeFileSync(path.join(target, 'Dockerfile'), dockerfile());
  fs.writeFileSync(path.join(target, '.dockerignore'), dockerignore());
  fs.writeFileSync(path.join(target, 'ecosystem.config.cjs'), ecosystem(safe));
  files += 11;
  log(`  Deploy:  ${path.relative(process.cwd(), target) || target}/  (public/ + backend/ + package.json + AGENTS.md + deploy-manifest.json, ${files} files): upload it, then npm install --omit=dev && node server.js  (kreft deploy:check deploy)`);
  if (kept.length) log(`  Kept:    ${kept.join(', ')}  (settings and data: a build never deletes them)`);
  return { dir: target, files, kept };
}

module.exports = { writeDeploy, envExample, rootHtaccess, serverJs, MARKER, keptOnRebuild };
