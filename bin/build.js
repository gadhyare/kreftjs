/*
 * kreft build — turns a Kreft app into production files.
 *
 *   kreft build                  build this folder into ./dist
 *   kreft build ./site           build another folder
 *   kreft build --out public     choose the output folder
 *   kreft build --base /         change <base href> in index.html
 *   kreft build --prerender      also save every page as ready HTML (needs: npm i -D jsdom)
 *   kreft build --prerender --urls urls.js   ... and the addresses in that file (pages that come from your data)
 *   kreft build --include docs   also copy another folder into the output
 *   kreft build --no-split       keep every page in app.js (by default each page of pages/ is its own file, loaded when visited)
 *   kreft build --no-deploy      do not write deploy/ (a project with a backend gets deploy/: public/ + backend/ +
 *                                package.json, the whole app ready to upload to a Node.js host, see deploy.js)
 *   kreft build --with-docs      keep docs/, the Kreft manual that kreft new puts in an app (left out by default:
 *                                it is for development, kreft dev serves it at /docs; the app links to PUBLIC_DOCS_URL)
 *   kreft build --pwa            also write manifest.webmanifest + sw.js (installable, works offline)
 *   kreft build --no-htaccess    do not write the page-address rules: dist/.htaccess (Apache, Hostinger), _redirects,
 *                                web.config, nginx-kreft.conf and 404.html (see host-rules.js)
 *   kreft build --target electron   what the app is for: web (the default) | electron | tauri | desktop | mobile | harmony | tv |
 *                                extension. Anything but web starts only inside its own shell: opened in a web browser it
 *                                shows a page that says so and does not mount (electron:build, tauri:build, mobile:build,
 *                                harmony:build and extension:build set it)
 *
 * What it does:
 *   1. Compiles every .kreft file ahead of time into app.js (no .kreft files are downloaded in production).
 *   2. Turns every expression in the views into a real function, so the app runs without
 *      eval / new Function — it works under a strict Content-Security-Policy.
 *   3. Collects all <style> blocks (scoped ones already scoped) into app.css.
 *   4. Moves inline <script> code from index.html into main.js.
 *   5. Copies kreftjs.js and every other file (images, fonts, .js) next to them.
 *
 * No dependencies — only Node.js.
 */
const fs = require('fs');
const path = require('path');
const Kreftjs = require('../kreftjs.js');

const { expandBlocks, prepareTemplate, splitKreft, splitInterp, exactBrace, stripBrace, interpToExpr, quoteBraceAttrs, expandSelfClosing,
  scopeCss, hashString, propType, typeCheck, caseCond, simplePathRE, fnExpRE, forAliasRE, stripTypeScript } = Kreftjs.__internal;

const deps = require('./deps.js');
// component files: .kreft, or .kreftjs in a project from the 0.0.x betas
const isComp = (f) => /\.(?:kreftjs|kreft)$/i.test(f);
const SERVER_DIRS = new Set();
// Native app projects and release artifacts never belong to the website: in a flat layout they sit at the app root,
// next to index.html, and must not be copied into dist (an android/ folder can hold the signing key and its password).
// what a build is for (--target). Anything but web starts only inside its own shell (see "Where an app may run" in kreftjs.js).
const TARGETS = ['web', 'electron', 'tauri', 'desktop', 'mobile', 'harmony', 'tv', 'extension', 'expo'];
const TARGET_LINE = "const BUILD_TARGET = ''; // kreft build writes the build's target here: keep this line as it is";
function stampTarget(src, target) {
  const at = src.indexOf(TARGET_LINE);
  if (at < 0 || src.indexOf(TARGET_LINE, at + 1) >= 0) fail('Internal error: kreftjs.js has no single BUILD_TARGET line, so the build cannot record its target.');
  return src.slice(0, at) + `const BUILD_TARGET = ${JSON.stringify(target)}; // written by kreft build --target` + src.slice(at + TARGET_LINE.length);
}
const SKIP = new Set(['node_modules', 'dist', 'dist-expo', 'dist-electron', 'dist-extension', 'electron', 'extension', 'src-tauri', 'harmony', 'android', 'ios', 'release', 'tests', '.kreft', 'capacitor.config.json', '.git', '.vscode', '.idea', 'package.json', 'package-lock.json', '.DS_Store']);

