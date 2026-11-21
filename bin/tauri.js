/*
 * Tauri Desktop Support for Kreft (Tauri 2)
 *
 * Commands:
 *   kreft add tauri      Add Tauri to this project: config/tauri.config.js, src-tauri/, scripts, packages (npm install)
 *   kreft tauri:init     The same without installing the packages (alias: kreft make:tauri)
 *   kreft tauri:dev      Run the app in a Tauri window (hidden dev server, no browser)   (alias: kreft tauri)
 *   kreft tauri:build    Build the static bundle (kreft build) and make the installers (tauri build)
 *   kreft tauri:sync     Write src-tauri/ from config/tauri.config.js (dev and build do it by themselves)
 *   kreft tauri:config   Check config/tauri.config.js and print the final settings (--json)
 *   kreft tauri:keys     Make the key pair that signs updates (private key in ~/.tauri/, public key in src-tauri/)
 *   kreft tauri:ci       Write .github/workflows/tauri-release.yml: installers for macOS, Windows and Linux on a release
 *
 * CLI flag:
 *   kreft new my-app --tauri
 *
 * Tauri uses the system web view instead of shipping a browser, so installers are small. It needs Rust (https://rustup.rs).
 * Every setting is in config/tauri.config.js. tauri.conf.json, the capabilities and src/kreft_generated.rs are written
 * from it (see bin/desktop/tauri-adapter.js): they are not edited.
 */
const fs = require('fs');
const path = require('path');
const { start: spawn, runSync } = require('./win-spawn.js');
const desktop = require('./desktop/config.js');
const adapter = require('./desktop/tauri-adapter.js');
const { defaultOf, SCHEMA } = require('./desktop/schema.js');

function getProjectRoot(start = process.cwd()) {
  const lay = require('./layout.js').layout(start);
  return lay.split ? lay.project : start;
}

const TAURI_CLI_VERSION = '^2.4.0'; // 2.4: build.removeUnusedCommands

// Adds the files and package.json entries. Files that exist are never overwritten (the generated ones are written again
// by tauri:dev and tauri:build, from config/tauri.config.js).
function init(args = []) {
  const target = typeof args === 'string' ? args : (args[0] && !args[0].startsWith('-') ? args[0] : process.cwd());
  const root = getProjectRoot(target);
  const pkgFile = path.join(root, 'package.json');
  if (!fs.existsSync(pkgFile)) {
    console.error('  No package.json found. Run this inside a Kreft project.');
    process.exit(1);
  }
  const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
  const created = [];

  if (!desktop.configFile(root, 'tauri')) {
    const file = path.join(root, 'config', 'tauri.config.js');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, desktop.template('tauri', desktop.isEsmProject(root)));
    created.push('config/tauri.config.js');
  }

  // The native files. On a first run they come from the default settings; tauri:dev and tauri:build write them again from the real file.
  const fresh = !fs.existsSync(path.join(root, 'src-tauri', 'tauri.conf.json'));
  let notes = [];
  if (fresh) {
    const c = desktop.derive(defaultOf(SCHEMA, 'tauri'), pkg);
    notes = adapter.sync(root, c);
    created.push('src-tauri/tauri.conf.json', 'src-tauri/Cargo.toml', 'src-tauri/src/main.rs', 'src-tauri/src/kreft_generated.rs', 'src-tauri/capabilities/default.json');
  }

  // The icon source: replace build/icon.png with your own (square PNG, 1024x1024 is best). `tauri icon` makes every size from it.
  if (require('./app-icon.js').ensureIcon(root).made) created.push('build/icon.png');

  pkg.scripts = pkg.scripts || {};
  pkg.scripts['tauri'] = 'kreft tauri';
  pkg.scripts['tauri:dev'] = 'kreft tauri:dev';
  pkg.scripts['tauri:build'] = 'kreft tauri:build';
  pkg.devDependencies = pkg.devDependencies || {};
  if (!pkg.devDependencies['@tauri-apps/cli']) pkg.devDependencies['@tauri-apps/cli'] = TAURI_CLI_VERSION;
  fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n');

  console.log(`
  Tauri configured for Kreft:
${created.map((f) => '    CREATED  ' + f).join('\n') || '    (already set up, nothing overwritten)'}
    UPDATED  package.json  (scripts: tauri, tauri:dev, tauri:build)
${notes.map((n) => '    NOTE     ' + n).join('\n')}

  Every setting (window, menu, DevTools, security, tray, plugins, shortcuts, updates, installers) is in config/tauri.config.js.
  In a page, window.kreftDesktop has the desktop functions; your Rust commands are kreftDesktop.commands.<name>(…).
  Next:
    Install Rust            https://rustup.rs  (Tauri compiles a small Rust program)
    npm install             (installs @tauri-apps/cli)
    kreft tauri:dev         (start the dev server & open the desktop window)
    kreft tauri:build       (build the installers)
`);
}

