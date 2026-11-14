'use strict';
/*
 * Code scan: the files of every NEW package are read in the staging folder, after npm downloaded and verified them (with
 * scripts disabled) and before they reach your node_modules. It looks for what malicious packages actually do:
 *
 *   BLOCK  an install script that downloads or runs remote code (curl, wget, Invoke-WebRequest, node -e with a URL…)
 *   BLOCK  known exfiltration endpoints and worm markers (webhook.site, pipedream, interactsh, Discord/Telegram bot APIs…)
 *   BLOCK  code that reads credential files (.npmrc, ~/.ssh, ~/.aws, wallet files) or dumps process.env, in a file that
 *          also talks to the network; eval/new Function on decoded data in a file with network or command access
 *   WARN   tokens read from the environment with network access, child processes with network access, long encoded
 *          blobs, native executables, install scripts
 *
 * A scan is a heuristic, not proof: a clean scan does not prove a package is safe, and a finding can be a false alarm. A
 * false alarm for an exact version you reviewed is accepted with security.trustedCodeFindings: ["name@1.2.3"].
 */
const fs = require('fs');
const path = require('path');

const TEXT = /\.(?:c?js|mjs|ts|cts|mts|jsx|tsx|sh|bash|ps1|bat|cmd|py|json)$/i;
const SKIP = /\.d\.[cm]?ts$|\.(?:map|md|markdown|txt|LICENSE)$/i; // types, maps and docs: no code runs from them
const MAX_FILES = 4000, MAX_TEXT = 3 * 1024 * 1024, MAX_TOTAL = 60 * 1024 * 1024;
const LIFECYCLE = ['preinstall', 'install', 'postinstall']; // prepare never runs for a registry package

