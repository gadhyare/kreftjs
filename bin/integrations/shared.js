// Shared filesystem helpers for KreftJS framework integrations (Laravel, WordPress, etc.)
'use strict';

const fs = require('fs');
const path = require('path');

const TEMPLATES_ROOT = path.join(__dirname, '..', '..', 'templates', 'integrations');
const RUNTIME_SOURCE = path.join(__dirname, '..', '..', 'kreftjs.js');

function readTemplate(...segments) {
  return fs.readFileSync(path.join(TEMPLATES_ROOT, ...segments), 'utf8');
}

function writeSafe(filePath, content, { force, created, skipped }, root) {
  const rel = path.relative(root, filePath).replace(/\\/g, '/');
  if (fs.existsSync(filePath) && !force) {
    skipped.push(rel);
    return false;
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
  created.push(rel);
  return true;
}

function copyTemplate(templateSegments, destPath, ctx, root) {
  return writeSafe(destPath, readTemplate(...templateSegments), ctx, root);
}

// Copies sourcePath to destPath byte for byte, unless destPath exists and force is not set.
function copyFileSafe(sourcePath, destPath, { force, created, skipped }, root) {
  const rel = path.relative(root, destPath).replace(/\\/g, '/');
  if (!fs.existsSync(sourcePath)) return false;
  if (fs.existsSync(destPath) && !force) {
    skipped.push(rel);
    return false;
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.copyFileSync(sourcePath, destPath);
  created.push(rel);
  return true;
}

function copyRuntime(destPath, ctx, root) {
  return copyFileSafe(RUNTIME_SOURCE, destPath, ctx, root);
}

function appendEnvExample(root, key, block) {
  const envPath = path.join(root, '.env.example');
  const existing = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
  if (new RegExp(`^${key}=`, 'm').test(existing)) return false;
  const sep = existing && !existing.endsWith('\n') ? '\n\n' : (existing ? '\n' : '');
  fs.writeFileSync(envPath, existing + sep + block + '\n', 'utf8');
  return true;
}

module.exports = {
  readTemplate,
  writeSafe,
  copyTemplate,
  copyFileSafe,
  copyRuntime,
  appendEnvExample,
};