function help() {
  console.log(`
  Desktop apps with Tauri (installers are small: the system web view is used, no browser is shipped)

    kreft add tauri       Add Tauri to this project: config/tauri.config.js, src-tauri/, scripts, packages
        --force           Replace an existing config/tauri.config.js (without it, you are asked; never replaced silently)
        --no-install      Do not run npm install
    kreft tauri:init      Like add, without npm install (alias: kreft make:tauri)
    kreft tauri:dev       Open the app in a desktop window (alias: kreft tauri); --port N to choose the dev port
        --devtools[=detach]  Open DevTools at start    --no-devtools   Do not
        --menu=hidden|visible                         The window menu
        --set group.option=value                      Change any setting for this run, like --set window.width=1000
    kreft tauri:build     Build and make installers for this computer's system
                          (--debug, --bundles dmg|app|nsis|msi|deb|rpm|appimage, --target <rust-triple>)
    kreft tauri:sync      Write src-tauri/ from config/tauri.config.js (dev and build do it by themselves)
    kreft tauri:config    Check config/tauri.config.js and print the final settings (--json for machines)
    kreft tauri:keys      Make the key pair that signs updates (--no-password, --force to replace it)
    kreft tauri:ci        Write a GitHub Actions workflow: installers for macOS, Windows and Linux on a draft release

  Settings    config/tauri.config.js: app, window, menu, contextMenu, devtools, webview, security, tray, notifications,
              updates, packaging, plugins, shortcuts, deepLinks, backend. Last wins: defaults, kreftjs.config.json ("desktop"), the file, environment
              (KREFT_TAURI_WINDOW_WIDTH=1000), command line (--set window.width=1000).
              tauri.conf.json, the capabilities and src/kreft_generated.rs are written from it: do not edit them.
              Options this file lacks go in advanced.tauriConf.

  You need
    Rust and Cargo          https://rustup.rs
    Linux only              webkit2gtk and a few libraries: https://tauri.app/start/prerequisites/
    Windows                 WebView2 (already in Windows 10/11) and the Visual Studio C++ build tools

  Files
    config/tauri.config.js      your settings
    src-tauri/src/main.rs       your Rust code (optional); it calls kreft_generated::apply
    build/icon.png              the app icon (square PNG, 1024x1024 best); the sizes are made from it

  Plugins     plugins: ['dialog', 'clipboard', 'store', 'sql', 'fs', 'autostart', 'os', 'log', 'process', 'opener',
              'notification', 'window-state', 'single-instance', 'deep-link', 'global-shortcut']
              Kreft adds the crate, the .plugin(…) line and the permission; remove the word and they go.

  In a page   window.kreftDesktop (the same names as in Electron):
                getInfo() minimize() maximize() close() setTitle() setFullscreen() setAlwaysOnTop() startDragging()
                notify() showOpenDialog() showSaveDialog() showMessageBox() openExternal() copyText() readText()
                onMenu() onTray() onShortcut() onDeepLink() onSecondInstance() onUpdate() checkForUpdates() installUpdate()
                commands.greet('Ada')   every #[tauri::command] in src-tauri/src/, registered by Kreft, typed in
                                        src-tauri/kreft-desktop.d.ts; kreft check finds calls to commands that do not exist

  Releases    packaging.tauri.optimize 'size' (default) makes the smallest program; the sizes are printed after a build.
              Updates: kreft tauri:keys, then updates.enabled and updates.url; tauri:build writes latest.json.
              Signing: packaging.tauri.macSigningIdentity / APPLE_* variables, windowsCertificateThumbprint.
`);
}

function resolveTauriBinary(root) {
  const local = path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'tauri.cmd' : 'tauri');
  return fs.existsSync(local) ? local : null;
}

function hasCargo() {
  const r = runSync('cargo', ['--version'], { stdio: 'ignore' });
  return !r.error && r.status === 0;
}

// Rust is often installed but not on this terminal's PATH: rustup puts it in ~/.cargo/bin, and Homebrew's rustup is "keg-only"
// (/opt/homebrew/opt/rustup/bin) so a terminal started before the PATH line was added cannot see it. Look in those places
// and, when cargo is there, add the folder to the PATH of this command (and of tauri, which starts cargo).
function findRust() {
  if (hasCargo()) return true;
  const exe = process.platform === 'win32' ? 'cargo.exe' : 'cargo';
  const dirs = [
    path.join(require('os').homedir(), '.cargo', 'bin'),
    '/opt/homebrew/opt/rustup/bin',
    '/usr/local/opt/rustup/bin',
    '/opt/homebrew/bin',
    '/usr/local/bin',
  ];
  for (const d of dirs) {
    if (fs.existsSync(path.join(d, exe))) {
      process.env.PATH = d + path.delimiter + process.env.PATH;
      if (hasCargo()) { console.log(`  Using Rust from ${d} (it is not on this terminal's PATH).`); return true; }
    }
  }
  return false;
}

