/*
 * Mobile apps (iOS and Android) for Kreft, with Capacitor.
 *
 *   kreft mobile:init            add Capacitor to this project (capacitor.config.json, package.json entries)
 *   kreft mobile:build [--android|--ios] [--api-url https://…]
 *                                build the site (relative base, PWA files), then `cap add` (first time) and `cap sync`
 *   kreft mobile:open [--android|--ios]    open Android Studio or Xcode
 *   kreft mobile:dev [--android|--ios]     run on a device or emulator with the dev server (live reload)
 *   kreft mobile:help
 *
 * The backend does not run inside the phone: --api-url sets the server the app talks to (written to .env
 * as PUBLIC_API_URL before the build). In the app: Kreftjs.api.setup({ base: Kreftjs.env.PUBLIC_API_URL, token: … }).
 */
const fs = require('fs');
const path = require('path');
const { start: spawn } = require('./win-spawn.js');

const CAP = '^7.0.0';
// the native plugins behind Kreftjs.native (device, haptics, files, share, network …). Each one is tiny; they only do something in the phone app.
const PLUGINS = ['app', 'device', 'haptics', 'network', 'share', 'status-bar', 'splash-screen', 'keyboard', 'filesystem', 'geolocation', 'clipboard', 'browser'];

function projectRoot(start = process.cwd()) {
  const lay = require('./layout.js').layout(start);
  return lay.split ? lay.project : start;
}

