'use strict';
// Expo apps in their own font: the files in frontend/fonts/ and --edge-font in theme.css reach every text,
// in the file of the right weight, and the app waits for them before its first screen.
//   Run: node --test test/expo-fonts.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const esbuild = require('esbuild');
const fonts = require('../bin/expo/fonts.js');

const CLI = path.join(__dirname, '..', 'bin', 'kreftjs.js');

// runs a generated fonts.js with a stand-in expo-font, and returns its exports and the files it loaded
function runFontsSource(source) {
  const loaded = [];
  const cjs = esbuild.transformSync(source, { format: 'cjs', loader: 'js' }).code;
  const m = { exports: {} };
  const req = (name) => {
    if (name === 'expo-font') return { loadAsync: async (files) => { loaded.push(...Object.keys(files)); } };
    return `asset:${name}`;
  };
  new Function('require', 'module', 'exports', cjs)(req, m, m.exports);
  return { ...m.exports, loaded };
}

test('a family is its files with the weights their names say; italics and other names are not part of it', () => {
  const files = ['Cairo-Bold', 'Cairo-BoldItalic', 'Cairo-Light', 'Cairo-Regular', 'Cairo-SemiBold', 'CairoPlay', 'Tajawal-Bold']
    .map((name) => ({ name, rel: `fonts/${name}.ttf` }));
  assert.deepEqual(fonts.familyFiles('Cairo', files), [
    { name: 'Cairo-Bold', weight: 700 }, { name: 'Cairo-Light', weight: 300 },
    { name: 'Cairo-Regular', weight: 400 }, { name: 'Cairo-SemiBold', weight: 600 },
  ]);
  assert.equal(fonts.familyName({ '--edge-font': '"Cairo", sans-serif' }), 'Cairo');
  assert.equal(fonts.familyWarning('Cairo', files), null);
  assert.match(fonts.familyWarning('Almarai', files), /--edge-font is Almarai, but frontend\/fonts\/ has no Almarai\.ttf, Almarai-Regular\.ttf or Almarai-Bold\.ttf, so the system font is used\. It has: Cairo-Bold\.ttf/);
});

test('font files of the family in another folder are named, with where to move them', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-fonts-elsewhere-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'layouts', 'fonts'), { recursive: true });
  for (const f of ['Cairo-Regular.ttf', 'Cairo-Bold.ttf']) fs.writeFileSync(path.join(root, 'layouts', 'fonts', f), 'x');
  fs.mkdirSync(path.join(root, 'node_modules', 'x'), { recursive: true });
  fs.writeFileSync(path.join(root, 'node_modules', 'x', 'Cairo-Light.ttf'), 'x');
  assert.deepEqual(fonts.misplacedFonts(root, 'Cairo'), ['layouts/fonts/Cairo-Bold.ttf', 'layouts/fonts/Cairo-Regular.ttf'], 'node_modules is not looked in');
  assert.match(fonts.familyWarning('Cairo', fonts.fontFiles(root), fonts.misplacedFonts(root, 'Cairo')),
    /--edge-font is Cairo, but its files are in frontend\/layouts\/fonts\/ \(Cairo-Bold\.ttf, Cairo-Regular\.ttf\)\. Kreft reads fonts from frontend\/fonts\/ only: move them there\./);
});

test('fonts.js loads every file, and gives each weight the closest file of the family', async () => {
  const files = ['Cairo-Bold', 'Cairo-Light', 'Cairo-Regular'].map((name) => ({ name, rel: `fonts/${name}.ttf` }));
  const f = runFontsSource(fonts.fontsSource(files, 'Cairo'));
  await f.loadFonts();
  assert.deepEqual(f.loaded, ['Cairo-Bold', 'Cairo-Light', 'Cairo-Regular']);
  assert.equal(f.FONT_FILES['Cairo-Bold'], 'asset:../src/fonts/Cairo-Bold.ttf');
  assert.equal(f.fontFor(undefined), 'Cairo-Regular');
  assert.equal(f.fontFor('bold'), 'Cairo-Bold');
  assert.equal(f.fontFor('600'), 'Cairo-Bold');
  assert.equal(f.fontFor(300), 'Cairo-Light');
  const none = runFontsSource(fonts.fontsSource([], ''));
  assert.equal(none.fontFor('bold'), null, 'no files: the system font');
  await none.loadFonts();
});