// Checks shared by dev and build. Returns the tauri binary, or exits with a clear message.
function prepare(root, c) {
  if (!fs.existsSync(path.join(root, 'src-tauri', 'tauri.conf.json'))) {
    console.log('  Tauri files not found. Initializing…');
    init(root);
  }
  // write src-tauri/ from config/tauri.config.js: tauri.conf.json, capabilities, kreft_generated.rs, the Cargo features
  for (const n of adapter.sync(root, c)) console.warn('  Note: ' + n);
  // A main.rs that still calls .invoke_handler(…) would replace what kreft_generated.rs registers: the window would
  // open with kreftDesktop's menu and DevTools (and the app's own commands) missing. Stop before minutes of compiling.
  const handler = require('./desktop/inspect.js').handlerProblem(root);
  if (handler) {
    console.error(`\n  ${handler.file}:${handler.line}  ${handler.message}\n  Fix: ${handler.fix}\n`);
    process.exit(1);
  }
  const bin = resolveTauriBinary(root);
  if (!bin) {
    console.error('\n  The Tauri command line is not installed. Run:  npm install   (or: kreft add -D @tauri-apps/cli)\n');
    process.exit(1);
  }
  if (!findRust()) {
    console.error(`
  Rust is not installed (cargo was not found).
    Install it:        https://rustup.rs   (or on a Mac: brew install rustup && rustup default stable)
    Then open a new terminal. If you installed it already, add it to your PATH:
      rustup from rustup.rs:   export PATH="$HOME/.cargo/bin:$PATH"
      rustup from Homebrew:    export PATH="/opt/homebrew/opt/rustup/bin:$PATH"   (put the line in ~/.zshrc)
    Check:             cargo --version
`);
    process.exit(1);
  }
  // Every icon size is made from the app icon. Tauri refuses to compile when one of the sizes in tauri.conf.json is missing
  // (for example "failed to open icon …/icons/32x32.png"), so all of them are checked, not only one.
  const icons = path.join(root, 'src-tauri', 'icons');
  const need = ['32x32.png', '128x128.png', '128x128@2x.png', 'icon.icns', 'icon.ico'];
  if (need.some((f) => !fs.existsSync(path.join(icons, f)))) {
    let source = path.resolve(root, c.packaging.icon);
    let made = false;
    if (!fs.existsSync(source)) {
      if (path.relative(root, source).split(path.sep).join('/') !== 'build/icon.png') {
        console.error(`\n  packaging.icon points to ${c.packaging.icon}, which does not exist. Fix the path in config/tauri.config.js.\n`);
        process.exit(1);
      }
      ({ file: source, made } = require('./app-icon.js').ensureIcon(root));
    }
    console.log(`  Making the app icons from ${path.relative(root, source)}${made ? ' (a default one was written; replace it with your own)' : ''}…`);
    const r = runSync(bin, ['icon', source], { cwd: root, stdio: 'inherit' });
    if (r.error || r.status) {
      console.error(`\n  Could not make the app icons. Check that ${path.relative(root, source)} is a square PNG, then run:  npx tauri icon ${path.relative(root, source)}\n`);
      process.exit(1);
    }
  }
  return bin;
}

function freePort(start) {
  const net = require('net');
  return new Promise((resolve) => {
    const tryPort = (port, left) => {
      const probe = net.createServer();
      probe.once('error', () => (left > 0 ? tryPort(port + 1, left - 1) : resolve(start)));
      probe.once('listening', () => probe.close(() => resolve(port)));
      probe.listen(port, '127.0.0.1');
    };
    tryPort(start, 20);
  });
}

// the port asked for on the command line: --port 8123, -p 8123 or --port=8123 (0 when none)
function portOf(args = []) {
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--port=')) return Number(args[i].slice('--port='.length)) || 0;
    if ((args[i] === '--port' || args[i] === '-p') && i + 1 < args.length) return Number(args[i + 1]) || 0;
  }
  return 0;
}

function dev(args = []) {
  if (['help', '--help', '-h'].includes(args[0])) return help();
  const asked = portOf(args);
  if (asked) return startDev(args, asked);
  return freePort(Number(process.env.PORT) || 8000).then((port) => startDev(args, port));
}

