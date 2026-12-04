// Tauri, the native side: plugins by name, shortcuts, deep links, one instance, window.kreftDesktop in a Tauri window,
// Rust commands found and registered by themselves, the release profile and the CSP, update keys and latest.json, the CI
// workflow, and what kreft map and kreft check say about it.   Run: npm test
// (test/desktop-runtime.test.js compiles and starts the real app: KREFT_TEST_DESKTOP=1 npm run test:desktop)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const bin = (f) => require(path.join(ROOT, 'bin', f));
const cfg = bin('desktop/config.js');
const adapter = bin('desktop/tauri-adapter.js');
const plugins = bin('desktop/tauri-plugins.js');
const rust = bin('desktop/rust-commands.js');
const { bridgeScript } = bin('desktop/tauri-bridge.js');
const tauri = bin('tauri.js');

const write = (dir, rel, text) => { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), text); };
function project(t, pkg = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-tauri-native-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  write(dir, 'package.json', JSON.stringify({ name: 'notes-app', version: '1.4.0', ...pkg }));
  return dir;
}
async function synced(t, settings = {}, files = {}) {
  const dir = project(t);
  write(dir, 'config/tauri.config.js', 'module.exports = ' + JSON.stringify(settings));
  for (const [f, text] of Object.entries(files)) write(dir, f, text);
  const { config, warnings } = await cfg.resolve('tauri', dir, { env: {} });
  const notes = adapter.sync(dir, config);
  const read = (f) => fs.readFileSync(path.join(dir, 'src-tauri', f), 'utf8');
  return { dir, config, warnings, notes, conf: JSON.parse(read('tauri.conf.json')), caps: JSON.parse(read('capabilities/default.json')).permissions, rs: read('src/kreft_generated.rs'), cargo: read('Cargo.toml'), dts: read('kreft-desktop.d.ts') };
}
const rejects = async (promise, re) => { try { await promise; } catch (e) { assert.match(e.message, re); return; } assert.fail('expected an error matching ' + re); };
const resolveIn = async (t, settings) => { const dir = project(t); write(dir, 'config/tauri.config.js', 'module.exports = ' + JSON.stringify(settings)); return cfg.resolve('tauri', dir, { env: {} }); };

// ---- plugins ------------------------------------------------------------------------------------------------------------

test('a plugin by name: its crate, its .plugin(…) line and its permission; without the name all three go', async (t) => {
  const s = await synced(t, { plugins: ['dialog', 'store', 'sql', 'clipboard'] });
  assert.match(s.cargo, /tauri-plugin-dialog = "2"/);
  assert.match(s.cargo, /tauri-plugin-sql = \{ version = "2", features = \["sqlite"\] \}/, 'SQL comes with SQLite');
  assert.match(s.rs, /\.plugin\(tauri_plugin_dialog::init\(\)\)/);
  assert.match(s.rs, /\.plugin\(tauri_plugin_store::Builder::new\(\)\.build\(\)\)/);
  for (const p of ['dialog:default', 'store:default', 'sql:default', 'sql:allow-execute', 'clipboard-manager:allow-write-text']) assert.ok(s.caps.includes(p), p);

  write(s.dir, 'config/tauri.config.js', 'module.exports = { plugins: [] }');
  const { config } = await cfg.resolve('tauri', s.dir, { env: {} });
  adapter.sync(s.dir, config);
  const cargo = fs.readFileSync(path.join(s.dir, 'src-tauri', 'Cargo.toml'), 'utf8');
  const caps = JSON.parse(fs.readFileSync(path.join(s.dir, 'src-tauri', 'capabilities', 'default.json'), 'utf8')).permissions;
  assert.doesNotMatch(cargo, /tauri-plugin-(dialog|store|sql)/);
  assert.ok(!caps.some((p) => /^(dialog|store|sql|clipboard-manager):/.test(p)));
});

