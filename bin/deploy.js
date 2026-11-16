/*
 * deploy/: the whole app, ready to upload to a Node.js host, in the same folders as the project (like a Laravel app).
 * kreft build writes it next to dist/ for a project with a backend (frontend/ + backend/routes/api.js):
 *
 *   deploy/
 *   ├── public/          the built website (dist/): the only folder a browser can reach
 *   ├── backend/         app/, routes/, config/, database/migrations + seeders, lang/ … as they are (not one file)
 *   │   └── storage/     empty folders: logs, cache, framework, app/public (uploads stay on the server)
 *   ├── lang/  server/  kreftjs.config.json   when the project has them
 *   ├── package.json     npm start = kreft serve public; npm run migrate; the project's dependencies + kreftjs
 *   ├── .env.example     the settings to fill in (never your .env: it holds your secrets)
 *   └── README.md        how to start it on the server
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
    fs.copyFileSync(src, dst);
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
  let url = process.env.DATABASE_URL || '';
  for (const f of ['.env', '.env.example']) {
    if (url) break;
    try { const m = fs.readFileSync(path.join(project, f), 'utf8').match(/^\s*DATABASE_URL\s*=\s*["']?([^"'\s#]+)/m); if (m) url = m[1]; } catch (_) {}
  }
  const kind = /^mysql|^mariadb/i.test(url) ? 'mysql' : /^postgres/i.test(url) ? 'postgres' : null;
  if (!kind) return [];
  const d = { ...DRIVERS[kind] };
  // the version this project already uses, when it has one installed
  try { d.version = '^' + JSON.parse(fs.readFileSync(path.join(project, 'node_modules', d.name, 'package.json'), 'utf8')).version; } catch (_) {}
  return [d];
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
    scripts: {
      start: 'kreft serve public',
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

const readme = (name) => `# ${name}: deploy

This folder is the whole app, ready for a Node.js host (made by \`kreft build\`; do not edit it, build again instead).

\`\`\`
public/      the website: point the domain here if your host serves files itself (it has .htaccess for Apache)
backend/     the server: routes, controllers, models, migrations (never reachable from a browser)
package.json npm start runs the app; npm run migrate creates the tables
.env.example the settings: copy it to .env and fill it in
\`\`\`

On the server:

\`\`\`bash
npm install --omit=dev        # installs kreftjs and your packages
cp .env.example .env          # then fill it in: APP_KEY (kreft key:generate), APP_URL, DATABASE_URL, MAIL_URL …
npm run migrate               # creates or updates the tables
npm start                     # kreft serve public (PORT in .env, default 8000)
\`\`\`

Background work: run \`npm run queue:work\` and \`npm run schedule:work\` as their own processes (pm2, systemd),
and set QUEUE_WORKER=off and SCHEDULER=off in .env so \`npm start\` does not run them as well.
Several processes or servers: BROADCAST_CONNECTION=redis and CACHE_STORE=redis.

Files people upload are kept in backend/storage/app on the server: keep that folder when you upload a new build.
`;

// → { dir, files } or null when there is nothing to deploy (no backend)
function writeDeploy({ project, frontend, backend, dist, out, kreftVersion, log = console.log }) {
  const target = out || path.join(project, 'deploy');
  const inside = (a, b) => a === b || a.startsWith(b + path.sep);
  if (inside(target, frontend) || inside(target, backend) || inside(dist, target) || target === project) {
    throw new Error(`The deploy folder (${target}) must not be the project, or inside frontend/, backend/ or dist/.`);
  }
  // only ever delete a folder this command made
  if (fs.existsSync(target)) {
    if (!fs.existsSync(path.join(target, MARKER))) throw new Error(`${path.relative(process.cwd(), target) || target}/ exists and was not made by kreft build. Move it away, or skip this step with --no-deploy.`);
    fs.rmSync(target, { recursive: true, force: true });
  }
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(target, MARKER), 'Made by kreft build: it deletes and writes this folder again on every build.\n');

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
  for (const f of ['kreftjs.config.json', 'package-lock.json', 'tsconfig.json']) {
    if (fs.existsSync(path.join(project, f))) { fs.copyFileSync(path.join(project, f), path.join(target, f)); files++; }
  }
  fs.writeFileSync(path.join(target, 'package.json'), packageJson(project, kreftVersion));
  fs.writeFileSync(path.join(target, '.env.example'), envExample(project));
  fs.writeFileSync(path.join(target, 'README.md'), readme(path.basename(project)));
  files += 3;
  log(`  Deploy:  ${path.relative(process.cwd(), target) || target}/  (public/ + backend/ + package.json, ${files} files): upload it, then npm install --omit=dev && npm start`);
  return { dir: target, files };
}

module.exports = { writeDeploy, envExample, MARKER };