const RE = {
  download: /\b(?:curl|wget|Invoke-WebRequest|iwr|Invoke-RestMethod|irm|certutil|bitsadmin|Start-BitsTransfer)\b|\bnode\s+-e\b[^\n]*https?:|\|\s*(?:sh|bash|zsh|powershell|pwsh|iex)\b|https?:\/\/\S+\.(?:sh|ps1|exe|bin)\b/i,
  ioc: /webhook\.site|pipedream\.net|\.interact\.sh|\boast\.(?:fun|me|pro|site|live|online)\b|burpcollaborator|canarytokens|requestbin|ngrok(?:-free)?\.(?:io|app)|discord(?:app)?\.com\/api\/webhooks|api\.telegram\.org\/bot|pastebin\.com\/raw|shai[-_ ]?hulud|trufflehog/i,
  // credential FILES: reading these and talking to the network is what stealers do
  credential: /['"`][^'"`\n]*(?:\.npmrc|[\\/]\.ssh[\\/]|\bid_(?:rsa|ed25519)\b|[\\/]\.aws[\\/]credentials|\.git-credentials|[\\/]\.netrc|[\\/]\.kube[\\/]config|[\\/]gcloud[\\/]|wallet\.dat|Local Storage[\\/]leveldb|Login Data)[^'"`\n]*['"`]/i,
  // tokens in the environment: publishing tools read them too, so alone they only warn
  token: /process\.env(?:\.|\[\s*['"])(?:NPM_TOKEN|NODE_AUTH_TOKEN|GITHUB_TOKEN|GH_TOKEN|AWS_SECRET_ACCESS_KEY|AWS_SESSION_TOKEN)\b/,
  envDump: /JSON\.stringify\(\s*process\.env\s*\)|Object\.(?:keys|entries|values)\(\s*process\.env\s*\)|\{\s*\.\.\.process\.env\s*\}\s*\)\s*\)/,
  network: /require\(\s*['"](?:node:)?(?:https?|http2|net|tls|dgram|dns)['"]\s*\)|from\s+['"](?:node:)?(?:https?|http2|net|tls|dgram|dns)['"]|\bfetch\s*\(|XMLHttpRequest|new\s+WebSocket\s*\(/,
  exec: /require\(\s*['"](?:node:)?child_process['"]\s*\)|from\s+['"](?:node:)?child_process['"]|\b(?:execSync|spawnSync|execFileSync)\s*\(/,
  dynamic: /\b(?:eval|Function)\s*\(\s*(?:atob|Buffer\.from|decodeURIComponent|unescape|String\.fromCharCode)\b|new\s+Function\s*\([^)]*(?:atob|Buffer\.from|fromCharCode)/,
  blob: /['"`][A-Za-z0-9+/=]{3000,}['"`]|(?:\\x[0-9a-fA-F]{2}){400,}/,
};

function magic(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const b = Buffer.alloc(4);
    const n = fs.readSync(fd, b, 0, 4, 0);
    if (n < 2) return null;
    const hex = b.toString('hex', 0, n);
    if (hex.startsWith('7f454c46')) return 'ELF';
    if (/^(?:feedface|feedfacf|cefaedfe|cffaedfe|cafebabe)/.test(hex)) return 'Mach-O';
    if (hex.startsWith('4d5a')) return 'PE';
    return null;
  } catch (_) { return null; } finally { if (fd !== undefined) fs.closeSync(fd); }
}

// findings for one installed package folder: [{ level: 'block'|'warn', rule, file, detail }]
function scanPackage(dir) {
  const findings = [];
  const add = (level, rule, file, detail) => { if (!findings.some((f) => f.rule === rule && f.file === file)) findings.push({ level, rule, file, detail }); };
  let manifest = {};
  try { manifest = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')); } catch (_) { /* no manifest: nothing to read */ }
  const scripts = manifest.scripts && typeof manifest.scripts === 'object' ? manifest.scripts : {};
  const hookFiles = new Set();
  for (const hook of LIFECYCLE) {
    const s = scripts[hook];
    if (typeof s !== 'string') continue;
    add('warn', 'install-script', 'package.json', `${hook}: ${s.slice(0, 120)}`);
    if (RE.download.test(s)) add('block', 'install-script-download', 'package.json', `${hook} downloads or pipes remote code: ${s.slice(0, 160)}`);
    if (RE.ioc.test(s)) add('block', 'exfiltration-endpoint', 'package.json', `${hook}: ${s.slice(0, 160)}`);
    for (const m of s.matchAll(/(?:^|\s)(?:node|sh|bash)\s+([^\s;&|]+)/g)) hookFiles.add(path.normalize(m[1]));
  }
  let count = 0, total = 0, truncated = false;
  const walk = (d, rel) => {
    let entries;
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    for (const e of entries) {
      if (count >= MAX_FILES || total >= MAX_TOTAL) { truncated = true; return; }
      if (e.isSymbolicLink()) continue;
      const full = path.join(d, e.name), r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) { if (e.name !== 'node_modules') walk(full, r); continue; }
      if (!e.isFile()) continue;
      count++;
      let size = 0; try { size = fs.statSync(full).size; } catch (_) { continue; }
      if (!TEXT.test(e.name)) {
        const kind = /\.node$/i.test(e.name) ? null : magic(full);
        if (kind) add('warn', 'native-executable', r, `${kind} executable`);
        continue;
      }
      if (size > MAX_TEXT || e.name === 'package.json' || SKIP.test(e.name)) continue;
      total += size;
      let text; try { text = fs.readFileSync(full, 'utf8'); } catch (_) { continue; }
      const net = RE.network.test(text), exec = RE.exec.test(text), cred = RE.credential.test(text), env = RE.envDump.test(text), token = RE.token.test(text);
      const inHook = hookFiles.has(path.normalize(r));
      if (RE.ioc.test(text)) add('block', 'exfiltration-endpoint', r, (text.match(RE.ioc) || [''])[0]);
      if ((cred || env) && net) add('block', 'credential-exfiltration', r, `${cred ? 'reads credential files' : 'dumps process.env'} and uses the network`);
      else if (cred) add('warn', 'credential-access', r, 'reads credential files');
      if (token && net) add('warn', 'token-and-network', r, 'reads an npm/GitHub/AWS token from the environment and uses the network');
      if (exec && net) add('warn', 'exec-and-network', r, inHook ? 'install script runs commands and uses the network' : 'runs commands and uses the network');
      if (RE.dynamic.test(text)) add(net || exec ? 'block' : 'warn', 'dynamic-code', r, `eval/new Function on decoded data${net || exec ? ', with network or command access' : ''}`);
      if (RE.blob.test(text)) add('warn', 'encoded-blob', r, 'long encoded string (possible hidden payload)');
    }
  };
  walk(dir, '');
  if (truncated) add('warn', 'scan-truncated', '', `only the first ${count} files were scanned`);
  return findings;
}

module.exports = { scanPackage, RE };
