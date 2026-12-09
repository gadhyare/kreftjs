'use strict';
// Expo apps: a theme.css colour mistake and a prop an <edge-…> component does not have are reported, with the
// line or the prop to fix, instead of the phone showing a wrong look without a word. And <edge-text-input>
// takes border, shadow and variant="filled", on Expo and on the web.   Run: node --test test/expo-warnings.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { themeWarnings, extractCssVars } = require('../bin/expo/compile-style.js');
const { edgeProps, unknownPropMessage } = require('../bin/expo/edge-props.js');
const { compileKreftToExpo } = require('../bin/expo/index.js');

const ROOT = path.join(__dirname, '..');
const KREFT = path.join(ROOT, 'bin', 'kreftjs.js');
const MISSING_SEMICOLON = ':root {\n  --edge-bg: #F5F3EC;\n  --edge-card: #F5F3EC\n  --edge-surface: #F1F5F9;\n}\n';

test('theme.css: a line without its ";" is named with its line, and both colours are still read', () => {
  const warnings = themeWarnings(MISSING_SEMICOLON, 'theme.css');
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /^theme\.css line 3: "--edge-card: #F5F3EC" has no ";" at its end, so line 4 \(--edge-surface\) became part of its value\. Add the ";"/);
  const vars = extractCssVars(MISSING_SEMICOLON);
  assert.equal(vars['--edge-card'], '#F5F3EC');
  assert.equal(vars['--edge-surface'], '#F1F5F9');
});

test('theme.css: a colour that is not one is named; the last line of a block needs no ";"; comments keep the line numbers', () => {
  const css = '/* a\n   comment */\n:root {\n  --edge-accent: #FB5F0;\n  --edge-danger: rgba(225, 29, 72;\n  --edge-fg: var(--foreground);\n  --edge-bg: #fff\n}\n';
  const warnings = themeWarnings(css, 'theme.css');
  assert.deepEqual(warnings.map((w) => w.split(':')[0]), ['theme.css line 4', 'theme.css line 5']);
  assert.match(warnings[0], /--edge-accent is "#FB5F0", which is not a colour\. Write #RGB, #RRGGBB or #RRGGBBAA/);
  assert.match(warnings[1], /the "\)" at its end is missing/);
});

test('edge props are read from the native components, with their aliases', () => {
  const props = edgeProps();
  for (const p of ['label', 'placeholder', 'icon', 'variant', 'border', 'shadow']) assert.ok(props.get('EdgeTextInput').has(p), p);
  assert.equal(props.get('EdgeInput'), props.get('EdgeTextInput'), 'EdgeInput is EdgeTextInput');
  assert.ok(props.get('EdgeBottomNav').has('onSelect'));
  assert.equal(unknownPropMessage('EdgeIcon', 'edge-icon', 'name'), null);
  assert.match(unknownPropMessage('EdgeIcon', 'edge-icon', 'src'), /^<edge-icon> has no "src" on Expo, so it is ignored\. Its props: color, filled, name, size, style\.$/);
  assert.match(unknownPropMessage('EdgeBottomNav', 'edge-bottom-nav', 'iconsize'), /Did you mean iconSize\?$/);
});

test('a page: an attribute an <edge-…> tag has no prop for is reported; an event the component has is not', () => {
  const page = `state q = ''\naction pick(p) {}\n<view>\n  <edge-text-input icon="search" k-model="q" rounded="full" />\n  <edge-bottom-nav items={[]} @select="pick($event)" iconsize={22} />\n  <input type="checkbox" k-model="q">\n</view>\n`;
  const { warnings } = compileKreftToExpo(page, 'pages/Home.kreft', {});
  assert.deepEqual(warnings, [
    'pages/Home.kreft: <edge-text-input> has no "rounded" on Expo, so it is ignored. Its props: border, icon, iconPosition, label, multiline, onChangeText, passwordToggle, placeholder, secureTextEntry, shadow, style, type, value, variant.',
    'pages/Home.kreft: <edge-bottom-nav> has no "iconsize" on Expo, so it is ignored. Did you mean iconSize?',
  ]);
});

test('<edge-text-input border={false} shadow="none" variant="filled"> compiles with no warning, and the native field uses them', () => {
  const page = `<view>\n  <edge-text-input icon="search" border={false} shadow="none" variant="filled" />\n</view>\n`;
  const { warnings, code } = compileKreftToExpo(page, 'pages/Home.kreft', {});
  assert.deepEqual(warnings, []);
  assert.match(code, /<EdgeTextInput icon="search" border=\{false\} shadow="none" variant="filled"/);
  const native = fs.readFileSync(path.join(ROOT, 'bin', 'expo', 'edge-native-controls.js'), 'utf8');
  assert.match(native, /\(filled \|\| isOff\(border\)\) && \{ borderWidth: 0 \}/);
  assert.match(native, /\(filled \|\| isOff\(shadow\)\) && \{ shadowOpacity: 0, elevation: 0 \}/);
});

test('the web <edge-text-input> takes border and shadow too', () => {
  const web = fs.readFileSync(path.join(ROOT, 'templates', 'mobile', 'edge', 'EdgeTextInput.kreft'), 'utf8');
  assert.match(web, /^prop border = true$/m);
  assert.match(web, /^prop shadow = true$/m);
  assert.match(web, /\(off\(border\) \? ' no-border' : ''\) \+ \(off\(shadow\) \? ' no-shadow' : ''\)/);
  assert.match(web, /\.fld\.no-border:not\(\.focus\):not\(\.bad\) \{ border-color: transparent; \}/);
});

test('kreft expo:check reports the theme.css line, and --strict fails on it', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-warn-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = spawnSync(process.execPath, [KREFT, 'new', 'app', '--expo', '--js', '--no-install'], { cwd: dir, encoding: 'utf8', input: '' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const app = path.join(dir, 'app');
  const theme = path.join(app, 'frontend', 'theme.css');
  fs.writeFileSync(theme, fs.readFileSync(theme, 'utf8').replace('--edge-card: #FFFFFF;', '--edge-card: #FFFFFF'));
  const check = spawnSync(process.execPath, [KREFT, 'expo:check', '--strict'], { cwd: app, encoding: 'utf8' });
  assert.equal(check.status, 1, check.stdout + check.stderr);
  assert.match(check.stdout, /\[warn\]  theme\.css line \d+: "--edge-card: #FFFFFF" has no ";" at its end/);
});
