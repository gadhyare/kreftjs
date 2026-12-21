// The documentation keeps up with the commands, and its links work
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const docs = fs.readFileSync(path.join(root, 'docs', 'README.md'), 'utf8');
const cli = fs.readFileSync(path.join(root, 'bin', 'kreftjs.js'), 'utf8');

// the same ids docs/markdown.js gives headings (a repeated heading gets -2, -3 …)
function headingIds(text) {
  const ids = new Set(), used = new Map();
  let fenced = false;
  for (const line of text.split('\n')) {
    if (/^```/.test(line)) { fenced = !fenced; continue; }
    const m = !fenced && line.match(/^#{1,6}\s+(.*)$/);
    if (!m) continue;
    let id = m[1].toLowerCase().replace(/<[^>]+>/g, '').replace(/[`*]/g, '').trim().replace(/[^\p{L}\p{M}\p{N}\s-]/gu, '').replace(/\s/g, '-');
    const seen = used.get(id) || 0;
    used.set(id, seen + 1);
    ids.add(seen ? `${id}-${seen + 1}` : id);
  }
  return ids;
}

test('every mobile and home command the CLI has is in the documentation', () => {
  const names = [...cli.matchAll(/^\s+'(mobile:[a-z]+|make:home|make:mobile)':/gm)].map((m) => m[1]);
  assert.ok(names.length >= 7, names.join(','));
  for (const n of names) assert.ok(docs.includes('kreft ' + n) || docs.includes('`mobile:' + n.replace(/^mobile:/, '')) || docs.includes('`' + n + '`'), n + ' is not in docs/README.md');
});

test('the documentation has the mobile sections people look for', () => {
  const ids = headingIds(docs);
  for (const id of ['mobile-apps-ios-and-android', 'run-it-on-an-emulator-a-simulator-or-a-phone', 'mobile-and-desktop-in-one-app', 'home-pages-made-for-apps', 'touch-events',
    'the-phone-ui-kit', 'top-bar-and-bottom-bar-that-never-move', 'components', 'native-features-kreftjsnative', 'app-icon-and-splash-screen', 'writing-your-own-edge-components',
    'mobile-troubleshooting', 'mobile-what-to-know']) assert.ok(ids.has(id), id + ' is missing');
});