function readPkg(root) {
  try { return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')); } catch (_) { return null; }
}

// an app id like com.example.myapp, from the package name
function appId(name) {
  const slug = String(name || 'app').replace(/^@[^/]+\//, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  return 'com.example.' + (/^[a-z]/.test(slug) ? slug : 'app' + slug);
}

function configFor(root) {
  const pkg = readPkg(root) || {};
  const name = pkg.productName || pkg.name || path.basename(root);
  return {
    appId: appId(pkg.name || name),
    appName: String(name),
    webDir: 'dist',
    server: { androidScheme: 'https' },
    android: { adjustMarginsForEdgeToEdge: 'force' }, // Android 15+ draws apps under the status bar: keep the page below it
    backgroundColor: '#111827', // what shows in the strips around the bars (behind the status bar and the gesture bar): the colour of the bars
  };
}

// the mobile commands change package.json and write files, so they only run inside a Kreft app (one with an index.html)
function requireApp(dir) {
  const lay = require('./layout.js').layout(dir);
  const pkg = readPkg(dir);
  const isFramework = pkg && pkg.name === 'kreftjs' && fs.existsSync(path.join(dir, 'kreftjs.js')) && fs.existsSync(path.join(dir, 'bin', 'kreftjs.js'));
  if (isFramework || !fs.existsSync(path.join(lay.frontend, 'index.html'))) {
    console.error(`\n  This folder is not a Kreft app${isFramework ? ' (it is the Kreft framework itself)' : ' (no index.html here)'}:\n      ${dir}\n\n  Go into your app first, or make one:\n      kreft new my-app --mobile\n      cd my-app\n`);
    process.exit(1);
  }
}

// a short mobile section in the project's own README, so the next person knows the commands (added once)
function addReadmeSection(root) {
  const file = path.join(root, 'README.md');
  if (!fs.existsSync(file)) return;
  const txt = fs.readFileSync(file, 'utf8');
  if (/^## Mobile app/m.test(txt)) return;
  fs.appendFileSync(file, `${txt.endsWith('\n') ? '' : '\n'}
## Mobile app (iOS and Android)

\`\`\`bash
npm install
kreft mobile:run --android       # builds, installs and starts the app on an emulator or phone (--ios on a Mac)
kreft mobile:dev --android       # live reload, and the first-run setup (APP_KEY, storage link, migrations)
kreft mobile:setup               # the first-run setup alone
kreft mobile:icons logo.png      # the app icon (a 1024x1024 PNG);  kreft mobile:splash splash.png  for the splash screen
\`\`\`

The backend does not run inside the phone: build with \`--api-url https://your-server\` (for the Android emulator, \`http://10.0.2.2:8000\`).
Open \`/edge\` in the app to see every phone component. Everything is explained in the docs: https://kreftjs.com/docs#mobile-apps-ios-and-android
`);
}

function init(target) {
  const root = typeof target === 'string' ? target : projectRoot();
  if (typeof target !== 'string') requireApp(root); // kreft new passes its own new folder
  const cfgFile = path.join(root, 'capacitor.config.json');
  if (!fs.existsSync(cfgFile)) {
    fs.writeFileSync(cfgFile, JSON.stringify(configFor(root), null, 2) + '\n');
    console.log('  Wrote capacitor.config.json');
  }
  const pkgFile = path.join(root, 'package.json');
  const pkg = readPkg(root);
  if (pkg) {
    pkg.dependencies = { ...pkg.dependencies };
    pkg.devDependencies = { ...pkg.devDependencies };
    pkg.scripts = { ...pkg.scripts };
    let changed = false;
    const need = (obj, k, v) => { if (!obj[k]) { obj[k] = v; changed = true; } };
    need(pkg.dependencies, '@capacitor/core', CAP);
    need(pkg.dependencies, '@capacitor/android', CAP);
    need(pkg.dependencies, '@capacitor/ios', CAP);
    for (const n of PLUGINS) need(pkg.dependencies, '@capacitor/' + n, CAP);
    need(pkg.devDependencies, '@capacitor/cli', CAP);
    need(pkg.scripts, 'mobile:build', 'kreft mobile:build');
    need(pkg.scripts, 'mobile:android', 'kreft mobile:build --android');
    need(pkg.scripts, 'mobile:ios', 'kreft mobile:build --ios');
    if (changed) { fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n'); console.log('  Added Capacitor to package.json. Run:  npm install'); }
  }
  addReadmeSection(root);
  const ignore = path.join(root, '.gitignore');
  if (fs.existsSync(ignore)) {
    const txt = fs.readFileSync(ignore, 'utf8');
    const add = ['android/app/build', 'ios/App/Pods', 'ios/App/build'].filter((l) => !txt.includes(l));
    if (add.length) fs.appendFileSync(ignore, (txt.endsWith('\n') ? '' : '\n') + add.join('\n') + '\n');
  }
  // the UI kit (edge components, Kreftjs.native, edge.css). kreft new --mobile asks for the layout and gallery as well.
  if (typeof target !== 'string') { try { require('./mobile-ui.js').install(root, {}); } catch (e) { console.warn('  Could not add the phone UI kit: ' + e.message); } }
  console.log('\n  Mobile support is ready. Next:\n    npm install\n    kreft mobile:build --android --api-url https://your-server.example\n');
}

function platforms(args) {
  const p = ['android', 'ios'].filter((x) => args.includes('--' + x));
  return p;
}

function setApiUrl(root, url) {
  if (!/^https?:\/\/[^\s]+$/i.test(url)) { console.error('  --api-url must be a full address, like https://api.example.com'); process.exit(1); }
  const file = path.join(root, '.env');
  let txt = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const line = 'PUBLIC_API_URL=' + url;
  txt = /^PUBLIC_API_URL=.*$/m.test(txt) ? txt.replace(/^PUBLIC_API_URL=.*$/m, line) : txt + (txt && !txt.endsWith('\n') ? '\n' : '') + line + '\n';
  fs.writeFileSync(file, txt);
  console.log('  PUBLIC_API_URL=' + url + ' (in .env)');
  // A PUBLIC_API_URL set in the terminal would win over .env when the site is built. The address given on the command line is the one to use.
  if (process.env.PUBLIC_API_URL && process.env.PUBLIC_API_URL !== url) console.log(`  Note: this terminal has PUBLIC_API_URL=${process.env.PUBLIC_API_URL}. The address you gave is used instead.`);
  process.env.PUBLIC_API_URL = url;
}

// Capacitor 7 projects use Gradle 8.11: it needs Java 21 to build Android, and cannot start on Java 24 or newer
// ("Unsupported class file major version 69"). An older Java fails with "invalid source release: 21".
// So Android commands run with a Java from 21 to 23: the current one if it fits, else one found on this computer.
const JAVA_MIN = 21, JAVA_MAX = 23;
const javaFits = (n) => n >= JAVA_MIN && n <= JAVA_MAX;
function javaMajor(home) {
  const bin = home ? path.join(home, 'bin', process.platform === 'win32' ? 'java.exe' : 'java') : 'java';
  const r = require('child_process').spawnSync(bin, ['-version'], { encoding: 'utf8' });
  const m = /version "(\d+)(?:\.(\d+))?/.exec((r.stderr || '') + (r.stdout || ''));
  return m ? (m[1] === '1' ? Number(m[2]) : Number(m[1])) : 0;
}
function javaHomes() {
  const home = require('os').homedir();
  const out = [];
  // Java 21 that Gradle downloaded for itself, then installed JDKs, then the Java inside Android Studio
  const jdks = path.join(home, '.gradle', 'jdks');
  const dirs = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(d, e.name)); } catch (_) { return []; } };
  for (const vendor of dirs(jdks)) for (const jdk of dirs(vendor)) for (const sub of ['Contents/Home', '']) out.push(path.join(jdk, sub));
  if (process.platform === 'darwin') {
    for (const v of ['21', '22', '23']) {
      const r = require('child_process').spawnSync('/usr/libexec/java_home', ['-v', v], { encoding: 'utf8' });
      if (r.status === 0 && r.stdout.trim()) out.push(r.stdout.trim());
    }
  }
  out.push('/usr/lib/jvm/java-21-openjdk-amd64', '/usr/lib/jvm/java-21-openjdk', '/usr/lib/jvm/temurin-21-jdk-amd64',
    'C:\\Program Files\\Eclipse Adoptium\\jdk-21', 'C:\\Program Files\\Java\\jdk-21');
  out.push('/Applications/Android Studio.app/Contents/jbr/Contents/Home', 'C:\\Program Files\\Android\\Android Studio\\jbr',
    '/opt/android-studio/jbr', path.join(home, 'android-studio', 'jbr'));
  return out;
}
function findJava21() {
  return javaHomes().find((c) => fs.existsSync(path.join(c, 'bin')) && javaFits(javaMajor(c))) || null;
}
// Write org.gradle.java.home into android/gradle.properties, so Gradle uses a fitting Java from any terminal and from Android Studio,
// whatever JAVA_HOME says. Never changes a line the person wrote.
// The strips behind the status bar and the gesture bar show the Android window background (white by default): make it dark, like the bars.
// Only added once: if you set your own android:windowBackground in styles.xml it is left alone.
function darkWindowBackground(root, color = '#111827') {
  const f = path.join(root, 'android', 'app', 'src', 'main', 'res', 'values', 'styles.xml');
  if (!fs.existsSync(f)) return false;
  const x = fs.readFileSync(f, 'utf8');
  if (x.includes('android:windowBackground')) return false;
  const y = x.replace(/(<style name="AppTheme\.NoActionBar"[^>]*>)/, `$1\n        <item name="android:windowBackground">${color}</item>`);
  if (y === x) return false;
  fs.writeFileSync(f, y);
  return true;
}

function pinGradleJava(root, home) {
  const file = path.join(root, 'android', 'gradle.properties');
  if (!home || !fs.existsSync(file)) return false;
  const txt = fs.readFileSync(file, 'utf8');
  if (/^\s*org\.gradle\.java\.home\s*=/m.test(txt)) return false;
  fs.appendFileSync(file, `${txt.endsWith('\n') ? '' : '\n'}\n# Gradle runs on Java ${javaMajor(home) || 21} (Capacitor 7 needs 21 to 23). Added by kreft; change it if you like.\norg.gradle.java.home=${home.replace(/\\/g, '/')}\n`);
  console.log('  Gradle will use Java ' + (javaMajor(home) || 21) + ' (written to android/gradle.properties)');
  return true;
}
let javaEnv = null;
function androidEnv() {
  if (javaEnv) return javaEnv;
  javaEnv = {};
  if (javaFits(javaMajor(process.env.JAVA_HOME))) return javaEnv;
  const found = findJava21();
  if (found) {
    javaEnv = { JAVA_HOME: found, PATH: path.join(found, 'bin') + path.delimiter + (process.env.PATH || '') };
    console.log(`  Using Java ${javaMajor(found)} from ${found}`);
  } else {
    console.warn('\n  Android builds need a Java from 21 to 23 (Capacitor 7 / Gradle 8.11): older and newer ones fail.\n  Install Java 21, then run again:  brew install --cask temurin@21   (or from https://adoptium.net)\n  Or point to it yourself:  export JAVA_HOME="/path/to/jdk-21"\n');
  }
  return javaEnv;
}

function run(cmd, args, cwd) {
  return new Promise((resolve) => {
    const android = args.includes('android') || args.includes('--android');
    const p = spawn(cmd, args, { cwd, stdio: 'inherit', env: { ...process.env, ...(android ? androidEnv() : {}) } });
    p.on('error', (e) => { console.error('  Could not run ' + cmd + ': ' + e.message); resolve(1); });
    p.on('exit', (c) => resolve(c || 0));
  });
}

function capBin(root) {
  const bin = path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'cap.cmd' : 'cap');
  return fs.existsSync(bin) ? bin : null;
}