test('settings bring their plugin: one instance first, window state, deep links, shortcuts, notifications, updates', async (t) => {
  const s = await synced(t, {
    app: { singleInstance: true }, window: { rememberState: true }, notifications: { enabled: true },
    deepLinks: { schemes: ['notes'] }, shortcuts: [{ accelerator: 'CmdOrCtrl+Shift+N', id: 'quick-note' }],
    updates: { enabled: true, url: 'https://dl.acme.test/notes', pubkey: 'KEY' },
  });
  const order = [...s.rs.matchAll(/\.plugin\((tauri_plugin_[a-z_]+)/g)].map((m) => m[1]);
  assert.strictEqual(order[0], 'tauri_plugin_single_instance', 'single-instance must be the first plugin (Tauri docs)');
  for (const p of ['tauri_plugin_window_state', 'tauri_plugin_deep_link', 'tauri_plugin_notification', 'tauri_plugin_updater', 'tauri_plugin_process']) assert.ok(order.includes(p), p);
  assert.match(s.cargo, /tauri-plugin-single-instance = \{ version = "2", features = \["deep-link"\] \}/, 'links reach the running copy on Windows and Linux');
  assert.match(s.cargo, /tauri-plugin-global-shortcut = "2"/);
  assert.ok(!s.caps.includes('global-shortcut:default'), 'a shortcut from the settings is registered in Rust: the page gets no permission for it');
  assert.deepStrictEqual(s.conf.plugins['deep-link'], { desktop: { schemes: ['notes'] } });
  assert.deepStrictEqual(s.conf.plugins.updater.endpoints, ['https://dl.acme.test/notes/latest.json'], 'a folder: its latest.json');
  assert.match(s.rs, /"kreft:second-instance"/);
  assert.match(s.rs, /\("CmdOrCtrl\+Shift\+N", "quick-note"\)/);
  assert.match(s.rs, /app\.emit\("kreft:shortcut", \*id\)/);
  assert.match(s.rs, /on_open_url[\s\S]*"kreft:deep-link"/);
  assert.match(s.rs, /"kreft:update", serde_json::json!\(\{ "event": "update-available"/);
  const summary = JSON.parse(/^\/\/ kreft-summary: (.*)$/m.exec(s.rs)[1]);
  assert.deepStrictEqual([summary.shortcuts, summary.deepLinks], [['quick-note=CmdOrCtrl+Shift+N'], ['notes']]);

  const named = await synced(t, { plugins: ['global-shortcut'] });
  assert.ok(named.caps.includes('global-shortcut:default'), 'named: the page may register its own');
  assert.strictEqual((await synced(t, { webview: { openExternalLinksInBrowser: false } })).cargo.match(/tauri-plugin-/g), null, 'no setting, no plugin');
});

test('mistakes in the new settings are refused with the fix', async (t) => {
  await rejects(resolveIn(t, { plugins: ['dialogs'] }), /"dialogs" is not allowed[\s\S]*Did you mean "dialog"/);
  await rejects(resolveIn(t, { plugins: ['updater'] }), /plugins: "updater" needs its settings/);
  await rejects(resolveIn(t, { shortcuts: [{ accelerator: 'Ctrl+K', id: 'a' }, { accelerator: 'Ctrl+K', id: 'b' }] }), /are used twice/);
  await rejects(resolveIn(t, { shortcuts: [{ accelerator: 'Ctrl+K' }] }), /needs an id/);
  await rejects(resolveIn(t, { deepLinks: { schemes: ['https'] } }), /belongs to the system or the browser/);
  await rejects(resolveIn(t, { deepLinks: { schemes: ['My App'] } }), /a scheme in lowercase/);
  await rejects(resolveIn(t, { packaging: { tauri: { windowsCertificateThumbprint: 'A'.repeat(40), windowsSignCommand: 'sign %1' } } }), /not both/);
  await rejects(resolveIn(t, { updates: { enabled: true, url: 'https://u.test' } }), /kreft tauri:keys/);
  const dir = project(t);
  write(dir, 'config/electron.config.js', "module.exports = { security: { csp: 'auto' } }");
  await rejects(cfg.resolve('electron', dir, { env: {} }), /"auto" is a Tauri value/);
  write(dir, 'config/electron.config.js', "module.exports = { plugins: ['dialog'] }");
  await rejects(cfg.resolve('electron', dir, { env: {} }), /plugins: is not supported by Electron/);
  const { warnings } = await resolveIn(t, { shortcuts: [{ accelerator: 'K', id: 'k' }], security: { globalTauri: false } });
  assert.ok(warnings.some((w) => /no modifier/.test(w.message)));
  assert.ok(warnings.some((w) => /kreftDesktop cannot reach Tauri/.test(w.message)));
});

// ---- size, speed, security ------------------------------------------------------------------------------------------------

test('the release profile follows packaging.tauri.optimize, and a [profile.release] of your own is kept', async (t) => {
  const speed = await synced(t, { packaging: { tauri: { optimize: 'speed' } } });
  assert.match(speed.cargo, /opt-level = 3/);
  const none = await synced(t, { packaging: { tauri: { optimize: 'none', removeUnusedCommands: false } } });
  assert.doesNotMatch(none.cargo, /\[profile\.release\]/);
  assert.strictEqual(none.conf.build.removeUnusedCommands, undefined);

  const own = await synced(t);
  const file = path.join(own.dir, 'src-tauri', 'Cargo.toml');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/\n# >>> kreft-profile[\s\S]*# <<< kreft-profile\n?/, '\n[profile.release]\nopt-level = 1\n'));
  const notes = adapter.sync(own.dir, own.config);
  assert.ok(notes.some((n) => /its own \[profile\.release\]/.test(n)));
  assert.strictEqual(fs.readFileSync(file, 'utf8').match(/\[profile\.release\]/g).length, 1, 'never two [profile.release] tables (Cargo would refuse the file)');
  const again = fs.readFileSync(path.join(own.dir, 'src-tauri', 'Cargo.toml'), 'utf8');
  adapter.sync(own.dir, own.config);
  assert.strictEqual(fs.readFileSync(path.join(own.dir, 'src-tauri', 'Cargo.toml'), 'utf8'), again, 'a second sync changes nothing');
});

test('security.csp "auto" allows backend.url and the allowed origins; your own policy is used as it is', async (t) => {
  const s = await synced(t, { backend: { url: 'https://api.acme.test/v1' }, webview: { allowedNavigation: ['https://login.acme.test'] } });
  assert.match(s.conf.app.security.csp, /connect-src 'self' ipc: http:\/\/ipc\.localhost https:\/\/api\.acme\.test https:\/\/login\.acme\.test;/);
  assert.match(s.conf.app.security.csp, /frame-ancestors 'none'/);
  assert.strictEqual((await synced(t, { security: { csp: "default-src 'self'" } })).conf.app.security.csp, "default-src 'self'");
  assert.strictEqual((await synced(t, { security: { csp: null } })).conf.app.security.csp, null);
  await rejects(resolveIn(t, { backend: { url: 'api.acme.test' } }), /backend\.url/);
});

test('security.csp "auto" also allows the outside stylesheets and scripts index.html links (a new app uses Google Fonts)', async (t) => {
  const s = await synced(t, {}, { 'index.html': `<!doctype html>
<!-- <link rel="stylesheet" href="https://commented.example/x.css"> -->
<link rel="preconnect" href="https://fonts.gstatic.com">
<link href="https://fonts.googleapis.com/css2?family=Inter" rel="stylesheet">
<link rel="stylesheet" href="css/app.css">
<script src="https://cdn.example.com/lib.js"></script><script src="kreftjs.js"></script>` });
  const policy = s.conf.app.security.csp;
  assert.match(policy, /style-src 'self' 'unsafe-inline' https:\/\/fonts\.googleapis\.com;/);
  assert.match(policy, /font-src 'self' data: https:\/\/fonts\.gstatic\.com;/);
  assert.match(policy, /script-src 'self' https:\/\/cdn\.example\.com;/);
  assert.doesNotMatch(policy, /commented\.example/, 'a commented-out link is not allowed');
});

test('signing settings reach tauri.conf.json', async (t) => {
  const s = await synced(t, { packaging: { tauri: { macSigningIdentity: 'Developer ID Application: Acme (ABCDE12345)', windowsCertificateThumbprint: 'A1'.repeat(20), windowsTimestampUrl: 'http://timestamp.digicert.com' } } });
  assert.strictEqual(s.conf.bundle.macOS.signingIdentity, 'Developer ID Application: Acme (ABCDE12345)');
  assert.deepStrictEqual([s.conf.bundle.windows.certificateThumbprint, s.conf.bundle.windows.digestAlgorithm, s.conf.bundle.windows.timestampUrl], ['A1'.repeat(20), 'sha256', 'http://timestamp.digicert.com']);
  const cmd = await synced(t, { packaging: { tauri: { windowsSignCommand: 'trusted-signing-cli %1' } } });
  assert.strictEqual(cmd.conf.bundle.windows.signCommand, 'trusted-signing-cli %1');
});

// ---- Rust commands ----------------------------------------------------------------------------------------------------

const COMMANDS_RS = `use std::collections::HashMap;
// #[tauri::command] fn commented_out() {}
/* #[tauri::command]
   fn also_commented() {} */
#[tauri::command]
pub fn add(state: tauri::State<'_, Counter>, by_amount: i64) -> i64 { 0 }

#[tauri::command(rename_all = "snake_case")]
#[allow(unused)]
pub async fn save_note(app: tauri::AppHandle, window: tauri::WebviewWindow, note: Note, tags: Option<Vec<String>>) -> Result<HashMap<String, usize>, String> { Ok(HashMap::new()) }

#[tauri::command]
fn hidden() {}

pub mod inner {
    #[tauri::command]
    pub fn deep(path: std::path::PathBuf, sizes: [u32; 3], pair: (String, bool)) -> Vec<Option<f64>> { vec![] }
}
`;

test('Rust commands are found in main.rs and its modules, with their paths, arguments and types', async (t) => {
  const s = await synced(t, {}, {
    'src-tauri/src/main.rs': 'mod kreft_generated;\nmod commands;\nmod lost_parent;\n#[tauri::command]\nfn greet(name: &str) -> String { String::new() }\nfn main() { kreft_generated::apply(tauri::Builder::default()); }\n',
    'src-tauri/src/commands.rs': COMMANDS_RS,
    'src-tauri/src/forgotten.rs': '#[tauri::command]\npub fn nobody() {}\n',
    'src-tauri/src/lib.rs': '#[tauri::command]\npub fn in_lib() {}\n',
  });
  const { commands, problems } = rust.scan(s.dir);
  const by = Object.fromEntries(commands.map((c) => [c.name, c]));
  assert.deepStrictEqual(Object.keys(by).sort(), ['add', 'deep', 'greet', 'save_note']);
  assert.deepStrictEqual([by.greet.path, by.add.path, by.deep.path], ['crate::greet', 'crate::commands::add', 'crate::commands::inner::deep']);
  assert.deepStrictEqual(by.add.args.map((a) => [a.js, a.ts]), [['byAmount', 'number']], 'State is filled in by Tauri; snake_case becomes camelCase');
  assert.deepStrictEqual(by.save_note.args.map((a) => [a.js, a.ts]), [['note', 'unknown'], ['tags', 'string[] | null']], 'rename_all = "snake_case" keeps the names');
  assert.strictEqual(by.save_note.ts, 'Record<string, number>', 'Result<T, E> resolves to T');
  assert.deepStrictEqual(by.deep.args.map((a) => a.ts), ['string', 'number[]', '[string, boolean]']);
  assert.strictEqual(by.deep.ts, 'Array<number | null>');
  assert.match(problems.map((p) => p.message).join('\n'), /"hidden" is not `pub`/);
  assert.match(problems.map((p) => p.fix).join('\n'), /Add `mod forgotten;` to src-tauri\/src\/main\.rs/);
  assert.ok(!problems.some((p) => /in_lib|commented/.test(p.message)), 'lib.rs and comments are not read');

  assert.match(s.rs, /generate_handler!\[kreft_devtools, kreft_menu, crate::commands::add, crate::commands::save_note, crate::commands::inner::deep, crate::greet\]/);
  assert.match(s.dts, /add\(byAmount: number\): Promise<number>;/);
  assert.match(s.dts, /greet\(name: string\): Promise<string>;/);
  assert.match(s.dts, /KreftDesktopBridge<KreftRustCommands>/);
  assert.ok(s.notes.some((n) => /forgotten\.rs/.test(n)), 'sync tells about a command that cannot be called');
  assert.ok(s.rs.includes('\\"add\\":[\\"byAmount\\"]'), 'the page knows the argument names');
});

test('a command with the name of one of Kreft\'s, or twice the same name, is reported; .invoke_handler in main.rs too', async (t) => {
  const s = await synced(t, {}, {
    'src-tauri/src/main.rs': 'mod kreft_generated;\nmod a;\n#[tauri::command]\nfn kreft_menu() {}\n#[tauri::command]\nfn twin() {}\nfn main() { kreft_generated::apply(tauri::Builder::default()).invoke_handler(tauri::generate_handler![twin]); }\n',
    'src-tauri/src/a.rs': '#[tauri::command]\npub fn twin() {}\n',
  });
  const messages = rust.scan(s.dir).problems.map((p) => p.message).join('\n');
  assert.match(messages, /"kreft_menu" is the name of a command Kreft adds itself/);
  assert.match(messages, /two commands are called "twin"/);
  assert.ok(s.notes.some((n) => /calls \.invoke_handler/.test(n)));
});

test('tauri:dev reads the port in all three forms', () => {
  assert.strictEqual(tauri.portOf(['--port', '8123']), 8123);
  assert.strictEqual(tauri.portOf(['-p', '9000']), 9000);
  assert.strictEqual(tauri.portOf(['--port=8126']), 8126);
  assert.strictEqual(tauri.portOf(['--port']), 0, 'a --port with no number is left to a free one');
  assert.strictEqual(tauri.portOf([]), 0);
});

test('tauri:dev and tauri:build stop before compiling when main.rs still calls .invoke_handler', (t) => {
  const dir = project(t);
  write(dir, 'src-tauri/src/main.rs', 'mod kreft_generated;\nfn main() { kreft_generated::apply(tauri::Builder::default()).invoke_handler(tauri::generate_handler![add_note]); }\n');
  const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'kreftjs.js'), 'tauri:build', '--debug', '--no-bundle'], { cwd: dir, encoding: 'utf8' });
  assert.strictEqual(r.status, 1, r.stdout + r.stderr);
  const out = r.stdout + r.stderr;
  assert.match(out, /src-tauri\/src\/main\.rs:\d+ {2}\.invoke_handler\(…\) replaces the commands Kreft registers/);
  assert.match(out, /Fix: Remove the \.invoke_handler\(…\) call/);
  assert.doesNotMatch(out, /Step 1: Building Kreft static bundle/, 'it stops before the build');
});