// The settings `tauri dev` is given on top of tauri.conf.json: where the dev server is, and nothing to start (Kreft starts it).
// Returns the path of a JSON file (tauri takes a file as well as JSON text) and a function that removes it.
function devConfigFile(port) {
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'kreft-tauri-'));
  const file = path.join(dir, 'dev.conf.json');
  fs.writeFileSync(file, JSON.stringify({ build: { devUrl: `http://localhost:${port}`, beforeDevCommand: '' } }));
  return { file, remove: () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) { /* gone */ } } };
}

async function startDev(args, port) {
  const root = getProjectRoot();
  const r = await desktop.resolveOrExit('tauri', root, { args, mode: 'development' });
  const bin = prepare(root, r.config);
  try { require('./env.js').load(root); } catch (_) {}

  const serverArgs = r.rest.filter((a, i, all) => a !== '--port' && a !== '-p' && !a.startsWith('--port=') && all[i - 1] !== '--port' && all[i - 1] !== '-p');
  serverArgs.push('--port', String(port));

  console.log('  Starting the Kreft desktop window (Tauri)…');
  const server = spawn(process.execPath, [path.join(__dirname, 'kreftjs.js'), 'dev', ...serverArgs], {
    cwd: root,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, PORT: String(port), KREFT_TAURI: 'true', KREFT_TARGET: 'tauri', BROWSER: 'none' },
  });

  // The dev server is already ours, so Tauri has nothing to start; only the address is told to it. The setting goes in a small file:
  // a JSON text as an argument has quotes in it, and Windows (where tauri is a .cmd program) refuses those.
  const devConfig = devConfigFile(port);
  const tauri = spawn(bin, ['dev', '--config', devConfig.file], {
    cwd: root,
    stdio: 'inherit',
    detached: process.platform !== 'win32', // its own process group, so the whole tree (cli, cargo, the window) can be stopped together
    env: { ...process.env, KREFT_TAURI: 'true' },
  });

  const stopWatching = watchSources(root, args);
  const stopServer = () => { devConfig.remove(); stopWatching(); if (!server.killed) { try { server.kill('SIGTERM'); } catch (_) {} } };
  // Ctrl-C asks Tauri to stop, so its signal is the expected end (exit 0). Any other signal is a crash (exit 1).
  let stopping = false;
  tauri.on('exit', (code) => { stopServer(); process.exit(stopping ? 0 : code == null ? 1 : code); });
  tauri.on('error', (err) => { console.error('  Tauri launch error: ' + err.message); stopServer(); process.exit(1); });
  // Same as pressing Ctrl-C in the terminal: SIGINT to the whole group. The 'exit' handler above ends this process; the timer is a fallback.
  const cleanup = () => {
    stopping = true;
    try {
      if (process.platform === 'win32') runSync('taskkill', ['/pid', String(tauri.pid), '/T', '/F'], { stdio: 'ignore' });
      else process.kill(-tauri.pid, 'SIGINT');
    } catch (_) {}
    stopServer();
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
}

// While tauri:dev runs: a change to config/tauri.config.js or to the Rust files writes src-tauri/ again (a new menu entry,
// plugin or #[tauri::command] is there without a restart; tauri dev sees the Rust change and rebuilds the program).
function watchSources(root, args) {
  const file = desktop.configFile(root, 'tauri');
  const src = path.join(root, 'src-tauri', 'src');
  const generated = path.join(src, 'kreft_generated.rs');
  let timer = null;
  const resync = async () => {
    try {
      const r = await desktop.resolve('tauri', root, { args, mode: 'development' });
      const before = fs.existsSync(generated) ? fs.readFileSync(generated, 'utf8') : '';
      const notes = adapter.sync(root, r.config);
      if (fs.readFileSync(generated, 'utf8') !== before) console.log('  Kreft: src-tauri/ written again from the settings and your Rust commands.');
      for (const n of notes) console.warn('  Note: ' + n);
    } catch (e) { console.error('\n' + (e && e.message ? e.message : e) + '\n  (the window keeps the last good settings)\n'); }
  };
  const later = () => { clearTimeout(timer); timer = setTimeout(resync, 300); };
  const watchers = [];
  const watch = (dir, keep, options) => {
    try { watchers.push(fs.watch(dir, options || {}, (_e, name) => { if (name && keep(String(name))) later(); })); } catch (_) { /* this system cannot watch it */ }
  };
  if (file) watch(path.dirname(file), (n) => n === path.basename(file));
  if (fs.existsSync(src)) watch(src, (n) => n.endsWith('.rs') && path.basename(n) !== 'kreft_generated.rs', { recursive: true });
  return () => { clearTimeout(timer); for (const w of watchers) { try { w.close(); } catch (_) {} } };
}

const formatSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
function sizeOf(p) {
  const st = fs.statSync(p);
  if (!st.isDirectory()) return st.size;
  return fs.readdirSync(p).reduce((sum, n) => { try { return sum + sizeOf(path.join(p, n)); } catch (_) { return sum; } }, 0);
}

