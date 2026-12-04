/*
 * Offline Expo auth scaffold for `kreft new <name> --expo --auth` (and `--mobile --expo --offline --auth`).
 *
 * Expo apps have no backend, so these are device-local accounts: salted + hashed passwords in
 * AsyncStorage, and a saved session. That is a starter for a single-user/offline app, not a server
 * account system; the file header in the generated `auth.js` says so.
 */
'use strict';

const fs = require('fs');
const path = require('path');

function sha256Source() {
  return `
// Pure-JS SHA-256: Hermes and Expo Go have no crypto.subtle, and this must run offline.
const K256 = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];
const rotr = (n, x) => (x >>> n) | (x << (32 - n));

function sha256(input) {
  const utf8 = encodeURIComponent(String(input)).replace(/%([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  const words = [];
  for (let i = 0; i < utf8.length; i++) words[i >> 2] |= utf8.charCodeAt(i) << (24 - (i % 4) * 8);
  const bitLen = utf8.length * 8;
  words[bitLen >> 5] |= 0x80 << (24 - (bitLen % 32));
  words[(((bitLen + 64) >> 9) << 4) + 15] = bitLen;
  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Array(64);
  for (let i = 0; i < words.length; i += 16) {
    for (let t = 0; t < 16; t++) w[t] = words[i + t] | 0;
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(7, w[t - 15]) ^ rotr(18, w[t - 15]) ^ (w[t - 15] >>> 3);
      const s1 = rotr(17, w[t - 2]) ^ rotr(19, w[t - 2]) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K256[t] + w[t]) | 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
}

function randomSalt() {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hashPassword(password, salt) {
  let digest = sha256(salt + ':' + String(password));
  for (let i = 0; i < 64; i++) digest = sha256(salt + ':' + digest + ':' + String(password));
  return digest;
}
`;
}

function authStoreSource(keyPrefix) {
  return `/*
 * Device-local accounts for this Expo app (created by kreft new --expo --auth).
 *
 * Passwords are salted and hashed before they are stored, but AsyncStorage is not encrypted.
 * This is an offline starter for a single-user app; for real accounts, call a backend instead.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

const USERS_KEY = ${JSON.stringify(keyPrefix + '.users')};
const SESSION_KEY = ${JSON.stringify(keyPrefix + '.session')};
${sha256Source()}
async function readUsers() {
  try {
    const raw = await AsyncStorage.getItem(USERS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch (_) {
    return [];
  }
}

async function writeUsers(users) {
  await AsyncStorage.setItem(USERS_KEY, JSON.stringify(users));
}

function publicUser(row) {
  return row ? { id: row.id, name: row.name, email: row.email } : null;
}

export async function currentUser() {
  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

export async function register(input = {}) {
  const name = String(input.name || '').trim();
  const email = String(input.email || '').trim().toLowerCase();
  const password = String(input.password || '');
  if (!name) return { ok: false, error: 'Enter your name.' };
  if (!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(email)) return { ok: false, error: 'Enter a valid email address.' };
  if (password.length < 8) return { ok: false, error: 'Use at least 8 characters for the password.' };

  const users = await readUsers();
  if (users.some((user) => user.email === email)) return { ok: false, error: 'That email already has an account.' };

  const salt = randomSalt();
  const user = { id: Date.now(), name, email, salt, hash: hashPassword(password, salt), created_at: new Date().toISOString() };
  users.push(user);
  await writeUsers(users);

  const session = publicUser(user);
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return { ok: true, user: session };
}

export async function login(email, password) {
  const clean = String(email || '').trim().toLowerCase();
  const users = await readUsers();
  const user = users.find((row) => row.email === clean);
  if (!user) return { ok: false, error: 'No account with that email.' };
  if (hashPassword(String(password || ''), user.salt) !== user.hash) return { ok: false, error: 'Wrong password.' };

  const session = publicUser(user);
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return { ok: true, user: session };
}

export async function logout() {
  try { await AsyncStorage.removeItem(SESSION_KEY); } catch (_) { /* already signed out */ }
}

export async function requireUser() {
  return currentUser();
}
`;
}

function loginPageSource() {
  return `use edge

import { login, currentUser } from '../../auth/auth.js'

state email = ''
state password = ''
state error = ''
state busy = false

on ready {
  edge.setup({ top: { show: false }, bottom: { show: false } })
  currentUser().then((user) => { if (user) $router.go('/') })
}

action submit() {
  if (busy) return
  busy = true
  error = ''
  login(email, password).then((result) => {
    busy = false
    if (!result.ok) { error = result.error; return }
    $router.go('/')
  })
}

<view>
  <div class="p-6 gap-4">
    <edge-card title="Welcome back" subtitle="Sign in to your offline account">
      <div class="gap-3">
        <edge-text-input k-model="email" placeholder="you@example.com" />
        <edge-text-input k-model="password" placeholder="Password" secureTextEntry={true} />
        <p k-if="error" class="text-sm text-red-600">{error}</p>
        <edge-button @click={submit} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</edge-button>
        <edge-button variant="outline" @click={() => $router.go('/register')}>Create an account</edge-button>
      </div>
    </edge-card>
  </div>
</view>
`;
}

