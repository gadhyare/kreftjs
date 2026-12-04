'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const terminal = require('../bin/terminal.js');

test('terminal.link emits OSC 8 clickable hyperlink and stripAnsi preserves exact visible width', () => {
  const url = 'http://localhost:8000/';
  const osc = terminal.link(url, url, { force: true });
  assert.equal(osc, `\x1b]8;;${url}\x07${url}\x1b]8;;\x07`);
  assert.equal(terminal.stripAnsi(osc), url);
  assert.equal(terminal.stringWidth(osc), url.length);
});

test('renderBox keeps border alignment with OSC 8 links and auto-expands for long URLs', () => {
  const longUrl = 'http://localhost:8000/very/long/subpath/that/exceeds/default/box/width/index.html';
  const linked = terminal.link(longUrl, longUrl, { force: true });
  const box = terminal.renderBox([`  Local: ${linked}`], { width: 40 });
  const lines = box.split('\n').map((l) => terminal.stringWidth(l));
  // Every line in the box (top border, content, bottom border) must have identical visible width
  assert.equal(new Set(lines).size, 1);
  assert.ok(lines[0] >= longUrl.length + 12);
});

test('renderDevBanner includes Local and Admin URLs cleanly', () => {
  const out = terminal.renderDevBanner({ port: 8000, adminPath: '/admin/' });
  assert.match(terminal.stripAnsi(out), /http:\/\/localhost:8000\//);
  assert.match(terminal.stripAnsi(out), /http:\/\/localhost:8000\/admin\//);
});