const RETIRE_SW = `// Written by kreft mobile:build. A phone app has no service worker; this one only removes a worker an older build left behind.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
    .then(() => self.registration.unregister())
    .then(() => self.clients.matchAll({ type: 'window' }))
    .then((all) => all.forEach((c) => c.navigate(c.url))));
});
`;

async function build(args = [], opts = {}) {
  const root = projectRoot();
  requireApp(root);
  if (!fs.existsSync(path.join(root, 'capacitor.config.json'))) { console.log('  Capacitor is not set up yet. Initializing…'); init(root); }
  const i = args.indexOf('--api-url');
  if (i >= 0) setApiUrl(root, args[i + 1] || '');
  const plats = platforms(args);

  console.log('\n  Step 1: Building the site (relative base)…');
  const kreftCli = path.join(__dirname, 'kreftjs.js');
  const code = await run(process.execPath, [kreftCli, 'build', '--base', './', '--no-deploy', '--no-htaccess', '--target', 'mobile'], root);
  if (code) { console.error('  Build failed with code ' + code); process.exit(code); }
  // A phone app ships its files inside the app, so it needs no service worker (one would keep serving the old files after an update).
  // This sw.js is only for phones that still have the worker an older build registered: it clears its caches and removes itself.
  const distDir = path.join(root, 'dist');
  if (fs.existsSync(distDir)) fs.writeFileSync(path.join(distDir, 'sw.js'), RETIRE_SW);

  const cap = capBin(root);
  if (!cap) { console.error('\n  Capacitor is not installed. Run:  npm install\n'); process.exit(1); }
  for (const p of plats.length ? plats : ['android', 'ios']) {
    if (!plats.length && !fs.existsSync(path.join(root, p))) continue; // no flag: sync only the platforms that exist
    if (!fs.existsSync(path.join(root, p))) {
      console.log(`\n  Adding ${p}…`);
      const c = await run(cap, ['add', p], root);
      if (c) process.exit(c);
    }
  }
  if (fs.existsSync(path.join(root, 'android'))) { pinGradleJava(root, androidEnv().JAVA_HOME); darkWindowBackground(root); }
  console.log('\n  Step 2: Copying the build into the native projects…');
  const c = await run(cap, ['sync', ...plats], root);
  if (c) process.exit(c);
  if (!opts.quiet) console.log('\n  Done. Open the native project:  kreft mobile:open --android   (or --ios)\n');
}