function registerPageSource() {
  return `use edge

import { register, currentUser } from '../../auth/auth.js'

state name = ''
state email = ''
state password = ''
state confirmation = ''
state error = ''
state busy = false

on ready {
  edge.setup({ top: { show: false }, bottom: { show: false } })
  currentUser().then((user) => { if (user) $router.go('/') })
}

action submit() {
  if (busy) return
  if (password !== confirmation) { error = 'The two passwords do not match.'; return }
  busy = true
  error = ''
  register({ name: name, email: email, password: password }).then((result) => {
    busy = false
    if (!result.ok) { error = result.error; return }
    $router.go('/')
  })
}

<view>
  <div class="p-6 gap-4">
    <edge-card title="Create your account" subtitle="Saved on this device, no server needed">
      <div class="gap-3">
        <edge-text-input k-model="name" placeholder="Your name" />
        <edge-text-input k-model="email" placeholder="you@example.com" />
        <edge-text-input k-model="password" placeholder="Password (8+ characters)" secureTextEntry={true} />
        <edge-text-input k-model="confirmation" placeholder="Repeat password" secureTextEntry={true} />
        <p k-if="error" class="text-sm text-red-600">{error}</p>
        <edge-button @click={submit} disabled={busy}>{busy ? 'Creating…' : 'Create account'}</edge-button>
        <edge-button variant="outline" @click={() => $router.go('/login')}>I already have an account</edge-button>
      </div>
    </edge-card>
  </div>
</view>
`;
}

function authHomeSource(appName) {
  return `use edge

import { currentUser, logout } from '../auth/auth.js'

state account = null
state checking = true

on ready {
  edge.setup({
    top: {
      show: true,
      title: ${JSON.stringify(appName)},
      subtitle: 'Offline · On-device',
      border: false,
    },
    bottom: {
      show: true,
      floating: true,
      indicator: 'pill',
      items: [
        { label: 'Home', icon: 'home', to: '/' },
      ],
    },
  })
  currentUser().then((user) => {
    if (!user) { $router.go('/login'); return }
    account = user
    checking = false
  })
}

action signOut() {
  logout().then(() => { $router.go('/login') })
}

<view>
  <div class="p-4 gap-3">
    <p k-if="checking" class="text-sm">Checking your session…</p>
    <edge-card k-if="!checking && account" title={'Welcome, ' + account.name} subtitle={account.email}>
      <p>This account lives on this device only.</p>
      <edge-button variant="outline" @click={signOut}>Sign out</edge-button>
    </edge-card>
  </div>
</view>
`;
}

/**
 * Writes device-local auth into an Expo app: frontend/auth/auth.js, pages/auth/Login + Register,
 * routes, and (for --empty) a guarded Home. Returns the files it wrote.
 */
function installExpoAuth(dir, { appName = 'My App', slug = 'app', empty = false } = {}) {
  const front = path.join(dir, 'frontend');
  const files = [];

  const write = (rel, content) => {
    const full = path.join(front, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
    files.push(path.join('frontend', rel));
  };

  write(path.join('auth', 'auth.js'), authStoreSource('kreft.auth.' + slug));
  write(path.join('pages', 'auth', 'Login.kreft'), loginPageSource());
  write(path.join('pages', 'auth', 'Register.kreft'), registerPageSource());

  if (empty) write(path.join('pages', 'Home.kreft'), authHomeSource(appName));

  const routesPath = path.join(front, 'routes', 'web.kreft');
  let routes = fs.existsSync(routesPath) ? fs.readFileSync(routesPath, 'utf8') : '';
  const additions = [];
  if (!/Route\.view\(\s*['"]\/login['"]/.test(routes)) additions.push("Route.view('/login', 'pages/auth/Login.kreft').name('login')\n");
  if (!/Route\.view\(\s*['"]\/register['"]/.test(routes)) additions.push("Route.view('/register', 'pages/auth/Register.kreft').name('register')\n");
  if (additions.length) {
    if (routes && !routes.endsWith('\n')) routes += '\n';
    fs.writeFileSync(routesPath, routes + additions.join(''));
    files.push(path.join('frontend', 'routes', 'web.kreft'));
  }

  return files;
}

module.exports = { installExpoAuth };