// ---- window.kreftDesktop in a Tauri window ------------------------------------------------------------------------------------

function tauriWindow({ commands = [], settings = {}, location = { protocol: 'tauri:', hostname: 'localhost', href: 'tauri://localhost/' }, extra = {} } = {}) {
  const calls = [];
  const listeners = {};
  const ok = (v) => Promise.resolve(v);
  const win = {
    minimize: () => { calls.push(['window', 'minimize']); return ok(); },
    toggleMaximize: () => { calls.push(['window', 'toggleMaximize']); return ok(); },
    close: () => ok(), setTitle: (x) => { calls.push(['window', 'setTitle', x]); return ok(); },
  };
  const __TAURI__ = {
    core: { invoke: (name, args) => { calls.push(['invoke', name, args]); return ok(name === 'kreft_menu' ? 'visible' : 'done'); } },
    event: {
      listen: (event, fn) => { (listeners[event] = listeners[event] || []).push(fn); return ok(() => { listeners[event] = listeners[event].filter((f) => f !== fn); }); },
      emit: (event, payload) => { calls.push(['emit', event, payload]); (listeners[event] || []).forEach((f) => f({ payload })); return ok(); },
    },
    window: { getCurrentWindow: () => win },
    app: { getName: () => ok('Notes'), getVersion: () => ok('1.4.0'), getTauriVersion: () => ok('2.9.0') },
    ...extra,
  };
  const ctx = vm.createContext({ console, Promise, Proxy, Object, Error, location, navigator: { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' }, __TAURI__ });
  ctx.window = ctx;
  const c = { backend: { url: null }, ...settings };
  vm.runInContext(bridgeScript(c, commands), ctx);
  return { ctx, desk: ctx.kreftDesktop, calls, fire: (event, payload) => (listeners[event] || []).forEach((f) => f({ payload })), listeners };
}
const GREET = [{ name: 'greet', args: [{ js: 'name' }] }, { name: 'add', args: [{ js: 'byAmount' }] }, { name: 'save', args: [{ js: 'note' }] }];
const tick = () => new Promise((r) => setImmediate(r));
const plain = (v) => JSON.parse(JSON.stringify(v)); // objects made inside the VM have its own Object prototype

test('kreftDesktop calls Rust commands with the arguments in order, or as one object', async () => {
  const { desk, calls } = tauriWindow({ commands: GREET });
  assert.strictEqual(desk.runtime, 'tauri');
  assert.strictEqual(desk.isElectron, false);
  await desk.commands.greet('Ada');
  await desk.invoke('greet', { name: 'Obj' });
  await desk.invoke('app:add', 5);
  await desk.commands.save({ title: 'A struct, not the arguments' });
  await desk.commands.save({ note: { title: 'The arguments' } });
  assert.deepStrictEqual(calls.filter((c) => c[0] === 'invoke').map((c) => [c[1], JSON.stringify(c[2])]), [
    ['greet', '{"name":"Ada"}'], ['greet', '{"name":"Obj"}'], ['add', '{"byAmount":5}'],
    ['save', '{"note":{"title":"A struct, not the arguments"}}'], ['save', '{"note":{"title":"The arguments"}}'],
  ]);
  await assert.rejects(desk.commands.greet('a', 'b'), /takes 1 argument \(name\), not 2/);
  await assert.rejects(desk.commands.unknown('x'), /"unknown" is not a Rust command of this app/);
  await desk.commands.unknown({ any: 1 });
  assert.deepStrictEqual(calls.at(-1).slice(0, 2), ['invoke', 'unknown'], 'an object goes to a command Kreft has not seen (a new one, before a sync)');
  assert.ok(Object.isFrozen(desk), 'the page cannot change it');
  assert.strictEqual(Object.getOwnPropertyDescriptor(tauriWindow().ctx, 'kreftDesktop').writable, false, 'or replace it');
});

test('kreftDesktop: window, menu, DevTools, dialogs, events and updates in Tauri terms', async () => {
  const opened = [];
  const dialog = {
    open: (o) => { opened.push(['open', o]); return Promise.resolve(['/a.txt', '/b.txt']); },
    save: () => Promise.resolve(null),
    message: (m, o) => { opened.push(['message', m, o]); return Promise.resolve(); },
    confirm: (m, o) => { opened.push(['confirm', m, o]); return Promise.resolve(false); },
  };
  const { desk, calls, fire } = tauriWindow({ extra: { dialog } });
  await desk.maximize();
  await desk.setTitle('Inbox');
  assert.strictEqual(await desk.getMenu(), 'visible');
  await desk.toggleDevTools();
  assert.deepStrictEqual(calls.filter((c) => c[0] !== 'emit').map((c) => c.slice(1).join(' ')), ['toggleMaximize', 'setTitle Inbox', 'kreft_menu [object Object]', 'kreft_devtools [object Object]']);
  const info = await desk.getInfo();
  assert.deepStrictEqual([info.name, info.version, info.platform, info.isPackaged, info.tauri], ['Notes', '1.4.0', 'darwin', true, '2.9.0']);

  assert.deepStrictEqual(plain(await desk.showOpenDialog({ properties: ['openFile', 'multiSelections'], filters: [{ name: 'Text', extensions: ['txt'] }] })), { canceled: false, filePaths: ['/a.txt', '/b.txt'] });
  assert.strictEqual(opened[0][1].multiple, true);
  assert.strictEqual(opened[0][1].directory, false);
  assert.deepStrictEqual(plain(await desk.showSaveDialog({})), { canceled: true });
  assert.deepStrictEqual(plain(await desk.showMessageBox({ type: 'warning', message: 'Delete?', detail: 'It cannot be undone.', buttons: ['Delete', 'Cancel'] })), { response: 1, checkboxChecked: false });
  assert.deepStrictEqual([opened.at(-1)[1], opened.at(-1)[2].kind, opened.at(-1)[2].okLabel], ['Delete?\n\nIt cannot be undone.', 'warning', 'Delete']);

  const seen = [];
  const stop = desk.onMenu((id) => seen.push(id));
  desk.onShortcut((id) => seen.push('key:' + id));
  await tick();
  fire('kreft:menu', 'file-new');
  fire('kreft:shortcut', 'quick-add');
  stop();
  await tick();
  fire('kreft:menu', 'after-stop');
  assert.deepStrictEqual(seen, ['file-new', 'key:quick-add']);

  assert.throws(() => desk.notify('Hi'), /needs the "notification" plugin: add 'notification' to plugins in config\/tauri\.config\.js/);
  assert.throws(() => desk.openExternal('https://kreftjs.com'), /"opener" plugin/);
});

test('kreftDesktop: updates are checked, announced, installed and the app restarts', async () => {
  const done = [];
  const update = { version: '1.5.0', currentVersion: '1.4.0', body: 'Faster', downloadAndInstall: (progress) => { progress({ event: 'Finished' }); done.push('installed'); return Promise.resolve(); } };
  const { desk } = tauriWindow({ extra: { updater: { check: () => Promise.resolve(update) }, process: { relaunch: () => { done.push('relaunch'); return Promise.resolve(); } } } });
  const events = [];
  desk.onUpdate((e) => events.push(e.event));
  await tick();
  assert.deepStrictEqual(plain(await desk.checkForUpdates()), { version: '1.5.0', currentVersion: '1.4.0', notes: 'Faster' });
  assert.strictEqual(await desk.installUpdate(), true);
  assert.deepStrictEqual(done, ['installed', 'relaunch']);
  assert.deepStrictEqual(events, ['update-available', 'download-progress', 'update-downloaded']);
});

test('backend.url: the installed app sends /api there, kreft tauri:dev keeps its own server', () => {
  const settings = { backend: { url: 'https://api.acme.test/' } };
  assert.strictEqual(tauriWindow({ settings }).ctx.__KREFT_API_BASE__, 'https://api.acme.test', 'macOS and Linux: tauri://localhost');
  assert.strictEqual(tauriWindow({ settings, location: { protocol: 'http:', hostname: 'tauri.localhost', href: 'http://tauri.localhost/' } }).ctx.__KREFT_API_BASE__, 'https://api.acme.test', 'Windows');
  assert.strictEqual(tauriWindow({ settings, location: { protocol: 'http:', hostname: 'localhost', href: 'http://localhost:8000/' } }).ctx.__KREFT_API_BASE__, undefined, 'the dev server');
});

test('the runtime tells a Tauri window (which has kreftDesktop too) from Electron, and its API client uses backend.url', async () => {
  const calls = [];
  const ctx = vm.createContext({ console, setTimeout, clearTimeout, URL, Promise, AbortController, Headers, Response, navigator: { userAgent: 'Mozilla/5.0 (Macintosh)' },
    fetch: async (u) => { calls.push(u); return new Response('{"ok":1}', { status: 200, headers: { 'content-type': 'application/json' } }); } });
  ctx.window = ctx;
  Object.assign(ctx, { __TAURI_INTERNALS__: {}, kreftDesktop: { isTauri: true }, __KREFT_API_BASE__: 'https://api.acme.test' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'kreftjs.js'), 'utf8'), ctx);
  const K = ctx.Kreftjs;
  assert.deepStrictEqual([K.shell, K.isTauri, K.isElectron, K.desktop === ctx.kreftDesktop], ['tauri', true, false, true]);
  await K.api.get('/api/posts');
  assert.deepStrictEqual(calls, ['https://api.acme.test/api/posts']);
});

// ---- releases ---------------------------------------------------------------------------------------------------------------

test('updates.pubkey null: the key kreft tauri:keys wrote to src-tauri/kreft-updater.pub is used', async (t) => {
  const dir = project(t);
  write(dir, 'config/tauri.config.js', "module.exports = { updates: { enabled: true, url: 'https://dl.acme.test/notes/' } }");
  write(dir, 'src-tauri/kreft-updater.pub', 'PUBLICKEY\n');
  const { config } = await cfg.resolve('tauri', dir, { env: {} });
  assert.strictEqual(config.updates.pubkey, 'PUBLICKEY');
  assert.strictEqual(adapter.updateEndpoint('https://dl.acme.test/notes/'), 'https://dl.acme.test/notes/latest.json');
  assert.strictEqual(adapter.updateEndpoint('https://x.test/{{target}}/{{current_version}}'), 'https://x.test/{{target}}/{{current_version}}');
});

test('tauri:build writes latest.json from the signed update files of this system, and adds to it on the next build', (t) => {
  const dir = project(t);
  const c = { app: { version: '1.4.0' }, updates: { enabled: true, url: 'https://dl.acme.test/notes' } };
  const bundle = path.join(dir, 'src-tauri', 'target', 'aarch64-apple-darwin', 'release', 'bundle');
  write(bundle, 'macos/Notes.app.tar.gz', 'tar');
  write(bundle, 'macos/Notes.app.tar.gz.sig', 'SIGNATURE\n');
  const r = tauri.writeUpdateJson(dir, c, ['--target', 'aarch64-apple-darwin']);
  const json = JSON.parse(fs.readFileSync(r.file, 'utf8'));
  assert.strictEqual(json.version, '1.4.0');
  assert.deepStrictEqual(json.platforms['darwin-aarch64'], { signature: 'SIGNATURE', url: 'https://dl.acme.test/notes/Notes.app.tar.gz' });
  assert.ok(json.platforms['darwin-aarch64-app']);
  assert.deepStrictEqual(tauri.updatePlatform(['--target', 'x86_64-pc-windows-msvc']), { os: 'windows', arch: 'x86_64' });
  assert.strictEqual(tauri.writeUpdateJson(dir, c, []), null, 'nothing built for this system: nothing written');
});

test('release checks: updates without a private key stop the build before it compiles', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-home-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const r = spawnSync(process.execPath, ['-e', `
    const t = require(${JSON.stringify(path.join(ROOT, 'bin', 'tauri.js'))});
    const c = { app: { id: 'com.acme.notes' }, updates: { enabled: true }, packaging: { tauri: {} } };
    console.log(JSON.stringify([t.releaseChecks('.', c, ['--no-bundle']), t.releaseChecks('.', c, [])]));
  `], { encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home, TAURI_SIGNING_PRIVATE_KEY: '' } });
  assert.strictEqual(r.stdout.trim().split('\n').pop(), '[true,false]', r.stderr);
  assert.match(r.stderr, /kreft tauri:keys/);
});