// the folder tauri build writes to: src-tauri/target/[<triple>/]<debug|release>/
function targetDir(root, forTauri) {
  const t = forTauri.indexOf('--target');
  const triple = t >= 0 ? forTauri[t + 1] : null;
  const target = process.env.CARGO_TARGET_DIR ? path.resolve(root, 'src-tauri', process.env.CARGO_TARGET_DIR) : path.join(root, 'src-tauri', 'target');
  return path.join(target, ...(triple ? [triple] : []), forTauri.includes('--debug') ? 'debug' : 'release');
}

// the installers and the program, with their sizes: the first thing to look at when an app grows
function sizeReport(root, forTauri, c) {
  const dir = targetDir(root, forTauri);
  const rows = [];
  const bundle = path.join(dir, 'bundle');
  if (fs.existsSync(bundle)) {
    for (const kind of fs.readdirSync(bundle)) {
      const k = path.join(bundle, kind);
      if (!fs.statSync(k).isDirectory()) continue;
      for (const n of fs.readdirSync(k)) if (!n.endsWith('.sig') && !n.startsWith('.')) rows.push([path.relative(root, path.join(k, n)), sizeOf(path.join(k, n))]);
    }
  }
  const exe = crateBinary(root, dir);
  if (exe) rows.unshift([path.relative(root, exe) + '  (the program)', sizeOf(exe)]);
  if (!rows.length) return;
  console.log('\n  Sizes' + (c.packaging.tauri.optimize === 'none' ? '  (packaging.tauri.optimize is "none": "size" makes the program smaller)' : ''));
  for (const [f, n] of rows) console.log(`    ${formatSize(n).padStart(9)}  ${f.split(path.sep).join('/')}`);
}
function crateBinary(root, dir) {
  try {
    const name = (/^name\s*=\s*"([^"]+)"/m.exec(fs.readFileSync(path.join(root, 'src-tauri', 'Cargo.toml'), 'utf8')) || [])[1];
    const f = name && path.join(dir, name + (process.platform === 'win32' ? '.exe' : ''));
    return f && fs.existsSync(f) ? f : null;
  } catch (_) { return null; }
}

// ---- releases: the update key, signing, latest.json ----------------------------------------------------------------------

const keyFile = (c) => path.join(require('os').homedir(), '.tauri', `${c.app.id}.key`);

// Before minutes of compiling: is everything there that a release needs? Returns false when the build cannot succeed.
function releaseChecks(root, c, forTauri) {
  const bundling = !forTauri.includes('--no-bundle');
  if (c.updates.enabled && bundling && !process.env.TAURI_SIGNING_PRIVATE_KEY) {
    const key = keyFile(c);
    if (!fs.existsSync(key)) {
      console.error(`\n  updates.enabled is true, so every installer must be signed, and there is no private key.
    Make one:   kreft tauri:keys      (writes ${key}, outside the project)
    or set TAURI_SIGNING_PRIVATE_KEY to the path or the content of your key (and TAURI_SIGNING_PRIVATE_KEY_PASSWORD).\n`);
      return false;
    }
    process.env.TAURI_SIGNING_PRIVATE_KEY = key; // Tauri takes the path or the content
    if (process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD === undefined) process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD = '';
    console.log(`  Updates are signed with ${key}.`);
  }
  if (forTauri.includes('--debug') || !bundling) return true;
  const t = c.packaging.tauri;
  const env = process.env;
  if (process.platform === 'darwin') {
    const id = t.macSigningIdentity || env.APPLE_SIGNING_IDENTITY;
    const notarize = (env.APPLE_ID && env.APPLE_PASSWORD && env.APPLE_TEAM_ID) || (env.APPLE_API_ISSUER && env.APPLE_API_KEY && env.APPLE_API_KEY_PATH);
    if (!id) console.log('  macOS: not signed. People who download it are told it cannot be opened. Set packaging.tauri.macSigningIdentity (or APPLE_SIGNING_IDENTITY); "-" signs it ad hoc, enough for your own Macs.');
    else console.log(`  macOS: signed with "${id}"${id === '-' ? ' (ad hoc)' : ''}; notarization ${notarize ? 'on' : 'off (set APPLE_ID, APPLE_PASSWORD and APPLE_TEAM_ID, or APPLE_API_ISSUER, APPLE_API_KEY and APPLE_API_KEY_PATH)'}.`);
  }
  if (process.platform === 'win32') {
    if (t.windowsCertificateThumbprint || t.windowsSignCommand) console.log(`  Windows: signed (${t.windowsSignCommand ? 'signCommand' : 'certificate ' + t.windowsCertificateThumbprint.slice(0, 8) + '…'}).`);
    else console.log('  Windows: not signed. SmartScreen warns people who download it. Set packaging.tauri.windowsCertificateThumbprint or windowsSignCommand.');
  }
  return true;
}