// kreft mobile:run [--android|--ios] [--target id] [--api-url …]: build, then install and start the app on an emulator or phone
async function runApp(args = []) {
  const root = projectRoot();
  requireApp(root);
  const plat = platforms(args)[0] || 'android';
  const flags = args.filter((a, i) => a !== '--target' && args[i - 1] !== '--target' && !['--android', '--ios'].includes(a));
  await build([...flags, '--' + plat], { quiet: true });
  const cap = capBin(root);
  if (!cap) { console.error('\n  Capacitor is not installed. Run:  npm install\n'); process.exit(1); }
  console.log(`\n  Step 3: Installing and starting the app (${plat === 'ios' ? 'iOS Simulator or iPhone' : 'Android emulator or phone'})…`);
  if (plat === 'android') console.log('  (No emulator running? Capacitor lists them and starts the one you choose.)');
  const target = pickTarget(args, plat);
  const c = await run(cap, ['run', plat, ...(target ? ['--target', target] : [])], root);
  if (c) { console.error('\n  The app did not start. If the error mentions Java, run:  kreft mobile:help   and read the Java note in the docs.\n'); process.exit(c); }
  console.log('\n  The app is running. After you change your code, run the same command again (or use kreft mobile:dev for live reload).\n');
}

async function open(args = []) {
  const root = projectRoot();
  requireApp(root);
  const cap = capBin(root);
  if (!cap) { console.error('\n  Capacitor is not installed. Run:  npm install\n'); process.exit(1); }
  process.exit(await run(cap, ['open', platforms(args)[0] || 'android'], root));
}

