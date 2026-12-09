/* The editor plugins in editors/ and the `kreft editor` command that installs them. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
const tmp = (t) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-editors-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };
const quiet = () => {};

test('vscode: Emmet is on for .kreft files by default, and a user\'s own list keeps its entries', () => {
  const pkg = JSON.parse(read('editors/vscode/package.json'));
  assert.deepEqual(pkg.contributes.configurationDefaults['emmet.includeLanguages'], { kreftjs: 'html' });
  assert.equal(pkg.contributes.languages[0].id, 'kreftjs', 'the Emmet setting names the language id');
  const { emmetIsOn, withKreftEmmet } = require('../editors/vscode/extension.js');
  assert.equal(emmetIsOn({ kreftjs: 'html' }), true);
  assert.equal(emmetIsOn({ blade: 'html' }), false);
  assert.equal(emmetIsOn(undefined), false);
  assert.deepEqual(withKreftEmmet({ blade: 'html' }), { blade: 'html', kreftjs: 'html' });
  assert.deepEqual(withKreftEmmet(undefined), { kreftjs: 'html' });
});

test('kreft vscode: also installs in Antigravity, Cursor and Windsurf and writes the Emmet setting, keeping the project\'s own', (t) => {
  const home = tmp(t), project = tmp(t);
  const forks = ['.antigravity', '.antigravity-ide', '.cursor', '.windsurf'];   // each editor's folder in the home folder
  for (const fork of forks) fs.mkdirSync(path.join(home, fork), { recursive: true });
  fs.mkdirSync(path.join(project, '.vscode'));
  fs.writeFileSync(path.join(project, '.vscode', 'settings.json'), '{"emmet.includeLanguages":{"blade":"html"}}');
  execFileSync(process.execPath, [path.join(ROOT, 'bin', 'kreftjs.js'), 'vscode'], { cwd: project, env: { ...process.env, HOME: home, USERPROFILE: home }, stdio: 'pipe' });
  const version = JSON.parse(read('editors/vscode/package.json')).version;
  for (const editor of ['.vscode', ...forks]) {
    assert.ok(fs.existsSync(path.join(home, editor, 'extensions', `kreft.kreftjs-${version}`, 'package.json')), editor);
    const listed = JSON.parse(fs.readFileSync(path.join(home, editor, 'extensions', 'extensions.json'), 'utf8'));
    assert.deepEqual(listed.map((e) => [e.identifier.id, e.version]), [['kreft.kreftjs', version]], editor + ': listed, so the editor loads it');
  }
  assert.ok(!fs.existsSync(path.join(home, '.kiro')), 'an editor that is not there gets no folder');
  const settings = JSON.parse(fs.readFileSync(path.join(project, '.vscode', 'settings.json'), 'utf8'));
  assert.deepEqual(settings['emmet.includeLanguages'], { blade: 'html', kreftjs: 'html' });
});

test('zed: the extension starts its own Emmet server and sends .kreft files to it as html', () => {
  const toml = read('editors/zed/extension.toml');
  assert.match(toml, /\[language_servers\.kreft-emmet\]\s+name = "Kreft Emmet"\s+languages = \["Kreft"\]/);
  assert.match(toml, /\[language_servers\.kreft-emmet\.language_ids\]\s+"Kreft" = "html"/);
  assert.match(read('editors/zed/languages/kreft/config.toml'), /^name = "Kreft"$/m, 'the same language name');
  assert.match(read('editors/zed/Cargo.toml'), /crate-type = \["cdylib"\]/);
  const version = (s) => s.match(/^version = "([^"]+)"/m)[1];
  assert.equal(version(read('editors/zed/Cargo.toml')), version(toml));
  assert.match(read('editors/zed/src/lib.rs'), /register_extension!\(KreftExtension\)/);
});

test('sublime: the scopes are the ones the Emmet package looks for', () => {
  const syntax = read('editors/sublime/Kreft.sublime-syntax');
  assert.match(syntax, /^scope: text\.html\.kreft$/m, 'Emmet markup: "text.html - text.html source"');
  assert.match(syntax, /embed: scope:text\.html\.basic/, '<style> inside is source.css: Emmet stylesheet');
  assert.doesNotMatch(syntax, /embed_scope: meta\.embedded/, 'Emmet does not capture abbreviations in meta.embedded');
  JSON.parse(read('editors/sublime/Kreft.sublime-settings').replace(/^\s*\/\/.*$/gm, ''));
});

test('jetbrains: snippets become live templates', () => {
  const { liveTemplate, liveTemplatesXml } = require('../editors/jetbrains/build.js');
  assert.deepEqual(liveTemplate('state ${1:name} = ${2:0}'), { value: 'state $V1$ = $V2$', variables: [{ name: 'V1', expression: '', defaultValue: '"name"' }, { name: 'V2', expression: '', defaultValue: '"0"' }] });
  assert.equal(liveTemplate(['action ${1:name}(${2}) {', '  $0', '}']).value, 'action $V1$($V2$) {\n  $END$\n}');
  assert.equal(liveTemplate('on ${1|start,ready|} {').variables[0].expression, 'enum("start", "ready")');
  assert.equal(liveTemplate('k-if={${1:condition}}').value, 'k-if={$V1$}');
  assert.equal(liveTemplate('{for ${1:item} in ${2:items} key ${1:item}.id}').variables.length, 2, 'a place used twice is one variable');
  assert.equal(liveTemplate('costs $5 or US$').value, 'costs $V5$ or US$$', 'a lone $ is doubled');
  assert.equal(liveTemplate('k-case="${1:\'a\'}"').variables[0].defaultValue, '"\'a\'"');
  const xml = liveTemplatesXml({ a: { prefix: 'x<y', body: 'a "b"\n<c>', description: 'd & e' } });
  assert.match(xml, /name="x&lt;y" value="a &quot;b&quot;&#10;&lt;c&gt;" description="d &amp; e"/);
  assert.match(xml, /<option name="HTML" value="true" \/>/);
});

/* reads a zip back with nothing but zlib: the central directory, then each file */
function unzip(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const files = {};
  let at = buf.readUInt32LE(end + 16);
  for (let i = 0; i < buf.readUInt16LE(end + 10); i++) {
    assert.equal(buf.readUInt32LE(at), 0x02014b50);
    const size = buf.readUInt32LE(at + 20), nameLength = buf.readUInt16LE(at + 28), local = buf.readUInt32LE(at + 42);
    const name = buf.toString('utf8', at + 46, at + 46 + nameLength);
    assert.equal(buf.readUInt32LE(local), 0x04034b50);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = zlib.inflateRawSync(buf.subarray(start, start + size));
    assert.equal(zlib.crc32 ? zlib.crc32(data) >>> 0 : buf.readUInt32LE(at + 16), buf.readUInt32LE(at + 16), name);
    files[name] = data.toString('utf8');
    at += 46 + nameLength + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
  return files;
}

test('jetbrains: the built .jar holds the plugin, and building twice gives the same file', (t) => {
  const { build, pluginVersion } = require('../editors/jetbrains/build.js');
  const out = tmp(t);
  const jar = build(out);
  assert.equal(path.basename(jar), `kreft-jetbrains-${pluginVersion()}.jar`);
  const first = fs.readFileSync(jar);
  const files = unzip(first);
  assert.deepEqual(Object.keys(files), ['META-INF/MANIFEST.MF', 'META-INF/plugin.xml', 'META-INF/pluginIcon.svg', 'liveTemplates/Kreft.xml']);
  assert.match(files['META-INF/plugin.xml'], /<fileType name="HTML" extensions="kreft;kreftjs"\/>/, '.kreft is HTML to the IDE: Emmet comes with it');
  assert.doesNotMatch(files['META-INF/plugin.xml'], /implementationClass=|<actions>|<applicationListeners>/, 'the plugin has no code');
  assert.match(files['META-INF/plugin.xml'], /<defaultLiveTemplates file="\/liveTemplates\/Kreft\.xml"\/>/);
  const snippets = JSON.parse(read('editors/vscode/snippets/kreftjs.json'));
  assert.equal((files['liveTemplates/Kreft.xml'].match(/<template /g) || []).length, Object.keys(snippets).length);
  assert.ok(first.equals(fs.readFileSync(build(out))));
  if (process.platform !== 'win32') {
    try { execFileSync('unzip', ['-tq', jar], { stdio: 'pipe' }); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
});

test('vim: file type, HTML colors and Emmet as html', () => {
  assert.match(read('editors/vim/ftdetect/kreft.vim'), /\*\.kreft,\*\.kreftjs setfiletype kreft/);
  assert.match(read('editors/vim/syntax/kreft.vim'), /runtime! syntax\/html\.vim/);
  assert.match(read('editors/vim/ftplugin/kreft.vim'), /g:user_emmet_settings\.kreft = \{'extends': 'html'\}/);
});

test('kreft editor: each plugin goes where its editor looks for it', (t) => {
  const editors = require('../bin/editors.js');
  const home = tmp(t);
  const mac = { home, platform: 'darwin', env: {} };

  assert.deepEqual(editors.installSublime(mac, quiet), [], 'no Sublime Text: nothing is created');
  const packages = path.join(home, 'Library', 'Application Support', 'Sublime Text', 'Packages');
  fs.mkdirSync(packages, { recursive: true });
  assert.deepEqual(editors.installSublime(mac, quiet), [path.join(packages, 'Kreft')]);
  assert.ok(fs.existsSync(path.join(packages, 'Kreft', 'Kreft.sublime-syntax')));

  const [zed] = editors.installZed(mac, quiet);
  assert.equal(zed, path.join(home, '.kreft', 'editors', 'zed'));
  assert.ok(fs.existsSync(path.join(zed, 'src', 'lib.rs')) && fs.existsSync(path.join(zed, 'languages', 'kreft', 'config.toml')));
  assert.ok(!fs.existsSync(path.join(zed, 'target')) && !fs.existsSync(path.join(zed, '.gitignore')));

  const support = path.join(home, 'Library', 'Application Support', 'JetBrains');
  fs.mkdirSync(path.join(support, 'WebStorm2025.2'), { recursive: true });
  fs.mkdirSync(path.join(support, 'Toolbox'), { recursive: true });
  fs.mkdirSync(path.join(support, 'WebStorm2025.2', 'plugins'));
  fs.writeFileSync(path.join(support, 'WebStorm2025.2', 'plugins', 'kreft-jetbrains-0.0.1.jar'), 'old');
  const [jar, ...ides] = editors.installJetbrains(mac, quiet);
  assert.deepEqual(ides, [path.join(support, 'WebStorm2025.2', 'plugins')], 'Toolbox is not an IDE');
  assert.deepEqual(fs.readdirSync(ides[0]), [path.basename(jar)], 'the older version is replaced');
  assert.deepEqual(editors.jetbrainsFolders({ home, platform: 'linux', env: {} }), []);
  fs.mkdirSync(path.join(home, '.local', 'share', 'JetBrains', 'PhpStorm2025.1'), { recursive: true });
  assert.deepEqual(editors.jetbrainsFolders({ home, platform: 'linux', env: {} }), [path.join(home, '.local', 'share', 'JetBrains', 'PhpStorm2025.1')]);

  assert.deepEqual(editors.vimFolders(mac), [path.join(home, '.vim', 'pack', 'kreft', 'start', 'kreft')], 'neither is there: Vim');
  fs.mkdirSync(path.join(home, '.config', 'nvim'), { recursive: true });
  const vim = editors.installVim(mac, quiet);
  assert.deepEqual(vim, [path.join(home, '.config', 'nvim', 'pack', 'kreft', 'start', 'kreft')]);
  assert.ok(fs.existsSync(path.join(vim[0], 'ftdetect', 'kreft.vim')));
  assert.deepEqual(editors.vimFolders({ home, platform: 'win32', env: { LOCALAPPDATA: path.join(home, 'Local') } }), [path.join(home, 'vimfiles', 'pack', 'kreft', 'start', 'kreft')]);
});

test('kreft editor: lists the editors, knows their other names, and refuses an unknown one', () => {
  const run = (...args) => { try { return { code: 0, out: execFileSync(process.execPath, [path.join(ROOT, 'bin', 'kreftjs.js'), 'editor', ...args], { cwd: os.tmpdir(), encoding: 'utf8', stdio: 'pipe' }) }; } catch (e) { return { code: e.status, out: String(e.stderr) }; } };
  const list = run();
  for (const name of ['vscode', 'sublime', 'zed', 'jetbrains', 'vim']) assert.match(list.out, new RegExp('kreft editor ' + name));
  const { NAMES } = require('../bin/editors.js');
  for (const fork of ['antigravity', 'antigravity-ide', 'cursor', 'windsurf', 'vscodium', 'code-insiders']) assert.equal(NAMES[fork], 'vscode', fork);
  assert.equal(NAMES.webstorm, 'jetbrains');
  assert.equal(NAMES.neovim, 'vim');
  const bad = run('notepad');
  assert.equal(bad.code, 1);
  assert.match(bad.out, /"notepad" is not an editor Kreft knows/);
});

test('kreft editor --download: one file per editor, in the form the editor installs', (t) => {
  const { download } = require('../bin/editors.js');
  const out = tmp(t);
  const version = JSON.parse(read('editors/vscode/package.json')).version;
  const vsix = download('vscode', out);
  assert.equal(path.basename(vsix), `kreft-vscode-${version}.vsix`);
  const files = unzip(fs.readFileSync(vsix));
  assert.deepEqual(Object.keys(files).slice(0, 2), ['extension.vsixmanifest', '[Content_Types].xml']);
  for (const name of ['extension/package.json', 'extension/extension.js', 'extension/syntaxes/kreftjs.tmLanguage.json', 'extension/snippets/kreftjs.json', 'extension/icon.png']) assert.ok(name in files, name);
  assert.match(files['extension.vsixmanifest'], new RegExp(`<Identity Language="en-US" Id="kreftjs" Version="${version.replace(/\./g, '\\.')}" Publisher="kreft"/>`));
  for (const ext of new Set(Object.keys(files).filter((n) => n !== '[Content_Types].xml').map((n) => path.extname(n)).filter(Boolean))) assert.ok(files['[Content_Types].xml'].includes(`Extension="${ext}"`), ext + ' has a content type');

  const sublime = download('sublime', out);
  assert.equal(path.basename(sublime), 'Kreft.sublime-package');
  assert.ok('Kreft.sublime-syntax' in unzip(fs.readFileSync(sublime)), 'the files are at the top of the package');
  const zed = unzip(fs.readFileSync(download('zed', out)));
  assert.ok('kreft-zed/extension.toml' in zed && 'kreft-zed/src/lib.rs' in zed && 'kreft-zed/Cargo.toml' in zed);
  assert.ok(!Object.keys(zed).some((n) => /target\/|\.gitignore|Cargo\.lock/.test(n)));
  assert.ok('kreft/ftdetect/kreft.vim' in unzip(fs.readFileSync(download('vim', out))));
  assert.match(path.basename(download('jetbrains', out)), /^kreft-jetbrains-.*\.jar$/);

  const folder = path.join(out, 'cli');
  const printed = execFileSync(process.execPath, [path.join(ROOT, 'bin', 'kreftjs.js'), 'editor', 'all', '--download', folder], { cwd: out, encoding: 'utf8', stdio: 'pipe' });
  assert.equal(fs.readdirSync(folder).length, 5);
  assert.match(printed, /Install from VSIX/);
});

test('the manual has a part for each editor, with its install command and its download', () => {
  const part = read('docs/README.md').split('## Editor plugins')[1].split('\n## ')[0];
  for (const name of ['vscode', 'sublime', 'zed', 'jetbrains', 'vim']) {
    assert.ok(part.includes(`kreft editor ${name}\n`), name + ': install');
    assert.ok(part.includes(`kreft editor ${name} --download`), name + ': download');
    assert.ok(part.includes(`https://github.com/gadhyare/kreftjs/tree/main/editors/${name}`) && fs.existsSync(path.join(ROOT, 'editors', name, 'README.md')), name + ': source');
  }
  for (const heading of ['### Download a plugin', '### VS Code, Antigravity, Cursor, Windsurf', '### Sublime Text', '### Zed', '### JetBrains IDEs', '### Vim and Neovim']) assert.ok(part.includes(heading), heading);
  for (const file of ['Kreft.sublime-package', 'kreft-vim.zip', '.vsix', '.jar']) assert.ok(part.includes(file), file);
});

test('the plugins ship in the package without build leftovers', () => {
  assert.ok(JSON.parse(read('package.json')).files.includes('editors/'));
  for (const left of ['editors/zed/target', 'editors/zed/Cargo.lock']) assert.match(read('editors/zed/.gitignore'), new RegExp('^' + path.basename(left).replace('.', '\\.') + '/?$', 'm'));
  assert.match(read('editors/jetbrains/.gitignore'), /^dist\/$/m);
});

test('vscode: grammar, formatter, and snippets cover current .kreft syntax', () => {
  const grammar = JSON.parse(read('editors/vscode/syntaxes/kreftjs.tmLanguage.json'));
  const dirPatterns = grammar.repository['kreft-directives'].patterns.map((p) => new RegExp(p.match));
  assert.ok(dirPatterns.some((re) => re.test(' @click.prevent={save}')), '@event matches after whitespace');
  assert.ok(dirPatterns.some((re) => re.test(' :class={active}')), ':bind matches after whitespace');
  assert.ok(dirPatterns.some((re) => re.test(' k-slot:footer')), 'k-slot:name matches');

  const { formatKreft } = require('../editors/vscode/extension.js');
  const input = [
    'shared  cfg = { dark: true }',
    'every 30 seconds{',
    'tick()',
    '}',
    '<view>',
    '{if ok}',
    '<p>yes</p>',
    '{elif maybe}',
    '<p>maybe</p>',
    '{else}',
    '<p>no</p>',
    '{/if}',
    '</view>'
  ].join('\n');
  const formatted = formatKreft(input);
  assert.equal(formatted, [
    'shared cfg = { dark: true }',
    'every 30 seconds {',
    '  tick()',
    '}',
    '<view>',
    '  {if ok}',
    '    <p>yes</p>',
    '  {elif maybe}',
    '    <p>maybe</p>',
    '  {else}',
    '    <p>no</p>',
    '  {/if}',
    '</view>',
    ''
  ].join('\n'));
});

test('sublime, zed, vim, and jetbrains stay in sync with current .kreft syntax and snippets', () => {
  const vsSnippets = JSON.parse(read('editors/vscode/snippets/kreftjs.json'));
  const sublimeDir = path.join(ROOT, 'editors', 'sublime');
  const sublimeTriggers = new Set(
    fs.readdirSync(sublimeDir)
      .filter((f) => f.endsWith('.sublime-snippet'))
      .map((f) => (fs.readFileSync(path.join(sublimeDir, f), 'utf8').match(/<tabTrigger>([^<]+)<\/tabTrigger>/) || [])[1])
  );
  for (const snippet of Object.values(vsSnippets)) {
    assert.ok(sublimeTriggers.has(snippet.prefix), `Sublime has snippet for "${snippet.prefix}"`);
  }

  assert.match(read('editors/zed/languages/kreft/injections.scm'), /injection\.language "typescript"/);
  assert.match(read('editors/zed/languages/kreft/highlights.scm'), /kreft-\|edge-/);
});

/* ------------------------------------------------------------------ every keyword in every editor
   One line for each keyword the .kreft parser knows (keywordRe in kreftjs.js). A new keyword in the parser fails the
   first test until it has a line here, and then fails each editor's test until that editor colors it. */
const KEYWORD_LINES = {
  prop: "prop size = 'sm'",
  state: 'state count = 0',
  derive: 'derive double = count * 2',
  derived: 'derived total = count + 1',
  action: 'action add(n) { count += n }',
  when: 'when count > 5 { alert(count) }',
  watch: 'watch query after 300ms { search() }',
  on: 'on ready { start() }',
  use: 'use cart',
  shared: 'shared cfg = { dark: true }',
  share: 'share settings = settings',
  receive: 'receive settings',
  event: 'event remove',
  import: "import Card from './Card.kreft'",
  saved: "saved theme = 'dark'",
  session: "session tab = 'a'",
  secure: "secure token = ''",
  query: 'query page = 1',
  load: "load users = api.get('/api/users')",
  every: 'every 30 seconds { tick() }',
  after: 'after 2 seconds { done() }',
  layout: 'layout admin',
  title: "title 'Users'",
  middleware: 'middleware auth, admin',
  interface: 'interface User { name: string }',
  type: "type Size = 'sm' | 'lg'"
};
// Words that are JavaScript too: the JavaScript grammar each editor uses for the script colors them.
const ALSO_JAVASCRIPT = new Set(['import']);
const parserKeywords = () => read('kreftjs.js').match(/const keywordRe = \/\(([^)]+)\)/)[1].split('|');

/* true when one of the patterns, read as a JavaScript RegExp, matches the line from its start with the keyword as one of
   its groups: the editor gives the keyword its own color */
const colorsKeyword = (patterns, word) => patterns.some((pattern) => {
  const found = new RegExp(pattern).exec(KEYWORD_LINES[word]);
  return Boolean(found && found.index === 0 && found.slice(1).includes(word));
});

test('every keyword the .kreft parser knows has a line in this test', () => {
  assert.deepEqual(Object.keys(KEYWORD_LINES).sort(), parserKeywords().sort(), 'a keyword was added to or removed from keywordRe in kreftjs.js: change KEYWORD_LINES, then every editor in editors/');
});

test('vscode: the grammar colors every .kreft keyword, block, directive and component tag', () => {
  const grammar = JSON.parse(read('editors/vscode/syntaxes/kreftjs.tmLanguage.json'));
  const patterns = grammar.repository['kreft-keywords'].patterns.map((p) => p.match);
  assert.ok(grammar.patterns.some((p) => p.include === 'source.js'), 'the script is JavaScript');
  for (const word of parserKeywords()) {
    if (ALSO_JAVASCRIPT.has(word)) continue;
    assert.ok(colorsKeyword(patterns, word), `VS Code colors "${word}" in: ${KEYWORD_LINES[word]}`);
  }
  const blocks = new RegExp(grammar.repository.blocks.match);
  for (const block of ['{for item in items key item.id}', '{empty}', '{/for}', '{if ok}', '{elif maybe}', '{else}', '{/if}']) assert.ok(blocks.test(block), block);
  const attribute = new RegExp(grammar.repository['attribute-expression'].begin);
  for (const attr of [' k-if={', ' @click.prevent={', ' :title={', ' class={']) assert.ok(attribute.test(attr), attr + ' holds JavaScript');
  assert.ok(new RegExp(grammar.repository['component-tag'].begin).test('<edge-button '), '<edge-*> is a component');
  assert.ok(!new RegExp(grammar.repository['component-tag'].begin).test('<div '), '<div> is HTML');
  const htmlTag = new RegExp(grammar.repository['html-tag'].begin);
  assert.ok(htmlTag.test('<div ') && htmlTag.test('</section>'), 'Kreft attributes on HTML tags too');
  assert.ok(!htmlTag.test('<script>') && !htmlTag.test('<style>'), '<script> and <style> stay with the HTML grammar');
  for (const scope of ['view', 'style', 'interpolation', 'comment']) assert.ok(grammar.repository[scope], scope);
});

test('vscode: brackets, comments and indentation for .kreft', () => {
  const config = JSON.parse(read('editors/vscode/language-configuration.json'));
  assert.ok(!config.brackets.some(([open]) => open === '<'), '< and > are not brackets: => and a > b would show as unmatched');
  assert.deepEqual(config.comments, { lineComment: '//', blockComment: ['/*', '*/'] });
  const increase = new RegExp(config.indentationRules.increaseIndentPattern);
  const decrease = new RegExp(config.indentationRules.decreaseIndentPattern);
  for (const line of ['  {if ok}', '{for item in items}', '  {else}', '<div class="a">', 'action add() {']) assert.ok(increase.test(line), 'indents after ' + line);
  for (const line of ['  {/if}', '{/for}', '  {elif x}', '</div>', '}']) assert.ok(decrease.test(line), 'outdents ' + line);
});

test('sublime: the syntax colors every .kreft keyword', () => {
  const syntax = read('editors/sublime/Kreft.sublime-syntax');
  const variables = Object.fromEntries([...syntax.split('\ncontexts:')[0].matchAll(/^ {2}(\w+): '?(.*?)'?$/gm)].map((m) => [m[1], m[2]]));
  const context = syntax.split('\n  kreft-keywords:\n')[1].split(/\n {2}[\w-]+:\n/)[0];
  const patterns = [...context.matchAll(/- match: (.*)$/gm)].map((m) => m[1].replace(/^'(.*)'$/, '$1').replace(/\{\{(\w+)\}\}/g, (all, name) => variables[name]));
  assert.ok(patterns.length > 3, 'the kreft-keywords context was read');
  assert.match(syntax, /push: scope:source\.js/, 'the script is JavaScript');
  for (const word of parserKeywords()) {
    if (ALSO_JAVASCRIPT.has(word)) continue;
    assert.ok(colorsKeyword(patterns, word), `Sublime colors "${word}" in: ${KEYWORD_LINES[word]}`);
  }
  const view = syntax.split('\n  kreft-view:\n')[1].split(/\n {2}[\w-]+:\n/)[0];
  for (const part of ['/for|/if|for|if|elif|else|empty', '(?:[@:]|[ks]-)', '\\{']) assert.ok(view.includes(part), 'the view colors ' + part);
  assert.match(syntax, /with_prototype:\s+- match: \(\?i\)\(\?=<\/view>\)/, 'the Kreft view rules apply inside the HTML of <view>');
});

test('vim: the syntax file colors every .kreft keyword', (t) => {
  const syntax = read('editors/vim/syntax/kreft.vim');
  const list = syntax.match(/syntax match kreftKeyword \/\^\\s\*\\zs\\%\(([^)]*)\\\)/)[1].split('\\|');
  for (const word of parserKeywords()) assert.ok(list.includes(word), 'Vim knows ' + word);

  // with Vim on this computer: open a file with every line and ask Vim which color each keyword gets
  const dir = tmp(t);
  const file = path.join(dir, 'All.kreft');
  const out = path.join(dir, 'groups.txt');
  const words = Object.keys(KEYWORD_LINES);
  fs.writeFileSync(file, words.map((w) => KEYWORD_LINES[w]).join('\n') + '\n<view>\n  <p k-if={ok}>{count}</p>\n</view>\n');
  const script = path.join(dir, 'check.vim');
  fs.writeFileSync(script, [
    'set nocompatible',
    `let &rtp = ${JSON.stringify(path.join(ROOT, 'editors', 'vim'))} . ',' . &rtp`,
    'filetype plugin on',
    'syntax on',
    `execute 'edit ' . fnameescape(${JSON.stringify(file)})`,
    // 'keyword' when the word gets the color of Vim's Keyword group (kreftKeyword, or a JavaScript keyword such as import)
    `call writefile(map(range(1, ${words.length}), {_, l -> synIDtrans(synID(l, 1, 1)) == synIDtrans(hlID('Keyword')) ? 'keyword' : synIDattr(synID(l, 1, 1), 'name')}) + [&filetype, synIDattr(synID(${words.length + 2}, 9, 1), 'name'), synIDattr(synID(${words.length + 2}, 17, 1), 'name')], ${JSON.stringify(out)})`,
    'qall!'
  ].join('\n'));
  try { execFileSync('vim', ['-N', '-u', 'NONE', '-i', 'NONE', '-es', '-S', script], { stdio: 'pipe', timeout: 20000 }); } catch (error) {
    if (error.code === 'ENOENT') return t.skip('vim is not installed');
    throw error;
  }
  const groups = fs.readFileSync(out, 'utf8').trim().split('\n');
  words.forEach((word, i) => assert.equal(groups[i], 'keyword', `Vim colors "${word}" as a keyword in: ${KEYWORD_LINES[word]}`));
  assert.equal(groups[words.length], 'kreft', 'the file type');
  assert.equal(groups[words.length + 1], 'kreftDirective', 'k-if');
  assert.equal(groups[words.length + 2], 'kreftInterp', '{count}');
});

test('zed and jetbrains: what their HTML grammar colors, and the limits their READMEs state', () => {
  // Zed and JetBrains read .kreft with their HTML grammar: the script gets JavaScript colors, the keywords no color of their own
  const injections = read('editors/zed/languages/kreft/injections.scm');
  assert.match(injections, /\(\(document\s+\(text\) @injection\.content\)\s+\(#set! injection\.language "javascript"\)\s+\(#set! injection\.combined\)\)/, 'Zed: the script at the top is JavaScript');
  assert.match(read('editors/zed/languages/kreft/highlights.scm'), /\^\(k-\|@\|:\|scoped\$\)/, 'Zed: k-*, @event, :bind');
  assert.match(read('editors/zed/languages/kreft/highlights.scm'), /kreft-\|edge-/, 'Zed: <edge-*> and <kreft-*>');
  const tokens = [...read('editors/zed/languages/kreft/brackets.scm').replace(/;.*$/gm, '').matchAll(/"((?:\\.|[^"\\])*)"/g)].map((m) => m[1]);
  for (const token of tokens) assert.ok(['<', '>', '</', '/>', '\\"'].includes(token), `Zed: "${token}" is not a token of the HTML grammar, so the brackets query would not load`);
  assert.match(read('editors/zed/README.md'), /## Limits[\s\S]*state[\s\S]*tree-sitter/, 'Zed: the README says what is missing');
  assert.match(read('editors/jetbrains/README.md'), /## Limits[\s\S]*state x = 0/, 'JetBrains: the README says what is missing');
});