test('kreft expo:build with frontend/fonts/ and --edge-font: the files, the loader, and text that draws with them', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-fonts-'));
  try {
    const appDir = path.join(base, 'app');
    assert.equal(spawnSync(process.execPath, [CLI, 'new', appDir, '--expo', '--empty'], { encoding: 'utf8' }).status, 0);
    const front = path.join(appDir, 'frontend');
    fs.mkdirSync(path.join(front, 'fonts'));
    for (const f of ['Cairo-Regular.ttf', 'Cairo-Bold.ttf']) fs.writeFileSync(path.join(front, 'fonts', f), 'not a real font');
    const theme = path.join(front, 'theme.css');
    fs.writeFileSync(theme, fs.readFileSync(theme, 'utf8').replace(':root {', ':root {\n  --edge-font: Cairo;'));
    fs.writeFileSync(path.join(front, 'pages', 'Home.kreft'), "<view>\n  <h1>مرحبا</h1>\n  <input placeholder=\"اسمك\">\n</view>\n");

    const built = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' });
    assert.equal(built.status, 0, built.stdout + built.stderr);
    assert.doesNotMatch(built.stdout, /--edge-font/, 'no warning: the family has its files');
    const out = path.join(appDir, 'dist-expo');
    assert.ok(fs.existsSync(path.join(out, 'src', 'fonts', 'Cairo-Bold.ttf')), 'the files are copied');
    const fontsJs = fs.readFileSync(path.join(out, '_kreft', 'fonts.js'), 'utf8');
    assert.match(fontsJs, /"Cairo-Bold": require\("\.\.\/src\/fonts\/Cairo-Bold\.ttf"\),/);
    assert.match(fontsJs, /const FAMILY = \[\{"name":"Cairo-Bold","weight":700\},\{"name":"Cairo-Regular","weight":400\}\];/);
    assert.ok(JSON.parse(fs.readFileSync(path.join(out, 'package.json'), 'utf8')).dependencies['expo-font'], 'expo-font is installed with the app');
    assert.match(fs.readFileSync(path.join(out, '_kreft', 'runtime.js'), 'utf8'), /await loadFonts\(\);/, 'the first screen waits for the fonts');
    const edge = fs.readFileSync(path.join(out, '_kreft', 'edge.js'), 'utf8');
    assert.match(edge, /export const Text = React\.forwardRef/);
    assert.match(edge, /export const TextInput = React\.forwardRef/);
    const page = fs.readFileSync(path.join(out, 'src', 'pages', 'Home.js'), 'utf8');
    assert.match(page, /import \{ Text, TextInput \} from "\.\.\/\.\.\/_kreft\/edge\.js";/, 'a page\'s text draws in the font too');
    assert.doesNotMatch(page, /import \{[^}]*\bText\b[^}]*\} from 'react-native'/);

    // a family without its files is named, and the app keeps the system font
    fs.writeFileSync(theme, fs.readFileSync(theme, 'utf8').replace('--edge-font: Cairo;', '--edge-font: Almarai;'));
    const again = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' });
    assert.equal(again.status, 0, again.stdout + again.stderr);
    assert.match(again.stdout, /--edge-font is Almarai, but frontend\/fonts\/ has no Almarai\.ttf/);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('kreft expo:build without fonts: no expo-font, and fonts.js keeps the system font', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-nofonts-'));
  try {
    const appDir = path.join(base, 'app');
    assert.equal(spawnSync(process.execPath, [CLI, 'new', appDir, '--expo', '--empty'], { encoding: 'utf8' }).status, 0);
    const built = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' });
    assert.equal(built.status, 0, built.stdout + built.stderr);
    const out = path.join(appDir, 'dist-expo');
    assert.equal(JSON.parse(fs.readFileSync(path.join(out, 'package.json'), 'utf8')).dependencies['expo-font'], undefined);
    assert.match(fs.readFileSync(path.join(out, '_kreft', 'fonts.js'), 'utf8'), /export function fontFor\(\) \{ return null; \}/);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});
