/*
 * The official Tauri 2 plugins Kreft can add by name (config/tauri.config.js → plugins: ['dialog', 'store', …]).
 *
 * Adding a Tauri plugin by hand takes three edits in three files: the crate in Cargo.toml, .plugin(…) in the Rust
 * builder, and a permission in the capabilities. Kreft writes all three from one word, and writes them again on every
 * sync, so a plugin is removed as cleanly as it is added.
 *
 *   crate        the Rust crate (Cargo.toml, between the kreft markers)
 *   features     crate features, when the plugin needs some
 *   init         the Rust expression given to .plugin(…) in apply(); null when the plugin is set up in setup() instead
 *   permissions  what the main window may call (capabilities/default.json)
 *   global       the name of its JavaScript API on window.__TAURI__ (with security.globalTauri)
 *   doc          one line for the docs, the types and `kreft tauri:help`
 */
const PLUGINS = {
  dialog: {
    crate: 'tauri-plugin-dialog', init: 'tauri_plugin_dialog::init()', permissions: ['dialog:default'], global: 'dialog',
    doc: 'Open, save and message dialogs of the system (kreftDesktop.showOpenDialog, showSaveDialog, showMessageBox).',
  },
  notification: {
    crate: 'tauri-plugin-notification', init: 'tauri_plugin_notification::init()', permissions: ['notification:default'], global: 'notification',
    doc: 'System notifications (kreftDesktop.notify). The same as notifications.enabled.',
  },
  opener: {
    crate: 'tauri-plugin-opener', init: 'tauri_plugin_opener::init()', permissions: ['opener:default'], global: 'opener',
    doc: 'Open links in the browser and files in their app (kreftDesktop.openExternal). Added by itself with webview.openExternalLinksInBrowser.',
  },
  clipboard: {
    crate: 'tauri-plugin-clipboard-manager', init: 'tauri_plugin_clipboard_manager::init()', permissions: ['clipboard-manager:allow-read-text', 'clipboard-manager:allow-write-text'], global: 'clipboardManager',
    doc: 'Read and write the clipboard without asking (kreftDesktop.copyText, readText).',
  },
  fs: {
    crate: 'tauri-plugin-fs', init: 'tauri_plugin_fs::init()', permissions: ['fs:default'], global: 'fs',
    doc: 'Files in the app\'s own folders (window.__TAURI__.fs). Wider access needs a scope in security.capabilities.',
  },
  store: {
    crate: 'tauri-plugin-store', init: 'tauri_plugin_store::Builder::new().build()', permissions: ['store:default'], global: 'store',
    doc: 'A small key-value file that survives updates (window.__TAURI__.store).',
  },
  sql: {
    crate: 'tauri-plugin-sql', features: ['sqlite'], init: 'tauri_plugin_sql::Builder::new().build()', permissions: ['sql:default', 'sql:allow-execute'], global: 'sql',
    doc: 'A local SQLite database inside the app (window.__TAURI__.sql), for apps that work without a server.',
  },
  'window-state': {
    crate: 'tauri-plugin-window-state', init: 'tauri_plugin_window_state::Builder::new().build()', permissions: ['window-state:default'], global: 'windowState',
    doc: 'The window opens where and as large as it was left. The same as window.rememberState.',
  },
  'single-instance': {
    crate: 'tauri-plugin-single-instance', init: null, permissions: [], global: null,
    doc: 'Only one copy of the app runs; opening it again brings the window forward. The same as app.singleInstance.',
  },
  'deep-link': {
    crate: 'tauri-plugin-deep-link', init: 'tauri_plugin_deep_link::init()', permissions: ['deep-link:default'], global: 'deepLink',
    doc: 'Links like myapp://open/42 open the app (kreftDesktop.onDeepLink). Added by itself with deepLinks.schemes.',
  },
  'global-shortcut': {
    crate: 'tauri-plugin-global-shortcut', init: null, permissions: ['global-shortcut:default'], global: 'globalShortcut',
    doc: 'Keyboard shortcuts that work while the app is in the background (kreftDesktop.onShortcut). Added by itself with shortcuts.',
  },
  autostart: {
    crate: 'tauri-plugin-autostart', init: 'tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, None)', permissions: ['autostart:default'], global: 'autostart',
    doc: 'Start the app when the user logs in (window.__TAURI__.autostart.enable()).',
  },
  os: {
    crate: 'tauri-plugin-os', init: 'tauri_plugin_os::init()', permissions: ['os:default'], global: 'os',
    doc: 'The system, its version and the processor (window.__TAURI__.os).',
  },
  process: {
    crate: 'tauri-plugin-process', init: 'tauri_plugin_process::init()', permissions: ['process:default'], global: 'process',
    doc: 'Restart or quit the app from the page. Added by itself with updates.enabled (restart after an update).',
  },
  log: {
    crate: 'tauri-plugin-log', init: 'tauri_plugin_log::Builder::new().build()', permissions: ['log:default'], global: 'log',
    doc: 'Log to a file in the app\'s log folder and to the terminal (window.__TAURI__.log).',
  },
  updater: {
    crate: 'tauri-plugin-updater', init: 'tauri_plugin_updater::Builder::new().build()', permissions: ['updater:default'], global: 'updater',
    doc: 'Updates. Set them up with updates.* rather than here.',
  },
};

const NAMES = Object.keys(PLUGINS);

// Every plugin the settings need, in the order they are registered. Some come from a setting rather than from plugins:
// notifications.enabled, updates.enabled, app.singleInstance, window.rememberState, deepLinks.schemes, shortcuts,
// webview.openExternalLinksInBrowser.
function enabled(c) {
  const on = new Set(c.plugins || []);
  if (c.notifications && c.notifications.enabled) on.add('notification');
  if (c.updates && c.updates.enabled) { on.add('updater'); on.add('process'); }
  if (c.app && c.app.singleInstance) on.add('single-instance');
  if (c.window && c.window.rememberState) on.add('window-state');
  if (c.deepLinks && c.deepLinks.schemes && c.deepLinks.schemes.length) on.add('deep-link');
  if (c.shortcuts && c.shortcuts.length) on.add('global-shortcut');
  if (c.webview && c.webview.openExternalLinksInBrowser) on.add('opener');
  // single-instance must be registered first (the Tauri docs): a second copy must stop before any other plugin starts
  return NAMES.filter((n) => on.has(n)).sort((a, b) => (b === 'single-instance') - (a === 'single-instance'));
}

// the Cargo.toml lines of the plugins
function crateLines(c) {
  const list = enabled(c);
  return list.map((n) => {
    const p = PLUGINS[n];
    const features = [...(p.features || [])];
    if (n === 'single-instance' && list.includes('deep-link')) features.push('deep-link'); // deep links reach the running copy on Windows and Linux
    return features.length ? `${p.crate} = { version = "2", features = [${features.map((f) => `"${f}"`).join(', ')}] }` : `${p.crate} = "2"`;
  });
}

// the permissions of the plugins. A shortcut from the settings needs none (it is registered in Rust); the page needs
// global-shortcut:* only when it registers its own, so the permission comes only when the plugin is listed by name.
function permissions(c) {
  const named = new Set(c.plugins || []);
  return enabled(c).flatMap((n) => (n === 'global-shortcut' && !named.has(n) ? [] : PLUGINS[n].permissions));
}

module.exports = { PLUGINS, NAMES, enabled, crateLines, permissions };
