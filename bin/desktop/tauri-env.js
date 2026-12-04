// Tauri toolchain, platform prerequisite, argument parsing, and bundle-size helpers.
// Keeps bin/tauri.js focused on the init / dev / build / sync / release commands.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { start: spawn, runSync } = require('../win-spawn.js');

const BUNDLE_OS = {
  app: 'darwin', dmg: 'darwin',
  nsis: 'win32', msi: 'win32',
  deb: 'linux', rpm: 'linux', appimage: 'linux',
};
const OS_LABEL = { darwin: 'macOS', win32: 'Windows', linux: 'Linux' };
const OS_BUNDLES = { darwin: 'app, dmg', win32: 'nsis, msi', linux: 'deb, rpm, appimage' };

function resolveTauriBinary(root) {
  const local = path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'tauri.cmd' : 'tauri');
  return fs.existsSync(local) ? local : null;
}

// On Windows, running node_modules/.bin/tauri.cmd goes through cmd.exe, which breaks when both the binary path and an
// argument contain spaces. Running @tauri-apps/cli's JS entrypoint directly via Node avoids cmd.exe completely.
function resolveTauriRunner(root) {
  const pkgPath = path.join(root, 'node_modules', '@tauri-apps', 'cli', 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      const entry = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin && pkg.bin.tauri;
      if (entry) {
        const pkgDir = path.dirname(pkgPath);
        const script = path.resolve(pkgDir, entry);
        if (script.startsWith(pkgDir + path.sep) && fs.existsSync(script)) return { cmd: process.execPath, prefix: [script] };
      }
    } catch (_) { /* fall back to .bin shim */ }
  }
  const bin = resolveTauriBinary(root);
  return bin ? { cmd: bin, prefix: [] } : null;
}

const runTauriSync = (runner, args, opts) => runSync(runner.cmd, [...runner.prefix, ...args], opts);
const spawnTauri = (runner, args, opts) => spawn(runner.cmd, [...runner.prefix, ...args], opts);

function hasCargo() {
  const r = runSync('cargo', ['--version'], { stdio: 'ignore' });
  return !r.error && r.status === 0;
}

// Rust is often installed under ~/.cargo/bin or Homebrew's keg-only rustup folder without being on PATH yet.
function findRust() {
  if (hasCargo()) return true;
  const exe = process.platform === 'win32' ? 'cargo.exe' : 'cargo';
  const dirs = [
    process.env.CARGO_HOME ? path.join(process.env.CARGO_HOME, 'bin') : null,
    process.env.USERPROFILE ? path.join(process.env.USERPROFILE, '.cargo', 'bin') : null,
    path.join(os.homedir(), '.cargo', 'bin'),
    '/opt/homebrew/opt/rustup/bin',
    '/usr/local/opt/rustup/bin',
    '/opt/homebrew/bin',
    '/usr/local/bin',
  ].filter(Boolean);
  for (const d of [...new Set(dirs)]) {
    if (fs.existsSync(path.join(d, exe))) {
      process.env.PATH = d + path.delimiter + process.env.PATH;
      if (hasCargo()) { console.log(`  Using Rust from ${d} (it is not on this terminal's PATH).`); return true; }
    }
  }
  return false;
}