module.exports = function build(args) {
  let target = 'web', pwa = false, folder = null, out = null, base = null, prerender = null, urlsFile = null, htaccess = true, minify = true, obfuscate = false, stealth = null, withDocs = false, deploy = true, split = true, seo = true, siteUrl = null, verbose = false;
  const include = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out' || args[i] === '-o') out = args[++i];
    else if (args[i] === '--base') base = args[++i];
    else if (args[i] === '--url' || args[i] === '--site') siteUrl = args[++i];
    else if (args[i] === '--target' || args[i].startsWith('--target=')) target = String((args[i].includes('=') ? args[i].split('=')[1] : args[++i]) || '').toLowerCase();
    else if (args[i] === '--pwa') pwa = true; // manifest + service worker: installable and works offline
    else if (args[i] === '--no-htaccess') htaccess = false;
    else if (args[i] === '--no-seo') seo = false; // skip auto sitemap.xml, robots.txt, llms.txt and SEO head enrichment
    else if (args[i] === '--no-minify') minify = false; // keep kreftjs.js readable (for debugging)
    else if (args[i] === '--obfuscate') obfuscate = true; // encode compiled app/page JS for release bundles
    else if (args[i] === '--stealth') stealth = true; // rename kreftjs.js to vendor.<hash>.js and strip Kreft banner comments
    else if (args[i] === '--no-stealth') stealth = false; // keep kreftjs.js filename even if kreftjs.config.json sets build.stealth
    else if (args[i] === '--with-docs') withDocs = true; // keep the Kreft manual (docs/) in the output
    else if (args[i] === '--no-deploy') deploy = false;
    else if (args[i] === '--verbose') verbose = true;
    else if (args[i] === '--no-split') split = false; // one app.js with every page  // only dist/, no deploy/ (the desktop and phone builds)
    else if (args[i] === '--include') include.push(args[++i]); // another folder to copy in, like the docs
    else if (args[i] === '--prerender') prerender = args[i + 1] && !args[i + 1].startsWith('-') && args[i + 1].includes('/') ? args[++i].split(',') : [];
    else if (args[i] === '--urls') urlsFile = args[++i]; // a file with more addresses to prerender (pages from your data)
    else folder = args[i];
  }
  if (!TARGETS.includes(target)) fail(`--target must be one of: ${TARGETS.join(', ')} (got "${target}").`);
  // a desktop, phone or TV app is not a website: no search engine or visitor opens its pages in a browser
  if (target !== 'web' && prerender) fail(`--prerender is for websites; a ${target} build does not start in a web browser. Leave out --prerender, or build with --target web.`);
  if (target === 'expo') return require('./expo/index.js').buildExpoProject(args);
  // a project with frontend/ and backend/: build frontend/ into dist/ at the top (backend/ is never built)
  const lay = require('./layout.js').layout(folder || '.');
  if (!folder && fs.existsSync(path.join(lay.project, '.kreft-deploy')) && !fs.existsSync(path.join(lay.project, 'frontend', 'index.html')) && fs.existsSync(path.join(lay.project, 'public', 'index.html'))) {
    console.log('  Already built for production (public/index.html is ready); nothing to build.');
    return;
  }
  const root = folder ? path.resolve(folder) : lay.frontend;
  const dist = out ? path.resolve(out) : path.join(lay.split && !folder ? lay.project : root, 'dist'); // --out is read from where you run the command
  const started = Date.now();

  if (!fs.existsSync(path.join(root, 'index.html'))) fail(`No index.html in ${root}`);
  if (dist === root) fail('The output folder must be different from the app folder.');
  const project = deps.projectDir(root);
  if (stealth === null) {
    const cfg = require('./kreftjs-config.js').readConfig(project);
    stealth = Boolean(cfg && cfg.build && cfg.build.stealth);
  }
  // The output folder is emptied first. A folder that holds the app, its project or its backend (--out . in a project with
  // frontend/ and backend/) would lose all of them.
  for (const [what, dir] of [['the app folder', root], ['the project', project], ['the backend', lay.backend], ['the project folder', lay.project]]) {
    if (dir && (dist === path.resolve(dir) || path.resolve(dir).startsWith(dist + path.sep))) fail(`The output folder ${dist} would contain ${what} (${path.resolve(dir)}), and it is emptied before the build. Choose another folder, like --out dist.`);
  }
  const env = require('./env.js');
  env.loadEnv(project); // PUBLIC_ values from .env go into app.js, as Kreftjs.env
  env.normalizeEnv();
  // server code never goes into the built site: server/, backend app/ and routes/
  if (!lay.split) for (const dir of [root, project]) ['server', 'app', 'routes', 'config'].forEach((d) => SERVER_DIRS.add(path.join(dir, d)));
  SERVER_DIRS.add(lay.backend === lay.project ? path.join(project, 'server') : lay.backend);
  const bare = new Set(), cssLinks = [];    // npm packages used by the .kreft files, and imported CSS files

  // docs/ in an app is the Kreft manual that kreft new copies in, for the developer (kreft dev serves it at /docs).
  // It is not part of the app: the build leaves it out, and the router drops the routes that point into it.
  const docsDir = path.join(root, 'docs');
  const isManual = ['Docs.kreft', 'markdown.js', 'README.md'].every((f) => fs.existsSync(path.join(docsDir, f)));
  // a folder given with --include lands in the output under its own name: one called docs is the site's dist/docs
  // (kreftjs.com: --include docs), so nothing named docs/ may be left out then
  const included = include.some((d) => path.basename(path.resolve(d)) === 'docs');
  const omitted = isManual && !withDocs && !included ? ['docs/'] : [];
  const kept = (file) => !omitted.some((d) => toUrlPath(path.relative(root, file) + (fs.statSync(file).isDirectory() ? '/' : '')).startsWith(d));

  // ---- 1. find and compile every .kreft file
  const kreftFiles = walk(root, dist).filter((f) => isComp(f) && kept(f));
  const fns = new Map();             // precompiled expression functions: key → source
  const components = [];
  const chunks = []; // the pages of pages/: each its own file, loaded when the page is visited
  let css = '';
  const errors = [];

  addRouterTemplates(fns);           // the router's own <kreft-link> and <kreft-view> templates

  // .kreft files in --include folders too: they land in the output as <folder>/…, so that is their path there
  let jobs = kreftFiles.map((file) => [file, toUrlPath(path.relative(root, file)), root]);
  for (const dir of include) {
    const from = path.resolve(dir);
    if (!fs.existsSync(from)) fail(`--include: ${dir} does not exist.`);
    for (const file of walk(from, null).filter((f) => isComp(f))) {
      jobs.push([file, toUrlPath(path.join(path.basename(from), path.relative(from, file))), path.dirname(from)]);
    }
  }
  // Tree-shake unused Edge mobile components & split secondary-page-only Edge components into lazy chunks
  const { keptJobs, lazyEdgeRels, prunedEdgeCount } = analyzeEdgeUsage(jobs, root);
  jobs = keptJobs;
  const { createProgressBar, renderBox, bold, cyan, green, dim, yellow } = require('./terminal.js');
  // without a terminal (an AI agent, CI, a pipe) the build says what it did in one line: no progress bar, no table.
  // Every line costs an agent tokens on each later turn. --verbose (or a terminal) shows it all.
  const brief = !verbose && !process.stdout.isTTY;
  if (!brief) console.log(`\n  ${bold('Kreft Build')} ${dim('— ' + (path.relative(process.cwd(), root) || '.') + ' → ' + (path.relative(process.cwd(), dist) || 'dist'))}\n`);
  const templateBar = brief ? { tick() {}, complete() {} } : createProgressBar(jobs.length, { label: 'Compiling templates' });
  // an expression in a template that is not complete JavaScript would only fail in the browser: say where, after the build
  const brokenExprs = [];
  let currentFile = null;
  onInvalidExpr = (expr, err) => brokenExprs.push({ file: currentFile, expr, message: err.message });
  for (const [file, rel, base] of jobs) {
    currentFile = file;
    templateBar.tick(rel);
    // routes/web.kreft and other route files: plain JavaScript with Route in scope, kept as a function
    if (/^routes\//.test(rel)) {
      const src = stripTypeScript(fs.readFileSync(file, 'utf8'));
      try { new Function('Route', src); } catch (e) { errors.push(`  ${rel}: ${e.message}`); continue; }
      components.push(`// ${rel}\nKreft.__routes(${JSON.stringify(rel)}, function (Route) {\n${src}\n});`);
      continue;
    }
    try {
      const out = compileFile(file, rel, base);
      out.bare.forEach((b) => bare.add(b));
      out.cssImports.forEach((c) => { if (!cssLinks.some((x) => x.spec === c.spec)) cssLinks.push(c); });
      css += out.css;
      if (split && base === root && (/^pages\//.test(rel) || lazyEdgeRels.has(rel))) {
        const chunk = { rel, code: out.code, fns: new Map() };
        collectExpressions(out.template, chunk.fns);
        chunks.push(chunk);
      } else {
        components.push(out.code);
        collectExpressions(out.template, fns);
      }
    } catch (e) {
      errors.push(`  ${rel}: ${e.message}`);
    }
  }
  templateBar.complete(`Compiled ${jobs.length} template${jobs.length === 1 ? '' : 's'}`);
  onInvalidExpr = null;
  if (brokenExprs.length) {
    const { lineOf } = require('./check.js');
    for (const b of brokenExprs) {
      const code = String(b.expr).replace(/^\{\s*|\s*\}$/g, '');
      let line = null;
      try { line = lineOf(fs.readFileSync(b.file, 'utf8'), code); } catch (_) { /* the file is gone: no line */ }
      console.log(`  ⚠ ${path.relative(process.cwd(), b.file).split(path.sep).join('/')}${line ? ':' + line : ''}  \`${code.trim()}\` is not a complete JavaScript expression: it would fail in the browser`);
    }
  }
  if (omitted.length) console.log(dim('  Left out docs/: the Kreft manual is for development (kreft dev serves it at /docs). Ship it with --with-docs.'))
  if (errors.length) fail('Could not build:\n' + errors.join('\n'));

  // ---- 2. write the output folder
  // Keep the previous valid build as a restore point before replacing dist/
  if (fs.existsSync(path.join(dist, 'index.html'))) {
    try { require('./restore.js').saveBuildSnapshot(project, dist, { reason: 'last good build' }); } catch (_) { /* best-effort snapshot */ }
  }
  fs.rmSync(dist, { recursive: true, force: true });
  fs.mkdirSync(dist, { recursive: true });

  const langHelper = require('./lang.js');
  const langDirs = langHelper.findLangDirs(root);
  const langData = langHelper.scanLangDir(langDirs);
  const langInject = Object.keys(langData).length ? `Kreftjs.translations(${JSON.stringify(langData)});\n` : '';

  // file-based routing: the list of frontend/pages/ (bin/pages.js), so the built app needs no server to know its pages
  const pageRoutes = require('./pages.js').scan(root, 'pages').filter((r) => kept(path.join(root, r.component)));
  const pagesInject = pageRoutes.length ? `Kreftjs.__pages('pages/', ${JSON.stringify(pageRoutes)});\n` : '';
  const precompiled = [...fns].map(([key, src]) => `F[${JSON.stringify(key)}] = ${src};`).join('\n');
  const rtGlobal = stealth ? '__appRt' : 'Kreftjs';
  // each page's file: its expressions and its definition; the name carries a hash of its content (cached for a year)
  const chunkFiles = chunks.map((c) => {
    const chunkHeader = stealth ? '' : `/* Built by kreft build — ${c.rel}. Do not edit. */\n`;
    const body = `${chunkHeader}(function (Kreftjs, Kreft) {
  if (!Kreftjs) throw new Error(${stealth ? "'Load runtime before this page'" : "'Load kreftjs.js before this page'"});
  var F = Kreftjs.__precompiled;
${indent([...c.fns].map(([key, src]) => `F[${JSON.stringify(key)}] = ${src};`).join('\n'))}

${indent(c.code)}
})(window.${rtGlobal}, window.${rtGlobal});
`;
    try { new Function(body); } catch (e) { fail(`Internal error: the page file of ${c.rel} does not parse: ${e.message}`); }
    const out = c.rel.replace(/\.kreft(?:js)?$/i, '.js');
    return { rel: c.rel, out, body, hash: require('crypto').createHash('sha1').update(body).digest('hex').slice(0, 8) };
  });
  const chunksInject = chunkFiles.length ? `Kreftjs.__chunks(${JSON.stringify(Object.fromEntries(chunkFiles.map((c) => [c.rel, c.out + '?v=' + c.hash])))});\n` : '';
  const appHeader = stealth ? '' : '/* Built by kreft build — do not edit. Rebuild from your .kreft files instead. */\n';
  const rawEnvLine = env.envScript(env.publicEnv());
  const envLine = stealth ? rawEnvLine.replace(/window\.__KREFT_ENV__/g, 'window.__APP_ENV__') : rawEnvLine;
  const appJs = `${appHeader}${envLine}
(function (Kreftjs, Kreft) {
  if (!Kreftjs) throw new Error(${stealth ? "'Load runtime before app.js'" : "'Load kreftjs.js before app.js'"});
  var F = Kreftjs.__precompiled;
${langInject ? indent(langInject) : ''}${pagesInject ? indent(pagesInject) : ''}${chunksInject ? indent(chunksInject) : ''}${omitted.length ? indent(`Kreftjs.__omit(${JSON.stringify(omitted)}); // left out of this build: routes into these folders are dropped\n`) : ''}
${indent(precompiled)}

${indent(components.join('\n\n'))}
})(window.${rtGlobal}, window.${rtGlobal});
`;
  // esbuild.transformSync uses a worker_threads bridge that can deadlock under Bun; skip it there and keep the plain copy.
  const esb = minify && typeof Bun === 'undefined' ? deps.loadEsbuild(root) : null;
  // esbuild is a development package of Kreft, not installed with kreftjs: a new app builds without it. Say so, or a
  // build that kept every comment looks like a minified one.
  const missingEsbuild = minify && typeof Bun === 'undefined' && !esb;
  const minifyJs = (code) => {
    if (!esb) return code;
    try { return esb.transformSync(code, { minify: true, target: 'es2018', legalComments: 'none' }).code; }
    catch (_) { return code; }
  };
  const minifyCss = (code) => {
    if (!esb) return code;
    try { return esb.transformSync(code, { loader: 'css', minify: true, legalComments: 'none' }).code; }
    catch (_) { return code; }
  };
  const obfuscateJs = (code) => {
    const key = require('crypto').randomBytes(16);
    const src = Buffer.from(String(code), 'utf8');
    const enc = Buffer.alloc(src.length);
    for (let i = 0; i < src.length; i++) enc[i] = src[i] ^ key[i % key.length];
    const payload = enc.toString('base64');
    const kHex = key.toString('hex');
    return `(function(_p,_k){var _b=atob(_p),_u=new Uint8Array(_b.length),_l=_k.length/2,_a=[];for(var _i=0;_i<_l;_i++)_a.push(parseInt(_k.substr(_i*2,2),16));for(var _j=0;_j<_b.length;_j++)_u[_j]=_b.charCodeAt(_j)^_a[_j%_l];var _s=typeof TextDecoder!=='undefined'?new TextDecoder('utf-8').decode(_u):decodeURIComponent(escape(String.fromCharCode.apply(null,_u)));(0,eval)(_s);})(${JSON.stringify(payload)},${JSON.stringify(kHex)});\n`;
  };
  const finalizeJs = (code) => {
    const min = minifyJs(code);
    return obfuscate ? obfuscateJs(min) : min;
  };

  // app.js uses `with`, so it must stay a classic (non-module, non-strict) script — check it parses
  try { new Function(appJs); } catch (e) { fail('Internal error: app.js does not parse: ' + e.message); }
  const appBody = appJs.slice(appJs.indexOf('(function (Kreftjs, Kreft)'));
  const finalAppJs = minify || obfuscate ? (envLine ? envLine + '\n' : '') + finalizeJs(appBody) : appJs;
  write(dist, 'app.js', finalAppJs);
  for (const c of chunkFiles) {
    fs.mkdirSync(path.dirname(path.join(dist, c.out)), { recursive: true });
    fs.writeFileSync(path.join(dist, c.out), minify || obfuscate ? finalizeJs(c.body) : c.body);
  }
  // the ready-made k-animate styles (fade, slide, scale, pop), first so your own CSS wins
  const rawAppCss = (stealth ? '' : '/* Kreft k-animate presets */\n') + Kreftjs.__presetCss + '\n\n' + css.trim() + '\n';
  write(dist, 'app.css', minify ? minifyCss(rawAppCss) : rawAppCss);

  // copy everything else (images, fonts, plain .js files…)
  for (const file of walk(root, dist)) {
    const rel = path.relative(root, file);
    if (isComp(file) || file.endsWith('.d.ts') || rel === 'index.html' || !kept(file)) continue;
    if (stealth && /^(?:kreftjs|kreft)(?:-native)?(?:\.min)?\.js$/i.test(path.basename(rel))) continue;
    fs.mkdirSync(path.dirname(path.join(dist, rel)), { recursive: true });
    if (/\.ts$/i.test(file)) { // a TypeScript module: its JavaScript, as name.js
      write(path.dirname(path.join(dist, rel)), path.basename(rel).replace(/\.ts$/i, '.js'), tsToJs(file, project));
      continue;
    }
    const dest = path.join(dist, rel);
    if (minify && /\.css$/i.test(file)) {
      fs.writeFileSync(dest, minifyCss(fs.readFileSync(file, 'utf8')));
      continue;
    }
    fs.copyFileSync(file, dest);
  }
  if (lay.public && lay.public !== root && lay.public !== dist && fs.existsSync(lay.public)) {
    for (const file of walk(lay.public, dist)) {
      const rel = path.relative(lay.public, file);
      if (isComp(file) || file.endsWith('.d.ts') || rel === 'index.html') continue;
      const to = path.join(dist, rel);
      if (!fs.existsSync(to)) {
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.copyFileSync(file, to);
      }
    }
  }
  // the framework file is minified when esbuild is installed (about 40% smaller); without it, it is copied as it is
  const runtimeSrc = path.join(__dirname, '..', 'kreftjs.js');
  // the build's target goes into the framework file itself: the file that mounts the app is the file that checks where it runs
  let runtime = stampTarget(fs.readFileSync(runtimeSrc, 'utf8'), target);
  if (stealth) {
    runtime = runtime
      .replace(/^\s*\/\*![\s\S]*?\*\/\s*/, '')
      .replace(/const VERSION = '[^']*';/, "const VERSION = '';")
      .replace(/window\.__KREFT_ENV__/g, 'window.__APP_ENV__')
      .replace(/data-kreft-/g, 'data-v-')
      .replace(/data-kreft\b/g, 'data-v')
      .replace(/global\.Kreftjs\s*=\s*Kreftjs;\s*\n\s*global\.Kreft\s*=\s*Kreftjs;[^\n]*/, 'global.__appRt = Kreftjs;');
  }
  let finalRuntime = runtime;
  if (esb) {
    try {
      finalRuntime = esb.transformSync(runtime, { minify: true, target: 'es2018', legalComments: 'none' }).code;
    } catch (_) { /* fall back to the plain copy */ }
    for (const extra of ['kreftjs-native.js', 'offline-auth.js']) {
      const extraOut = path.join(dist, extra);
      if (fs.existsSync(extraOut)) {
        try {
          const src = fs.readFileSync(extraOut, 'utf8');
          fs.writeFileSync(extraOut, extra === 'offline-auth.js' ? finalizeJs(src) : minifyJs(src));
        } catch (_) { /* keep plain copy */ }
      }
    }
  } else if (obfuscate) {
    const authOut = path.join(dist, 'offline-auth.js');
    if (fs.existsSync(authOut)) {
      try { fs.writeFileSync(authOut, obfuscateJs(fs.readFileSync(authOut, 'utf8'))); } catch (_) {}
    }
  }
  const runtimeName = stealth
    ? 'vendor.' + require('crypto').createHash('sha1').update(finalRuntime).digest('hex').slice(0, 8) + '.js'
    : 'kreftjs.js';
  fs.writeFileSync(path.join(dist, runtimeName), finalRuntime);
  // In stealth mode, rename kreftjs-native.js -> bridge.<hash>.js and bind it to window.__appRt
  let nativeBridgeName = null;
  if (stealth && fs.existsSync(path.join(root, 'kreftjs-native.js'))) {
    let nativeSrc = fs.readFileSync(path.join(root, 'kreftjs-native.js'), 'utf8')
      .replace(/^\s*\/\*[\s\S]*?\*\/\s*/, '')
      .replace(/\b(window|global)\.Kreftjs\b/g, '$1.__appRt');
    const finalNative = esb ? minifyJs(nativeSrc) : nativeSrc;
    nativeBridgeName = 'bridge.' + require('crypto').createHash('sha1').update(finalNative).digest('hex').slice(0, 8) + '.js';
    fs.writeFileSync(path.join(dist, nativeBridgeName), finalNative);
  }
  for (const dir of include) {
    const from = path.resolve(dir);
    if (!fs.existsSync(from)) fail(`--include: ${dir} does not exist.`);
    for (const file of walk(from, null)) {
      if (isComp(file)) continue; // compiled into app.js above
      const to = path.join(dist, path.basename(from), path.relative(from, file));
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(file, to);
    }
  }

  // ---- 3. index.html: kreftjs.js + app.js + app.css, inline scripts moved to main.js
  let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  // an included folder that sits next to the app ('../docs/Docs.kreft') is inside the output: 'docs/Docs.kreft'
  for (const dir of include) {
    const up = toUrlPath(path.relative(root, path.resolve(dir)));
    if (up.startsWith('../')) html = html.split(`'${up}/`).join(`'${path.basename(up)}/`).split(`"${up}/`).join(`"${path.basename(up)}/`);
  }
  let mainJs = '';
  let sawKreft = false, placedMain = false;
  html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (tag, attrs, body) => {
    const src = (attrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i) || [])[1];
    if (src && /(^|\/)(?:kreftjs|kreft)(\.min)?\.js$/i.test(src)) {
      sawKreft = true;
      return `<script src="${runtimeName}"></script>\n  <script src="app.js"></script>`;
    }
    if (nativeBridgeName && src && /(^|\/)kreftjs-native\.js$/i.test(src)) {
      return `<script src="${nativeBridgeName}"></script>`;
    }
    if (!src && body.trim() && !/type\s*=\s*["'](?!text\/javascript|module)/i.test(attrs)) {
      if (/type\s*=\s*["']module["']/i.test(attrs)) return tag; // leave modules as they are
      mainJs += body.replace(/^\n+|\s+$/g, '') + '\n\n';
      if (placedMain) return ''; // every inline script goes into one main.js, loaded where the first one was
      placedMain = true;
      return '<script src="main.js"></script>';
    }
    return tag;
  });
  html = html.replace(/(<script\b[^>]*\bsrc=["'][^"']+?)\.ts(["'])/gi, '$1.js$2');
  if (!sawKreft) fail('index.html has no <script src="…kreftjs.js">. Add one so the build knows where to load Kreft.');
  if (mainJs) {
    let outMain = mainJs;
    if (stealth) {
      outMain = `(function (Kreftjs, Kreft) {\n${mainJs.replace(/\bwindow\.(?:Kreftjs|Kreft)\b/g, 'window.__appRt')}\n})(window.__appRt, window.__appRt);\n`;
      if (minify || obfuscate) outMain = finalizeJs(outMain);
    }
    write(dist, 'main.js', outMain);
  }
  // ---- 4. npm packages: each one bundled into deps/, found through an import map; imported CSS as <link>s
  const map = {};
  for (const spec of [...bare].sort()) {
    let code;
    try { code = deps.bundleSync(project, spec, { minify: true }); }
    catch (e) { fail(e.message); }
    fs.mkdirSync(path.join(dist, 'deps'), { recursive: true });
    write(path.join(dist, 'deps'), deps.safeName(spec), code);
    map[spec] = './deps/' + deps.safeName(spec);
  }
  const links = cssLinks.map(({ spec, local }) => {
    if (local) return spec;
    const file = deps.packageFile(project, spec);
    if (!file) fail(`The CSS file "${spec}" was not found in node_modules. Run:  kreft add ${(spec.match(deps.NAME) || [spec])[0]}`);
    const info = deps.packageJson(project, spec);
    copyCss(file, info.dir, path.join(dist, 'vendor', info.name));
    return toUrlPath(path.join('vendor', info.name, path.relative(info.dir, file)));
  });
  if (Object.keys(map).length) {
    const own = html.match(/<script\s+type=["']importmap["'][^>]*>([\s\S]*?)<\/script>/i);
    if (own) {
      let mine = {};
      try { mine = JSON.parse(own[1]); } catch (_) { fail('The import map in index.html is not valid JSON.'); }
      html = html.replace(own[0], () => `<script type="importmap">${JSON.stringify({ ...mine, imports: { ...map, ...(mine.imports || {}) } })}</script>`);
    } else html = html.replace(/<head[^>]*>/i, (m) => `${m}\n  <script type="importmap">${JSON.stringify({ imports: map })}</script>`);
  }
  const escAttr = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const presetAttr = stealth ? 'data-v-presets' : 'data-kreft-presets';
  html = html.replace(/<\/head>/i, () => links.map((l) => `  <link rel="stylesheet" href="${escAttr(l)}">\n`).join('') + `  <link rel="stylesheet" href="app.css" ${presetAttr}>\n</head>`);
  if (base != null) {
    const rawBase = base.endsWith('/') ? base : base + '/';
    const b = String(rawBase).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    html = /<base\b[^>]*>/i.test(html)
      ? html.replace(/<base\b[^>]*>/i, `<base href="${b}">`)
      : html.replace(/<head>/i, `<head>\n  <base href="${b}">`);
  }
  write(dist, 'index.html', html);
  addCacheBusters(dist);
  const seoInfo = target === 'web' && seo
    ? require('./build-seo.js').applyBuildSeo({ dist, root, html: fs.readFileSync(path.join(dist, 'index.html'), 'utf8'), pageRoutes, omitted, siteUrl })
    : null;
  if (stealth) {
    const idxFile = path.join(dist, 'index.html');
    const idxHtml = fs.readFileSync(idxFile, 'utf8').replace(/\bdata-kreft-/g, 'data-v-').replace(/\bdata-kreft\b/g, 'data-v');
    fs.writeFileSync(idxFile, idxHtml);
  }
  if (pwa) require('./pwa.js').apply(dist, root, { project });
  if (htaccess) {
    writeHtaccess(dist, html, stealth);
    require('./host-rules.js').writeHostRules(dist);
  }

  const minifyNote = () => {
    if (!missingEsbuild) return;
    console.log(`  ${yellow(bold('Not minified:'))} esbuild is not installed, so kreftjs.js, app.js, main.js and the CSS were copied as they are,`);
    console.log('  comments included. Run kreft add -D esbuild in this project, then build again (--no-minify hides this).\n');
  };
  const report = () => {
    reportFiles();
    minifyNote();
  };
  const reportFiles = () => {
    const files = walk(dist, null).map((f) => [path.relative(dist, f), fs.statSync(f).size]);
    const kb = (n) => (n / 1024).toFixed(1).padStart(7) + ' kB';
    if (brief) {
      const total = files.reduce((t, [, n]) => t + n, 0);
      console.log(`  ✔ Built ${jobs.length} template${jobs.length === 1 ? '' : 's'} in ${Date.now() - started}ms → ${path.relative(process.cwd(), dist) || '.'}/ (${files.length} files, ${(total / 1024).toFixed(0)} kB)${target === 'web' ? '' : `, for ${target}: does not start in a web browser`}`);
      return;
    }
    const lines = [
      `  ${bold('Build Complete')}  ${green('✔')}  ${dim(jobs.length + ' template' + (jobs.length === 1 ? '' : 's') + ' in ' + (Date.now() - started) + 'ms')}`,
      '---',
      ...files.sort().map(([f, n]) => `  ${cyan(kb(n))}  ${toUrlPath(f)}`),
      '---',
      `  ${bold('Output:')}  ${dist}`,
      ...(target === 'web' ? [`  ${bold('Preview:')} kreft dev ${path.relative(process.cwd(), dist) || '.'}`]
        : [`  ${bold('Target:')}  ${target} (starts only inside its app, not in a web browser)`]),
    ];
    console.log('\n' + renderBox(lines, { width: 66, borderColor: green }) + '\n');
  };
  // deploy/: a project with a backend gets the whole app in its own folders, ready to upload (bin/deploy.js)
  const withBackend = lay.split && !folder && require('./backend/typescript.js').findFile(path.join(lay.backend, 'routes', 'api'));
  // Keep full-stack TypeScript contract (kreft-api.d.ts) in sync when a backend exists (never shipped into dist/)
  if (withBackend) {
    try { require('./fullstack.js').syncTypes(lay.project); } catch (_) {}
  }
  const writeDeploy = () => {
    if (!deploy || !withBackend) return;
    try {
      require('./deploy.js').writeDeploy({ project: lay.project, frontend: root, backend: lay.backend, dist, kreftVersion: require('../package.json').version, seoInfo });
    } catch (e) { fail('Could not write deploy/: ' + e.message); }
  };
  if (prerender) {
    return (urlsFile ? require('./urls-file.js')(urlsFile) : Promise.resolve([]))
      .then((more) => require('./prerender.js')(dist, root, [...prerender, ...more.map((u) => (typeof u === 'string' ? u : u.path))]))
      .then(() => { report(); writeDeploy(); }, (e) => fail('Could not prerender: ' + e.message));
  }
  report();
  writeDeploy();
};

// A host keeps .js and .css for days (Hostinger: 7), and a new build keeps the same file names, so visitors would run the old
// runtime and old pages after an upgrade (the welcome page still saying "Kreft 0.0.6-beta"). A short hash of each file goes into its
// address (kreftjs.js?v=3f2a9c1b): a changed file is a new address, an unchanged one stays cached.
function addCacheBusters(dist) {
  const file = path.join(dist, 'index.html');
  const html = fs.readFileSync(file, 'utf8');
  const out = html.replace(/(<(?:script|link)\b[^>]*?\b(?:src|href)=)(["'])([^"']+)\2/gi, (m, pre, q, url) => {
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(url) || /[?#]/.test(url) || !/\.(?:m?js|css)$/i.test(url)) return m;
    if (/^(?:vendor|bridge)\.[0-9a-f]{8}\.js$/i.test(url)) return m;
    const target = path.join(dist, url.replace(/^\//, ''));
    if (!target.startsWith(dist + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) return m;
    const hash = require('crypto').createHash('sha1').update(fs.readFileSync(target)).digest('hex').slice(0, 8);
    return pre + q + url + '?v=' + hash + q;
  });
  if (out !== html) fs.writeFileSync(file, out);
}

// Apache (Hostinger, cPanel …) answers /docs with a 404, because only index.html exists on disk. These rules send every page address
// (no file extension, not under /api/) that is not a real file, or a folder with its own index.html (a prerendered page), to index.html,
// so reloading a page works even when a folder has the page's name (the docs/ folder next to the /docs page). A missing file such as
// app.js, or an /api/ address the host cannot answer, stays a real 404: sending it index.html would hand the page's HTML to code
// that expects data (a list, JSON). An .htaccess you keep in public/ is left alone;
// a relative base (./, as the desktop build uses) has no server and gets no file.
function writeHtaccess(dist, html, stealth = false) {
  const m = /<base\b[^>]*\bhref="([^"]*)"/i.exec(html);
  const base = m ? m[1] : '/';
  if (!base.startsWith('/') || fs.existsSync(path.join(dist, '.htaccess'))) return;
  const header = stealth ? '' : '# Written by kreft build: every address that is not a file or a folder opens index.html (turn off: kreft build --no-htaccess)\n';
  write(dist, '.htaccess', `${header}<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase ${base}
  # mark a request that carries a file hash (works on Apache 2.2 and 2.4)
  RewriteCond %{QUERY_STRING} (^|&)v=[0-9a-f]{6,}
  RewriteRule .* - [E=KREFT_HASHED:1]
  RewriteRule ^index\\.html$ - [L]
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME}/index.html !-f
  RewriteCond %{REQUEST_URI} !^${base}api/
  RewriteCond %{REQUEST_URI} !\\.[A-Za-z0-9]+$
  RewriteRule . ${base}index.html [L]