test('kreft tauri:ci writes a workflow for the three systems, with the update secrets only when updates are on', () => {
  const on = tauri.workflow({ app: { name: 'Notes', version: '1.4.0' }, updates: { enabled: true }, packaging: { icon: 'build/icon.png' } }, true);
  for (const s of ['tauri-apps/tauri-action@v0', 'aarch64-apple-darwin', 'x86_64-apple-darwin', 'ubuntu-22.04', 'windows-latest', 'libwebkit2gtk-4.1-dev', 'ilammy/msvc-dev-cmd@v1', 'npm ci', 'npx kreft build --base ./ --no-deploy --target tauri', 'includeUpdaterJson: true', 'TAURI_SIGNING_PRIVATE_KEY: ${{ secrets.TAURI_SIGNING_PRIVATE_KEY }}', 'releaseDraft: true']) assert.ok(on.includes(s), s);
  assert.doesNotMatch(on, /^\s+APPLE_CERTIFICATE:/m, 'Apple secrets stay commented out: an empty one would break the build');
  const off = tauri.workflow({ app: { name: 'Notes', version: '1.4.0' }, updates: { enabled: false }, packaging: { icon: 'build/icon.png' } }, false);
  assert.doesNotMatch(off, /TAURI_SIGNING/);
  assert.match(off, /- run: npm install/);
});