// ---- a free port, and the one running emulator or phone: no questions when there is nothing to choose ----
// Is something already answering on this port? (Binding 0.0.0.0 can succeed on macOS even when another server holds localhost:PORT.)
function answers(port) {
  const net = require('net');
  const one = (host) => new Promise((resolve) => {
    const c = net.connect({ port, host });
    const done = (v) => { c.destroy(); resolve(v); };
    c.setTimeout(500, () => done(false));
    c.once('connect', () => done(true));
    c.once('error', () => done(false));
  });
  return Promise.all([one('127.0.0.1'), one('::1')]).then((r) => r.some(Boolean));
}
function freePort(start, tries = 20) {
  const net = require('net');
  return new Promise((resolve) => {
    const attempt = async (p, left) => {
      const next = () => (left > 0 ? attempt(p + 1, left - 1) : resolve(start));
      if (await answers(p)) return next();
      const srv = net.createServer();
      srv.once('error', next);
      srv.once('listening', () => srv.close(() => resolve(p)));
      srv.listen(p, '0.0.0.0');
    };
    attempt(start, tries);
  });
}
function adbBin() {
  const home = require('os').homedir();
  const sdk = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, path.join(home, 'Library', 'Android', 'sdk'), path.join(home, 'Android', 'Sdk'), path.join(home, 'AppData', 'Local', 'Android', 'Sdk')].filter(Boolean);
  const exe = process.platform === 'win32' ? 'adb.exe' : 'adb';
  return sdk.map((d) => path.join(d, 'platform-tools', exe)).find((f) => fs.existsSync(f)) || 'adb';
}
function runningAndroid() {
  const r = require('child_process').spawnSync(adbBin(), ['devices'], { encoding: 'utf8' });
  if (r.error || r.status !== 0) return [];
  return String(r.stdout).split('\n').slice(1).map((l) => /^(\S+)\s+device\b/.exec(l)).filter(Boolean).map((m) => m[1]);
}
// --target id wins; with exactly one running Android device that one is used; otherwise Capacitor asks
function pickTarget(args, plat) {
  const i = args.indexOf('--target');
  if (i >= 0 && args[i + 1]) return args[i + 1];
  if (plat === 'android') {
    const d = runningAndroid();
    if (d.length === 1) { console.log(`  Using the running device: ${d[0]}`); return d[0]; }
  }
  return null;
}

