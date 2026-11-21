/*
 * window.kreftDesktop inside a Tauri window: the same names an Electron page has (electron-preload.js), so a page that
 * uses kreftDesktop runs in both desktop runtimes without `if (Kreftjs.isTauri)`. It is an initialization script that
 * kreft_generated.rs gives the window: it runs before the page, in the main frame only.
 *
 * It calls the JavaScript API Tauri puts on window.__TAURI__ (security.globalTauri) and the plugins on it. A function
 * whose plugin is missing says which word to add to `plugins` in config/tauri.config.js, instead of "undefined is not a
 * function".
 *
 *   Shared with Electron  getInfo, minimize, maximize, close, getMenu, setMenu, openDevTools, closeDevTools, toggleDevTools,
 *                         notify, showMessageBox, showOpenDialog, showSaveDialog, onMenu, onTray, onUpdate,
 *                         checkForUpdates, installUpdate, invoke, on
 *   Tauri only (for now)  commands.<name>(…), emit, setTitle, setFullscreen, setAlwaysOnTop, startDragging, openExternal,
 *                         copyText, readText, onShortcut, onDeepLink, onSecondInstance
 */

// The script. `commands` are the app's Rust commands (rust-commands.js): their argument names let the page pass them in order.
function bridgeScript(c, commands = []) {
  const table = {};
  for (const cmd of commands) table[cmd.name] = cmd.args.map((a) => a.js);
  const backend = c.backend && c.backend.url ? c.backend.url.replace(/\/+$/, '') : null;
  return `(function () {
  'use strict';
  if (window.kreftDesktop) return;
  var COMMANDS = ${JSON.stringify(table)};
  var BACKEND = ${JSON.stringify(backend)};
  // the installed app (tauri://localhost, or http://tauri.localhost on Windows) talks to its server at backend.url;
  // kreft tauri:dev (http://localhost:<port>) keeps the dev server's own /api
  if (BACKEND && (location.protocol === 'tauri:' || location.hostname === 'tauri.localhost')) window.__KREFT_API_BASE__ = BACKEND;

  var T = function () { return window.__TAURI__ || null; };
  function need(key, plugin, what) {
    var t = T();
    var api = t && t[key];
    if (api) return api;
    throw new Error('kreftDesktop.' + what + ' needs ' + (plugin
      ? 'the "' + plugin + '" plugin: add \\'' + plugin + '\\' to plugins in config/tauri.config.js'
      : 'the Tauri API on the page: set security.globalTauri to true in config/tauri.config.js'));
  }
  var current = function (what) { return need('window', null, what).getCurrentWindow(); };
  var invokeRaw = function (name, args, what) { return need('core', null, what || 'invoke').invoke(name, args || {}); };
  var emit = function (event, payload) { return need('event', null, 'emit').emit(event, payload); };

  // listen(event)(fn) → a function that stops listening (at once, even before Tauri answered)
  function listen(event) {
    return function (fn) {
      var stop = null, done = false;
      Promise.resolve().then(function () {
        return need('event', null, 'on').listen(event, function (e) { fn(e.payload); });
      }).then(function (unlisten) { if (done) unlisten(); else stop = unlisten; }, function (err) { console.error(err); });
      return function () { done = true; if (stop) { stop(); stop = null; } };
    };
  }

  // a Rust command, with its arguments as one object or in the order of the Rust function
  function call(name, args) {
    name = String(name).replace(/^app:/, ''); // Electron's channels are "app:name": the same page calls the Rust "name"
    var params = Object.prototype.hasOwnProperty.call(COMMANDS, name) ? COMMANDS[name] : null;
    var first = args[0];
    var isObject = args.length === 1 && first !== null && typeof first === 'object' && !Array.isArray(first) && Object.getPrototypeOf(first) === Object.prototype;
    var payload;
    if (args.length === 0) payload = {};
    else if (isObject && (!params || params.length !== 1 || Object.prototype.hasOwnProperty.call(first, params[0]))) payload = first;
    else if (params) {
      if (args.length > params.length) return Promise.reject(new Error('kreftDesktop: the Rust command "' + name + '" takes ' + params.length + ' argument' + (params.length === 1 ? '' : 's') + ' (' + params.join(', ') + '), not ' + args.length));
      payload = {};
      params.forEach(function (p, i) { if (i < args.length) payload[p] = args[i]; });
    } else return Promise.reject(new Error('kreftDesktop: "' + name + '" is not a Rust command of this app (a #[tauri::command] in src-tauri/src/). Pass its arguments as one object, like invoke("' + name + '", { name: "Ada" }).'));
    return invokeRaw(name, payload, 'invoke');
  }

  var commands = {};
  Object.keys(COMMANDS).forEach(function (n) { commands[n] = function () { return call(n, [].slice.call(arguments)); }; });
  if (typeof Proxy === 'function') {
    commands = new Proxy(commands, { get: function (o, k) {
      if (typeof k !== 'string' || k === 'then' || k === 'toJSON') return o[k];
      return o[k] || function () { return call(k, [].slice.call(arguments)); };
    } });
  }

  var os = function () {
    var ua = navigator.userAgent || '';
    return /Windows/.test(ua) ? 'win32' : /Mac OS X|Macintosh/.test(ua) ? 'darwin' : 'linux';
  };
  var pending = null; // the update checkForUpdates found

  var desktop = {
    isTauri: true,
    isElectron: false,
    runtime: 'tauri',
    commands: commands,
    invoke: function (name) { return call(name, [].slice.call(arguments, 1)); },
    on: function (event, fn) { return listen(String(event))(fn); },
    emit: function (event, payload) { return emit(String(event), payload); },

    getInfo: function () {
      var app = need('app', null, 'getInfo');
      var t = T();
      return Promise.all([app.getName(), app.getVersion(), app.getTauriVersion(), t && t.os && t.os.arch ? Promise.resolve(t.os.arch()).catch(function () { return null; }) : null]).then(function (r) {
        return { name: r[0], version: r[1], tauri: r[2], platform: os(), arch: r[3], isPackaged: !/^https?:\\/\\/(localhost|127\\.0\\.0\\.1)(:|\\/|$)/.test(location.href), runtime: 'tauri' };
      });
    },
    minimize: function () { return current('minimize').minimize(); },
    maximize: function () { return current('maximize').toggleMaximize(); },
    close: function () { return current('close').close(); },
    setTitle: function (title) { return current('setTitle').setTitle(String(title)); },
    setFullscreen: function (on) { return current('setFullscreen').setFullscreen(on !== false); },
    setAlwaysOnTop: function (on) { return current('setAlwaysOnTop').setAlwaysOnTop(on !== false); },
    startDragging: function () { return current('startDragging').startDragging(); },

    getMenu: function () { return invokeRaw('kreft_menu', { mode: null }, 'getMenu'); },
    setMenu: function (mode) { return invokeRaw('kreft_menu', { mode: mode === 'hidden' ? 'hidden' : 'visible' }, 'setMenu'); },
    openDevTools: function () { return invokeRaw('kreft_devtools', { action: 'open' }, 'openDevTools'); },
    closeDevTools: function () { return invokeRaw('kreft_devtools', { action: 'close' }, 'closeDevTools'); },
    toggleDevTools: function () { return invokeRaw('kreft_devtools', { action: 'toggle' }, 'toggleDevTools'); },

    notify: function (title, body) {
      var n = need('notification', 'notification', 'notify');
      return Promise.resolve(n.isPermissionGranted()).then(function (ok) {
        return ok ? true : Promise.resolve(n.requestPermission()).then(function (p) { return p === 'granted'; });
      }).then(function (ok) {
        if (ok) n.sendNotification(body == null ? { title: String(title) } : { title: String(title), body: String(body) });
        return ok;
      });
    },
    // Electron's options: { type, title, message, detail, buttons } → { response: index of the button, checkboxChecked }
    // Two buttons at most: the first is OK, the second Cancel.
    showMessageBox: function (o) {
      o = o || {};
      var d = need('dialog', 'dialog', 'showMessageBox');
      var kind = o.type === 'error' ? 'error' : o.type === 'warning' ? 'warning' : 'info';
      var text = String(o.message || '') + (o.detail ? '\\n\\n' + o.detail : '');
      var b = o.buttons || [];
      if (b.length < 2) return Promise.resolve(d.message(text, { title: o.title, kind: kind, okLabel: b[0] })).then(function () { return { response: 0, checkboxChecked: false }; });
      return Promise.resolve(d.confirm(text, { title: o.title, kind: kind, okLabel: b[0], cancelLabel: b[1] })).then(function (yes) { return { response: yes ? 0 : 1, checkboxChecked: false }; });
    },
    // Electron's options: { title, defaultPath, filters, properties: ['openFile' | 'openDirectory' | 'multiSelections'] } → { canceled, filePaths }
    showOpenDialog: function (o) {
      o = o || {};
      var p = o.properties || [];
      return Promise.resolve(need('dialog', 'dialog', 'showOpenDialog').open({ title: o.title, defaultPath: o.defaultPath, filters: o.filters, multiple: p.indexOf('multiSelections') >= 0, directory: p.indexOf('openDirectory') >= 0 })).then(function (r) {
        var list = r == null ? [] : [].concat(r).map(function (x) { return typeof x === 'string' ? x : x && x.path; });
        return { canceled: list.length === 0, filePaths: list };
      });
    },
    showSaveDialog: function (o) {
      o = o || {};
      return Promise.resolve(need('dialog', 'dialog', 'showSaveDialog').save({ title: o.title, defaultPath: o.defaultPath, filters: o.filters })).then(function (r) {
        return r ? { canceled: false, filePath: r } : { canceled: true };
      });
    },
    openExternal: function (url) { return need('opener', 'opener', 'openExternal').openUrl(String(url)); },
    copyText: function (text) {
      var t = T();
      if (t && t.clipboardManager) return t.clipboardManager.writeText(String(text));
      return navigator.clipboard.writeText(String(text));
    },
    readText: function () {
      var t = T();
      if (t && t.clipboardManager) return t.clipboardManager.readText();
      return navigator.clipboard.readText();
    },

    onMenu: listen('kreft:menu'),                     // callback(id) of a menu entry with an id
    onTray: listen('kreft:tray'),                     // callback(id) of a tray entry with action "emit"
    onShortcut: listen('kreft:shortcut'),             // callback(id) of an entry in shortcuts
    onSecondInstance: listen('kreft:second-instance'), // callback(args) when the app is opened again (app.singleInstance)
    onUpdate: listen('kreft:update'),                 // { event: 'update-available' | 'update-not-available' | 'download-progress' | 'update-downloaded' | 'error', info }
    // callback(urls) for a link like myapp://… (deepLinks.schemes), also for the link that started the app
    onDeepLink: function (fn) {
      var stop = listen('kreft:deep-link')(fn);
      var t = T();
      if (t && t.deepLink && t.deepLink.getCurrent) Promise.resolve(t.deepLink.getCurrent()).then(function (u) { if (u && u.length) fn(u); }, function () {});
      return stop;
    },
    checkForUpdates: function () {
      var u = need('updater', 'updater', 'checkForUpdates');
      return Promise.resolve(u.check()).then(function (up) {
        pending = up || null;
        var info = up ? { version: up.version, currentVersion: up.currentVersion, notes: up.body, date: up.date } : null;
        emit('kreft:update', up ? { event: 'update-available', info: info } : { event: 'update-not-available', info: null });
        return info;
      }, function (err) { emit('kreft:update', { event: 'error', info: String(err && err.message || err) }); throw err; });
    },
    // downloads and installs the update, then restarts the app
    installUpdate: function () {
      var u = need('updater', 'updater', 'installUpdate');
      return Promise.resolve(pending || u.check()).then(function (up) {
        if (!up) return false;
        return Promise.resolve(up.downloadAndInstall(function (e) { emit('kreft:update', { event: 'download-progress', info: e }); })).then(function () {
          emit('kreft:update', { event: 'update-downloaded', info: { version: up.version } });
          var t = T();
          return t && t.process ? t.process.relaunch().then(function () { return true; }) : true;
        });
      });
    },
  };
  Object.defineProperty(window, 'kreftDesktop', { value: Object.freeze(desktop), enumerable: true, configurable: false, writable: false });
})();`;
}

// The functions of the bridge that need a plugin: `kreft check` reports a call whose plugin is not in the app.
const NEEDS = {
  showOpenDialog: 'dialog', showSaveDialog: 'dialog', showMessageBox: 'dialog',
  notify: 'notification', openExternal: 'opener',
  checkForUpdates: 'updater', installUpdate: 'updater',
  onDeepLink: 'deep-link', onShortcut: 'global-shortcut', onSecondInstance: 'single-instance',
};

module.exports = { bridgeScript, NEEDS };