// ---- agents: kreft map and kreft check --------------------------------------------------------------------------------------

test('kreft map desktop and kreft check: the Rust commands, the plugins, and the pages\' calls that would fail', async (t) => {
  const s = await synced(t, { plugins: ['dialog'], shortcuts: [{ accelerator: 'CmdOrCtrl+K', id: 'find' }] }, {
    'src-tauri/src/main.rs': 'mod kreft_generated;\n#[tauri::command]\nfn add_note(note_title: String, pinned: bool) -> u32 { 1 }\nfn main() { kreft_generated::apply(tauri::Builder::default()); }\n',
  });
  adapter.sync(s.dir, s.config); // the second sync reads main.rs as written above
  write(s.dir, 'index.html', '<!doctype html><div id="app"></div><script src="kreftjs.js"></script>');
  write(s.dir, 'pages/Home.kreft', [
    "action async go() {",
    "  await kreftDesktop.commands.add_note('A', true)",           // fine
    "  await kreftDesktop.commands.add_note({ note_title: 'A' })", // snake_case from the page
    "  await kreftDesktop.commands.add_note('A', true, 3)",        // one too many
    "  await kreftDesktop.commands.remove_note(1)",                // no such command
    "  await kreftDesktop.showOpenDialog()",                       // dialog is there
    "  await kreftDesktop.notify('Saved')",                        // notification is not
    "}",
    '<view><button @click={go}>Go</button></view>',
  ].join('\n'));
  const KREFT = path.join(ROOT, 'bin', 'kreftjs.js');
  const map = JSON.parse(spawnSync(process.execPath, [KREFT, 'map', 'desktop', '--json'], { cwd: s.dir, encoding: 'utf8' }).stdout);
  assert.strictEqual(map.desktop.runtimes, 'tauri');
  assert.match(map.desktop.tauri, /plugins=dialog,opener,global-shortcut/);
  assert.match(map.desktop.tauri, /csp=auto/);
  assert.deepStrictEqual(map.desktop.commands, ['add_note(noteTitle: string, pinned: boolean) -> number main.rs:2']);
  assert.match(map.desktop.events, /shortcut=find=CmdOrCtrl\+K/);
  assert.strictEqual(map.pages, undefined, 'only the part asked for');

  const r = spawnSync(process.execPath, [KREFT, 'check', '--json'], { cwd: s.dir, encoding: 'utf8' });
  assert.strictEqual(r.status, 1);
  const found = JSON.parse(r.stdout).problems.filter((p) => p.kind === 'desktop').map((p) => `${p.line} ${p.message} | ${p.fix}`);
  assert.strictEqual(found.length, 4, found.join('\n'));
  assert.match(found[0], /^3 add_note has no argument "note_title" from the page: Tauri names it "noteTitle"/);
  assert.match(found[1], /^4 add_note takes 2 arguments \(noteTitle, pinned\), not 3/);
  assert.match(found[2], /^5 kreftDesktop\.commands\.remove_note is not a Rust command of this app\. \| The commands are: add_note/);
  assert.match(found[3], /^7 kreftDesktop\.notify needs the Tauri "notification" plugin.*Set notifications\.enabled to true/);
});