// ---- first-run setup: key:generate, storage:link, migrate. Safe to run again: each step does something only when it is needed.
// A good APP_KEY is never replaced (key:generate would log every user out), and the key is never printed.
function appKeyState(envText) {
  if (envText == null) return 'no-file';
  const m = /^APP_KEY=(.*)$/m.exec(envText);
  const v = m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
  return v.length >= 16 ? 'ok' : 'missing';
}
function setupApp(root) {
  const lay = require('./layout.js').layout(root);
  const has = (p) => fs.existsSync(p);
  if (!has(path.join(root, '.env')) && !has(path.join(root, '.env.example')) && !has(lay.backend === root ? path.join(root, 'app') : lay.backend)) {
    return [{ name: 'setup', ok: true, text: 'no backend in this app: nothing to set up' }];
  }
  const kreft = path.join(__dirname, 'kreftjs.js');
  const call = (args) => require('child_process').spawnSync(process.execPath, [kreft, ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  const tail = (r) => String((r.stderr || '') + (r.stdout || '')).replace(/base64:[A-Za-z0-9+/=]+/g, 'base64:…').trim().split('\n').slice(-3).join(' | ');
  const out = [];

  const envFile = path.join(root, '.env');
  const state = appKeyState(has(envFile) ? fs.readFileSync(envFile, 'utf8') : null);
  if (state === 'ok') out.push({ name: 'key', ok: true, text: 'APP_KEY is set' });
  else {
    const r = call(['key:generate']);
    out.push(r.status === 0 ? { name: 'key', ok: true, text: 'APP_KEY created in .env' } : { name: 'key', ok: false, text: 'key:generate failed: ' + tail(r) });
  }

  const l = call(['storage:link']);
  out.push(l.status !== 0 ? { name: 'storage', ok: false, text: 'storage:link failed: ' + tail(l) }
    : { name: 'storage', ok: true, text: /LINKED/.test(l.stdout) ? 'storage linked (public files)' : 'storage already linked' });

  const m = call(['migrate']);
  const ran = /(\d+) migrations? ran/.exec(m.stdout || '');
  out.push(m.status !== 0 ? { name: 'migrate', ok: false, text: 'migrate failed: ' + tail(m) }
    : { name: 'migrate', ok: true, text: ran ? `database: ${ran[1]} migration${ran[1] === '1' ? '' : 's'} ran` : 'database is up to date' });
  return out;
}
function setup(args = []) {
  const root = projectRoot();
  requireApp(root);
  console.log('\n  First-run setup');
  const steps = setupApp(root);
  for (const s of steps) console.log(`    ${s.ok ? '✔' : '✖'} ${s.text}`);
  console.log('');
  if (steps.some((s) => !s.ok)) process.exitCode = 1;
  return steps;
}

// How the app reaches the dev server while you work:
//   usb  an Android phone or emulator that adb can see: `adb reverse` makes the phone's localhost:PORT lead to this computer, through the
//        cable. No Wi-Fi is needed, it works behind any firewall, and the dev server listens on this computer only.
//   lan  iOS, no device connected yet, or --lan: this computer's address on the Wi-Fi (10.0.2.2 for an emulator); the server is shared on the network.
function liveMode({ plat, devices = [], ip = null, target = null, lan = false }) {
  if (plat === 'android' && !lan && devices.length) return { kind: 'usb', host: 'localhost', bind: [] };
  const host = target && /^emulator-/.test(target) ? '10.0.2.2' : (ip ? ip.address : 'localhost');
  return { kind: 'lan', host, bind: ['--host', '0.0.0.0'] };
}
function adbRun(id, args) {
  const r = require('child_process').spawnSync(adbBin(), ['-s', id, ...args], { encoding: 'utf8' });
  return !r.error && r.status === 0;
}
const adbReverse = (id, port) => adbRun(id, ['reverse', `tcp:${port}`, `tcp:${port}`]);
const adbUnreverse = (id, port) => adbRun(id, ['reverse', '--remove', `tcp:${port}`]);

async function dev(args = []) {
  const root = projectRoot();
  requireApp(root);
  const cap = capBin(root);
  if (!cap) { console.error('\n  Capacitor is not installed. Run:  npm install\n'); process.exit(1); }
  const plat = platforms(args)[0] || 'android';
  if (!args.includes('--no-setup')) { console.log('\n  First-run setup (skip with --no-setup)'); for (const st of setupApp(root)) console.log(`    ${st.ok ? '✔' : '✖'} ${st.text}`); }
  // a new app has no android/ or ios/ yet, and `cap run` needs the project and a built dist/: prepare them once (the same steps as mobile:build)
  if (!fs.existsSync(path.join(root, plat)) || !fs.existsSync(path.join(root, 'dist', 'index.html'))) {
    console.log(`\n  The ${plat} project is not ready yet: preparing it (once)…`);
    await build(['--' + plat], { quiet: true });
  }
  if (fs.existsSync(path.join(root, 'android'))) { pinGradleJava(root, androidEnv().JAVA_HOME); darkWindowBackground(root); }
  const wanted = Number(process.env.PORT) || 8000;
  const port = String(await freePort(wanted));
  if (Number(port) !== wanted) console.log(`  Port ${wanted} is busy: using ${port}`);
  const ip = Object.values(require('os').networkInterfaces()).flat().find((n) => n && n.family === 'IPv4' && !n.internal);
  const target = pickTarget(args, plat);
  const devices = plat === 'android' ? runningAndroid() : [];
  const lan = args.includes('--lan');
  let mode = liveMode({ plat, devices, ip, target, lan });
  const reversed = [];
  if (mode.kind === 'usb') {
    for (const d of (target && devices.includes(target) ? [target] : devices)) if (adbReverse(d, port)) reversed.push(d); // --target: only that device
    if (!reversed.length) mode = liveMode({ plat, devices: [], ip, target, lan }); // adb would not open the tunnel: use the network instead
  }
  if (mode.kind === 'usb') console.log(`  Dev server: http://localhost:${port}  (${reversed.join(', ')} reaches this computer through the USB cable: no Wi-Fi needed, and the server is not open to your network)`);
  else console.log(`  Dev server: http://${mode.host}:${port}  (${mode.host === '10.0.2.2' ? 'how the emulator reaches this computer' : 'the phone must be on the same Wi-Fi as this computer'}; the server is open to your network)`);
  // on the network the server must also answer the names the phone uses (10.0.2.2 is how the Android emulator names this computer)
  const allowed = [ip && ip.address, '10.0.2.2', process.env.KREFT_ALLOWED_HOSTS].filter(Boolean).join(',');
  const server = spawn(process.execPath, [path.join(__dirname, 'kreftjs.js'), 'dev', '--seed', ...mode.bind, '--port', port], { cwd: root, stdio: 'inherit', env: { ...process.env, PORT: port, KREFT_TARGET: 'mobile', ...(mode.kind === 'lan' ? { KREFT_ALLOWED_HOSTS: allowed } : {}) } });
  // Capacitor's deploy can restart adb, which drops the USB tunnel: keep it open, and restart the app once if it had to be re-opened
  let keeper = null;
  let appPkg = null;
  try { appPkg = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8')).appId; } catch (_) { /* no config */ }
  if (reversed.length) {
    const has = (d) => { const r = require('child_process').spawnSync(adbBin(), ['-s', d, 'reverse', '--list'], { encoding: 'utf8' }); return !r.error && r.stdout.includes(`tcp:${port}`); };
    keeper = setInterval(() => {
      for (const d of reversed) {
        if (has(d)) continue;
        if (adbReverse(d, port) && appPkg) adbRun(d, ['shell', 'am', 'start', '-S', '-n', `${appPkg}/.MainActivity`]);
      }
    }, 2000);
  }
  const cleanup = () => { if (keeper) clearInterval(keeper); try { server.kill('SIGTERM'); } catch (_) {} for (const d of reversed) adbUnreverse(d, port); };
  const stop = () => { cleanup(); process.exit(0); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
  const c = await run(cap, ['run', plat, '--live-reload', '--host', mode.host, '--port', port, ...(target ? ['--target', target] : [])], root);
  cleanup();
  process.exit(c);
}

// ---- app icon and splash screen: kreft mobile:icons logo.png --bg "#ffffff"   kreft mobile:splash splash.png --bg "#ffffff" --dark-bg "#000000"
// Uses Capacitor's own asset tool (npx @capacitor/assets), which makes every size for Android and iOS from one picture.
function pngSize(file) {
  const b = fs.readFileSync(file);
  if (b.length < 24 || b.readUInt32BE(0) !== 0x89504e47 || b.toString('ascii', 12, 16) !== 'IHDR') return null; // not a PNG
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}
function assetPlan(kind, args, root) {
  const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
  const image = args.find((a, i) => !a.startsWith('-') && !['--bg', '--dark-bg'].includes(args[i - 1]));
  const bg = flag('--bg'), darkBg = flag('--dark-bg');
  const colour = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i;
  for (const c of [bg, darkBg]) if (c && !colour.test(c)) throw new Error(`Colours look like "#ffffff" (got "${c}").`);
  if (!image) throw new Error(`Give the picture: kreft mobile:${kind} path/to/${kind === 'icons' ? 'icon' : 'splash'}.png`);
  const from = path.resolve(image);
  if (!fs.existsSync(from)) throw new Error(`${image} does not exist.`);
  const size = pngSize(from);
  if (!size) throw new Error(`${image} must be a PNG picture.`);
  const need = kind === 'icons' ? 1024 : 2732;
  const warnings = [];
  if (size.width < need || size.height < need) warnings.push(`${image} is ${size.width}x${size.height}; ${need}x${need} gives the sharpest result.`);
  if (size.width !== size.height) warnings.push(`${image} is not square; it will be cropped.`);
  const names = kind === 'icons' ? ['icon-only.png', 'icon-foreground.png'] : ['splash.png', ...(darkBg ? ['splash-dark.png'] : [])];
  const cli = ['--yes', '@capacitor/assets', 'generate', ...['android', 'ios'].filter((p) => fs.existsSync(path.join(root, p))).map((p) => '--' + p)];
  if (kind === 'icons') { if (bg) cli.push('--iconBackgroundColor', bg); if (darkBg) cli.push('--iconBackgroundColorDark', darkBg); }
  else { if (bg) cli.push('--splashBackgroundColor', bg); if (darkBg) cli.push('--splashBackgroundColorDark', darkBg); }
  return { from, names, cli, warnings };
}
async function assetsCmd(kind, args = []) {
  const root = projectRoot();
  requireApp(root);
  let plan;
  try { plan = assetPlan(kind, args, root); } catch (e) { console.error('\n  ' + e.message + '\n'); process.exit(1); }
  if (plan.cli.length === 3) { console.error('\n  There is no android/ or ios/ folder yet. Run:  kreft mobile:build --android\n'); process.exit(1); }
  plan.warnings.forEach((w) => console.warn('  ' + w));
  const dir = path.join(root, 'assets');
  fs.mkdirSync(dir, { recursive: true });
  for (const n of plan.names) fs.copyFileSync(plan.from, path.join(dir, n));
  console.log(`  Copied the picture to assets/${plan.names.join(', assets/')}`);
  const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const c = await run(npx, plan.cli, root);
  if (c) { console.error('\n  The icon tool failed (it needs the internet the first time).\n'); process.exit(c); }
  console.log(`\n  Done. The ${kind === 'icons' ? 'app icons' : 'splash screens'} are in android/ and ios/. Build again:  kreft mobile:build --android\n`);
}

function help() {
  console.log(`
  Mobile apps (iOS and Android) with Capacitor

    kreft new my-app --mobile          a new project with mobile support
    kreft mobile:init                  add Capacitor to this project
    kreft mobile:build --android       build the site and sync it into android/   (--ios for iOS; no flag: both that exist)
    kreft mobile:build --api-url https://api.example.com
    kreft mobile:release --android --api-url https://api.example.com --create-keystore   a signed .apk and .aab (--ios, --harmony: see kreft mobile:release --help)
                                       the address of your server (the backend does not run inside the phone)
    kreft mobile:run --android         build, then install and start the app on an emulator or phone (--ios; --target <id> picks the device)
    kreft mobile:dev --android         live reload: the phone reaches your computer through the USB cable (--lan: through the Wi-Fi instead)
    kreft mobile:setup                 first-run setup: APP_KEY (key:generate), storage:link and migrate; safe to run again
    kreft mobile:open --android        open Android Studio (--ios: Xcode)
    kreft mobile:icons logo.png --bg "#ffffff"     make the app icon in every size (a 1024x1024 PNG)
    kreft mobile:splash splash.png --bg "#ffffff" --dark-bg "#000000"     make the splash screen (a 2732x2732 PNG)
    kreft mobile:ui [--layout] [--gallery]    add the edge components, Kreftjs.native and edge.css to this app
    kreft mobile:dev --android         run on a device or emulator with live reload

  Also: kreft build --pwa makes a normal website installable and usable offline (manifest.webmanifest + sw.js).
`);
}

module.exports = { darkWindowBackground, liveMode, adbReverse, adbUnreverse, freePort, pickTarget, runningAndroid, RETIRE_SW, PLUGINS, appKeyState, setupApp, setup, pinGradleJava, run: runApp, pngSize, assetPlan, init, icons: (a) => assetsCmd('icons', a), splash: (a) => assetsCmd('splash', a), build, open, dev, help, appId, configFor, androidEnv, javaMajor, findJava21 };