// Pre-flight checks for Linux and Windows native toolchains so missing libraries fail in seconds, not after minutes of Cargo.
function checkPlatformPrereqs(platform = process.platform, { bundling = true, runner = runSync } = {}) {
  if (platform === 'linux') {
    const pkg = runner('pkg-config', ['--exists', 'webkit2gtk-4.1', 'gtk+-3.0'], { stdio: 'ignore' });
    if (pkg.error || pkg.status !== 0) {
      const missingPkgConfig = Boolean(pkg.error && pkg.error.code === 'ENOENT');
      return `Linux build libraries for Tauri 2 are missing (${missingPkgConfig ? 'pkg-config not found' : 'webkit2gtk-4.1 / gtk+-3.0 not found'}).
    Ubuntu / Debian:  sudo apt-get update && sudo apt-get install -y libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev patchelf
    Fedora:           sudo dnf install -y webkit2gtk4.1-devel openssl-devel curl wget file libappindicator-gtk3-devel librsvg2-devel libxdo-devel patchelf
    Arch Linux:       sudo pacman -S --needed webkit2gtk-4.1 base-devel curl wget file openssl appmenu-gtk-module libappindicator-gtk3 librsvg xdotool patchelf`;
    }
    if (bundling) {
      const pe = runner('patchelf', ['--version'], { stdio: 'ignore' });
      if (pe.error || pe.status !== 0) {
        return `patchelf is not installed (Tauri needs it to bundle Linux AppImage/deb packages).
    Ubuntu / Debian:  sudo apt-get install -y patchelf
    Fedora:           sudo dnf install -y patchelf
    Arch Linux:       sudo pacman -S --needed patchelf`;
      }
    }
    return null;
  }
  if (platform === 'win32') {
    const hasLink = runner('where', ['link.exe'], { stdio: 'ignore' });
    if (!hasLink.error && hasLink.status === 0) return null;
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const vswhere = path.join(pf86, 'Microsoft Visual Studio', 'Installer', 'vswhere.exe');
    if (fs.existsSync(vswhere)) {
      const vs = runner(vswhere, ['-latest', '-products', '*', '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', 'installationPath'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      if (!vs.error && vs.status === 0 && String(vs.stdout || '').trim()) return null;
    }
    const hasGcc = runner('where', ['gcc.exe'], { stdio: 'ignore' });
    if (!hasGcc.error && hasGcc.status === 0) return null;
    return `Visual Studio C++ Build Tools (link.exe) were not found. Rust needs the MSVC linker to build Windows apps.
    Install:  https://visualstudio.microsoft.com/visual-cpp-build-tools/
              Select the "Desktop development with C++" workload, then open a new terminal.
    Or via winget:
              winget install Microsoft.VisualStudio.2022.BuildTools --override "--quiet --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"`;
  }
  return null;
}

// On Linux, modern distros ship .relr.dyn sections that crash linuxdeploy's bundled `strip`, and containers often lack libfuse2.
function tauriBuildEnv(baseEnv = process.env, platform = process.platform) {
  const env = { ...baseEnv };
  if (platform === 'linux') {
    if (env.NO_STRIP === undefined) env.NO_STRIP = 'true';
    if (env.APPIMAGE_EXTRACT_AND_RUN === undefined) env.APPIMAGE_EXTRACT_AND_RUN = '1';
  }
  return env;
}

function extractFlagValue(forTauri, names) {
  for (let i = 0; i < forTauri.length; i++) {
    const a = String(forTauri[i]);
    for (const name of names) {
      if (a === name && forTauri[i + 1] !== undefined) return String(forTauri[i + 1]);
      if (a.startsWith(name + '=')) return a.slice(name.length + 1);
    }
  }
  return null;
}

function parseBuildArgs(args = []) {
  const tauriFlags = /^(--debug|--ci|--verbose|--no-bundle|--no-sign|-d|-v)$/;
  const withValue = /^(--bundles|--target|--features|--config|--runner|-b|-t|-f|-c)$/;
  const withEquals = /^(--bundles|--target|--features|--config|--runner)=/;
  const forTauri = [];
  const forBuild = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (tauriFlags.test(a) || withEquals.test(a)) forTauri.push(a);
    else if (withValue.test(a)) { forTauri.push(a); if (args[i + 1] !== undefined) forTauri.push(args[++i]); }
    else forBuild.push(a);
  }
  return { forTauri, forBuild };
}

function checkTargetSupport(forTauri, c, platform = process.platform) {
  const bundling = !forTauri.includes('--no-bundle');
  const triple = extractFlagValue(forTauri, ['--target', '-t']);
  if (triple && bundling) {
    const targetOs = /apple|darwin/i.test(triple) ? 'darwin' : /windows/i.test(triple) ? 'win32' : /linux/i.test(triple) ? 'linux' : null;
    if (targetOs && targetOs !== platform) {
      return `Cannot bundle a ${OS_LABEL[targetOs]} installer (--target ${triple}) on ${OS_LABEL[platform] || platform}.
    Tauri builds each system's installers on that system (Windows on Windows, Linux on Linux, macOS on macOS).
    To build installers for macOS, Windows and Linux automatically:
      kreft tauri:ci   (creates .github/workflows/tauri-release.yml for GitHub Actions)`;
    }
  }
  if (!bundling) return null;
  const rawBundles = extractFlagValue(forTauri, ['--bundles', '-b']);
  const requested = rawBundles
    ? rawBundles.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
    : (Array.isArray(c && c.packaging && c.packaging.tauri && c.packaging.tauri.targets)
      ? c.packaging.tauri.targets.map((s) => String(s).toLowerCase())
      : []);
  const wrong = requested.filter((b) => BUNDLE_OS[b] && BUNDLE_OS[b] !== platform);
  if (wrong.length) {
    const needs = [...new Set(wrong.map((b) => OS_LABEL[BUNDLE_OS[b]]))].join(' / ');
    return `Bundle target "${wrong.join(', ')}" requires ${needs}, but this machine is ${OS_LABEL[platform] || platform}.
    Supported --bundles on ${OS_LABEL[platform] || platform}: ${OS_BUNDLES[platform] || 'all'}
    To build installers for macOS, Windows and Linux automatically:
      kreft tauri:ci   (creates .github/workflows/tauri-release.yml for GitHub Actions)`;
  }
  return null;
}

function targetDir(root, forTauri) {
  const triple = extractFlagValue(forTauri, ['--target', '-t']);
  const target = process.env.CARGO_TARGET_DIR ? path.resolve(root, 'src-tauri', process.env.CARGO_TARGET_DIR) : path.join(root, 'src-tauri', 'target');
  return path.join(target, ...(triple ? [triple] : []), forTauri.includes('--debug') || forTauri.includes('-d') ? 'debug' : 'release');
}

const formatSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
function sizeOf(p) {
  const st = fs.statSync(p);
  if (!st.isDirectory()) return st.size;
  return fs.readdirSync(p).reduce((sum, n) => { try { return sum + sizeOf(path.join(p, n)); } catch (_) { return sum; } }, 0);
}

function crateBinary(root, dir) {
  try {
    const name = (/^name\s*=\s*"([^"]+)"/m.exec(fs.readFileSync(path.join(root, 'src-tauri', 'Cargo.toml'), 'utf8')) || [])[1];
    const f = name && path.join(dir, name + (process.platform === 'win32' ? '.exe' : ''));
    return f && fs.existsSync(f) ? f : null;
  } catch (_) { return null; }
}