// the platform names of Tauri's update JSON: darwin-aarch64, windows-x86_64, linux-x86_64 …
function updatePlatform(forTauri) {
  const t = forTauri.indexOf('--target');
  const triple = t >= 0 ? String(forTauri[t + 1]) : '';
  const os = /apple|darwin/.test(triple) ? 'darwin' : /windows/.test(triple) ? 'windows' : /linux/.test(triple) ? 'linux' : { darwin: 'darwin', win32: 'windows' }[process.platform] || 'linux';
  const arch = triple ? (/^aarch64|^arm64/.test(triple) ? 'aarch64' : /^i686/.test(triple) ? 'i686' : /^armv7/.test(triple) ? 'armv7' : 'x86_64')
    : { arm64: 'aarch64', ia32: 'i686', arm: 'armv7' }[process.arch] || 'x86_64';
  return { os, arch };
}

// Tauri signs the update files but does not write the JSON the updater reads (tauri-action does, on GitHub). This writes
// it for this system next to the installers, with the addresses under updates.url. Upload both.
function writeUpdateJson(root, c, forTauri) {
  const bundle = path.join(targetDir(root, forTauri), 'bundle');
  if (!fs.existsSync(bundle)) return null;
  const { os, arch } = updatePlatform(forTauri);
  const want = { darwin: [['macos', /\.app\.tar\.gz$/, 'app']], windows: [['nsis', /\.exe$/, 'nsis'], ['msi', /\.msi$/, 'msi']], linux: [['appimage', /\.AppImage$/, 'appimage'], ['deb', /\.deb$/, 'deb'], ['rpm', /\.rpm$/, 'rpm']] }[os];
  const url = c.updates.url || '';
  const base = /\{\{/.test(url) ? null : url.replace(/\/[^/]*\.json(\?.*)?$/, '').replace(/\/+$/, '');
  const platforms = {};
  for (const [kind, re, name] of want) {
    const dir = path.join(bundle, kind);
    if (!fs.existsSync(dir)) continue;
    const file = fs.readdirSync(dir).find((n) => re.test(n) && fs.existsSync(path.join(dir, n + '.sig')));
    if (!file) continue;
    const entry = { signature: fs.readFileSync(path.join(dir, file + '.sig'), 'utf8').trim(), url: `${base || '<the address of the files>'}/${encodeURIComponent(file)}` };
    if (!platforms[`${os}-${arch}`]) platforms[`${os}-${arch}`] = entry;
    platforms[`${os}-${arch}-${name}`] = entry;
  }
  if (!Object.keys(platforms).length) return null;
  const out = path.join(bundle, 'latest.json');
  let json = { version: c.app.version, notes: '', pub_date: new Date().toISOString(), platforms: {} };
  try { const old = JSON.parse(fs.readFileSync(out, 'utf8')); if (old.version === c.app.version) json = { ...old, platforms: old.platforms || {} }; } catch (_) { /* a new one */ }
  Object.assign(json.platforms, platforms);
  fs.writeFileSync(out, JSON.stringify(json, null, 2) + '\n');
  return { file: out, base };
}

async function build(args = []) {
  const root = getProjectRoot();
  // check the settings first: a mistake should stop the build before it spends minutes compiling
  const r = await desktop.resolveOrExit('tauri', root, { args, mode: 'production' });
  if (!r.config.security.csp) console.warn('  Note: security.csp is not set, so the installed app has no Content-Security-Policy. Set it in config/tauri.config.js for releases, like "default-src \'self\'" (add the sites your app uses).');
  const bin = prepare(root, r.config);
  args = r.rest;
  const tauriFlags = /^(--debug|--ci|--verbose|--no-bundle)$/;
  const withValue = /^(--bundles|--target|--features|--config)$/;
  const forTauri = [];
  const forBuild = [];
  for (let i = 0; i < args.length; i++) {
    if (tauriFlags.test(args[i])) forTauri.push(args[i]);
    else if (withValue.test(args[i])) { forTauri.push(args[i]); if (args[i + 1] !== undefined) forTauri.push(args[++i]); }
    else forBuild.push(args[i]);
  }
  if (!releaseChecks(root, r.config, forTauri)) process.exit(1);

  console.log('\n  Step 1: Building Kreft static bundle with relative base (./)…');
  const buildProc = spawn(process.execPath, [path.join(__dirname, 'kreftjs.js'), 'build', '--base', './', '--no-deploy', ...forBuild, '--target', 'tauri'], {
    cwd: root,
    stdio: 'inherit',
  });
  buildProc.on('exit', (code) => {
    if (code !== 0) {
      console.error('  Build failed with code ' + code);
      process.exit(code || 1);
    }
    console.log('\n  Step 2: Packaging the desktop app with Tauri (the first build compiles Rust and takes a few minutes)…');
    const pack = spawn(bin, ['build', ...forTauri], { cwd: root, stdio: 'inherit' });
    pack.on('error', (err) => { console.error('  Packaging error: ' + err.message); process.exit(1); });
    pack.on('exit', (code) => {
      if (!code) {
        sizeReport(root, forTauri, r.config);
        if (!forTauri.includes('--no-bundle')) console.log(`\n  Installers are in ${path.relative(root, path.join(targetDir(root, forTauri), 'bundle')).split(path.sep).join('/')}/`);
        if (r.config.updates.enabled) {
          const u = writeUpdateJson(root, r.config, forTauri);
          if (u) console.log(`  Update file: ${path.relative(root, u.file).split(path.sep).join('/')}. Upload it with the update files ${u.base ? 'to ' + u.base + '/' : '(and set their addresses in it: updates.url has {{…}} in it)'}.`);
        }
      }
      process.exit(code == null ? 1 : code); // a signal is a crash, not a finished build
    });
  });
}

// kreft tauri:sync: write src-tauri/ from the settings without running anything
async function sync(args = []) {
  const root = getProjectRoot();
  const r = await desktop.resolveOrExit('tauri', root, { args, mode: 'development' });
  for (const n of adapter.sync(root, r.config)) console.warn('  Note: ' + n);
  console.log('  src-tauri/ is written from config/tauri.config.js.');
}

// kreft tauri:config: check the file and show the result
async function configCommand(args = []) {
  const root = getProjectRoot();
  const r = await desktop.resolveOrExit('tauri', root, { args });
  if (args.includes('--json')) { console.log(JSON.stringify(r.config, null, 2)); return; }
  console.log(`  Tauri configuration is valid.\n  Layers used (last wins): defaults${r.layers.length ? ', ' + r.layers.join(', ') : ''}\n`);
  console.log(JSON.stringify(r.config, null, 2));
}

// kreft tauri:keys: the key pair that signs updates. The private key stays outside the project (~/.tauri/<app id>.key);
// the public one goes to src-tauri/kreft-updater.pub, which updates.pubkey uses when it is null.
async function keys(args = []) {
  const root = getProjectRoot();
  const r = await desktop.resolveOrExit('tauri', root, { args: [], quiet: true });
  const key = keyFile(r.config);
  const pub = path.join(root, 'src-tauri', 'kreft-updater.pub');
  const force = args.includes('--force');
  if (fs.existsSync(key) && !force) {
    if (fs.existsSync(key + '.pub')) { fs.mkdirSync(path.dirname(pub), { recursive: true }); fs.copyFileSync(key + '.pub', pub); }
    console.log(`
  A key for ${r.config.app.id} exists already: ${key} (kept).
  Its public key is in src-tauri/kreft-updater.pub.
  --force makes a new pair. Do that only if the old one is lost: installed apps accept updates signed with the old key only.
`);
    return;
  }
  const bin = resolveTauriBinary(root);
  if (!bin) { console.error('\n  The Tauri command line is not installed. Run:  npm install\n'); process.exit(1); }
  fs.mkdirSync(path.dirname(key), { recursive: true });
  const a = ['signer', 'generate', '-w', key];
  if (force) a.push('-f');
  if (args.includes('--no-password')) a.push('--ci');
  const run = runSync(bin, a, { cwd: root, stdio: 'inherit' });
  if (run.error || run.status || !fs.existsSync(key + '.pub')) { console.error('\n  The key was not made (see the message above).\n'); process.exit(1); }
  fs.mkdirSync(path.dirname(pub), { recursive: true });
  fs.copyFileSync(key + '.pub', pub);
  console.log(`
  Update keys made.
    private  ${key}
             Never put it in the project or in git. Keep a copy somewhere safe: without it, installed apps get no more updates.
    public   src-tauri/kreft-updater.pub   (used by updates.pubkey when it is null; safe to commit)

  kreft tauri:build signs with the private key by itself. On a build server (kreft tauri:ci), add two secrets:
    TAURI_SIGNING_PRIVATE_KEY            the content of ${path.basename(key)}
    TAURI_SIGNING_PRIVATE_KEY_PASSWORD   its password (empty with --no-password)
`);
}

// kreft tauri:ci: a GitHub Actions workflow that builds on each system (Tauri cannot cross-compile installers)
async function ci(args = []) {
  const root = getProjectRoot();
  const r = await desktop.resolveOrExit('tauri', root, { args: [], quiet: true });
  const file = path.join(root, '.github', 'workflows', 'tauri-release.yml');
  if (fs.existsSync(file) && !args.includes('--force')) {
    console.log('\n  .github/workflows/tauri-release.yml exists already (kept). --force writes it again.\n');
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, workflow(r.config, fs.existsSync(path.join(root, 'package-lock.json'))));
  console.log(`
  Written: .github/workflows/tauri-release.yml
    Push a tag like v${r.config.app.version} (or run it by hand in the Actions tab): installers for macOS (Apple Silicon and
    Intel), Windows and Linux go on a draft release${r.config.updates.enabled ? ', with latest.json for the updater' : ''}.
    ${r.config.updates.enabled ? 'Add the secrets TAURI_SIGNING_PRIVATE_KEY and TAURI_SIGNING_PRIVATE_KEY_PASSWORD (see kreft tauri:keys).' : 'Updates are off, so no secret is needed.'} macOS signing: see the comments in the file.
`);
}

function workflow(c, lock) {
  const yaml = (s) => JSON.stringify(String(s));
  return `# Generated by "kreft tauri:ci". Builds ${c.app.name} on macOS (Apple Silicon and Intel), Windows and Linux, and puts the
# installers on a draft GitHub release. Start it by pushing a tag like v${c.app.version}, or by hand (Actions → Run workflow).
# Tauri makes the installers of a system only on that system, which is why every system has its own job.
name: Tauri release

on:
  push:
    tags: ['v*']
  workflow_dispatch:

permissions:
  contents: write

jobs:
  build:
    strategy:
      fail-fast: false
      matrix:
        include:
          - platform: macos-latest
            args: --target aarch64-apple-darwin
          - platform: macos-latest
            args: --target x86_64-apple-darwin
          - platform: ubuntu-22.04
            args: ''
          - platform: windows-latest
            args: ''
    runs-on: \${{ matrix.platform }}
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 22

      - uses: dtolnay/rust-toolchain@stable
        with:
          targets: \${{ matrix.platform == 'macos-latest' && 'aarch64-apple-darwin,x86_64-apple-darwin' || '' }}

      - uses: swatinem/rust-cache@v2
        with:
          workspaces: './src-tauri -> target'

      - name: Linux libraries
        if: matrix.platform == 'ubuntu-22.04'
        run: |
          sudo apt-get update
          sudo apt-get install -y libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf

      # The runner has the C++ tools but not always on PATH (rustc then fails with "link.exe not found")
      - name: Windows: the Visual Studio C++ tools
        if: matrix.platform == 'windows-latest'
        uses: ilammy/msvc-dev-cmd@v1

      - run: ${lock ? 'npm ci' : 'npm install'}

      - name: Pages, src-tauri and icons (Kreft)
        run: |
          npx kreft tauri:sync
          npx kreft build --base ./ --no-deploy --target tauri
          npx tauri icon ${c.packaging.icon}

      - uses: tauri-apps/tauri-action@v0
        env:
          GITHUB_TOKEN: \${{ secrets.GITHUB_TOKEN }}${c.updates.enabled ? `
          TAURI_SIGNING_PRIVATE_KEY: \${{ secrets.TAURI_SIGNING_PRIVATE_KEY }}
          TAURI_SIGNING_PRIVATE_KEY_PASSWORD: \${{ secrets.TAURI_SIGNING_PRIVATE_KEY_PASSWORD }}` : ''}
          # macOS signing and notarization: add these secrets, then remove the # in front of the lines
          # APPLE_CERTIFICATE: \${{ secrets.APPLE_CERTIFICATE }}               (the .p12 certificate, in base64)
          # APPLE_CERTIFICATE_PASSWORD: \${{ secrets.APPLE_CERTIFICATE_PASSWORD }}
          # APPLE_SIGNING_IDENTITY: \${{ secrets.APPLE_SIGNING_IDENTITY }}
          # APPLE_ID: \${{ secrets.APPLE_ID }}
          # APPLE_PASSWORD: \${{ secrets.APPLE_PASSWORD }}                     (an app-specific password)
          # APPLE_TEAM_ID: \${{ secrets.APPLE_TEAM_ID }}
        with:
          tagName: v__VERSION__
          releaseName: ${yaml(c.app.name + ' v__VERSION__')}
          releaseDraft: true
          prerelease: false${c.updates.enabled ? `
          includeUpdaterJson: true` : ''}
          args: \${{ matrix.args }}
`;
}

module.exports = { TAURI_CLI_VERSION, init, help, dev, portOf, run: dev, build, sync, config: configCommand, keys, ci, workflow, devConfigFile, releaseChecks, writeUpdateJson, updatePlatform, sizeReport, watchSources };
