/*
 * The Tauri 2 side: turns the resolved configuration into what Tauri reads.
 *
 *   src-tauri/tauri.conf.json              generated: window, security, bundle, plugins
 *   src-tauri/capabilities/default.json    generated: the permissions of the window
 *   src-tauri/src/kreft_generated.rs       generated: menu, DevTools, context menu, tray, plugins, shortcuts, deep links,
 *                                          window.kreftDesktop (tauri-bridge.js) and the registration of your Rust commands
 *   src-tauri/kreft-desktop.d.ts           generated: the types of window.kreftDesktop with your commands
 *   src-tauri/Cargo.toml                   the parts between the kreft markers are generated (features, plugin crates, release profile)
 *   src-tauri/src/main.rs                  yours: written once, it calls kreft_generated::apply
 *
 * Tauri and Electron do not offer the same things, so this file is not a copy of electron-adapter.js: for example Tauri
 * has no way to set DevTools "off" in a debug build, it opens DevTools only in their own window, and it needs a Rust
 * plugin (a crate plus a capability) for notifications and updates.
 */
const fs = require('fs');
const path = require('path');
const { deepMerge } = require('./validate.js');
const plugins = require('./tauri-plugins.js');
const rustCommands = require('./rust-commands.js');
const { bridgeScript } = require('./tauri-bridge.js');

const BEGIN = '# >>> kreft-generated: dependencies (change config/tauri.config.js, not these lines)';
const END = '# <<< kreft-generated';
const PBEGIN = '# >>> kreft-profile: release build (change packaging.tauri.optimize, not these lines)';
const PEND = '# <<< kreft-profile';

const crateName = (s) => {
  const slug = String(s || 'app').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'app';
  return /^[0-9]/.test(slug) ? 'app-' + slug : slug;
};
const rust = (s) => JSON.stringify(String(s)); // a Rust string literal (the escapes JSON uses are valid in Rust)

function features(c) {
  const f = [];
  if (c.tray.enabled) f.push('tray-icon');
  if (c.tray.enabled && c.tray.icon) f.push('image-png');
  if (c.devtools.production) f.push('devtools');
  return f;
}

function dependencyBlock(c) {
  const lines = [BEGIN, `tauri = { version = "2", features = [${features(c).map((x) => `"${x}"`).join(', ')}] }`];
  lines.push(...plugins.crateLines(c));
  lines.push('serde = { version = "1", features = ["derive"] }', 'serde_json = "1"', END);
  return lines.join('\n');
}

// packaging.tauri.optimize: the release profile the Tauri docs recommend for small programs ("App size")
function profileBlock(c) {
  const o = (c.packaging.tauri && c.packaging.tauri.optimize) || 'size';
  if (o === 'none') return [PBEGIN, PEND].join('\n');
  return [PBEGIN, '[profile.release]', 'codegen-units = 1', 'lto = true', `opt-level = ${o === 'speed' ? '3' : '"s"'}`, 'panic = "abort"', 'strip = true', PEND].join('\n');
}

function cargoToml(c) {
  return `[package]
name = "${crateName(c.app.name)}"
version = "${c.app.version}"
description = ${rust(c.app.description)}
edition = "2021"

[build-dependencies]
tauri-build = { version = "2", features = [] }

[dependencies]
${dependencyBlock(c)}

${profileBlock(c)}
`;
}

// The earlier Kreft wrote these three lines; a Cargo.toml that has them gets the marked block instead.
const OLD_DEPS = /tauri = \{ version = "2", features = \[\] \}\r?\nserde = \{ version = "1", features = \["derive"\] \}\r?\nserde_json = "1"/;

function writeCargo(root, c, notes) {
  const file = path.join(root, 'src-tauri', 'Cargo.toml');
  if (!fs.existsSync(file)) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, cargoToml(c)); return; }
  let text = fs.readFileSync(file, 'utf8');
  const block = dependencyBlock(c);
  if (text.includes(BEGIN) && text.includes(END)) {
    text = text.slice(0, text.indexOf(BEGIN)) + block + text.slice(text.indexOf(END) + END.length);
  } else if (OLD_DEPS.test(text)) {
    text = text.replace(OLD_DEPS, block);
  } else {
    notes.push(`src-tauri/Cargo.toml has no kreft markers, so its dependencies were not touched. Needed now: tauri = [${features(c).join(', ')}]${plugins.crateLines(c).map((l) => ', ' + l).join('')}. Add them, or move the file aside and run "kreft tauri:sync".`);
    return;
  }
  // the release profile: its own marked block at the end (a table of its own, so it cannot sit among the dependencies)
  const profile = profileBlock(c);
  if (text.includes(PBEGIN) && text.includes(PEND)) {
    text = text.slice(0, text.indexOf(PBEGIN)) + profile + text.slice(text.indexOf(PEND) + PEND.length);
  } else if (/^\s*\[profile\.release\]/m.test(text)) {
    if (c.packaging.tauri.optimize !== 'none') notes.push('src-tauri/Cargo.toml has its own [profile.release], so packaging.tauri.optimize is not applied. Remove that section to let Kreft write it.');
  } else {
    text = text.replace(/\s*$/, '\n\n') + profile + '\n';
  }
  fs.writeFileSync(file, text);
}