</IfModule>

# index.html names the other files with their hashes, so it must always be asked for again
<IfModule mod_headers.c>
  <FilesMatch "^index\\.html$">
    Header set Cache-Control "no-cache"
  </FilesMatch>
  # a file asked for with its hash (app.js?v=3f2a9c1b) never changes under that address: keep it for a year
  Header set Cache-Control "public, max-age=31536000, immutable" env=KREFT_HASHED
  # browsers that have seen the site over https go straight to https next time
  Header always set Strict-Transport-Security "max-age=31536000" env=HTTPS
  Header always set X-Content-Type-Options "nosniff"
  Header always set X-Frame-Options "SAMEORIGIN"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
  Header always set Content-Security-Policy "frame-ancestors 'self'; base-uri 'self'; object-src 'none'"
</IfModule>

# compress text assets on Apache / Hostinger for faster page loads
<IfModule mod_deflate.c>
  AddOutputFilterByType DEFLATE text/html text/plain text/xml text/css text/javascript application/javascript application/json application/xml image/svg+xml
</IfModule>

# never serve hidden files, keys, certificates, databases or dumps (.well-known/ stays open)
<FilesMatch "(^\\.(?!well-known)|\\.(sql|bak|dump|key|pem|crt|p12|pfx|db|sqlite3?)$)">
  <IfModule mod_authz_core.c>
    Require all denied
  </IfModule>
  <IfModule !mod_authz_core.c>
    Order allow,deny
    Deny from all
  </IfModule>
