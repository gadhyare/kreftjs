/*
 * desktop.d.ts is made from the schema (schema.js), so the types, the editor autocomplete and the validation can never
 * disagree. Regenerate it with:  node bin/desktop/dts.js --write     (a test fails when the committed file is out of date)
 */
const fs = require('fs');
const path = require('path');
const { SCHEMA, appliesTo, pick } = require('./schema.js');

const NAME = { electron: 'Electron', tauri: 'Tauri' };
const pascal = (s) => s[0].toUpperCase() + s.slice(1);
const lit = (v) => JSON.stringify(v);

function valuesOf(n, rt) { return Array.isArray(n.values) ? n.values : n.values[rt]; }

function defaultText(n, rt) {
  const d = pick(n.default, rt);
  if (d === undefined || d === null || (Array.isArray(d) && d.length > 3) || (typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length)) return '';
  if (Array.isArray(d) && !d.length) return '';
  return ` Default: \`${JSON.stringify(d)}\`.`;
}

function jsdoc(text, indent) {
  const pad = ' '.repeat(indent);
  return `${pad}/** ${text.replace(/\*\//g, '* /')} */\n`;
}

// the type of one option
function typeOf(n, rt, named, path) {
  let t;
  switch (n.kind) {
    case 'bool': t = 'boolean'; break;
    case 'int': case 'number': t = 'number'; break;
    case 'string': t = 'string'; break;
    case 'enum': t = valuesOf(n, rt).map(lit).join(' | '); break;
    case 'map': t = 'Record<string, unknown>'; break;
    case 'list': {
      const it = n.items;
      let inner;
      if (it.kind === 'group') {
        const iname = `${NAME[rt]}${path.slice(-2).map(pascal).join('')}Entry`;
        named.add(iname, it, rt);
        inner = iname;
      } else if (it.kind === 'enum') inner = valuesOf(it, rt).map(lit).join(' | ');
      else inner = 'string';
      t = `Array<${inner}>`;
      break;
    }
    default: t = 'unknown';
  }
  return n.nullable ? `${t} | null` : t;
}

function body(fields, rt, named, indent, trail) {
  let out = '';
  for (const [k, f] of Object.entries(fields)) {
    if (!appliesTo(f, rt)) continue;
    const doc = (f.doc || '') + (f.kind === 'group' ? '' : defaultText(f, rt));
    out += jsdoc(doc, indent);
    if (f.kind === 'group') out += `${' '.repeat(indent)}${k}?: {\n${body(f.fields, rt, named, indent + 2, [...trail, k])}${' '.repeat(indent)}};\n`;
    else out += `${' '.repeat(indent)}${k}?: ${typeOf(f, rt, named, [...trail, k])};\n`;
  }
  return out;
}

function generate() {
  let out = `// Generated from bin/desktop/schema.js by "node bin/desktop/dts.js --write". Do not edit.
// Types for config/electron.config.js and config/tauri.config.js:
//   /** @type {import('kreftjs/desktop').ElectronConfig} */
//   module.exports = { window: { width: 1000 } }
// or: const { defineElectronConfig } = require('kreftjs/desktop'); module.exports = defineElectronConfig({ … })

/** What a config function receives. */
export interface DesktopConfigContext {
  runtime: 'electron' | 'tauri';
  /** "development" for \`kreft <runtime>:dev\`, "production" for \`kreft <runtime>:build\`. */
  mode: 'development' | 'production';
  platform: NodeJS.Platform;
  env: NodeJS.ProcessEnv;
}
`;
  for (const rt of ['electron', 'tauri']) {
    const entries = new Map();
    const named = {
      add(name, group, runtime) { if (!entries.has(name)) entries.set(name, [group, runtime]); },
    };
    const main = body(SCHEMA.fields, rt, named, 2, []);
    let extra = '';
    for (const [name, [group]] of entries) {
      let fields = '';
      for (const [k, f] of Object.entries(group.fields)) {
        fields += jsdoc((f.doc || '') + defaultText(f, rt), 2);
        fields += `  ${k}?: ${f.recursive ? `Array<${name}> | null` : typeOf(f, rt, named, [k])};\n`;
      }
      extra += `\n/** ${group.doc} */\nexport interface ${name} {\n${fields}}\n`;
    }
    out += `${extra}
/** The settings of an ${NAME[rt]} app (config/${rt}.config.js). Every option is optional: what you leave out keeps its default. */
export interface ${NAME[rt]}Config {
${main}}

/** The file may export the settings, or a function that returns them. */
export type ${NAME[rt]}ConfigExport = ${NAME[rt]}Config | ((context: DesktopConfigContext) => ${NAME[rt]}Config | Promise<${NAME[rt]}Config>);

/** Gives the editor autocomplete and type checks; returns what it receives. */
export function define${NAME[rt]}Config(config: ${NAME[rt]}ConfigExport): ${NAME[rt]}ConfigExport;
`;
  }
  out += `
/** The "desktop" key of kreftjs.config.json: settings for both runtimes. An option one runtime lacks is ignored there. */
export type SharedDesktopConfig = ElectronConfig & TauriConfig;
` + BRIDGE;
  return out;
}

