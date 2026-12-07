// Kreft for Laravel for Go (`kreft init laravel` in a Go module that requires go.laravel.com).
// The server half of the page protocol is the app's kreft package (templates/integrations/laravel-go/); the browser
// half is the same kreft-bridge.js the PHP integration uses. docs/PAGE_PROTOCOL.md describes how the two talk.
'use strict';

const fs = require('fs');
const path = require('path');
const { readTemplate, writeSafe, copyTemplate } = require('./shared.js');
const {
  readText, hasViteCss, installBrowserFiles, ignoreRuntimeFormatting, printFiles, printViteNote,
} = require('./laravel-ports.js');
const { useFolder } = require('./laravel-assets.js');

const REGISTER_CALL = 'kreft.Register(app)';

// `require go.laravel.com v0.2.0`, alone or inside a `require ( … )` block.
function isLaravelGoApp(root) {
  return /^\s*(require\s+)?go\.laravel\.com\s+v/m.test(readText(path.join(root, 'go.mod')));
}

// The module path the app's own packages are imported under (`module app` makes the helper `app/kreft`).
function modulePath(root) {
  const match = /^module\s+(\S+)/m.exec(readText(path.join(root, 'go.mod')));
  return match ? match[1] : 'app';
}

// The HTML page a first visit gets, with the app's own CSS when it builds one with Vite.
function buildShell(root) {
  const shell = readTemplate('laravel-go', 'resources', 'views', 'kreft.html');
  if (!hasViteCss(root)) return shell;
  return shell.replace('</head>', '  {{vite "resources/css/app.css"}}\n</head>');
}

function installFiles(root, ctx, folder) {
  installBrowserFiles(root, ctx, 'laravel-go', folder);
  copyTemplate(['laravel-go', 'kreft', 'kreft.go'], path.join(root, 'kreft', 'kreft.go'), ctx, root);
  copyTemplate(['laravel-go', 'kreft', 'kreft_test.go'], path.join(root, 'kreft', 'kreft_test.go'), ctx, root);
  writeSafe(path.join(root, 'resources', 'views', 'kreft.html'), buildShell(root), ctx, root);
}

// Adds the helper's import to an `import ( … )` block, the way gofmt keeps it: inside the app's own import group
// in alphabetical order, or as a new group at the end. Returns null when the file has no import block.
function withImport(source, importPath) {
  const block = /^import \(\n([\s\S]*?)^\)/m.exec(source);
  if (!block) return null;
  const lines = block[1].split('\n').slice(0, -1);
  const line = `\t"${importPath}"`;
  const ownPrefix = `\t"${importPath.split('/')[0]}/`;
  const ownLines = lines.map((text, index) => ({ text, index })).filter(({ text }) => text.startsWith(ownPrefix));
  if (ownLines.length) {
    const after = ownLines.find(({ text }) => text > line);
    const position = after ? after.index : ownLines[ownLines.length - 1].index + 1;
    lines.splice(position, 0, line);
  } else {
    lines.push('', line);
  }
  const start = block.index + 'import (\n'.length;
  return source.slice(0, start) + lines.join('\n') + '\n' + source.slice(start + block[1].length);
}

// Calls kreft.Register(app) first thing in services.New, which receives the app, so pages can call named routes.
// Returns null when services.New is not in the shape a new Laravel for Go app has.
function withRegisterCall(source) {
  const constructor = /^func New\([^)]*?\b(\w+) \*laravel\.App\)[^{\n]*\{\n/m.exec(source);
  if (!constructor || constructor[1] === '_') return null;
  const call = `\tkreft.Register(${constructor[1]})\n`;
  const end = constructor.index + constructor[0].length;
  return source.slice(0, end) + call + source.slice(end);
}

// Gives the helper the app's named routes, by editing services/services.go. Leaves the file alone when it is not in
// the expected shape, and says what to add by hand.
function registerRoutes(root, ctx) {
  const file = path.join(root, 'services', 'services.go');
  const source = readText(file);
  if (source.includes('kreft.Register(')) return true;
  const withCall = source ? withRegisterCall(source) : null;
  const updated = withCall ? withImport(withCall, `${modulePath(root)}/kreft`) : null;
  if (!updated) return false;
  fs.writeFileSync(file, updated, 'utf8');
  ctx.updated.push('services/services.go');
  return true;
}

function printNextSteps(root, ctx, registered) {
  printFiles('Kreft configured for Laravel for Go', ctx);
  const importPath = `${modulePath(root)}/kreft`;
  if (!registered) {
    console.log(`\n  To call named routes from pages (kreft.call('posts.update', id, data)), add
    import "${importPath}"
  and, in the function that receives the *laravel.App (services.New in a new app):
    ${REGISTER_CALL}`);
  }
  printViteNote(root);
  console.log(`
  Return a .kreft page from a handler:
    import "${importPath}"

    func Index(r *web.Request) *web.Response {
        return kreft.Page("Users").Prop("users", users).Render(r)
    }

  Then put the page in public/kreft/Users.kreft (or run \`kreft laravel:page Users\`), and restart the app:
  resources/views is built into it. Read public/kreft/AGENTS.md for props, flash messages, named routes and forms.
`);
}

// folder: where the runtime goes in public/ (laravel-assets.js)
function initLaravelGo(root, { force, folder }) {
  const ctx = { force, created: [], skipped: [], updated: [], removed: [] };
  installFiles(root, ctx, folder);
  useFolder(root, folder, ctx);
  const registered = registerRoutes(root, ctx);
  ignoreRuntimeFormatting(root, ctx, folder);
  printNextSteps(root, ctx, registered);
  return { mode: 'laravel-go', root, folder, created: ctx.created, skipped: ctx.skipped, updated: ctx.updated, removed: ctx.removed, registered };
}

// What `kreft laravel:page` prints for a Laravel for Go app.
function goPageUsage(cleanName, baseName, propKey) {
  return `\n  Return it from a handler:
    return kreft.Page("${cleanName}").
        Title("${baseName}").
        Prop("${propKey}", ${propKey}). // a slice, or a paginator
        Render(r)\n`;
}

module.exports = { isLaravelGoApp, initLaravelGo, goPageUsage, withImport, withRegisterCall };