// ---- the Content-Security-Policy ------------------------------------------------------------------------------------------

// security.csp "auto": what a Kreft build needs and nothing more. kreft build turns every expression into a function and
// moves inline scripts into files, so no 'unsafe-eval' and no inline scripts (Tauri adds the hashes of its own).
// Styles: Kreft sets style attributes and adds <style> for scoped CSS, so they stay allowed.
// `page`: the https origins of the stylesheets and scripts the app's index.html links (pageOrigins), like Google Fonts
function csp(c, page = { styles: [], scripts: [] }) {
  const v = c.security.csp;
  if (v !== 'auto') return v;
  const extra = [...new Set([c.backend && c.backend.url ? new URL(c.backend.url).origin : null, ...(c.webview.allowedNavigation || [])].filter(Boolean))];
  const connect = ["'self'", 'ipc:', 'http://ipc.localhost', ...extra].join(' ');
  const fonts = page.styles.includes('https://fonts.googleapis.com') ? ['https://fonts.gstatic.com'] : [];
  return [
    "default-src 'self'",
    ["script-src 'self'", ...page.scripts].join(' '),
    ["style-src 'self' 'unsafe-inline'", ...page.styles].join(' '),
    "img-src 'self' asset: http://asset.localhost data: blob:",
    "media-src 'self' asset: http://asset.localhost blob:",
    ["font-src 'self' data:", ...fonts].join(' '),
    `connect-src ${connect}`,
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join('; ');
}

// The https origins of <link rel="stylesheet" href> and <script src> in the app's index.html: the page needs them to look
// and work as it does in a browser (a new Kreft app links Google Fonts), so "auto" allows them.
function pageOrigins(root) {
  const out = { styles: [], scripts: [] };
  let html = '';
  try {
    const front = require('../layout.js').layout(root).frontend || root;
    html = fs.readFileSync(path.join(front, 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  } catch (_) { return out; }
  const origin = (u) => { try { const x = new URL(u); return x.protocol === 'https:' ? x.origin : null; } catch (_) { return null; } };
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    if (!/\brel\s*=\s*["']?[^"'>]*\bstylesheet\b/i.test(m[0])) continue;
    const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(m[0]);
    const o = href && origin(href[1]);
    if (o && !out.styles.includes(o)) out.styles.push(o);
  }
  for (const m of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)) {
    const o = origin(m[1]);
    if (o && !out.scripts.includes(o)) out.scripts.push(o);
  }
  return out;
}

// updates.url: the update JSON itself (…/latest.json, or an address with {{target}}), or the folder that holds it
function updateEndpoint(url) {
  if (!url) return url;
  return /\{\{|\.json(\?|$)/.test(url) ? url : url.replace(/\/+$/, '') + '/latest.json';
}

function tauriConf(c, page) {
  const w = c.window;
  const win = {
    label: 'main',
    create: false, // src/kreft_generated.rs creates the window from this entry, so it can add the DevTools and context-menu script
    title: w.title,
    width: w.width,
    height: w.height,
    minWidth: w.minWidth,
    minHeight: w.minHeight,
    resizable: w.resizable,
    fullscreen: w.fullscreen,
    maximized: w.maximized,
    alwaysOnTop: w.alwaysOnTop,
    decorations: w.frame,
    transparent: w.transparent,
    skipTaskbar: w.skipTaskbar,
  };
  if (!w.transparent) win.backgroundColor = w.backgroundColor;
  if (w.maxWidth !== null) win.maxWidth = w.maxWidth;
  if (w.maxHeight !== null) win.maxHeight = w.maxHeight;
  if (w.x !== null && w.y !== null) { win.x = w.x; win.y = w.y; } else win.center = w.center;
  if (w.theme !== 'system') win.theme = w.theme === 'dark' ? 'Dark' : 'Light';
  if (c.webview.userAgent) win.userAgent = c.webview.userAgent;

  const t = c.packaging.tauri;
  const shortDescription = String(c.app.description || c.app.name || '').replace(/\s+/g, ' ').trim();
  const publisher = String(c.app.author || '').replace(/\s*<.*>/, '').trim() || c.app.name;
  const bundle = {
    active: true,
    targets: t.targets === null ? 'all' : t.targets,
    icon: ['icons/32x32.png', 'icons/128x128.png', 'icons/128x128@2x.png', 'icons/icon.icns', 'icons/icon.ico'],
    copyright: c.app.copyright,
    shortDescription,
    publisher,
    macOS: { minimumSystemVersion: t.macMinimumSystemVersion },
    windows: { webviewInstallMode: { type: t.windowsWebviewInstall } },
  };
  // signing: the identity can also come from APPLE_SIGNING_IDENTITY, which Tauri reads itself
  if (t.macSigningIdentity) bundle.macOS.signingIdentity = t.macSigningIdentity;
  if (t.windowsCertificateThumbprint) Object.assign(bundle.windows, { certificateThumbprint: t.windowsCertificateThumbprint, digestAlgorithm: 'sha256' });
  if (t.windowsSignCommand) bundle.windows.signCommand = t.windowsSignCommand;
  if (t.windowsTimestampUrl) bundle.windows.timestampUrl = t.windowsTimestampUrl;
  if (c.packaging.category) bundle.category = c.packaging.category;
  if (t.resources.length) bundle.resources = t.resources;
  if (c.updates.enabled) bundle.createUpdaterArtifacts = true;

  const conf = {
    $schema: 'https://schema.tauri.app/config/2',
    productName: c.app.name,
    version: c.app.version,
    identifier: c.app.id,
    build: { frontendDist: '../dist', devUrl: 'http://localhost:8000' }, // `kreft tauri:dev` replaces devUrl with the port it really uses
    app: {
      withGlobalTauri: c.security.globalTauri,
      windows: [win],
      // devCsp null: kreft tauri:dev serves .kreft files that are compiled in the page, which a strict policy would stop
      security: { csp: csp(c, page), devCsp: null },
    },
    bundle,
  };
  if (t.removeUnusedCommands) conf.build.removeUnusedCommands = true;
  const pl = {};
  if (c.updates.enabled) pl.updater = { pubkey: c.updates.pubkey, endpoints: [updateEndpoint(c.updates.url)] };
  if (c.deepLinks && c.deepLinks.schemes.length) pl['deep-link'] = { desktop: { schemes: c.deepLinks.schemes } };
  if (Object.keys(pl).length) conf.plugins = pl;
  return deepMerge(conf, c.advanced.tauriConf || {});
}

// what kreftDesktop.minimize(), maximize(), close(), setTitle()… need: the main window may change itself, nothing else
const WINDOW_SELF = ['minimize', 'unminimize', 'maximize', 'unmaximize', 'toggle-maximize', 'close', 'show', 'hide', 'set-focus', 'set-title', 'set-fullscreen', 'set-always-on-top', 'start-dragging']
  .map((x) => 'core:window:allow-' + x);

function capabilities(c) {
  const permissions = ['core:default', ...WINDOW_SELF, ...plugins.permissions(c), ...c.security.capabilities];
  return {
    $schema: '../gen/schemas/desktop-schema.json',
    identifier: 'default',
    description: 'Generated from config/tauri.config.js. What the main window may do.',
    windows: ['main'],
    permissions: [...new Set(permissions)],
  };
}

// ---- the Rust ------------------------------------------------------------------------------------------------------------

const PREDEFINED = {
  undo: 'undo(h, None)', redo: 'redo(h, None)', cut: 'cut(h, None)', copy: 'copy(h, None)', paste: 'paste(h, None)',
  selectAll: 'select_all(h, None)', minimize: 'minimize(h, None)', close: 'close_window(h, None)', quit: 'quit(h, None)',
  fullscreen: 'fullscreen(h, None)', about: 'about(h, None, None)',
};

// a list of menu entries → Rust statements that build them and the names of the built items
function menuStatements(items, out, counter) {
  const names = [];
  for (const it of items) {
    const n = counter.n++;
    if (it.type === 'separator') { out.push(`    let m${n} = PredefinedMenuItem::separator(h)?;`); names.push(`&m${n}`); continue; }
    if (it.role) { out.push(`    let m${n} = PredefinedMenuItem::${PREDEFINED[it.role]}?;`); names.push(`&m${n}`); continue; }
    if (Array.isArray(it.submenu)) {
      const inner = menuStatements(it.submenu, out, counter);
      out.push(`    let m${n} = Submenu::with_items(h, ${rust(it.label)}, true, &[${inner.join(', ')}])?;`);
    } else {
      out.push(`    let m${n} = MenuItem::with_id(h, ${rust(it.id)}, ${rust(it.label)}, true, ${it.accelerator ? `Some(${rust(it.accelerator)})` : 'None::<&str>'})?;`);
    }
    names.push(`&m${n}`);
  }
  return names;
}

function menuFunction(c) {
  const out = ['fn build_menu(h: &tauri::AppHandle) -> tauri::Result<Menu<tauri::Wry>> {'];
  if (c.menu.visibility === 'hidden') {
    out.push(
      '    // macOS always has a menu bar: keep an app menu (Quit) and an Edit menu, or Cmd+C and Cmd+V stop working.',
      '    #[cfg(target_os = "macos")]',
      '    {',
      `        let app_menu = Submenu::with_items(h, ${rust(c.app.name)}, true, &[&PredefinedMenuItem::hide(h, None)?, &PredefinedMenuItem::separator(h)?, &PredefinedMenuItem::quit(h, None)?])?;`,
      '        let edit_menu = Submenu::with_items(h, "Edit", true, &[&PredefinedMenuItem::undo(h, None)?, &PredefinedMenuItem::redo(h, None)?, &PredefinedMenuItem::separator(h)?, &PredefinedMenuItem::cut(h, None)?, &PredefinedMenuItem::copy(h, None)?, &PredefinedMenuItem::paste(h, None)?, &PredefinedMenuItem::select_all(h, None)?])?;',
      '        return Menu::with_items(h, &[&app_menu, &edit_menu]);',
      '    }',
      '    #[cfg(not(target_os = "macos"))]',
      '    {',
      '        Menu::new(h)',
      '    }',
    );
  } else if (c.menu.template) {
    const counter = { n: 0 };
    const stmts = [];
    const top = menuStatements(c.menu.template, stmts, counter);
    out.push(...stmts, `    Menu::with_items(h, &[${top.join(', ')}])`);
  } else {
    out.push('    Menu::default(h)');
  }
  out.push('}');
  return out.join('\n');
}

const SHOW = 'if let Some(w) = app.get_webview_window("main") { let _ = w.show(); let _ = w.unminimize(); let _ = w.set_focus(); }';
const HIDE = 'if let Some(w) = app.get_webview_window("main") { let _ = w.hide(); }';
const TOGGLE = 'if let Some(w) = app.get_webview_window("main") { if w.is_visible().unwrap_or(false) { let _ = w.hide(); } else { let _ = w.show(); let _ = w.unminimize(); let _ = w.set_focus(); } }';

function trayCode(c) {
  if (!c.tray.enabled) return '';
  const items = [];
  const arms = [];
  c.tray.menu.forEach((it, i) => {
    if (it.type === 'separator') { items.push(`        let t${i} = PredefinedMenuItem::separator(app)?;`); return; }
    const id = `kreft-tray:${i}`;
    items.push(`        let t${i} = MenuItem::with_id(app, ${rust(id)}, ${rust(it.label)}, true, None::<&str>)?;`);
    const body = { show: SHOW, hide: HIDE, toggle: TOGGLE, quit: 'app.exit(0);', emit: `let _ = app.emit("kreft:tray", ${rust(it.id)});` }[it.action];
    arms.push(`                    ${rust(id)} => { ${body} }`);
  });
  const refs = c.tray.menu.map((_, i) => `&t${i}`).join(', ');
  const click = { toggle: TOGGLE, show: SHOW, none: '' }[c.tray.clickAction];
  const icon = c.tray.icon
    ? '        builder = builder.icon(tauri::image::Image::from_bytes(include_bytes!("../icons/kreft-tray.png"))?);'
    : '        if let Some(icon) = app.default_window_icon() { builder = builder.icon(icon.clone()); }';
  return `
    // ---- the tray icon (tray.*)
    {
${items.join('\n')}
        let tray_menu = Menu::with_items(app, &[${refs}])?;
        let mut builder = TrayIconBuilder::with_id("kreft-tray")
            .tooltip(${rust(c.tray.tooltip)})
            .menu(&tray_menu)
            .show_menu_on_left_click(${c.tray.clickAction === 'none'})
            .on_menu_event(|app, event| {
                match event.id().0.as_str() {
${arms.join('\n')}
                    _ => {}
                }
            })${c.tray.clickAction === 'none' ? '' : `
            .on_tray_icon_event(|tray, event| {
                if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                    let app = tray.app_handle();
                    ${click}
                }
            })`};
${icon}
        builder.build(app)?;
    }
`;
}

function initScript(c, commands = []) {
  const parts = [];
  if (!c.contextMenu.enabled) parts.push("document.addEventListener('contextmenu', function (e) { e.preventDefault(); }, true);");
  if (c.devtools.shortcut) {
    parts.push("window.addEventListener('keydown', function (e) { var k = (e.key || '').toLowerCase(); if (k === 'f12' || (k === 'i' && e.shiftKey && (e.ctrlKey || (e.metaKey && e.altKey)))) { e.preventDefault(); window.__TAURI_INTERNALS__.invoke('plugin:event|emit', { event: 'kreft:toggle-devtools', payload: null }); } }, true);");
  }
  return `(function () {\n  ${parts.join('\n  ')}\n})();\n` + bridgeScript(c, commands);
}

// global shortcuts (shortcuts): registered in Rust, so they need no permission; a press tells the page the id
function shortcutCode(c) {
  if (!c.shortcuts || !c.shortcuts.length) return '';
  return `
    // ---- global shortcuts (shortcuts): the page hears them with kreftDesktop.onShortcut
    {
        use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};
        const SHORTCUTS: &[(&str, &str)] = &[${c.shortcuts.map((x) => `(${rust(x.accelerator)}, ${rust(x.id)})`).join(', ')}];
        let mut parsed: Vec<(Shortcut, &'static str)> = Vec::new();
        for (keys, id) in SHORTCUTS {
            match keys.parse::<Shortcut>() {
                Ok(s) => parsed.push((s, *id)),
                Err(e) => eprintln!("kreft: shortcuts: \\"{}\\" is not a shortcut Tauri understands ({})", keys, e),
            }
        }
        let table = parsed.clone();
        app.handle().plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        if let Some((_, id)) = table.iter().find(|(s, _)| s == shortcut) {
                            let _ = app.emit("kreft:shortcut", *id);
                        }
                    }
                })
                .build(),
        )?;
        for (s, id) in parsed {
            if let Err(e) = app.global_shortcut().register(s) {
                eprintln!("kreft: the shortcut \\"{}\\" could not be registered (another app may use it): {}", id, e);
            }
        }
    }
`;
}

// deep links (deepLinks.schemes): myapp://… opens the app and the page hears the address
function deepLinkCode(c) {
  if (!c.deepLinks || !c.deepLinks.schemes.length) return '';
  return `
    // ---- deep links (deepLinks.schemes): the page hears them with kreftDesktop.onDeepLink
    {
        use tauri_plugin_deep_link::DeepLinkExt;
        // Windows and Linux learn the schemes from the installer; while you work, the app registers them itself
        #[cfg(any(windows, target_os = "linux"))]
        {
            let _ = app.deep_link().register_all();
        }
        let h = app.handle().clone();
        app.deep_link().on_open_url(move |event| {
            let urls: Vec<String> = event.urls().iter().map(|u| u.to_string()).collect();
            let _ = h.emit("kreft:deep-link", urls);
        });
    }
`;
}

function generatedRust(c, commands = []) {
  const prod = c.devtools.production;
  const devtoolsFns = prod
    ? `fn toggle_devtools(w: &tauri::WebviewWindow) { if w.is_devtools_open() { w.close_devtools(); } else { w.open_devtools(); } }
fn open_devtools(w: &tauri::WebviewWindow) { w.open_devtools(); }
fn close_devtools(w: &tauri::WebviewWindow) { w.close_devtools(); }`
    : `// devtools.production is false: a release build has no DevTools at all (the "devtools" feature is off), so these do nothing there.
#[cfg(debug_assertions)]
fn toggle_devtools(w: &tauri::WebviewWindow) { if w.is_devtools_open() { w.close_devtools(); } else { w.open_devtools(); } }
#[cfg(debug_assertions)]
fn open_devtools(w: &tauri::WebviewWindow) { w.open_devtools(); }
#[cfg(debug_assertions)]
fn close_devtools(w: &tauri::WebviewWindow) { w.close_devtools(); }
#[cfg(not(debug_assertions))]
fn toggle_devtools(_w: &tauri::WebviewWindow) {}
#[cfg(not(debug_assertions))]
fn open_devtools(_w: &tauri::WebviewWindow) {}
#[cfg(not(debug_assertions))]
fn close_devtools(_w: &tauri::WebviewWindow) {}`;

  const on = plugins.enabled(c);
  const pluginLines = [
    on.includes('single-instance') ? `        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            // app.singleInstance: the app was opened again. Its window comes forward and the page hears the arguments.
            ${SHOW}
            let _ = app.emit("kreft:second-instance", args);
        }))` : '',
    ...on.filter((n) => plugins.PLUGINS[n].init).map((n) => `        .plugin(${plugins.PLUGINS[n].init})`),
    c.tray.enabled && c.tray.closeToTray ? `        .on_window_event(|window, event| {
            // tray.closeToTray: closing the window hides it. "Quit" in the tray menu leaves the app.
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })` : '',
  ].filter(Boolean).join('\n');
  const handlers = ['kreft_devtools', 'kreft_menu', ...commands.map((x) => x.path)];
  const opener = on.includes('opener') && c.webview.openExternalLinksInBrowser;
  const summary = {
    plugins: on, commands: commands.map((x) => x.name),
    menu: [], tray: c.tray.enabled ? c.tray.menu.filter((x) => x.action === 'emit' && x.id).map((x) => x.id) : [],
    shortcuts: (c.shortcuts || []).map((x) => `${x.id}=${x.accelerator}`), deepLinks: c.deepLinks ? c.deepLinks.schemes : [],
    window: `${c.window.width}x${c.window.height}`, csp: c.security.csp === 'auto' ? 'auto' : c.security.csp ? 'own' : 'none',
    backend: c.backend ? c.backend.url : null, optimize: c.packaging.tauri.optimize,
  };
  (function ids(items) { for (const it of items || []) { if (it.id && !it.role && !Array.isArray(it.submenu)) summary.menu.push(it.id); if (Array.isArray(it.submenu)) ids(it.submenu); } })(c.menu.template);

  const update = c.updates.enabled && c.updates.checkOnStart ? `
    // ---- look for an update (updates.*), in the installed app only
    #[cfg(not(debug_assertions))]
    {
        use tauri_plugin_updater::UpdaterExt;
        let handle = app.handle().clone();
        tauri::async_runtime::spawn(async move {
            if let Ok(updater) = handle.updater() {
                if let Ok(Some(update)) = updater.check().await {
                    // the page hears it with kreftDesktop.onUpdate; kreftDesktop.installUpdate() downloads, installs and restarts
                    let _ = handle.emit("kreft:update", serde_json::json!({ "event": "update-available", "info": { "version": update.version.clone() } }));
                }
            }
        });
    }
` : '';

  return `// Generated by \`kreft tauri:sync\` (it runs by itself in \`kreft tauri:dev\` and \`kreft tauri:build\`). DO NOT EDIT.
// Change config/tauri.config.js instead; this file is written again from it every time.
// Your own Rust code goes in src/main.rs: it calls apply() below, or setup() from your own setup function.
// Every #[tauri::command] in src/ is registered below by itself: do not call .invoke_handler(…) in main.rs.
// kreft-summary: ${JSON.stringify(summary)}
#![allow(unused_imports, unused_mut, unused_variables, dead_code)]
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{Emitter, Listener, Manager};
${c.tray.enabled ? 'use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};\n' : ''}
const ALLOWED_NAVIGATION: &[&str] = &[${(c.webview.allowedNavigation||[]).map((o)=>rust(String(o))).join(', ')}];

/// The app's own pages (tauri://localhost, http(s)://tauri.localhost), about:blank, and the origins you allowed.
fn navigation_allowed(origins: &[String], url: &tauri::Url) -> bool {
    match url.scheme() {
        "tauri" | "about" => return true,
        _ => {}
    }
    if matches!(url.host_str(), Some("tauri.localhost")) { return true; }
    let origin = url.origin().ascii_serialization();
    origins.iter().any(|o| o.trim_end_matches('/') == origin)
}

// the right-click and DevTools keys, and window.kreftDesktop (bin/desktop/tauri-bridge.js)
const INIT_SCRIPT: &str = ${rust(initScript(c, commands))};
#[cfg(debug_assertions)]
const SELFTEST_PAGE: &str = ${rust(SELFTEST_PAGE)};
#[cfg(debug_assertions)]
const SELFTEST_INIT: &str = "window.__KREFT_CSP__ = []; document.addEventListener('securitypolicyviolation', function (e) { window.__KREFT_CSP__.push(e.violatedDirective + ' ' + (e.blockedURI || '')); });";

${menuFunction(c)}

${devtoolsFns}

/// kreftDesktop.openDevTools(), closeDevTools(), toggleDevTools()
#[tauri::command]
fn kreft_devtools(window: tauri::WebviewWindow, action: String) {
    match action.as_str() {
        "open" => open_devtools(&window),
        "close" => close_devtools(&window),
        _ => toggle_devtools(&window),
    }
}

/// kreftDesktop.getMenu() and setMenu('visible' | 'hidden'). macOS always has its menu bar.
#[tauri::command]
fn kreft_menu(window: tauri::WebviewWindow, mode: Option<String>) -> String {
    #[cfg(not(target_os = "macos"))]
    {
        match mode.as_deref() {
            Some("hidden") => { let _ = window.hide_menu(); }
            Some(_) => { let _ = window.show_menu(); }
            None => {}
        }
        if window.is_menu_visible().unwrap_or(false) { "visible".into() } else { "hidden".into() }
    }
    #[cfg(target_os = "macos")]
    {
        let _ = (window, mode);
        "visible".into()
    }
}

/// Adds the menu, the plugins, your commands and the setup of the configuration to the builder.
pub fn apply(builder: tauri::Builder<tauri::Wry>) -> tauri::Builder<tauri::Wry> {
    builder
        .menu(|handle| build_menu(handle))
        .on_menu_event(|app, event| {
            // an entry with an id was clicked: the page hears it (kreftDesktop.onMenu, or listen('kreft:menu'))
            let id = event.id().0.clone();
            if !id.starts_with("kreft-tray:") { let _ = app.emit("kreft:menu", id); }
        })
${pluginLines ? pluginLines + '\n' : ''}        // the #[tauri::command] functions of src/ (found by Kreft) and Kreft's own
        .invoke_handler(tauri::generate_handler![${handlers.join(', ')}])
        .setup(setup)
}

/// Creates the main window from tauri.conf.json and applies everything else. Call it from your own setup if you have one.
pub fn setup(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let handle = app.handle().clone();
    // the window may go to the app itself, the dev server (debug builds) and webview.allowedNavigation. Anything else is refused.
    let mut app_origins: Vec<String> = ALLOWED_NAVIGATION.iter().map(|s| s.to_string()).collect();
    #[cfg(debug_assertions)]
    if let Some(dev) = app.config().build.dev_url.as_ref() { app_origins.push(dev.origin().ascii_serialization()); }
    let config = app.config().app.windows.iter().find(|w| w.label == "main").cloned().ok_or("tauri.conf.json has no window with the label \\"main\\"")?;
    let mut window_builder = tauri::WebviewWindowBuilder::from_config(&handle, &config)?
        .initialization_script(INIT_SCRIPT)
        .on_navigation(move |url| {
            if navigation_allowed(&app_origins, url) { return true; }${opener ? `
            // webview.openExternalLinksInBrowser: another site opens in the system browser, the window stays
            if matches!(url.scheme(), "http" | "https" | "mailto" | "tel") {
                #[cfg(debug_assertions)]
                if std::env::var_os("KREFT_DESKTOP_SELFTEST").is_some() { return false; } // the self-test opens no browser
                let _ = tauri_plugin_opener::open_url(url.as_str(), None::<&str>);
            }` : ''}
            false
        });
    // the self-test (debug builds only) also records what the Content-Security-Policy blocked
    #[cfg(debug_assertions)]
    if std::env::var_os("KREFT_DESKTOP_SELFTEST").is_some() { window_builder = window_builder.initialization_script(SELFTEST_INIT); }
    let window = window_builder.build()?;
${c.menu.visibility === 'hidden' ? `
    // ---- menu.visibility is "hidden": no menu bar on Windows and Linux
    #[cfg(not(target_os = "macos"))]
    { let _ = window.hide_menu(); }
` : ''}${c.webview.zoomFactor !== 1 ? `
    let _ = window.set_zoom(${Number(c.webview.zoomFactor)}_f64);
` : ''}
    // ---- DevTools (devtools.*): F12 and Ctrl+Shift+I ask for them through the "kreft:toggle-devtools" event
    {
        let w = window.clone();
        app.listen("kreft:toggle-devtools", move |_| toggle_devtools(&w));
    }
${c.devtools.openOnStart ? `    ${c.devtools.production ? '' : '#[cfg(debug_assertions)]\n    '}open_devtools(&window);
` : ''}${trayCode(c)}${shortcutCode(c)}${deepLinkCode(c)}${update}${selfTest(c)}
    Ok(())
}
`;
}

// What the self-test runs in the page: window.kreftDesktop, a Rust command, the menu command, the policy, the API base
const SELFTEST_PAGE = `(async function () {
  var r = { bridge: typeof window.kreftDesktop, apiBase: window.__KREFT_API_BASE__ || null, text: ((document.body && document.body.innerText) || '').trim().replace(/\\s+/g, ' ').slice(0, 120) };
  var step = async function (name, fn) {
    try { r[name] = await Promise.race([fn(), new Promise(function (_, no) { setTimeout(function () { no(new Error('no answer in 1 s')); }, 1000); })]); }
    catch (e) { r[name] = { error: String(e && e.message || e) }; }
  };
  if (window.kreftDesktop) {
    r.runtime = kreftDesktop.runtime;
    await step('info', function () { return kreftDesktop.getInfo(); });
    await step('greet', function () { return kreftDesktop.commands.greet('Kreft'); });
    await step('greetObject', function () { return kreftDesktop.invoke('greet', { name: 'Obj' }); });
    await step('unknown', function () { return kreftDesktop.commands.nope(1); });
    await step('menu', function () { return kreftDesktop.getMenu(); });
    if (!window.__TAURI__.dialog) await step('missingPlugin', function () { return kreftDesktop.showOpenDialog(); }); // with the plugin it would open a real dialog
    await step('evalBlocked', function () { try { return new Function('return 1')() === 1 ? 'allowed' : '?'; } catch (e) { return 'blocked'; } });
  }
  r.blocked = (window.__KREFT_CSP__ || []).filter(function (v) { return !/eval/.test(v); }); // the eval step above is blocked on purpose
  window.__TAURI__.event.emit('kreft:selftest', r);
})();`;

// A test hook, in debug builds only: KREFT_DESKTOP_SELFTEST=<file> writes the real state of the window to the file and quits.
function selfTest(c) {
  return `
    // ---- test hook (debug builds only)
    #[cfg(debug_assertions)]
    if let Ok(path) = std::env::var("KREFT_DESKTOP_SELFTEST") {
        let w = window.clone();
        let handle = app.handle().clone();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(1500));
            let scale = w.scale_factor().unwrap_or(1.0);
            let size = w.inner_size().map(|s| s.to_logical::<f64>(scale)).ok();
            let opened_at_start = w.is_devtools_open();
            // window.kreftDesktop in the real web view: the page reports what it can do through an event
            let page = std::sync::Arc::new(std::sync::Mutex::new(None::<String>));
            let seen = page.clone();
            handle.listen("kreft:selftest", move |e| { *seen.lock().unwrap() = Some(e.payload().to_string()); });
            let _ = w.eval(SELFTEST_PAGE);
            std::thread::sleep(std::time::Duration::from_millis(2500));
            let page_state: serde_json::Value = page.lock().unwrap().as_deref().and_then(|t| serde_json::from_str(t).ok()).unwrap_or(serde_json::Value::Null);
            // try to leave the app, as a link or a script of the page would: the window must stay where it is
            let before = w.url().ok().map(|u| u.to_string());
            let _ = w.eval("window.location.href = 'https://example.com/'");
            std::thread::sleep(std::time::Duration::from_millis(2500));
            let after = w.url().ok().map(|u| u.to_string());
            toggle_devtools(&w);
            std::thread::sleep(std::time::Duration::from_millis(700));
            let state = serde_json::json!({
                "platform": std::env::consts::OS,
                "urlBefore": before,
                "urlAfterForeignNavigation": after,
                "windowCount": handle.webview_windows().len(),
                "title": w.title().ok(),
                "width": size.map(|s| s.width.round()),
                "height": size.map(|s| s.height.round()),
                "resizable": w.is_resizable().ok(),
                "fullscreen": w.is_fullscreen().ok(),
                "maximized": w.is_maximized().ok(),
                "decorated": w.is_decorated().ok(),
                "alwaysOnTop": null,
                "appMenu": handle.menu().map(|m| m.items().map(|v| v.len()).unwrap_or(0)),
                "menuVisible": if cfg!(target_os = "macos") { None } else { w.is_menu_visible().ok() },
                "devToolsOpenAtStart": opened_at_start,
                "devToolsOpenAfterToggle": w.is_devtools_open(),
                "tray": ${c.tray.enabled ? 'handle.tray_by_id("kreft-tray").is_some()' : 'false'},
                "page": page_state,
            });
            let _ = std::fs::write(path, serde_json::to_string_pretty(&state).unwrap_or_default());
            handle.exit(0);
        });
    }
`;
}

const MAIN_RS = `// Hides the extra console window on Windows release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

// Your Rust code. Everything the configuration controls (menu, DevTools, tray, plugins, shortcuts, updates) is in
// kreft_generated.rs, which is written from config/tauri.config.js: change the settings, not that file.
mod kreft_generated;

// A command the page can call. Kreft finds every #[tauri::command] in src/ and registers it by itself, so there is no
// generate_handler! to keep up to date. In a .kreft file:
//     const text = await kreftDesktop.commands.greet('Ada')
// Commands in another file (src/commands.rs) need \`mod commands;\` here and \`pub fn\`.
#[tauri::command]
fn greet(name: String) -> String {
    format!("Hello, {}! This came from Rust.", name)
}

fn main() {
    let builder = kreft_generated::apply(tauri::Builder::default());
    // Add your own plugins here. Do not call .invoke_handler(…) (it would replace the commands Kreft registered) or
    // .setup(…) (it would replace Kreft's); for a setup of your own, call kreft_generated::setup(app)? inside it.
    builder
        .run(tauri::generate_context!())
        .expect("error while running the Tauri application");
}
`;

// the main.rs the earlier Kreft wrote (before the configuration file existed)
const OLD_MAIN = /^\/\/ Hides the extra console window[\s\S]*tauri::Builder::default\(\)\s*\.run\(tauri::generate_context!\(\)\)[\s\S]*$/;

function writeIfChanged(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === content) return;
  fs.writeFileSync(file, content);
}

// Writes everything generated. Returns notes for the person (things that were kept as they were, and why).
function sync(root, c) {
  const dir = path.join(root, 'src-tauri');
  const notes = [];
  // main.rs first: it is yours, written once, and the commands are read from it
  const main = path.join(dir, 'src', 'main.rs');
  if (!fs.existsSync(main)) writeIfChanged(main, MAIN_RS);
  else {
    const old = fs.readFileSync(main, 'utf8');
    if (OLD_MAIN.test(old) && !old.includes('kreft_generated')) fs.writeFileSync(main, MAIN_RS);
    else if (!old.includes('kreft_generated')) notes.push('src-tauri/src/main.rs does not call kreft_generated::apply, so config/tauri.config.js has no effect on the menu, DevTools, tray or plugins. Add: mod kreft_generated; and kreft_generated::apply(tauri::Builder::default()). See the docs.');
    else if (/\.invoke_handler\s*\(/.test(rustCommands.stripRust(old))) notes.push('src-tauri/src/main.rs calls .invoke_handler(…), which replaces the commands Kreft registers (yours and kreftDesktop\'s). Remove it: every #[tauri::command] in src/ is registered by itself now.');
  }
  const scanned = rustCommands.scan(root);
  for (const p of scanned.problems) notes.push(`${p.file}:${p.line}: ${p.message}${p.fix ? ' ' + p.fix : ''}`);
  writeIfChanged(path.join(dir, 'tauri.conf.json'), JSON.stringify(tauriConf(c, pageOrigins(root)), null, 2) + '\n');
  writeIfChanged(path.join(dir, 'capabilities', 'default.json'), JSON.stringify(capabilities(c), null, 2) + '\n');
  writeIfChanged(path.join(dir, 'src', 'kreft_generated.rs'), generatedRust(c, scanned.commands));
  writeIfChanged(path.join(dir, 'kreft-desktop.d.ts'), rustCommands.dts(scanned.commands));
  writeIfChanged(path.join(dir, 'build.rs'), 'fn main() {\n    tauri_build::build()\n}\n');
  writeCargo(root, c, notes);

  if (!fs.existsSync(path.join(dir, '.gitignore'))) fs.writeFileSync(path.join(dir, '.gitignore'), '/target/\n/gen/\n');

  if (c.tray.enabled && c.tray.icon) {
    const src = path.resolve(root, c.tray.icon);
    if (fs.existsSync(src)) {
      fs.mkdirSync(path.join(dir, 'icons'), { recursive: true });
      fs.copyFileSync(src, path.join(dir, 'icons', 'kreft-tray.png'));
    } else notes.push(`tray.icon: ${c.tray.icon} does not exist, so the tray icon file was not copied and the build will fail. Fix the path or set tray.icon to null.`);
  }
  return notes;
}

module.exports = { sync, tauriConf, capabilities, generatedRust, cargoToml, dependencyBlock, profileBlock, features, menuFunction, csp, pageOrigins, updateEndpoint, initScript, MAIN_RS, BEGIN, END, PBEGIN, PEND };