// window.kreftDesktop: written by hand here (it is code, not settings). Electron: templates/desktop/electron-preload.js;
// Tauri: bin/desktop/tauri-bridge.js. Each app's own Rust commands are typed in src-tauri/kreft-desktop.d.ts.
const BRIDGE = `
/** Electron's dialog options, which Tauri's dialogs also take. */
export interface KreftFileFilter { name: string; extensions: string[] }
export interface KreftOpenDialogOptions { title?: string; defaultPath?: string; filters?: KreftFileFilter[]; properties?: Array<'openFile' | 'openDirectory' | 'multiSelections'> }
export interface KreftSaveDialogOptions { title?: string; defaultPath?: string; filters?: KreftFileFilter[] }
export interface KreftMessageBoxOptions { type?: 'none' | 'info' | 'error' | 'question' | 'warning'; title?: string; message: string; detail?: string; buttons?: string[] }
export interface KreftUpdateEvent { event: 'update-available' | 'update-not-available' | 'download-progress' | 'update-downloaded' | 'error' | string; info: unknown }
export interface KreftAppInfo { name: string; version: string; platform: string; arch?: string | null; isPackaged: boolean; runtime?: 'tauri'; tauri?: string }

/**
 * window.kreftDesktop (Kreftjs.desktop): the same functions in an Electron and a Tauri window. null in a browser.
 * A function returns a function that stops listening when its name starts with "on".
 */
export interface KreftDesktopBridge<Commands = Record<string, (...args: any[]) => Promise<any>>> {
  readonly isElectron: boolean;
  readonly isTauri?: boolean;
  readonly runtime?: 'tauri';
  /** Tauri: your #[tauri::command] functions, arguments in order: await kreftDesktop.commands.greet('Ada') */
  readonly commands: Commands;
  /** Electron: a handler of electron/custom.js ("app:name"). Tauri: a Rust command ("name"; "app:name" works too). */
  invoke(name: string, ...args: unknown[]): Promise<any>;
  on(event: string, callback: (payload: any) => void): () => void;
  emit?(event: string, payload?: unknown): Promise<void>;
  getInfo(): Promise<KreftAppInfo>;
  minimize(): Promise<void>;
  /** Maximizes the window, or puts it back when it is maximized. */
  maximize(): Promise<void>;
  close(): Promise<void>;
  setTitle?(title: string): Promise<void>;
  setFullscreen?(on?: boolean): Promise<void>;
  setAlwaysOnTop?(on?: boolean): Promise<void>;
  /** Move the window with the mouse, for a window without a frame (or use the data-tauri-drag-region attribute). */
  startDragging?(): Promise<void>;
  getMenu(): Promise<string>;
  setMenu(mode: 'visible' | 'hidden' | 'auto'): Promise<string | void>;
  openDevTools(mode?: string): Promise<void>;
  closeDevTools(): Promise<void>;
  toggleDevTools(): Promise<void>;
  notify(title: string, body?: string): Promise<boolean | void>;
  showMessageBox(options: KreftMessageBoxOptions): Promise<{ response: number; checkboxChecked: boolean }>;
  showOpenDialog(options?: KreftOpenDialogOptions): Promise<{ canceled: boolean; filePaths: string[] }>;
  showSaveDialog(options?: KreftSaveDialogOptions): Promise<{ canceled: boolean; filePath?: string }>;
  openExternal?(url: string): Promise<void>;
  copyText?(text: string): Promise<void>;
  readText?(): Promise<string>;
  /** The id of a menu entry (menu.template) that was clicked. */
  onMenu(callback: (id: string) => void): () => void;
  /** The id of a tray entry with action "emit". */
  onTray(callback: (id: string) => void): () => void;
  /** Tauri: the id of a global shortcut (shortcuts). */
  onShortcut?(callback: (id: string) => void): () => void;
  /** Tauri: the addresses of a deep link (deepLinks.schemes), also the one that started the app. */
  onDeepLink?(callback: (urls: string[]) => void): () => void;
  /** Tauri: the app was opened again (app.singleInstance), with its arguments. */
  onSecondInstance?(callback: (args: string[]) => void): () => void;
  onUpdate(callback: (event: KreftUpdateEvent) => void): () => void;
  checkForUpdates(): Promise<unknown>;
  /** Downloads and installs the update (Tauri: then restarts the app). */
  installUpdate(): Promise<unknown>;
}
`;

const FILE = path.join(__dirname, '..', '..', 'desktop.d.ts');

if (require.main === module) {
  const text = generate();
  if (process.argv.includes('--write')) { fs.writeFileSync(FILE, text); console.log('Wrote ' + FILE); } else process.stdout.write(text);
}

module.exports = { generate, FILE };