</FilesMatch>
`);
}

// a frontend .ts file → the browser's JavaScript (types removed); its own './x.ts' imports become './x.js'
function tsToJs(file, project) {
  const { transpileTs } = require('./backend/typescript.js');
  const code = transpileTs(fs.readFileSync(file, 'utf8'), { filename: file, format: 'esm', projectDir: project });
  return code.replace(/((?:from|import)\s*\(?\s*['"])(\.{1,2}\/[^'"]+?)\.ts(['"])/g, '$1$2.js$3');
}

/* ------------------------------------------------------------------ one .kreft file → JS */
function compileFile(file, rel, root) {
  const sp = splitKreft(fs.readFileSync(file, 'utf8'), rel);
  const name = sp.name;

  // the script must parse; report the .kreft line if it doesn't
  const run = `function ($scope, $h) { with ($scope) {\n${sp.code}\n} }`;
  try { new Function('return ' + run); } catch (e) { throw new Error(`script error: ${e.message}`); }

  // props: keep the default as a function so every instance gets its own copy
  const props = Object.entries(sp.props).map(([p, expr]) => {
    // `prop size: 'sm' | 'lg'`: the type text is kept, so the built app warns about a wrong value too
    const ti = sp.propTypes && sp.propTypes[p];
    const simple = ti && { string: 'String', number: 'Number', boolean: 'Boolean' }[ti.type.trim()];
    const typed = ti ? `, typeText: ${JSON.stringify(ti.type)}, check: Kreftjs.__typeCheck(${JSON.stringify(ti.type)})${ti.required ? ', required: true' : ''}` : '';
    if (expr == null) return `${JSON.stringify(p)}: { ${simple ? `type: ${simple}` : ''}${typed} }`.replace('{ , ', '{ ').replace('{  }', '{}');
    const sample = literalSample(expr); // never run: kreft build and kreft check may be looking at anyone's code
    if (typeof sample === 'function') return `${JSON.stringify(p)}: { type: Function, default: (${expr})${typed} }`;
    const type = propType(sample);
    return `${JSON.stringify(p)}: { ${type ? `type: ${type.name}, ` : ''}default: function () { return (${expr}); }${typed} }`;
  });

  // imports: other .kreft files become component references; .js modules load with import()
  const comps = [], values = [], bare = [], cssImports = [];
  for (const stmt of sp.imports) {
    const m = stmt.match(/^import\s+(?:([\s\S]+?)\s+from\s+)?(['"])(.+?)\2/);
    if (!m) throw new Error(`can't read import: ${stmt}`);
    const [, what, , spec] = m;
    if (/^(?:kreftjs|kreft)(\.js)?$/.test(spec)) continue;
    let target = /^\.{1,2}\//.test(spec) ? toUrlPath(path.relative(root, path.resolve(path.dirname(file), spec))) : spec;
    if (/^\.{1,2}\//.test(spec) && /\.ts$/i.test(spec)) target = target.replace(/\.ts$/i, '.js'); // TypeScript files are built into .js
    if (isComp(spec)) {
      if (what && /^[A-Za-z_$][\w$]*$/.test(what.trim())) comps.push(`${JSON.stringify(what.trim())}: ${JSON.stringify(target)}`);
      continue;
    }
    const local = /^\.{1,2}\//.test(spec);
    if (/\.css(?:[?#].*)?$/i.test(spec)) { cssImports.push({ spec: local ? target : spec, local }); continue; } // becomes a <link> in index.html
    // JSON is read here and inlined as a value: a browser refuses a .json module (wrong MIME type), and a phone app
    // must not fetch its own data anyway. import laundry from './data/laundry.json' is a plain object at runtime.
    if (local && /\.json$/i.test(spec)) {
      const jsonFile = path.resolve(path.dirname(file), spec);
      let data;
      try { data = JSON.parse(fs.readFileSync(jsonFile, 'utf8')); }
      catch (e) { throw new Error(`${rel}: can't read ${spec}: ${e.message}`); }
      const literal = `(function (d) { return d && typeof d === 'object' ? Object.assign({ default: d }, d) : { default: d }; })(${JSON.stringify(data)})`;
      values.push({ what, literal });
      continue;
    }
    if (deps.isBare(spec)) bare.push(spec);
    // a module of the app is asked for with its content hash (docs/markdown.js?v=3f2a9c1b), like app.js: a host that keeps
    // .js files for days (cache-control: max-age) would otherwise give returning visitors the old module with the new page
    let version = '';
    if (local) {
      try { version = require('crypto').createHash('sha1').update(fs.readFileSync(path.resolve(path.dirname(file), spec))).digest('hex').slice(0, 8); } catch (_) { /* not found here: the browser reports it */ }
    }
    values.push({ what, target, local, version });
  }

  // styles: scoped ones get this component's attribute
  let scopeId = null, css = '';
  for (const st of sp.styles) {
    let text = st.css;
    if (st.scoped) {
      scopeId = scopeId || 'data-s-' + hashString(rel);
      text = scopeCss(text, scopeId);
    }
    css += `/* ${rel} */\n${text.trim()}\n\n`;
  }

  const parts = [
    `name: ${JSON.stringify(name)}`,
    `template: ${JSON.stringify(sp.template)}`,
    `props: { ${props.join(', ')} }`,
    sp.events.length ? `events: ${JSON.stringify(sp.events)}` : null,
    sp.layout !== undefined ? `layout: ${JSON.stringify(sp.layout)}` : null,
    scopeId ? `scopeId: ${JSON.stringify(scopeId)}` : null,
    `components: { ${comps.join(', ')} }`,
    values.length ? `loadValues: ${loadValuesSource(values)}` : null,
    `run: ${run}`,
  ].filter(Boolean);

  return {
    code: `// ${rel}\nKreft.__define(${JSON.stringify(rel)}, {\n  ${parts.join(',\n  ').replace(/\n/g, '\n  ')}\n});`,
    css,
    template: sp.template,
    bare,
    cssImports,
  };
}

// `import { a, b as c } from './x.js'` → loaded with import() when the component is first used
function loadValuesSource(values) {
  const lines = values.map(({ what, target, local, version, literal }, i) => {
    // files in the app resolve from <base href>, like .kreft paths; URLs and package names stay as written
    const url = local ? `new URL(${JSON.stringify(target + (version ? '?v=' + version : ''))}, document.baseURI).href` : JSON.stringify(target);
    const picks = [];
    if (what) what.split(/,(?![^{]*\})/).map((s) => s.trim()).forEach((part) => {
      if (part.startsWith('* as ')) picks.push(`v[${JSON.stringify(part.slice(5).trim())}] = m${i};`);
      else if (part[0] === '{') part.slice(1, -1).split(',').map((s) => s.trim()).filter(Boolean).forEach((p) => {
        const [from, to] = p.split(/\s+as\s+/);
        picks.push(`v[${JSON.stringify((to || from).trim())}] = m${i}[${JSON.stringify(from.trim())}];`);
      });
      else picks.push(`v[${JSON.stringify(part)}] = m${i}.default;`);
    });
    const source = literal !== undefined ? `Promise.resolve(${literal})` : `Kreftjs.__import(${url})`;
    return `return ${source}.then(function (m${i}) { ${picks.join(' ')} })`;
  });
  return `function () { var v = {}; return Promise.resolve()${lines.map((l) => `.then(function () { ${l}; })`).join('')}.then(function () { return v; }); }`;
}

/* ------------------------------------------------------------------ expressions → functions
 * The browser runtime turns each expression into code with exactly these shapes. Building the same
 * text here and keying it the same way means the runtime finds a ready function instead of calling eval. */
const EVAL = (expr) => ['$s', `with($s){return(${expr})}`];
const STMT = (expr) => ['$s,$event,$args', `with($s){${expr}}`];
const ASSIGN = (expr) => ['$s,$v', `with($s){${expr}=$v}`];

// a prop default's kind, read from its text and never run (a number, true/false, a text, a function, or unknown):
// `prop x = process.mainModule.require(…)…` must not run on the computer that builds or checks the app
function literalSample(expr) {
  const e = String(expr).trim();
  if (/^[-+]?(?:\d[\d_]*(?:\.\d*)?(?:e[-+]?\d+)?|\.\d+|0x[\da-f]+|Infinity|NaN)$/i.test(e)) return 0;
  if (e === 'true' || e === 'false') return true;
  if (/^(?:'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\$]|\\.|\$(?!\{))*`)$/.test(e)) return '';
  if (/^(?:async\s+)?function\b/.test(e) || /^(?:async\s+)?(?:\([^()]*\)|[A-Za-z_$][\w$]*)\s*=>/.test(e)) return () => {};
  return undefined;
}

// kreft check sets this to hear about every template expression that does not parse (the build leaves those to the runtime)
let onInvalidExpr = null;
// A function's source when its body parses as it is, or else without its TypeScript: { src }, or { error } when neither
// parses. stripTypeScript throws on code whose brackets do not close; that is code that does not parse, too.
function functionSource(params, code) {
  const head = `function (${params.split(',').join(', ')}) `;
  try {
    new Function('return ' + head + '{ ' + code + ' }');
    return { src: head + '{ ' + code + ' }' };
  } catch (firstError) {
    let stripped;
    try { stripped = stripTypeScript(code); } catch (_) { return { error: firstError }; }
    const src = head + '{ ' + stripped + ' }';
    try { new Function('return ' + src); return { src }; } catch (error) { return { error }; }
  }
}
function addFn(fns, [params, code], shown) {
  const key = params + '\u0000' + code;
  if (fns.has(key)) return;
  const { src, error } = functionSource(params, code);
  if (error) { if (onInvalidExpr) onInvalidExpr(shown == null ? code : shown, error); return; } // invalid code: the runtime will report it as usual
  fns.set(key, src);
}
// The { } of a text or an attribute whose ( or [ is not closed, reported one by one. Returns whether there was one.
function reportUnclosed(parts) {
  const unclosed = parts.filter((p) => p.unclosed);
  if (onInvalidExpr) for (const p of unclosed) onInvalidExpr(`{ ${p.expr} }`, new SyntaxError(`Missing closing bracket for "${p.unclosed}"`));
  return unclosed.length > 0;
}
function addHandler(fns, expr) {
  if (!expr || !expr.trim()) return;
  if (simplePathRE.test(expr.trim()) || fnExpRE.test(expr)) addFn(fns, EVAL(expr), expr);
  else addFn(fns, STMT(expr), expr);
}
function addEval(fns, expr) { if (expr != null && expr !== '') addFn(fns, EVAL(expr), expr); }

function addRouterTemplates(fns) {
  ['href', 'classes'].forEach((e) => addEval(fns, e));
  addHandler(fns, 'navigate($event)');
}

const STRUCTURAL = new Set(['match', 'case', 'default', 'if', 'elif', 'else', 'each', 'key', 'ref', 'skip', 'cloak', 'slot', 'empty', 'once', 'animate', 'waiting', 'failed']);

function collectExpressions(template, fns) {
  const html = prepareTemplate(template);
  const subjects = []; // k-match subjects seen so far: a k-case is compared with one of them
  scanHtml(html, {
    attr(name, value) {
      if (name === 'k-match') { const v = stripBrace(value); subjects.push(v); return addEval(fns, v); }
      if (name === 'k-case') { const raw = stripBrace(value); for (const sub of subjects) addEval(fns, caseCond(sub, raw)); return; }
      if (name[0] === ':' || name === 'k-bind' || name.startsWith('k-bind:')) return addEval(fns, value);
      if (name[0] === '@' || name.startsWith('k-on:')) return addHandler(fns, stripBrace(value));
      if (name.startsWith('k-')) {
        const v = stripBrace(value);
        const dir = name.slice(2).split('.')[0].split(':')[0];
        if (dir === 'if' || dir === 'elif' || dir === 'key') return addEval(fns, v);
        if (dir === 'each') {
          const m = v.match(forAliasRE);
          if (m) addEval(fns, m[3].trim());
          return;
        }
        if (dir === 'model') { addEval(fns, v); addFn(fns, ASSIGN(v), v); return; }
        if (!STRUCTURAL.has(dir) && v) addEval(fns, v); // k-show, k-text, k-html, your own directives
        return;
      }
      if (value.includes('{')) {
        if (exactBrace(value) == null && reportUnclosed(splitInterp(value))) return;
        const expr = exactBrace(value) ?? interpToExpr(value);
        if (expr != null) addEval(fns, expr);
      }
    },
    text(t) {
      if (!t.includes('{')) return;
      const parts = splitInterp(t);
      const exprs = parts.filter((p) => p.expr != null);
      if (!exprs.length) return;
      const code = `with($s){return ${parts.map((p) => (p.expr != null ? `$d(${p.expr})` : JSON.stringify(p.text))).join('+')}}`;
      if (!exprs.some((p) => p.unclosed) && !functionSource('$s,$d', code).error) return addFn(fns, ['$s,$d', code], exprs.map((p) => `{ ${p.expr.trim()} }`).join(' '));
      // A broken { } in the text: the runtime then compiles each { } on its own (compileTextByPart), so the same is done here,
      // and only the broken one is reported.
      reportUnclosed(exprs);
      for (const p of exprs) if (!p.unclosed) addFn(fns, ['$s,$d', `with($s){return $d(${p.expr})}`], `{ ${p.expr.trim()} }`);
    },
  });
}

/* ------------------------------------------------------------------ a small HTML scanner
 * Reports every attribute and every text node the way the browser's parser would see them. */
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', times: '×',
  middot: '·', hellip: '…', mdash: '—', ndash: '–', larr: '←', rarr: '→', uarr: '↑', darr: '↓', laquo: '«', raquo: '»', bull: '•' };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') {
    const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isNaN(cp) || cp < 0 || cp > 0x10ffff ? m : String.fromCodePoint(cp);
  }
  return ENTITIES[e.toLowerCase()] ?? m;
});
function scanHtml(html, on) {
  let i = 0, text = '', dropNewline = false;
  const flush = () => {
    if (text) {
      let t = decode(text);
      if (dropNewline && t[0] === '\n') t = t.slice(1);
      on.text(t);
    }
    text = '';
    dropNewline = false;
  };
  while (i < html.length) {
    if (html.startsWith('<!--', i)) {
      flush();
      const e = html.indexOf('-->', i + 4);
      i = e < 0 ? html.length : e + 3;
      continue;
    }
    if (html[i] === '<' && html[i + 1] === '/') {
      flush();
      const e = html.indexOf('>', i);
      i = e < 0 ? html.length : e + 1;
      continue;
    }
    if (html[i] === '<' && /[A-Za-z]/.test(html[i + 1] || '')) {
      flush();
      let j = i + 1;
      while (j < html.length && !/[\s/>]/.test(html[j])) j++;
      const tag = html.slice(i + 1, j).toLowerCase();
      const attrs = [];
      // attributes
      while (j < html.length && html[j] !== '>') {
        if (/[\s/]/.test(html[j])) { j++; continue; }
        let k = j;
        while (k < html.length && !/[\s"'>/=]/.test(html[k])) k++;
        const name = html.slice(j, k).toLowerCase();
        let value = '';
        let q = k;
        while (/\s/.test(html[q] || '')) q++;
        if (html[q] === '=') {
          q++;
          while (/\s/.test(html[q] || '')) q++;
          if (html[q] === '"' || html[q] === "'") {
            const end = html.indexOf(html[q], q + 1);
            value = html.slice(q + 1, end < 0 ? html.length : end);
            k = end < 0 ? html.length : end + 1;
          } else {
            let e = q;
            while (e < html.length && !/[\s>]/.test(html[e])) e++;
            value = html.slice(q, e);
            k = e;
          }
        }
        if (name) attrs.push([name, decode(value)]);
        j = Math.max(k, j + 1);
      }
      i = j + 1;
      // k-skip: the element is left as it is, like the runtime does (code samples with { } in them)
      if (attrs.some(([n]) => n === 'k-skip')) {
        if (html[j - 1] !== '/') i = skipElement(html, tag, i);
        continue;
      }
      for (const [n, v] of attrs) on.attr(n, v, tag);
      if (tag === 'script' || tag === 'style') { // raw text: not compiled by Kreft
        const e = html.toLowerCase().indexOf(`</${tag}`, i);
        i = e < 0 ? html.length : e;
      } else if (tag === 'pre' || tag === 'textarea' || tag === 'listing') {
        dropNewline = true;
      }
      continue;
    }
    text += html[i++];
  }
  flush();
}

// past the end tag of the <tag> whose content starts at i, counting nested ones of the same name
function skipElement(html, tag, i) {
  const lower = html.toLowerCase();
  let depth = 1;
  const re = new RegExp(`<(/?)${tag.replace(/[^a-z0-9-]/g, '')}(?=[\\s/>])`, 'g');
  re.lastIndex = i;
  let m;
  while ((m = re.exec(lower))) {
    depth += m[1] ? -1 : 1;
    if (!depth) { const e = lower.indexOf('>', m.index); return e < 0 ? html.length : e + 1; }
  }
  return html.length;
}

/* ------------------------------------------------------------------ helpers */
// a CSS file from a package, with the fonts and images it points to (url(...) and @import), and nothing else
function copyCss(file, pkgDir, toDir, seen = new Set()) {
  if (seen.has(file)) return;
  seen.add(file);
  const target = path.join(toDir, path.relative(pkgDir, file));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(file, target);
  if (!/\.css$/i.test(file)) return;
  const text = fs.readFileSync(file, 'utf8');
  const refs = [...text.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)|@import\s+(['"])([^'"]+)\3/g)].map((m) => m[2] || m[4]);
  for (const ref of refs) {
    if (/^(data:|https?:|\/\/|#)/i.test(ref)) continue;
    const dep = path.resolve(path.dirname(file), ref.replace(/[?#].*$/, ''));
    if (!dep.startsWith(pkgDir + path.sep)) continue; // only files inside the package
    try { if (fs.statSync(dep).isFile()) copyCss(dep, pkgDir, toDir, seen); } catch (_) { /* a missing font: the browser will say so */ }
  }
}

const PUBLIC_DOTFILES = new Set(['.well-known', '.htaccess', '.nojekyll']);
const secretFile = (name) => (name.startsWith('.') && !PUBLIC_DOTFILES.has(name))
  || /\.(sql|bak|dump|key|pem|crt|p12|pfx)$/i.test(name)
  || /^(docker-compose.*\.ya?ml|Dockerfile|composer\.(json|lock)|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?)$/i.test(name);
function walk(dir, exclude) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name) || entry.name.startsWith('.kreft-')) continue;
    if (entry.name === 'storage' && (entry.isSymbolicLink() || entry.isDirectory())) continue;
    // the database, its settings and its migrations stay on the server, never in the built site
    if (/\.(db|sqlite3?)(-wal|-shm)?$/i.test(entry.name) || entry.name === 'kreftjs.config.json' || entry.name === 'kreft.config.json' || /^(electron|tauri)\.config\.(js|cjs|mjs)$/.test(entry.name) || (entry.isDirectory() && entry.name === 'database')) continue;
    const full = path.join(dir, entry.name);
    if (exclude && full === exclude) continue;
    if (SERVER_DIRS.has(full)) continue; // server/ code runs on the server only
    if (/^\.env(\..*)?$/.test(entry.name)) continue; // secrets stay on the server
    // the same files the server never sends: hidden files (.npmrc, .netrc, .git…), keys and certificates,
    // database dumps and backups, Docker files. .well-known/ and your own .htaccess are website files.
    if (secretFile(entry.name)) continue;
    // signing material is never a website asset, wherever it sits (android/, build/, a custom folder)
    if (entry.name === 'keystore.properties' || /\.(jks|keystore)$/i.test(entry.name)) continue;
    if (entry.isSymbolicLink()) {
      try { if (fs.statSync(full).isDirectory()) continue; } catch (_) { continue; }
    }
    if (entry.isDirectory()) out.push(...walk(full, exclude));
    else out.push(full);
  }
  return out;
}
const toUrlPath = (p) => p.split(path.sep).join('/');

// Extract Edge component names referenced in a template/HTML/JS string (<edge-top-bar> or EdgeTopBar)
function extractEdgeRefs(src) {
  const refs = new Set();
  for (const m of src.matchAll(/<(edge-[a-z0-9-]+)\b/gi)) {
    refs.add(m[1].replace(/(^|-)([a-z0-9])/gi, (_, __, c) => c.toUpperCase()));
  }
  for (const m of src.matchAll(/\b(Edge[A-Z][A-Za-z0-9]+)\b/g)) refs.add(m[1]);
  return refs;
}

// Tree-shake unused components/edge/Edge*.kreft files and split secondary-page-only Edge components into lazy chunks
function analyzeEdgeUsage(jobs, root) {
  const edgeRe = /^components\/edge\/(Edge\w+)\.kreft$/i;
  const edgeByName = new Map();
  for (const job of jobs) {
    const [file, rel, base] = job;
    const m = base === root && edgeRe.exec(rel);
    if (m) edgeByName.set(m[1], { job, src: fs.readFileSync(file, 'utf8') });
  }
  if (!edgeByName.size) return { keptJobs: jobs, lazyEdgeRels: new Set(), prunedEdgeCount: 0 };

  const expand = (seed) => {
    const out = new Set(seed);
    const queue = [...out];
    while (queue.length) {
      const entry = edgeByName.get(queue.pop());
      if (!entry) continue;
      for (const dep of extractEdgeRefs(entry.src)) {
        if (edgeByName.has(dep) && !out.has(dep)) { out.add(dep); queue.push(dep); }
      }
    }
    return out;
  };

  const eagerSeeds = new Set();
  const allSeeds = new Set();
  const indexPath = path.join(root, 'index.html');
  if (fs.existsSync(indexPath)) {
    // Strip legacy .component('Edge...', ...) lines so manual registrations don't defeat tree-shaking
    const cleanHtml = fs.readFileSync(indexPath, 'utf8').replace(/\.component\('Edge\w+',\s*'components\/edge\/Edge\w+\.kreft'\)/g, '');
    for (const r of extractEdgeRefs(cleanHtml)) { eagerSeeds.add(r); allSeeds.add(r); }
  }
  for (const [file, rel, base] of jobs) {
    if (base === root && edgeRe.test(rel)) continue;
    const refs = extractEdgeRefs(fs.readFileSync(file, 'utf8'));
    const isSecondaryPage = base === root && /^pages\//.test(rel) && !/^pages\/(Home|Index)\w*\.kreft$/i.test(rel);
    for (const r of refs) {
      allSeeds.add(r);
      if (!isSecondaryPage) eagerSeeds.add(r);
    }
  }

  const eagerUsed = expand(eagerSeeds);
  const allUsed = expand(allSeeds);
  const lazyEdgeRels = new Set();
  let prunedEdgeCount = 0;
  const keptJobs = jobs.filter(([, rel, base]) => {
    const m = base === root && edgeRe.exec(rel);
    if (!m) return true;
    if (!allUsed.has(m[1])) { prunedEdgeCount++; return false; }
    if (!eagerUsed.has(m[1])) lazyEdgeRels.add(rel);
    return true;
  });
  return { keptJobs, lazyEdgeRels, prunedEdgeCount };
}
const indent = (s) => s.split('\n').map((l) => (l ? '  ' + l : l)).join('\n');
function write(dir, name, content) { fs.writeFileSync(path.join(dir, name), content); }
function fail(msg) {
  console.error('\n  ' + msg + '\n');
  process.exit(1);
}

// kreft check: compile one .kreft file the way the build does, without writing anything.
// Throws what the build would report; returns the template expressions that would only fail in the browser.
module.exports.inspectKreft = function inspectKreft(file, rel, base) {
  const invalid = [];
  onInvalidExpr = (expr, err) => invalid.push({ expr, message: err.message });
  try {
    const out = compileFile(file, rel, base);
    collectExpressions(out.template, new Map());
  } finally { onInvalidExpr = null; }
  return invalid;
};