test('every link inside the documentation points to a heading that exists', () => {
  const ids = headingIds(docs);
  const body = docs.replace(/```[\s\S]*?```/g, ''); // code samples may contain anything
  const broken = [...body.matchAll(/\]\(#([^)\s]+)\)/g)].map((m) => m[1]).filter((id) => !ids.has(id));
  assert.deepStrictEqual([...new Set(broken)], [], 'links to headings that do not exist: ' + [...new Set(broken)]);
});

test('the documented Java range is the one the CLI enforces', () => {
  const mobile = fs.readFileSync(path.join(root, 'bin', 'mobile.js'), 'utf8');
  const [min, max] = [Number(mobile.match(/JAVA_MIN = (\d+)/)[1]), Number(mobile.match(/JAVA_MAX = (\d+)/)[1])];
  assert.ok(docs.includes(`Java ${min}, ${min + 1} or ${max}`), 'docs/README.md must say Java ' + min + ' to ' + max);
});

test('mobile:dev shares the dev server on the network and allows the phone host names', () => {
  const mobile = fs.readFileSync(path.join(root, 'bin', 'mobile.js'), 'utf8');
  assert.match(mobile, /'dev', '--seed', \.\.\.mode\.bind, '--port', port/, 'a new database is seeded');
  assert.match(mobile, /--no-setup/, 'the first-run setup can be skipped');
  assert.match(mobile, /setupApp\(root\)/, 'and runs before the server starts');
  assert.match(mobile, /KREFT_ALLOWED_HOSTS: allowed/);
  assert.match(mobile, /'10\.0\.2\.2'/);
});

test('the documentation covers what a person needs around the commands', () => {
  const row = docs.split('\n').find((l) => l.startsWith('| `kreft new my-app`'));
  for (const f of ['--mobile', '--electron', '--vite', '--redis']) assert.ok(row.includes(f), 'the kreft new row must list ' + f);
  assert.match(docs, /\| Splash screen \| `splash\.set\(/, 'the native API table has a Splash row');
  assert.ok(docs.split('## Environment variables')[1].split('## API cheat sheet')[0].includes('`PUBLIC_API_URL`'), 'PUBLIC_API_URL is in the environment variables');
  assert.ok(docs.split('## Production checklist')[1].split('## Known limits')[0].includes('--api-url'), 'the production checklist has the phone app rows');
  assert.match(docs.split('## Security overview')[1].split('## Production checklist')[0], /### In the phone app/, 'the security overview has a phone app part');
  assert.ok(docs.split('## Known limits')[1].split('# Reference')[0].includes('Phone apps run'), 'known limits mention phone apps');
  const ids = headingIds(docs);
  assert.ok(ids.has('publishing-your-app-to-google-play-and-the-app-store'));
  assert.ok(!docs.includes('a card that shows the touch events)'), 'the home page text matches the new design');
  assert.match(docs, /Use a network you trust/, 'live reload says the dev server is open to the network');
});

test('the root README, the generated README and the types know about the phone apps', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  assert.match(readme, /kreft mobile:run --android/);
  assert.match(readme, /\| \*\*Phone apps\*\* \|/);
  const dts = fs.readFileSync(path.join(root, 'kreftjs.d.ts'), 'utf8');
  assert.match(dts, /splash: \{ config: \{ minTime: number/);
  assert.strictEqual(dts, fs.readFileSync(path.join(root, 'templates', 'app', 'frontend', 'kreftjs.d.ts'), 'utf8'), 'the template copy is the same file');
});

test('the docs describe what mobile:dev really does, as checked on the emulator', () => {
  assert.match(docs, /\| `kreft mobile:dev \[--android\] \[--ios\] \[--target id\] \[--lan\] \[--no-setup\]` \|/);
  assert.match(docs, /picks the running device by itself/);
  assert.match(docs, /Through the cable \(the default for Android\)/);
  assert.match(docs, /`adb reverse`/);
  assert.match(docs, /`10\.0\.2\.2` for an emulator/);
  assert.match(docs, /takes the next free port if 8000 is busy/);
  assert.match(docs, /\| The phone shows "Webpage not available"/, 'the troubleshooting row for the screen a phone off Wi-Fi shows');
  assert.match(chapter, /Webpage not available/);
  assert.match(chapter, /adb reverse/);
  assert.match(docs, /live reload with `kreft mobile:dev` \(a saved edit shows in the running app within seconds\)/);
  assert.doesNotMatch(docs, /native plugins are checked in the Android emulator; iOS has not/, 'the old, narrower caveat is gone');
});

/* ---------------- the Arabic book: the mobile chapter ---------------- */

// found by its name (NN-mobile.md), so renumbering the book's chapters does not break these tests
const chapterFile = fs.readdirSync(path.join(root, 'book', 'ar')).find((f) => /^\d+-mobile\.md$/.test(f));
const chapter = chapterFile ? fs.readFileSync(path.join(root, 'book', 'ar', chapterFile), 'utf8') : '';

test('the Arabic book has the mobile chapter, listed in its index, naming every mobile command', () => {
  const index = fs.readFileSync(path.join(root, 'book', 'ar', 'README.md'), 'utf8');
  assert.ok(chapterFile, 'book/ar has a NN-mobile.md chapter');
  assert.ok(index.includes(`](${chapterFile})`), `the index links to ${chapterFile}`);
  assert.match(chapter, /^# الفصل [^:\n]+: تطبيقات الموبايل/m, 'the chapter starts with its number and title');
  const names = [...cli.matchAll(/^\s+'(mobile:[a-z]+|make:home|make:mobile)':/gm)].map((m) => m[1]);
  for (const n of names) assert.ok(chapter.includes('kreft ' + n) || chapter.includes('`' + n + '`') || chapter.includes('`kreft ' + n.replace('mobile:', 'mobile:')), n + ' is not in the mobile chapter');
  for (const must of ['Kreftjs is not defined', 'kreft mobile:run', '10.0.2.2', 'edge.setTop', 'Kreftjs.native', 'edge-splash', 'org.gradle.java.home', 'Generate Signed App Bundle', '--api-url', 'mobile:setup']) assert.ok(chapter.includes(must), 'the mobile chapter must mention ' + must);
  assert.doesNotMatch(chapter, /لم يُجرَّب/, 'it does not label the chapter as untested');
});

test('the example in the mobile chapter compiles and uses only parts that exist', () => {
  const m = /صفحة `pages\/Tasks\.kreft`[\s\S]*?```html\n([\s\S]*?)```/.exec(chapter);
  assert.ok(m, 'the example is in the chapter');
  const os = require('os');
  const { spawnSync } = require('child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-book-'));
  const run = (args, cwd) => spawnSync(process.execPath, [path.join(root, 'bin', 'kreftjs.js'), ...args], { cwd, encoding: 'utf8' });
  assert.strictEqual(run(['new', 'a1', '--js', '--mobile', '--no-auth'], dir).status, 0);
  const app = path.join(dir, 'a1');
  fs.writeFileSync(path.join(app, 'frontend', 'pages', 'Tasks.kreft'), m[1]);
  const routes = path.join(app, 'frontend', 'routes', 'web.kreft');
  fs.appendFileSync(routes, "\nRoute.view('/tasks', 'pages/Tasks.kreft').name('tasks').title('Tasks').layout('mobile')\n");
  const b = run(['build'], app);
  assert.strictEqual(b.status, 0, b.stdout + b.stderr);
  const built = fs.readFileSync(path.join(app, 'dist', 'app.js'), 'utf8') + (fs.existsSync(path.join(app, 'dist', 'pages', 'Tasks.js')) ? fs.readFileSync(path.join(app, 'dist', 'pages', 'Tasks.js'), 'utf8') : '');
  assert.ok(built.includes('edge-list'), 'the page is in the build (its own file, pages/Tasks.js)');
  for (const tag of m[1].match(/<edge-[a-z-]+/g)) assert.ok(fs.existsSync(path.join(app, 'frontend', 'components', 'edge', tag.slice(1).split('-').map((p) => p[0].toUpperCase() + p.slice(1)).join('') + '.kreft')), tag + ' exists');
});

test('the docs explain the white screen on an old phone, in English and in the Arabic chapter', () => {
  assert.match(docs, /\| A white screen and the error `ReferenceError: Kreftjs is not defined` \|/);
  assert.match(docs, /the \*\*first one is the cause\*\*/);
  assert.match(docs, /kreft update --core/);
  assert.match(docs, /no syntax newer than Chrome 64/);
  assert.match(chapter, /ReferenceError: Kreftjs is not defined/);
  assert.match(chapter, /Android System WebView/);
});

test('the docs and the mobile chapter tell people they can pass --app', () => {
  assert.match(docs, /takes `--app <folder>`/);
  assert.match(docs, /kreft mobile:dev --android --app/);
  assert.match(chapter, /--app/);
});

test('the release guide covers signing, the bundle, versions, iOS and the checklist', () => {
  const guide = docs.split('### Publishing your app to Google Play and the App Store')[1].split('### Writing your own edge components')[0];
  for (const needle of ['keytool -genkeypair', 'keystore.properties', 'signingConfigs', './gradlew bundleRelease assembleRelease',
    'app-release.aab', 'versionCode', 'adb install -r', 'Product → Archive', 'TestFlight', 'Checklist before every upload', 'com.example', '--api-url']) {
    assert.ok(guide.includes(needle), 'the release guide must mention ' + needle);
  }
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  assert.ok(readme.includes('#publishing-your-app-to-google-play-and-the-app-store'), 'the root README links to the release guide');
});