test('the plugin table and the docs agree: every plugin is documented, and the types know kreftDesktop', () => {
  const docs = fs.readFileSync(path.join(ROOT, 'docs', 'README.md'), 'utf8');
  for (const n of plugins.NAMES) assert.ok(docs.includes('`' + n + '`'), n + ' is in the docs');
  const dts = fs.readFileSync(path.join(ROOT, 'desktop.d.ts'), 'utf8');
  for (const f of ['onDeepLink', 'onShortcut', 'showOpenDialog', 'installUpdate', 'readonly commands: Commands']) assert.ok(dts.includes(f), f);
  assert.strictEqual(tauri.TAURI_CLI_VERSION, '^2.4.0', 'removeUnusedCommands needs the 2.4 command line');
});

// ---- Windows & Linux build reliability --------------------------------------------------------------------------------------

test('Windows & Linux: main.rs hides Windows console, Cargo crate name avoids leading digit, deb/rpm metadata is sanitized', async (t) => {
  assert.match(adapter.MAIN_RS, /#!\[cfg_attr\(not\(debug_assertions\), windows_subsystem = "windows"\)\]/);
  const s = await synced(t, { app: { name: '3D Studio', description: 'Line one\nLine two\n', author: '<dev@acme.test>' } });
  assert.match(s.cargo, /^name = "app-3d-studio"$/m, 'Cargo rejects package names starting with a digit');
  assert.strictEqual(s.conf.bundle.shortDescription, 'Line one Line two', 'newlines break Linux .deb/.rpm control files');
  assert.strictEqual(s.conf.bundle.publisher, '3D Studio', 'empty publisher after stripping <email> falls back to app name');
});

test('Windows & Linux: parseBuildArgs, target cross-OS guard, runner resolution, prereq checks, and Linux AppImage env', (t) => {
  const parsed = tauri.parseBuildArgs(['--bundles=nsis,msi', '--target=x86_64-pc-windows-msvc', '--no-sign', '--minify']);
  assert.deepStrictEqual(parsed.forTauri, ['--bundles=nsis,msi', '--target=x86_64-pc-windows-msvc', '--no-sign']);
  assert.deepStrictEqual(parsed.forBuild, ['--minify']);
  assert.deepStrictEqual(tauri.updatePlatform(['--target=x86_64-pc-windows-msvc']), { os: 'windows', arch: 'x86_64' });

  // Cross-OS bundle mismatch stops early with actionable guidance
  assert.match(tauri.checkTargetSupport(['--bundles=nsis'], {}, 'darwin'), /requires Windows.*kreft tauri:ci/s);
  assert.match(tauri.checkTargetSupport(['--bundles', 'deb,appimage'], {}, 'darwin'), /requires Linux.*kreft tauri:ci/s);
  assert.match(tauri.checkTargetSupport(['--target', 'x86_64-pc-windows-msvc'], {}, 'linux'), /Cannot bundle a Windows installer.*kreft tauri:ci/s);
  assert.strictEqual(tauri.checkTargetSupport(['--bundles', 'nsis'], {}, 'win32'), null);
  assert.strictEqual(tauri.checkTargetSupport(['--bundles', 'deb,appimage'], {}, 'linux'), null);
  assert.strictEqual(tauri.checkTargetSupport(['--target', 'x86_64-pc-windows-msvc', '--no-bundle'], {}, 'darwin'), null);

  // Linux AppImage bundler env defaults (prevents linuxdeploy strip/.relr.dyn and libfuse2 errors)
  const linuxEnv = tauri.tauriBuildEnv({ PATH: '/usr/bin' }, 'linux');
  assert.strictEqual(linuxEnv.NO_STRIP, 'true');
  assert.strictEqual(linuxEnv.APPIMAGE_EXTRACT_AND_RUN, '1');
  assert.strictEqual(tauri.tauriBuildEnv({ NO_STRIP: 'false', APPIMAGE_EXTRACT_AND_RUN: '0' }, 'linux').NO_STRIP, 'false');
  assert.strictEqual(tauri.tauriBuildEnv({ PATH: '/usr/bin' }, 'darwin').NO_STRIP, undefined);

  // Linux & Windows prerequisite checks
  const failRunner = () => ({ status: 1, error: null, stdout: '' });
  const okRunner = () => ({ status: 0, error: null, stdout: 'C:\\Program Files\\VS' });
  assert.match(tauri.checkPlatformPrereqs('linux', { bundling: true, runner: failRunner }), /libwebkit2gtk-4\.1-dev/);
  assert.strictEqual(tauri.checkPlatformPrereqs('linux', { bundling: true, runner: okRunner }), null);
  assert.match(tauri.checkPlatformPrereqs('win32', { bundling: true, runner: failRunner }), /Visual Studio C\+\+ Build Tools/);
  assert.strictEqual(tauri.checkPlatformPrereqs('win32', { bundling: true, runner: okRunner }), null);

  // Direct Node execution for @tauri-apps/cli avoids Windows cmd.exe quoting bugs
  const dir = project(t);
  write(dir, 'node_modules/@tauri-apps/cli/package.json', JSON.stringify({ name: '@tauri-apps/cli', bin: { tauri: 'tauri.js' } }));
  write(dir, 'node_modules/@tauri-apps/cli/tauri.js', '// cli');
  const runner = tauri.resolveTauriRunner(dir);
  assert.strictEqual(runner.cmd, process.execPath);
  assert.strictEqual(runner.prefix[0], path.join(dir, 'node_modules', '@tauri-apps', 'cli', 'tauri.js'));

  // CI workflow includes full Linux deps and AppImage env vars
  const yml = tauri.workflow({ app: { name: 'Notes', version: '1.4.0' }, updates: { enabled: false }, packaging: { icon: 'build/icon.png' } }, true);
  for (const s of ['libssl-dev', 'libxdo-dev', 'libayatana-appindicator3-dev', 'NO_STRIP: true', 'APPIMAGE_EXTRACT_AND_RUN: 1']) assert.ok(yml.includes(s), s);
});
