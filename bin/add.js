'use strict';
const { layout } = require('./layout.js');
const readline = require('readline');
function promptConfirm(question) {
  if (!process.stdin.isTTY) return Promise.resolve(false);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => rl.question(question + ' [y/N] ', answer => { rl.close(); resolve(/^y(es)?$/i.test(answer.trim())); }));
}
module.exports = async function add(args = []) {
  try {
    const targets = [];
    const options = {};
    let targetDir = '.', force = false, install = true;
    const ops = { allow: [], deny: [], forget: [] };
    let listRules = false;
    const scriptOps = { allow: [], forget: [] };
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (['--help', '-h'].includes(a)) {
        console.log(`kreft install <packages...> (aliases: add, i)
  --dev, -D             Save exact dev dependencies
  --check, --dry-run    Resolve and report without changing dependencies
  --json                Machine-readable report
  --verbose             Show every package as it is checked (default: one line that updates, and a summary)
  --dir <directory>     Project directory
  --yes, -y             Allow installation after checks (required in CI)
  --allow-new <p@v>     Let one exact version younger than the release-age wait through, this time only
                        (a young version that fixes a known advisory is let through without it)
  --force, -f           Desktop configuration replacement only
  --no-install          Desktop scaffolding only
Package rules (remembered decisions; these edit kreftjs.config.json and install nothing):
  --allow-package <p>   Allow a package for good: no Allow / Disallow question next time (lodash or lodash@4.17.21)
  --deny-package <p>    Disallow a package for good: it is blocked
  --forget-package <p>  Remove the rule for a package
  --packages            List the allowed and denied packages, and the allowed install scripts
  --allow-script <p@v>  Let one exact installed version run its install script (bound to its integrity, scanned first)
  --forget-script <p>   Remove an install-script permission
  At the question you can also answer [r] Always allow or [n] Never allow to save the rule.
  A rule never overrides a security finding: a package that fails the review stays blocked.
  kreft add tauri           Set up Tauri desktop runtime (default; alias: kreft add desktop; or kreft add electron)
  kreft add extension       Make the app a Chrome, Edge and Firefox extension (same as kreft extension:init)
Every new package is checked for: registry identity and integrity, the npm registry signature, provenance
downgrades, release age (72 hours by default), typosquatted names, advisories, licenses, and a scan of its code.
Security policy: security in kreftjs.config.json. Install scripts stay disabled unless allowed per exact version.
Aliases, URLs, workspaces and non-npm lockfiles fail explicitly.
Reports: .kreft/security/latest.json and latest.txt`);
        return;
      }
      if (['-D', '--dev', '--save-dev'].includes(a)) options.dev = true;
      else if (['--check', '--dry-run'].includes(a)) options.dryRun = true;
      else if (a === '--json') options.json = true;
      else if (a === '--verbose') options.verbose = true;
      else if (['--force', '-f'].includes(a)) force = true;
      else if (['--yes', '-y'].includes(a)) options.yes = true;
      else if (a === '--no-install') install = false;
      else if (a === '--blade' || a === '--plugin') { /* forwarded to laravel/wordpress integration */ }
      else if (a === '--packages') listRules = true;
      else if (['--allow-package', '--deny-package', '--forget-package'].some(f => a === f || a.startsWith(f + '='))) {
        const flag = a.split('=')[0];
        const value = a.includes('=') ? a.slice(flag.length + 1) : args[++i];
        if (!value || value.startsWith('-')) throw Error(`${flag} needs a package, like lodash or lodash@4.17.21`);
        ops[{ '--allow-package': 'allow', '--deny-package': 'deny', '--forget-package': 'forget' }[flag]].push(value);
      }
      else if (['--allow-script', '--forget-script'].some(f => a === f || a.startsWith(f + '='))) {
        const flag = a.split('=')[0];
        const value = a.includes('=') ? a.slice(flag.length + 1) : args[++i];
        if (!value || value.startsWith('-')) throw Error(`${flag} needs a package, like esbuild@0.21.5`);
        scriptOps[flag === '--allow-script' ? 'allow' : 'forget'].push(value);
      }
      else if (a === '--allow-new' || a.startsWith('--allow-new=')) {
        const value = a.includes('=') ? a.slice('--allow-new='.length) : args[++i];
        if (!value || value.startsWith('-')) throw Error('--allow-new needs an exact version, like luxon@3.5.1');
        (options.allowNew = options.allowNew || []).push(value);
      }
      else if (a.startsWith('--dir=')) targetDir = a.slice(6);
      else if (a === '--dir') { targetDir = args[++i]; if (!targetDir || targetDir.startsWith('-')) throw Error('--dir requires a directory'); }
      else if (a.startsWith('-')) throw Error(`Unsupported option ${a}; mandatory policy cannot be bypassed. See kreft install --help`);
      else targets.push(a);
    }
    if (scriptOps.allow.length || scriptOps.forget.length) {
      if (targets.length || listRules || ops.allow.length || ops.deny.length || ops.forget.length) throw Error('Edit install-script permissions as a separate command');
      const project = layout(targetDir).project;
      const out = { allowed: [], ran: [], forgotten: [], notes: [] };
      if (scriptOps.forget.length) { const r = require('./security/rules.js').editScripts(project, { forget: scriptOps.forget }); out.forgotten = scriptOps.forget; out.notes = r.notes; out.file = r.file; }
      if (scriptOps.allow.length) Object.assign(out, await require('./security/install.js').allowScripts(scriptOps.allow, { project }));
      if (options.json) { console.log(JSON.stringify(out)); return; }
      const rel = out.file ? require('path').relative(process.cwd(), out.file) || out.file : 'kreftjs.config.json';
      if (out.allowed.length) console.log(`Install script allowed for ${out.allowed.join(', ')} (bound to its integrity) in ${rel}.`);
      for (const f of (out.findings || []).filter(x => x.level === 'warn')) console.log(`  scan note (${f.package}): ${f.rule}${f.file ? ` in ${f.file}` : ''}: ${f.detail}`);
      if (out.ran.length) console.log(`Ran the install script of ${out.ran.join(', ')}.`);
      if (out.forgotten.length) console.log(`Install-script permission removed: ${out.forgotten.join(', ')}.`);
      for (const n of out.notes) console.log(`  note: ${n}`);
      return;
    }
    if (listRules || ops.allow.length || ops.deny.length || ops.forget.length) {
      if (targets.length) throw Error('Edit package rules and install packages as separate commands');
      const rules = require('./security/rules.js');
      const project = layout(targetDir).project;
      const edited = ops.allow.length || ops.deny.length || ops.forget.length ? rules.editRules(project, ops) : null;
      const now = edited || rules.listRules(project);
      if (options.json) { console.log(JSON.stringify({ file: now.file || null, allowed: now.allowed, denied: now.denied, notes: edited ? edited.notes : [] })); return; }
      const rel = now.file ? require('path').relative(process.cwd(), now.file) || now.file : null;
      if (edited) console.log(`Updated ${rel}`);
      else console.log(rel ? `Package rules in ${rel}:` : 'No package rules yet (no kreftjs.config.json).');
      console.log(`  allowed: ${now.allowed.length ? now.allowed.join(', ') : '(none)'}`);
      console.log(`  denied:  ${now.denied.length ? now.denied.join(', ') : '(none)'}`);
      if (!edited) console.log(`  scripts: ${now.scripts && now.scripts.length ? now.scripts.join(', ') : '(none)'}`);
      for (const n of (edited ? edited.notes : [])) console.log(`  note: ${n}`);
      if (edited) console.log('A rule never overrides a security finding: an allowed package that fails the review is still blocked.');
      return;
    }
    const uiTarget = targets.length >= 1 && targets.length <= 2 ? String(targets[0]).toLowerCase() : '';
    if ((uiTarget === 'tailwind' || uiTarget === 'tailwindcss') && !options.dryRun) {
      const fs = require('fs');
      const path = require('path');
      const explicitDir = targets.length === 2 ? targets[1] : targetDir;
      const lay = layout(explicitDir);
      const htmlPath = path.join(lay.frontend || path.resolve(explicitDir), 'index.html');
      if (!fs.existsSync(htmlPath)) throw Error('Could not find frontend/index.html in this project.');
      let html = fs.readFileSync(htmlPath, 'utf8');
      const hadDaisy = /daisyui/i.test(html);
      if (hadDaisy) {
        html = html.replace(/^[ \t]*<!--[^\n]*DaisyUI[^\n]*-->\r?\n/gim, '');
        html = html.replace(/^[ \t]*<link[^>]+daisyui[^>]*>\r?\n?/gim, '');
      }
      if (!html.includes('@tailwindcss/browser')) {
        const tw = '  <!-- Tailwind CSS: use utility classes in any .kreft file -->\n'
          + '  <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4" defer></script>\n';
        if (html.includes('<link rel="stylesheet" href="ui.css">')) html = html.replace('<link rel="stylesheet" href="ui.css">', tw + '  <link rel="stylesheet" href="ui.css">');
        else html = html.replace(/<\/head>/i, tw + '</head>');
      }
      fs.writeFileSync(htmlPath, html, 'utf8');
      console.log(hadDaisy
        ? '\n  Switched frontend/index.html from DaisyUI to Tailwind CSS (@tailwindcss/browser@4).\n'
        : '\n  Tailwind CSS (@tailwindcss/browser@4) added to frontend/index.html.\n');
      return;
    }
    if (uiTarget === 'daisyui' && !options.dryRun) {
      const fs = require('fs');
      const path = require('path');
      const explicitDir = targets.length === 2 ? targets[1] : targetDir;
      const lay = layout(explicitDir);
      const htmlPath = path.join(lay.frontend || path.resolve(explicitDir), 'index.html');
      if (!fs.existsSync(htmlPath)) throw Error('Could not find frontend/index.html in this project.');
      let html = fs.readFileSync(htmlPath, 'utf8');
      if (!html.includes('daisyui')) {
        const daisy = '  <!-- DaisyUI + Tailwind CSS: short semantic classes (btn, btn-primary, card, badge, input, modal…) -->\n'
          + '  <link href="https://cdn.jsdelivr.net/npm/daisyui@5" rel="stylesheet" type="text/css">\n'
          + (html.includes('@tailwindcss/browser') ? '' : '  <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4" defer></script>\n');
        if (html.includes('<link rel="stylesheet" href="ui.css">')) html = html.replace('<link rel="stylesheet" href="ui.css">', daisy + '  <link rel="stylesheet" href="ui.css">');
        else html = html.replace(/<\/head>/i, daisy + '</head>');
        fs.writeFileSync(htmlPath, html, 'utf8');
        console.log('\n  DaisyUI + Tailwind CSS added to frontend/index.html.\n  Use short classes in any .kreft file: btn btn-primary, card, badge, input, modal.\n');
      } else {
        console.log('\n  DaisyUI is already configured in frontend/index.html.\n');
      }
      return;
    }
    const integ = require('./integrations.js');
    const baasKey = targets.length >= 1 && targets.length <= 2 ? String(targets[0]).toLowerCase() : '';
    if (targets.length >= 1 && targets.length <= 2 && (baasKey === 'laravel' || baasKey === 'wordpress' || integ.BAAS_PROVIDERS[baasKey]) && !options.dryRun) {
      const explicitDir = targets.length === 2 ? targets[1] : targetDir;
      const passFlags = [...(force ? ['--force'] : []), ...args.filter(a => a === '--blade' || a === '--plugin' || a === '--vendor' || a === '--js' || a === '--auth' || a === '--admin' || a === '--no-admin'), explicitDir];
      if (baasKey === 'laravel') await integ.initLaravel(passFlags);
      else if (baasKey === 'wordpress') integ.initWordPress(passFlags);
      else integ.initBaas(baasKey, passFlags);
      return;
    }
    if (targets.length >= 1 && targets.length <= 2 && String(targets[0]).toLowerCase() === 'extension' && !options.dryRun) {
      require('./extension.js').init(targets.length === 2 ? targets[1] : targetDir);
      return;
    }
    const normalizedDesktop = targets.map(t => (t === 'desktop' ? 'tauri' : t));
    const desktopRuntimes = ['tauri', 'electron'].filter(r => normalizedDesktop.includes(r));
    if (desktopRuntimes.length && !options.dryRun) {
      if (normalizedDesktop.some(t => t !== 'tauri' && t !== 'electron')) throw Error('Run desktop setup and registry package installation as separate commands');
      await require('./desktop/add.js').addRuntimes(desktopRuntimes, { dir: targetDir, force, install, confirm: promptConfirm });
      return;
    }
    if (!targets.length) throw Error('Supply at least one package; see kreft install --help');
    if (!install) throw Error('--no-install is for desktop scaffolding; use --check for package review');
    const report = await require('./security/install.js').install(targets, { ...options, confirm: options.yes ? undefined : report => require('./security/confirm.js').confirmPackage(report, { output: options.json ? process.stderr : process.stdout, verbose: options.verbose }),
      progress: options.verbose ? require('./security/progress.js').makeProgress({ verbose: true, plain: options.json, color: true }) : undefined, project: layout(targetDir).project });
    if (!report.allowed) process.exitCode = 1;
    return report;
  } catch (error) {
    console.error(require('./security/colors.js').colors(process.stderr).red(`Kreft package installation failed: ${error.message}`));
    process.exitCode = 1;
  }
};