function sizeReport(root, forTauri, c) {
  const dir = targetDir(root, forTauri);
  const rows = [];
  const bundle = path.join(dir, 'bundle');
  if (fs.existsSync(bundle)) {
    for (const kind of fs.readdirSync(bundle)) {
      const k = path.join(bundle, kind);
      if (!fs.statSync(k).isDirectory()) continue;
      for (const n of fs.readdirSync(k)) if (!n.endsWith('.sig') && !n.startsWith('.')) rows.push([path.relative(root, path.join(k, n)), sizeOf(path.join(k, n))]);
    }
  }
  const exe = crateBinary(root, dir);
  if (exe) rows.unshift([path.relative(root, exe) + '  (the program)', sizeOf(exe)]);
  if (!rows.length) return;
  console.log('\n  Sizes' + (c.packaging.tauri.optimize === 'none' ? '  (packaging.tauri.optimize is "none": "size" makes the program smaller)' : ''));
  for (const [f, n] of rows) console.log(`    ${formatSize(n).padStart(9)}  ${f.split(path.sep).join('/')}`);
}

function updatePlatform(forTauri) {
  const triple = extractFlagValue(forTauri, ['--target', '-t']) || '';
  const osName = /apple|darwin/.test(triple) ? 'darwin' : /windows/.test(triple) ? 'windows' : /linux/.test(triple) ? 'linux' : { darwin: 'darwin', win32: 'windows' }[process.platform] || 'linux';
  const arch = triple ? (/^aarch64|^arm64/.test(triple) ? 'aarch64' : /^i686/.test(triple) ? 'i686' : /^armv7/.test(triple) ? 'armv7' : 'x86_64')
    : { arm64: 'aarch64', ia32: 'i686', arm: 'armv7' }[process.arch] || 'x86_64';
  return { os: osName, arch };
}

module.exports = {
  resolveTauriBinary,
  resolveTauriRunner,
  runTauriSync,
  spawnTauri,
  hasCargo,
  findRust,
  checkPlatformPrereqs,
  tauriBuildEnv,
  extractFlagValue,
  parseBuildArgs,
  checkTargetSupport,
  targetDir,
  sizeReport,
  crateBinary,
  updatePlatform,
};
