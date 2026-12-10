/*
 * kreftjs-native.js: native features for Kreft apps, and the `edge` store that styles the top bar and bottom bar.
 *
 *   Kreftjs.native.device.info()           Kreftjs.native.file.pick()            Kreftjs.native.dialog.confirm('Sure?')
 *   Kreftjs.native.haptics.impact()        Kreftjs.native.system.share({...})    Kreftjs.native.safeArea()
 *   Kreftjs.native.position.get()          Kreftjs.native.on('resume', fn)       Kreftjs.native.asset('img/a.png')
 *
 * It runs inside the Capacitor phone app (iOS / Android), inside Electron, and in a plain browser. In the phone app it uses the
 * native plugins (@capacitor/device, haptics, filesystem …); anywhere else it falls back to what the browser has, so you can build
 * the whole app in the browser first. Every call returns a Promise (except where noted) and never throws for "not supported":
 * it resolves with a sensible default instead.
 */
(function (global) {
  'use strict';
  const K = global.Kreftjs;
  if (!K) {
    // kreftjs.js did not start: it is missing, loaded after this file, or the browser is too old to read it. Say so on the screen
    // instead of leaving a blank white page.
    if (global.console) console.warn('kreftjs-native.js: kreftjs.js did not start (load it first; or this browser is too old to read it).');
    const show = () => {
      const box = document.createElement('div');
      box.setAttribute('role', 'alert');
      box.textContent = 'This app could not start. If your phone is old, update "Android System WebView" and Chrome in the Play Store, then open the app again.';
      box.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:2147483000;padding:14px 16px;border-radius:12px;background:#111;color:#fff;font:15px/1.4 system-ui,sans-serif';
      document.body.appendChild(box);
    };
    if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
    return;
  }

  /* ------------------------------------------------------------ platform and plugins */
  const cap = () => global.Capacitor || null;
  const platform = () => {
    const c = cap();
    if (c && c.isNativePlatform && c.isNativePlatform()) return c.getPlatform();
    if (global.__TAURI__ || global.__TAURI_INTERNALS__) return 'tauri'; // first: a Tauri window has kreftDesktop too
    if (global.kreftDesktop || global.__KREFT_ELECTRON__) return 'electron';
    return 'web';
  };
  const isNative = () => { const p = platform(); return p === 'android' || p === 'ios'; };
  // call a Capacitor plugin method: Kreftjs.native.plugin('Device', 'getInfo'); null when there is no such plugin (browser, or not installed)
  function call(name, method, opts) {
    const c = cap();
    if (!c || !isNative()) return Promise.resolve(null);
    try {
      if (c.isPluginAvailable && !c.isPluginAvailable(name)) return Promise.resolve(null);
      if (c.nativePromise) return c.nativePromise(name, method, opts || {});
      const p = c.Plugins && c.Plugins[name];
      return p && p[method] ? Promise.resolve(p[method](opts || {})) : Promise.resolve(null);
    } catch (_) { return Promise.resolve(null); }
  }
  function listen(name, event, fn) { // returns a function that stops listening
    const c = cap();
    if (!c || !isNative() || !c.addListener) return () => {};
    let handle = null, stopped = false;
    try {
      Promise.resolve(c.addListener(name, event, fn)).then((h) => { if (stopped && h && h.remove) h.remove(); else handle = h; }).catch(() => {});
    } catch (_) { return () => {}; }
    return () => { stopped = true; if (handle && handle.remove) handle.remove(); };
  }
  const ok = (v) => Promise.resolve(v);
  function withTimeout(promise, ms) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Native call timed out')), ms);
      Promise.resolve(promise).then(
        (v) => { clearTimeout(timer); resolve(v); },
        (e) => { clearTimeout(timer); reject(e); }
      );
    });
  }

  /* ------------------------------------------------------------ device */
  const device = {
    async info() {
      const native = await call('Device', 'getInfo');
      const screen = { width: global.screen ? global.screen.width : 0, height: global.screen ? global.screen.height : 0, pixelRatio: global.devicePixelRatio || 1 };
      if (native) return { ...native, platform: platform(), screen };
      const ua = (global.navigator && navigator.userAgent) || '';
      const os = /Android/i.test(ua) ? 'android' : /iPhone|iPad|iPod/i.test(ua) ? 'ios' : /Mac/i.test(ua) ? 'mac' : /Windows/i.test(ua) ? 'windows' : /Linux/i.test(ua) ? 'linux' : 'unknown';
      return { platform: platform(), operatingSystem: os, osVersion: '', model: platform() === 'electron' ? 'desktop' : 'browser', manufacturer: '', isVirtual: false, webViewVersion: '', screen };
    },
    async id() { const r = await call('Device', 'getId'); return r ? r.identifier : ''; },
    async battery() {
      const r = await call('Device', 'getBatteryInfo');
      if (r) return r;
      if (global.navigator && navigator.getBattery) { try { const b = await navigator.getBattery(); return { batteryLevel: b.level, isCharging: b.charging }; } catch (_) { /* no access */ } }
      return { batteryLevel: null, isCharging: null };
    },
    async language() { const r = await call('Device', 'getLanguageCode'); return r ? r.value : ((global.navigator && navigator.language) || 'en'); },
  };

  /* ------------------------------------------------------------ haptics */
  const STYLE = { light: 'LIGHT', medium: 'MEDIUM', heavy: 'HEAVY' };
  const NOTE = { success: 'SUCCESS', warning: 'WARNING', error: 'ERROR' };
  const buzz = (ms) => { try { if (global.navigator && navigator.vibrate) navigator.vibrate(ms); } catch (_) { /* not allowed */ } return ok(); };
  const haptics = {
    impact(style = 'medium') { return isNative() ? call('Haptics', 'impact', { style: STYLE[style] || 'MEDIUM' }) : buzz(style === 'heavy' ? 30 : style === 'light' ? 8 : 15); },
    notification(type = 'success') { return isNative() ? call('Haptics', 'notification', { type: NOTE[type] || 'SUCCESS' }) : buzz(type === 'error' ? [20, 40, 20] : 20); },
    selection() { return isNative() ? call('Haptics', 'selectionChanged') : buzz(5); },
    vibrate(ms = 200) { return isNative() ? call('Haptics', 'vibrate', { duration: ms }) : buzz(ms); },
  };

  /* ------------------------------------------------------------ files */
  const FS = 'kreft-fs:';
  const lsGet = (k) => { try { return localStorage.getItem(FS + k); } catch (_) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(FS + k, v); return true; } catch (_) { return false; } };
  const file = {
    // let the person choose files: pick({ accept: 'image/*', multiple: true }) → File[]
    pick(opts = {}) {
      return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        if (opts.accept && opts.accept !== '*/*') input.accept = opts.accept;
        else input.accept = '*/*';
        input.multiple = Boolean(opts.multiple);
        if (opts.capture) input.setAttribute('capture', opts.capture); // 'environment' = rear camera
        input.className = 'edge-hidden-input';
        let settled = false;
        const finish = (files) => { if (settled) return; settled = true; input.remove(); resolve(files); };
        input.addEventListener('change', () => finish(Array.from(input.files || [])));
        input.addEventListener('cancel', () => finish([]));
        document.body.appendChild(input);
        input.click();
      });
    },
    // browse any file type (PDF, docs, audio, video, zip, images, …) and get name, size, type, ext, plus readers
    async browse(opts = {}) {
      const files = await file.pick({ accept: opts.accept || '*/*', multiple: Boolean(opts.multiple), capture: opts.capture });
      return files.map((f) => {
        const name = f.name || 'file';
        const dot = name.lastIndexOf('.');
        return {
          name,
          size: f.size || 0,
          type: f.type || 'application/octet-stream',
          ext: dot > 0 ? name.slice(dot + 1).toLowerCase() : '',
          lastModified: f.lastModified || 0,
          file: f,
          readText: () => file.readText(f),
          readDataUrl: () => file.readDataUrl(f),
        };
      });
    },
    readText(f) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsText(f); }); },
    readDataUrl(f) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(f); }); },
    // keep a file in the app's own storage (Documents folder on the phone; the browser's localStorage elsewhere, small files only)
    async write(path, data, opts = {}) {
      const native = isNative() && await call('Filesystem', 'writeFile', { path, data: String(data), directory: opts.directory || 'DOCUMENTS', encoding: opts.base64 ? undefined : 'utf8', recursive: true });
      if (native) return { uri: native.uri || path };
      return { uri: path, saved: lsSet(path, String(data)) };
    },
    async read(path, opts = {}) {
      const native = isNative() && await call('Filesystem', 'readFile', { path, directory: opts.directory || 'DOCUMENTS', encoding: opts.base64 ? undefined : 'utf8' });
      if (native) return native.data;
      return lsGet(path);
    },
    async remove(path, opts = {}) {
      if (isNative()) await call('Filesystem', 'deleteFile', { path, directory: opts.directory || 'DOCUMENTS' });
      else { try { localStorage.removeItem(FS + path); } catch (_) { /* nothing to remove */ } }
    },
    async list(path = '', opts = {}) {
      const native = isNative() && await call('Filesystem', 'readdir', { path, directory: opts.directory || 'DOCUMENTS' });
      if (native) return (native.files || []).map((f) => (typeof f === 'string' ? f : f.name));
      try { return Object.keys(localStorage).filter((k) => k.startsWith(FS + path)).map((k) => k.slice(FS.length)); } catch (_) { return []; }
    },
    // hand a generated file to the person: a download in the browser, the Documents folder + share sheet on the phone
    async save(name, data, mime = 'text/plain') {
      if (isNative()) {
        const w = await file.write(name, data);
        await system.share({ title: name, url: w.uri });
        return w;
      }
      const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name; a.className = 'edge-hidden-input';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return { uri: name };
    },
  };

  /* ------------------------------------------------------------ system */
  // converts #rgb / #rrggbb / rgb(r, g, b) / rgba(r, g, b, a) to #rrggbb, or null
  function toHexColor(c) {
    const s = String(c || '').trim();
    const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
    if (hex) return '#' + (hex[1].length === 3 ? hex[1].replace(/./g, (x) => x + x) : hex[1]).toLowerCase();
    const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/i.exec(s);
    if (rgb && (rgb[4] === undefined || parseFloat(rgb[4]) > 0)) {
      return '#' + [rgb[1], rgb[2], rgb[3]].map((n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0')).join('');
    }
    return null;
  }
  // true for a dark colour, false for a light one, null when unknown
  function isDarkColor(c) {
    const h = toHexColor(c);
    if (!h) return null;
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    return (0.299 * r + 0.587 * g + 0.114 * b) < 140;
  }

  const system = {
    platform, isNative,
    isDesktop: () => platform() === 'electron' || platform() === 'tauri',
    isWeb: () => platform() === 'web',
    async openUrl(url) {
      if (!/^(https?:|mailto:|tel:|sms:)/i.test(String(url))) return false; // never javascript: or file:
      const r = isNative() ? await call('Browser', 'open', { url }) : null;
      if (r === null) global.open(url, '_blank', 'noopener,noreferrer');
      return true;
    },
    async canShare() {
      if (isNative()) { const r = await call('Share', 'canShare'); return r ? Boolean(r.value) : true; }
      return Boolean(global.navigator && navigator.share);
    },
    async share(opts = {}) {
      const payload = { title: opts.title, text: opts.text, url: opts.url, dialogTitle: opts.dialogTitle || opts.title };
      if (Array.isArray(opts.files) && opts.files.length) payload.files = opts.files;
      const native = await call('Share', 'share', payload);
      if (native) return true;
      if (global.navigator && navigator.share) {
        try {
          const webPayload = { title: opts.title, text: opts.text, url: opts.url };
          if (Array.isArray(opts.files) && opts.files.length && navigator.canShare && navigator.canShare({ files: opts.files })) webPayload.files = opts.files;
          await navigator.share(webPayload);
          return true;
        } catch (_) { return false; }
      }
      return system.copy([opts.title, opts.text, opts.url].filter(Boolean).join(' '));
    },
    async copy(text) {
      const native = await call('Clipboard', 'write', { string: String(text) });
      if (native !== null) return true;
      try { await navigator.clipboard.writeText(String(text)); return true; } catch (_) { return false; }
    },
    async paste() {
      const native = await call('Clipboard', 'read');
      if (native) return native.value || '';
      try { return await navigator.clipboard.readText(); } catch (_) { return ''; }
    },
    async network() {
      const native = await call('Network', 'getStatus');
      if (native) return native;
      const c = global.navigator && (navigator.connection || {});
      return { connected: global.navigator ? navigator.onLine !== false : true, connectionType: c.effectiveType || 'unknown' };
    },
    async app() {
      const native = await call('App', 'getInfo');
      return native || { name: document.title || '', id: '', build: '', version: '' };
    },
    exit() { return call('App', 'exitApp'); },
    keyboard: {
      show() { return call('Keyboard', 'show'); },
      hide() { return call('Keyboard', 'hide'); },
    },
    // statusBar.set({ color: '#111', style: 'light' | 'dark', overlay: false }): on the phone the real status bar, in a browser the address bar colour
    // statusBar({ color: '#111827', style: 'auto' }): 'auto' picks light icons on a dark colour and dark icons on a light one
    async statusBar(o = {}) {
      const hex = o.color ? (toHexColor(o.color) || o.color) : '';
      if (o.style === 'auto') { const dark = isDarkColor(hex); o = { ...o, color: hex, style: dark === null ? undefined : (dark ? 'light' : 'dark') }; }
      else if (hex) o = { ...o, color: hex };
      if (isNative()) {
        if (global.KreftBars && global.KreftBars.setBars && o.color && /^#/.test(o.color)) {
          try { global.KreftBars.setBars(o.color, o.style === 'light'); } catch (_) {}
        }
        if (o.color && /^#/.test(o.color)) await call('StatusBar', 'setBackgroundColor', { color: o.color });
        if (o.style) await call('StatusBar', 'setStyle', { style: o.style === 'light' ? 'DARK' : 'LIGHT' }); // plugin names the style by the text colour it expects under
        if (o.overlay != null) await call('StatusBar', 'setOverlaysWebView', { overlay: Boolean(o.overlay) });
      } else if (o.color) {
        let m = document.querySelector('meta[name="theme-color"]');
        if (!m) { m = document.createElement('meta'); m.name = 'theme-color'; document.head.appendChild(m); }
        m.content = o.color;
      }
    },
    hideSplash() { return call('SplashScreen', 'hide', { fadeOutDuration: 200 }); },
    dir() {
      const a = document.documentElement && document.documentElement.getAttribute && document.documentElement.getAttribute('dir');
      if (a === 'rtl' || a === 'ltr') return a;
      try { return getComputedStyle(document.documentElement).direction === 'rtl' ? 'rtl' : 'ltr'; } catch (_) { return 'ltr'; }
    },
    isRtl() { return system.dir() === 'rtl'; },
    setDir(mode) {
      let d = String(mode || 'auto').toLowerCase();
      if (d === 'auto') {
        try { localStorage.removeItem('kreft-dir'); } catch (_) {}
        d = detectDir();
      } else {
        d = d === 'rtl' ? 'rtl' : 'ltr';
        try { localStorage.setItem('kreft-dir', d); } catch (_) {}
      }
      applyDir(d);
      emit('dirchange', d);
      return d;
    },
  };
  const RTL_LOCALES = /^(ar|he|iw|fa|ur|dv|ps|sd|ug|yi|ku|ckb|syr)(-|$)/i;
  function detectDir() {
    const lang = (document.documentElement && document.documentElement.getAttribute && document.documentElement.getAttribute('lang')) || (global.navigator && (navigator.language || (navigator.languages && navigator.languages[0]))) || '';
    return RTL_LOCALES.test(String(lang)) ? 'rtl' : 'ltr';
  }
  function applyDir(d) {
    if (document.documentElement) {
      if (document.documentElement.setAttribute) document.documentElement.setAttribute('dir', d);
      if (document.documentElement.classList && document.documentElement.classList.toggle) {
        document.documentElement.classList.toggle('rtl', d === 'rtl');
        document.documentElement.classList.toggle('ltr', d === 'ltr');
      }
    }
    if (document.body && document.body.setAttribute) document.body.setAttribute('dir', d);
  }
  function initDir() {
    let d = '';
    try {
      const saved = localStorage.getItem('kreft-dir');
      if (saved === 'rtl' || saved === 'ltr') d = saved;
    } catch (_) {}
    if (!d) {
      const attr = document.documentElement && document.documentElement.getAttribute && document.documentElement.getAttribute('dir');
      d = (attr === 'rtl' || attr === 'ltr') ? attr : detectDir();
    }
    applyDir(d);
    return d;
  }

  /* ------------------------------------------------------------ positioning (GPS) */
  const position = {
    async get(opts = {}) {
      const native = await call('Geolocation', 'getCurrentPosition', { enableHighAccuracy: opts.accurate !== false });
      if (native) return native;
      if (!global.navigator || !navigator.geolocation) return null;
      return new Promise((resolve) => navigator.geolocation.getCurrentPosition(
        (p) => resolve({ timestamp: p.timestamp, coords: { latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy, altitude: p.coords.altitude, speed: p.coords.speed, heading: p.coords.heading } }),
        () => resolve(null), { enableHighAccuracy: opts.accurate !== false, timeout: opts.timeout || 15000 }));
    },
    // watch(fn) calls fn(position) on every move and returns a function that stops it
    watch(fn, opts = {}) {
      if (isNative()) {
        let id = null, stopped = false;
        call('Geolocation', 'watchPosition', { enableHighAccuracy: opts.accurate !== false }).then((r) => { id = r; if (stopped) call('Geolocation', 'clearWatch', { id }); });
        const off = listen('Geolocation', 'watchPosition', fn);
        return () => { stopped = true; off(); if (id) call('Geolocation', 'clearWatch', { id }); };
      }
      if (!global.navigator || !navigator.geolocation) return () => {};
      const id = navigator.geolocation.watchPosition((p) => fn({ timestamp: p.timestamp, coords: { latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy } }), () => {}, { enableHighAccuracy: opts.accurate !== false });
      return () => navigator.geolocation.clearWatch(id);
    },
  };

  /* ------------------------------------------------------------ camera */
  const camera = {
    async takePhoto(opts = {}) {
      const allowed = await permissions.ensure('camera', 'Camera permission is required to take photos.');
      if (!allowed) return null;
      const native = await call('Camera', 'getPhoto', {
        quality: opts.quality || 85,
        allowEditing: Boolean(opts.allowEditing),
        resultType: 'dataUrl',
        source: 'CAMERA',
      });
      if (native && native.dataUrl) return { dataUrl: native.dataUrl, format: native.format || 'jpeg' };
      const picked = await file.pick({ accept: 'image/*', capture: opts.front ? 'user' : 'environment' });
      if (!picked.length) return null;
      const f = picked[0];
      return { dataUrl: await file.readDataUrl(f), format: (f.type || 'image/jpeg').split('/')[1] || 'jpeg', name: f.name, size: f.size, file: f };
    },
    async pickPhoto(opts = {}) {
      const native = await call('Camera', 'getPhoto', {
        quality: opts.quality || 85,
        allowEditing: Boolean(opts.allowEditing),
        resultType: 'dataUrl',
        source: 'PHOTOS',
      });
      if (native && native.dataUrl) return { dataUrl: native.dataUrl, format: native.format || 'jpeg' };
      const picked = await file.pick({ accept: 'image/*' });
      if (!picked.length) return null;
      const f = picked[0];
      return { dataUrl: await file.readDataUrl(f), format: (f.type || 'image/jpeg').split('/')[1] || 'jpeg', name: f.name, size: f.size, file: f };
    },
  };

  /* ------------------------------------------------------------ native Android bridge helper for permissions & biometrics */
  const nativeCallbacks = {};
  let nextNativeCb = 1;
  global.__kreftNativeCb = (id, result) => {
    const fn = nativeCallbacks[id];
    if (fn) { delete nativeCallbacks[id]; fn(result); }
  };
  function callAndroidBridge(method, ...args) {
    if (!global.KreftBars || typeof global.KreftBars[method] !== 'function') return Promise.resolve(null);
    return new Promise((resolve) => {
      const id = 'cb_' + (nextNativeCb++);
      nativeCallbacks[id] = resolve;
      try {
        global.KreftBars[method](...args, id);
      } catch (_) {
        delete nativeCallbacks[id];
        resolve(null);
      }
      setTimeout(() => {
        if (nativeCallbacks[id]) { delete nativeCallbacks[id]; resolve(null); }
      }, 30000);
    });
  }

  /* ------------------------------------------------------------ biometrics (Face ID / Touch ID / Fingerprint) */
  const biometrics = {
    async isAvailable() {
      const n1 = await call('NativeBiometric', 'isAvailable');
      if (n1) return { available: Boolean(n1.isAvailable), biometryType: n1.biometryType || (n1.isAvailable ? 'platform' : 'none') };
      const n2 = await call('BiometricAuth', 'checkBiometry');
      if (n2) return { available: Boolean(n2.isAvailable), biometryType: n2.biometryType || (n2.isAvailable ? 'platform' : 'none') };
      if (global.KreftBars && typeof global.KreftBars.verifyBiometric === 'function') {
        return { available: true, biometryType: 'android-biometric' };
      }
      if (global.PublicKeyCredential && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) {
        try {
          const ok = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
          return { available: Boolean(ok), biometryType: ok ? 'platform' : 'none' };
        } catch (_) { /* unsupported */ }
      }
      return { available: false, biometryType: 'none' };
    },
    async verify(opts = {}) {
      const reason = opts.reason || 'Verify your identity';
      const title = opts.title || 'Authentication';
      const n1 = await call('NativeBiometric', 'verifyIdentity', { reason, title, subtitle: opts.subtitle || '', useFallback: opts.fallback !== false });
      if (n1 !== null) return { verified: true };
      const n2 = await call('BiometricAuth', 'authenticate', { reason, cancelTitle: opts.cancel || 'Cancel', allowDeviceCredential: opts.fallback !== false });
      if (n2 !== null) return { verified: true };
      const androidRes = await callAndroidBridge('verifyBiometric', title, reason);
      if (androidRes !== null) {
        if (androidRes === 'ok') return { verified: true, native: true };
        if (androidRes === 'cancel') return { verified: false, native: true };
      }
      const confirmed = await dialog.confirm(reason, { title, icon: 'shield', tone: 'brand', ok: opts.ok || 'Verify', cancel: opts.cancel || 'Cancel' });
      return { verified: Boolean(confirmed), fallback: true };
    },
  };

  /* ------------------------------------------------------------ QR & barcode scanner */
  const scanner = {
    async isSupported() {
      const c = cap();
      if (c && isNative() && c.isPluginAvailable && (c.isPluginAvailable('CapacitorBarcodeScanner') || c.isPluginAvailable('BarcodeScanner'))) return true;
      return Boolean(global.navigator && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    },
    async scan(opts = {}) {
      const allowed = await permissions.ensure('camera', 'Camera permission is required to scan QR codes.');
      if (!allowed) return null;
      const n1 = await call('CapacitorBarcodeScanner', 'scanBarcode', { hint: opts.hint != null ? opts.hint : 17, scanInstructions: opts.prompt || 'Point camera at QR or barcode' });
      if (n1 && n1.ScanResult) return { value: String(n1.ScanResult), format: n1.format || 'unknown' };
      const n2 = await call('BarcodeScanner', 'scan', { formats: opts.formats });
      if (n2 && n2.barcodes && n2.barcodes.length) return { value: String(n2.barcodes[0].rawValue || ''), format: n2.barcodes[0].format || 'unknown' };
      if (global.navigator && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        return new Promise((resolve) => {
          let stream = null, stopped = false, timer = 0;
          const root = layer('edge-scan-layer');
          const box = el('div', 'edge-scan-box');
          const video = el('video', 'edge-scan-video');
          video.setAttribute('playsinline', '');
          video.setAttribute('autoplay', '');
          video.muted = true;
          const frame = el('div', 'edge-scan-frame');
          frame.appendChild(el('div', 'edge-scan-line'));
          const closeIcon = el('span', 'edge-scan-close', '×');
          closeIcon.setAttribute('role', 'button');
          closeIcon.setAttribute('aria-label', 'Close');
          const capText = el('p', 'edge-scan-hint', opts.prompt || 'Point camera at a QR code');
          box.appendChild(video);
          box.appendChild(frame);
          box.appendChild(closeIcon);
          box.appendChild(capText);
          root.appendChild(box);
          const done = (val) => {
            if (stopped) return;
            stopped = true;
            if (timer) clearTimeout(timer);
            if (stream) stream.getTracks().forEach((t) => t.stop());
            if (global.removeEventListener) global.removeEventListener('keydown', onKey);
            off();
            closeLayer(root, () => resolve(val));
          };
          const onKey = (e) => { if (e.key === 'Escape') done(null); };
          if (global.addEventListener) global.addEventListener('keydown', onKey);
          const off = pushBack(() => { done(null); return true; });
          closeIcon.addEventListener('click', () => done(null));
          navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }).then(async (s) => {
            if (stopped) { s.getTracks().forEach((t) => t.stop()); return; }
            stream = s;
            video.srcObject = s;
            await video.play().catch(() => {});
            if (!global.BarcodeDetector) {
              capText.textContent = 'QR auto-scan needs Chrome/Android WebView or kreft mobile:plugin scanner';
              return;
            }
            let detector;
            try {
              const fmts = opts.formats || (global.BarcodeDetector.getSupportedFormats ? await global.BarcodeDetector.getSupportedFormats() : ['qr_code']);
              detector = new global.BarcodeDetector(fmts && fmts.length ? { formats: fmts } : undefined);
            } catch (_) {
              detector = new global.BarcodeDetector();
            }
            const tick = () => {
              if (stopped) return;
              if (video.readyState < 2 || !video.videoWidth) { timer = setTimeout(tick, 120); return; }
              detector.detect(video).then((codes) => {
                if (stopped) return;
                if (codes && codes.length && codes[0].rawValue) {
                  frame.classList.add('caught');
                  haptics.notification('success');
                  const found = { value: String(codes[0].rawValue), format: codes[0].format || 'qr_code' };
                  timer = setTimeout(() => done(found), 160);
                } else {
                  timer = setTimeout(tick, 150);
                }
              }).catch(() => { if (!stopped) timer = setTimeout(tick, 200); });
            };
            timer = setTimeout(tick, 150);
          }).catch(() => {
            dialog.toast('Camera unavailable on this device', { tone: 'error' });
            done(null);
          });
        });
      }
      dialog.toast('Camera scanner is not available on this device', { tone: 'error' });
      return null;
    },
  };

  /* ------------------------------------------------------------ local & push notifications */
  const webTimers = new Map();
  let nextNotifId = 1;
  const notifications = {
    async requestPermission() {
      const native = await call('LocalNotifications', 'requestPermissions');
      if (native) return { granted: native.display === 'granted' };
      if (global.Notification && Notification.requestPermission) {
        try { const r = await Notification.requestPermission(); return { granted: r === 'granted' }; } catch (_) {}
      }
      return { granted: false };
    },
    async schedule(opts = {}) {
      const id = opts.id || nextNotifId++;
      const title = String(opts.title || 'Notification');
      const body = String(opts.body || '');
      const delayMs = opts.delayMs != null ? Number(opts.delayMs) : (opts.at ? Math.max(0, new Date(opts.at).getTime() - Date.now()) : 0);
      const native = await call('LocalNotifications', 'schedule', {
        notifications: [{
          id, title, body,
          schedule: delayMs > 0 ? { at: new Date(Date.now() + delayMs) } : undefined,
          extra: opts.extra || null,
        }],
      });
      if (native !== null) return { id, scheduled: true };
      const fire = () => {
        webTimers.delete(id);
        if (global.Notification && Notification.permission === 'granted') {
          try { new Notification(title, { body }); return; } catch (_) {}
        }
        dialog.toast(body ? title + ': ' + body : title, { duration: 3000 });
      };
      if (delayMs > 0) webTimers.set(id, { id, title, body, timer: setTimeout(fire, delayMs) });
      else fire();
      return { id, scheduled: true };
    },
    async cancel(id) {
      const native = await call('LocalNotifications', 'cancel', { notifications: [{ id }] });
      if (native !== null) return true;
      const t = webTimers.get(id);
      if (t) { clearTimeout(t.timer); webTimers.delete(id); return true; }
      return false;
    },
    async list() {
      const native = await call('LocalNotifications', 'getPending');
      if (native && Array.isArray(native.notifications)) return native.notifications;
      return Array.from(webTimers.values()).map(({ id, title, body }) => ({ id, title, body }));
    },
    async registerPush() {
      const perm = await call('PushNotifications', 'requestPermissions');
      if (!perm || perm.receive !== 'granted') return { registered: false, token: '' };
      return new Promise((resolve) => {
        const offOk = listen('PushNotifications', 'registration', (t) => { offOk(); offErr(); resolve({ registered: true, token: (t && t.value) || '' }); });
        const offErr = listen('PushNotifications', 'registrationError', () => { offOk(); offErr(); resolve({ registered: false, token: '' }); });
        call('PushNotifications', 'register');
        setTimeout(() => { offOk(); offErr(); resolve({ registered: true, token: '' }); }, 4000);
      });
    },
  };

  /* ------------------------------------------------------------ secure storage (Keychain / EncryptedSharedPreferences) */
  const SEC = 'kreft-sec:';
  const b64enc = (s) => { try { return global.btoa ? btoa(unescape(encodeURIComponent(String(s)))) : String(s); } catch (_) { return String(s); } };
  const b64dec = (s) => { try { return global.atob ? decodeURIComponent(escape(atob(String(s)))) : String(s); } catch (_) { return String(s); } };
  const secure = {
    async set(key, value) {
      const k = String(key), v = String(value);
      try {
        const n1 = await withTimeout(call('SecureStoragePlugin', 'set', { key: k, value: v }), 1500);
        if (n1 !== null) return true;
        const n2 = await withTimeout(call('Preferences', 'set', { key: SEC + k, value: v }), 1500);
        if (n2 !== null) return true;
      } catch (_) { /* fall back to localStorage */ }
      try { localStorage.setItem(SEC + k, b64enc(v)); return true; } catch (_) { return false; }
    },
    async get(key) {
      const k = String(key);
      try {
        const n1 = await withTimeout(call('SecureStoragePlugin', 'get', { key: k }), 1500);
        if (n1 && n1.value !== undefined) return n1.value;
        const n2 = await withTimeout(call('Preferences', 'get', { key: SEC + k }), 1500);
        if (n2 && n2.value !== undefined) return n2.value;
      } catch (_) { /* fall back to localStorage */ }
      try { const raw = localStorage.getItem(SEC + k); return raw === null ? null : b64dec(raw); } catch (_) { return null; }
    },
    async remove(key) {
      const k = String(key);
      try {
        const n1 = await withTimeout(call('SecureStoragePlugin', 'remove', { key: k }), 1500);
        if (n1 !== null) return true;
        const n2 = await withTimeout(call('Preferences', 'remove', { key: SEC + k }), 1500);
        if (n2 !== null) return true;
      } catch (_) { /* fall back to localStorage */ }
      try { localStorage.removeItem(SEC + k); return true; } catch (_) { return false; }
    },
    async keys() {
      try {
        const n1 = await withTimeout(call('SecureStoragePlugin', 'keys'), 1500);
        if (n1 && Array.isArray(n1.value)) return n1.value;
      } catch (_) { /* fall back to localStorage */ }
      try { return Object.keys(localStorage).filter((k) => k.startsWith(SEC)).map((k) => k.slice(SEC.length)); } catch (_) { return []; }
    },
    async clear() {
      try {
        const n1 = await withTimeout(call('SecureStoragePlugin', 'clear'), 1500);
        if (n1 !== null) return true;
      } catch (_) { /* fall back to localStorage */ }
      try { for (const k of Object.keys(localStorage)) if (k.startsWith(SEC)) localStorage.removeItem(k); return true; } catch (_) { return false; }
    },
  };

  /* ------------------------------------------------------------ in-app browser (Custom Tabs / SFSafariViewController + embedded sheet) */
  let activeBrowserClose = null;
  const browser = {
    async open(url, opts = {}) {
      const target = String(url || '').trim();
      if (!/^https?:\/\//i.test(target)) return { opened: false, error: 'URL must start with http:// or https://' };
      if (isNative() && !opts.embed) {
        const res = await call('Browser', 'open', {
          url: target,
          toolbarColor: opts.toolbarColor || undefined,
          presentationStyle: opts.presentationStyle || 'popover',
          windowName: opts.windowName || '_blank',
        });
        if (res !== null) return { opened: true, mode: 'native', url: target };
      }
      if (activeBrowserClose) activeBrowserClose();
      if (!document.body || !document.createElement) return { opened: false, mode: 'embed', url: target };
      const root = layer('edge-browser-layer');
      const sheet = el('div', 'edge-browser-sheet');
      const bar = el('div', 'edge-browser-bar');
      const closeBtn = el('button', 'edge-browser-btn', '✕');
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', 'Close browser');

      let host = target;
      try { host = new URL(target).host; } catch (_) { /* keep raw URL if parsing fails */ }
      const titleEl = el('div', 'edge-browser-url', opts.title || host);

      const reloadBtn = el('button', 'edge-browser-btn', '↻');
      reloadBtn.type = 'button';
      reloadBtn.setAttribute('aria-label', 'Reload');

      const extBtn = el('button', 'edge-browser-btn', '↗');
      extBtn.type = 'button';
      extBtn.setAttribute('aria-label', 'Open externally');

      const frame = el('iframe', 'edge-browser-frame');
      frame.src = target;
      frame.setAttribute('title', opts.title || host);
      frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups');

      const off = pushBack(() => { close(); return true; });
      let closed = false;
      function close() {
        if (closed) return;
        closed = true;
        activeBrowserClose = null;
        off();
        closeLayer(root);
        emit('browserclose', { url: target });
      }
      activeBrowserClose = close;
      closeBtn.addEventListener('click', close);
      reloadBtn.addEventListener('click', () => { frame.src = target; });
      extBtn.addEventListener('click', () => { system.openUrl(target); });

      bar.appendChild(closeBtn);
      bar.appendChild(titleEl);
      bar.appendChild(reloadBtn);
      bar.appendChild(extBtn);
      sheet.appendChild(bar);
      sheet.appendChild(frame);
      root.appendChild(sheet);
      return { opened: true, mode: 'embed', url: target, close };
    },
    async close() {
      if (activeBrowserClose) activeBrowserClose();
      if (isNative()) await call('Browser', 'close');
      return true;
    },
  };

  /* ------------------------------------------------------------ mobile HTTP API client (CapacitorHttp native + fetch fallback) */
  const api = {
    config: { baseUrl: '', headers: {}, timeout: 15000, tokenKey: 'auth_token', getToken: null },
    configure(opts = {}) {
      if (opts.baseUrl != null) api.config.baseUrl = String(opts.baseUrl).replace(/\/+$/, '');
      if (opts.headers) api.config.headers = { ...api.config.headers, ...opts.headers };
      if (opts.timeout != null) api.config.timeout = Number(opts.timeout) || 15000;
      if (opts.tokenKey) api.config.tokenKey = String(opts.tokenKey);
      if (typeof opts.getToken === 'function' || opts.getToken === null) api.config.getToken = opts.getToken;
      return api.config;
    },
    setToken(token) { return secure.set(api.config.tokenKey, String(token || '')); },
    clearToken() { return secure.remove(api.config.tokenKey); },
    async request(opts = {}) {
      const method = String(opts.method || 'GET').toUpperCase();
      const base = (opts.baseUrl != null ? String(opts.baseUrl) : (api.config.baseUrl || (K.env && K.env.PUBLIC_API_URL) || '')).replace(/\/+$/, '');
      const rawUrl = String(opts.url || '');
      let url = /^https?:\/\//i.test(rawUrl) ? rawUrl : (base ? base + '/' + rawUrl.replace(/^\/+/, '') : rawUrl);
      if (opts.params && typeof opts.params === 'object') {
        const qs = Object.entries(opts.params).filter(([, v]) => v != null).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(String(v))).join('&');
        if (qs) url += (url.includes('?') ? '&' : '?') + qs;
      }
      const headers = { Accept: 'application/json', ...api.config.headers, ...(opts.headers || {}) };
      const hasBody = opts.body !== undefined && method !== 'GET' && method !== 'HEAD';
      const isForm = typeof FormData !== 'undefined' && opts.body instanceof FormData;
      if (hasBody && typeof opts.body === 'object' && !isForm && !headers['Content-Type'] && !headers['content-type']) {
        headers['Content-Type'] = 'application/json';
      }
      if (!headers.Authorization && !headers.authorization && opts.auth !== false) {
        let tok = null;
        try { tok = api.config.getToken ? await api.config.getToken() : await secure.get(api.config.tokenKey); } catch (_) {}
        if (tok) headers.Authorization = 'Bearer ' + tok;
      }
      const timeout = opts.timeout != null ? Number(opts.timeout) : api.config.timeout;
      if (isNative() && cap() && cap().Plugins && cap().Plugins.CapacitorHttp) {
        const res = await call('CapacitorHttp', 'request', {
          url, method, headers,
          data: hasBody ? opts.body : undefined,
          connectTimeout: timeout, readTimeout: timeout,
        });
        if (res) return { ok: res.status >= 200 && res.status < 300, status: res.status, data: res.data, headers: res.headers || {} };
      }
      if (typeof global.fetch !== 'function') return { ok: false, status: 0, data: null, error: 'fetch unavailable', headers: {} };
      const ctrl = typeof global.AbortController === 'function' ? new AbortController() : null;
      const timer = ctrl && timeout > 0 ? setTimeout(() => ctrl.abort(), timeout) : null;
      try {
        const body = hasBody ? (typeof opts.body === 'object' && !isForm ? JSON.stringify(opts.body) : opts.body) : undefined;
        const res = await global.fetch(url, { method, headers, body, signal: ctrl ? ctrl.signal : undefined });
        const ct = (res.headers && res.headers.get && res.headers.get('content-type')) || '';
        let data = null;
        try { data = ct.includes('application/json') ? await res.json() : await res.text(); } catch (_) {}
        const outHeaders = {};
        if (res.headers && res.headers.forEach) res.headers.forEach((v, k) => { outHeaders[k] = v; });
        return { ok: res.ok, status: res.status, data, headers: outHeaders };
      } catch (e) {
        return { ok: false, status: 0, data: null, error: (e && e.message) || 'Network error', headers: {} };
      } finally {
        if (timer) clearTimeout(timer);
      }
    },
    get(url, opts) { return api.request({ ...opts, method: 'GET', url }); },
    post(url, body, opts) { return api.request({ ...opts, method: 'POST', url, body }); },
    put(url, body, opts) { return api.request({ ...opts, method: 'PUT', url, body }); },
    patch(url, body, opts) { return api.request({ ...opts, method: 'PATCH', url, body }); },
    delete(url, opts) { return api.request({ ...opts, method: 'DELETE', url }); },
  };

  /* ------------------------------------------------------------ local SQLite database + first-time auto-migrations */
  const DB_PREFIX = 'kreft-sqlite:';
  let dbState = { name: 'app', opened: false, engine: 'local', data: { tables: {}, seq: {} } };
  let openingPromise = null;
  // A phone database that stops answering (plugin missing from the native shell, a wedged WebView) must not freeze
  // the page: after a couple of seconds the app falls back to storage inside the app.
  const DB_TIMEOUT = 2500;
  const inTime = (promise, ms = DB_TIMEOUT) => Promise.race([
    Promise.resolve(promise),
    new Promise((_, reject) => setTimeout(() => reject(new Error('the phone database did not answer')), ms)),
  ]);
  function loadLocalDb(name) {
    try {
      const raw = localStorage.getItem(DB_PREFIX + name);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.tables) return parsed;
      }
    } catch (_) {}
    return { tables: {}, seq: {} };
  }
  function saveLocalDb() {
    try { localStorage.setItem(DB_PREFIX + dbState.name, JSON.stringify(dbState.data)); } catch (_) {}
  }
  function parseSqlVal(tok, params, idxRef) {
    const t = String(tok || '').trim();
    if (t === '?') return params[idxRef.i++];
    if (/^'(.*)'$/.test(t)) return t.slice(1, -1).replace(/''/g, "'");
    if (/^"(.*)"$/.test(t)) return t.slice(1, -1);
    if (/^null$/i.test(t)) return null;
    if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
    return t;
  }
  function splitCsv(s) {
    const out = []; let cur = '', q = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { cur += c; if (c === q) q = ''; }
      else if (c === "'" || c === '"') { q = c; cur += c; }
      else if (c === ',') { out.push(cur.trim()); cur = ''; }
      else cur += c;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  function sqlEqual(a, b) {
    if (a === b) return true;
    if (a == null || b == null) return false;
    if ((typeof a === 'number' || typeof b === 'number') && String(a).trim() !== '' && String(b).trim() !== '') {
      const na = Number(a), nb = Number(b);
      if (!Number.isNaN(na) && !Number.isNaN(nb)) return na === nb;
    }
    return String(a) === String(b);
  }
  function matchWhere(row, clause, params, idxRef) {
    if (!clause) return true;
    const parts = clause.split(/\s+AND\s+/i);
    for (const p of parts) {
      const nullMatch = /^\s*([a-zA-Z_][\w]*)\s+IS\s+(NOT\s+)?NULL\s*$/i.exec(p);
      if (nullMatch) {
        const isNull = row[nullMatch[1]] == null;
        if (nullMatch[2] ? isNull : !isNull) return false;
        continue;
      }
      const likeMatch = /^\s*([a-zA-Z_][\w]*)\s+LIKE\s+(.+?)\s*$/i.exec(p);
      if (likeMatch) {
        const pat = String(parseSqlVal(likeMatch[2], params, idxRef) || '');
        const re = new RegExp('^' + pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$', 'i');
        const cell = row[likeMatch[1]];
        if (!re.test(String(cell == null ? '' : cell))) return false;
        continue;
      }
      const m = /^\s*([a-zA-Z_][\w]*)\s*(=|!=|<>|>=|<=|>|<)\s*(.+?)\s*$/.exec(p);
      if (!m) continue;
      const val = parseSqlVal(m[3], params, idxRef);
      const rv = row[m[1]];
      if (m[2] === '=' && !sqlEqual(rv, val)) return false;
      if ((m[2] === '!=' || m[2] === '<>') && sqlEqual(rv, val)) return false;
      if (m[2] === '>' && !(rv > val)) return false;
      if (m[2] === '<' && !(rv < val)) return false;
      if (m[2] === '>=' && !(rv >= val)) return false;
      if (m[2] === '<=' && !(rv <= val)) return false;
    }
    return true;
  }
  function sqlCreateTable(match) {
    const table = match[1];
    if (!dbState.data.tables[table]) {
      dbState.data.tables[table] = [];
      dbState.data.seq[table] = 0;
      saveLocalDb();
    }
    return { rows: [], changes: 0, lastId: 0 };
  }

  function sqlDropTable(match) {
    const table = match[1];
    delete dbState.data.tables[table];
    delete dbState.data.seq[table];
    saveLocalDb();
    return { rows: [], changes: 0, lastId: 0 };
  }

  function sqlInsert(match, params) {
    const mode = String(match[1] || '').toUpperCase();
    const table = match[2];
    const cols = splitCsv(match[3]);
    const vals = splitCsv(match[4]);
    const idxRef = { i: 0 };
    if (!dbState.data.tables[table]) {
      dbState.data.tables[table] = [];
      dbState.data.seq[table] = 0;
    }
    const row = {};
    cols.forEach((col, i) => { row[col.replace(/^["`]|["`]$/g, '')] = parseSqlVal(vals[i], params, idxRef); });
    const list = dbState.data.tables[table];
    if (row.id !== undefined) {
      const existingIdx = list.findIndex((r) => sqlEqual(r.id, row.id));
      if (existingIdx >= 0) {
        if (mode.includes('IGNORE')) return { rows: [], changes: 0, lastId: 0 };
        if (mode.includes('REPLACE')) {
          list[existingIdx] = row;
          saveLocalDb();
          return { rows: [], changes: 1, lastId: row.id };
        }
      }
      if (typeof row.id === 'number' && row.id > (dbState.data.seq[table] || 0)) dbState.data.seq[table] = row.id;
    } else {
      dbState.data.seq[table] = (dbState.data.seq[table] || 0) + 1;
      row.id = dbState.data.seq[table];
    }
    list.push(row);
    saveLocalDb();
    return { rows: [], changes: 1, lastId: row.id };
  }

  function sqlUpdate(match, params) {
    const rows = dbState.data.tables[match[1]] || [];
    const idxRef = { i: 0 };
    const assigns = splitCsv(match[2]).map((part) => {
      const eq = part.indexOf('=');
      return [part.slice(0, eq).trim().replace(/^["`]|["`]$/g, ''), parseSqlVal(part.slice(eq + 1), params, idxRef)];
    });
    const whereStart = idxRef.i;
    let changes = 0;
    for (const row of rows) {
      if (matchWhere(row, match[3], params, { i: whereStart })) {
        assigns.forEach(([k, v]) => { row[k] = v; });
        changes++;
      }
    }
    if (changes) saveLocalDb();
    return { rows: [], changes, lastId: 0 };
  }

  function sqlDelete(match, params) {
    const table = match[1];
    const rows = dbState.data.tables[table] || [];
    const kept = rows.filter((row) => !matchWhere(row, match[2], params, { i: 0 }));
    const changes = rows.length - kept.length;
    if (changes) {
      dbState.data.tables[table] = kept;
      saveLocalDb();
    }
    return { rows: [], changes, lastId: 0 };
  }

  function sqlSelect(match, params) {
    const colsRaw = match[1].trim();
    const tableRows = dbState.data.tables[match[2]] || [];
    const whereCount = match[3] ? (match[3].match(/\?/g) || []).length : 0;
    let rows = tableRows
      .filter((row) => matchWhere(row, match[3], params, { i: 0 }))
      .map((row) => ({ ...row }));
    if (match[4]) {
      const sortCol = match[4];
      const desc = /^DESC$/i.test(match[5] || '');
      rows.sort((a, b) => (a[sortCol] > b[sortCol] ? 1 : (a[sortCol] < b[sortCol] ? -1 : 0)) * (desc ? -1 : 1));
    }
    let paramCursor = whereCount;
    const limitVal = match[6] ? (match[6] === '?' ? Number(params[paramCursor++]) : Number(match[6])) : null;
    const offsetVal = match[7] ? (match[7] === '?' ? Number(params[paramCursor++]) : Number(match[7])) : 0;
    if (offsetVal > 0) rows = rows.slice(offsetVal);
    if (limitVal != null && !Number.isNaN(limitVal)) rows = rows.slice(0, limitVal);
    if (/^COUNT\s*\(\s*\*\s*\)(?:\s+AS\s+([a-zA-Z_][\w]*))?$/i.test(colsRaw)) {
      const alias = (/AS\s+([a-zA-Z_][\w]*)/i.exec(colsRaw) || [])[1] || 'count';
      return { rows: [{ [alias]: rows.length }], changes: 0, lastId: 0 };
    }
    if (colsRaw !== '*') {
      const cols = splitCsv(colsRaw);
      rows = rows.map((row) => {
        const picked = {};
        cols.forEach((c) => { picked[c] = row[c]; });
        return picked;
      });
    }
    return { rows, changes: 0, lastId: 0 };
  }

  function runLocalSql(sql, params = []) {
    const q = String(sql || '').trim().replace(/;+$/, '');
    if (!q) return { rows: [], changes: 0, lastId: 0 };
    let match;
    if ((match = /^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["`]?([a-zA-Z_][\w]*)["`]?/i.exec(q))) return sqlCreateTable(match);
    if ((match = /^DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?["`]?([a-zA-Z_][\w]*)["`]?/i.exec(q))) return sqlDropTable(match);
    if ((match = /^INSERT\s+(OR\s+IGNORE\s+|OR\s+REPLACE\s+)?INTO\s+["`]?([a-zA-Z_][\w]*)["`]?\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)/i.exec(q))) return sqlInsert(match, params);
    if ((match = /^UPDATE\s+["`]?([a-zA-Z_][\w]*)["`]?\s+SET\s+([\s\S]+?)(?:\s+WHERE\s+([\s\S]+))?$/i.exec(q))) return sqlUpdate(match, params);
    if ((match = /^DELETE\s+FROM\s+["`]?([a-zA-Z_][\w]*)["`]?(?:\s+WHERE\s+([\s\S]+))?$/i.exec(q))) return sqlDelete(match, params);
    if ((match = /^SELECT\s+([\s\S]+?)\s+FROM\s+["`]?([a-zA-Z_][\w]*)["`]?(?:\s+WHERE\s+([\s\S]+?))?(?:\s+ORDER\s+BY\s+([a-zA-Z_][\w]*)(?:\s+(ASC|DESC))?)?(?:\s+LIMIT\s+(\d+|\?)(?:\s+OFFSET\s+(\d+|\?))?)?$/i.exec(q))) return sqlSelect(match, params);
    return { rows: [], changes: 0, lastId: 0 };
  }
  const db = {
    async open(name = 'app') {
      const targetName = String(name || 'app');
      if (dbState.opened && dbState.name === targetName) return { name: dbState.name, engine: dbState.engine };
      if (openingPromise) return openingPromise;
      openingPromise = (async () => {
        dbState.name = targetName;
        const native = isNative() && cap() && cap().Plugins && cap().Plugins.CapacitorSQLite;
        if (native) {
          try {
            const existing = await inTime(call('CapacitorSQLite', 'isConnection', { database: dbState.name, readonly: false }));
            if (!existing || !existing.result) {
              const conn = await inTime(call('CapacitorSQLite', 'createConnection', { database: dbState.name, version: 1, encrypted: false, mode: 'no-encryption' }));
              if (conn === null) throw new Error('CapacitorSQLite unavailable');
            }
            await inTime(call('CapacitorSQLite', 'open', { database: dbState.name, readonly: false }));
            dbState.engine = 'native';
            dbState.opened = true;
            await inTime(call('CapacitorSQLite', 'run', { database: dbState.name, statement: 'CREATE TABLE IF NOT EXISTS _kreft_migrations (id TEXT PRIMARY KEY, applied_at TEXT)', values: [] }));
            return { name: dbState.name, engine: 'native' };
          } catch (e) {
            // Plugin not compiled into the native shell yet, or it stopped answering: use persistent storage in the app
            console.warn('Kreft: the phone database is not answering (' + ((e && e.message) || e) + '); using storage inside the app instead.');
          }
        }
        dbState.engine = 'local';
        dbState.data = loadLocalDb(dbState.name);
        dbState.opened = true;
        runLocalSql('CREATE TABLE IF NOT EXISTS _kreft_migrations (id TEXT PRIMARY KEY, applied_at TEXT)');
        return { name: dbState.name, engine: 'local' };
      })();
      try { return await openingPromise; } finally { openingPromise = null; }
    },
    async execute(sql, params = []) {
      if (!dbState.opened) await db.open(dbState.name);
      if (dbState.engine === 'native') {
        try {
          const r = await inTime(call('CapacitorSQLite', 'run', { database: dbState.name, statement: sql, values: params }));
          return { changes: (r && r.changes && r.changes.changes) || 0, lastId: (r && r.changes && r.changes.lastId) || 0 };
        } catch (e) {
          console.warn('Kreft: native SQLite execute failed (' + ((e && e.message) || e) + '); falling back to local storage.');
          dbState.engine = 'local';
          dbState.data = loadLocalDb(dbState.name);
        }
      }
      const r = runLocalSql(sql, params);
      return { changes: r.changes, lastId: r.lastId };
    },
    async query(sql, params = []) {
      if (!dbState.opened) await db.open(dbState.name);
      if (dbState.engine === 'native') {
        try {
          const r = await inTime(call('CapacitorSQLite', 'query', { database: dbState.name, statement: sql, values: params }));
          return (r && Array.isArray(r.values)) ? r.values : [];
        } catch (e) {
          console.warn('Kreft: native SQLite query failed (' + ((e && e.message) || e) + '); falling back to local storage.');
          dbState.engine = 'local';
          dbState.data = loadLocalDb(dbState.name);
        }
      }
      return runLocalSql(sql, params).rows;
    },
    async migrations() {
      if (!dbState.opened) await db.open(dbState.name);
      return db.query('SELECT id, applied_at FROM _kreft_migrations ORDER BY applied_at ASC');
    },
    async migrate(list = [], opts = {}) {
      if (opts.name || !dbState.opened) await db.open(opts.name || dbState.name);
      const existing = await db.migrations();
      const done = new Set(existing.map((m) => String(m.id)));
      const ran = [], skipped = [];
      for (let i = 0; i < list.length; i++) {
        const m = list[i];
        const id = String((m && m.id) || ('m_' + (i + 1)));
        if (done.has(id)) { skipped.push(id); continue; }
        const up = m && m.up;
        if (typeof up === 'function') await up(db);
        else if (Array.isArray(up)) { for (const stmt of up) await db.execute(stmt); }
        else if (typeof up === 'string') {
          for (const stmt of up.split(';').map((s) => s.trim()).filter(Boolean)) await db.execute(stmt);
        }
        await db.execute('INSERT INTO _kreft_migrations (id, applied_at) VALUES (?, ?)', [id, new Date().toISOString()]);
        ran.push(id);
      }
      return { ran, skipped, total: existing.length + ran.length, engine: dbState.engine };
    },
    async reset() {
      if (dbState.engine === 'native') await call('CapacitorSQLite', 'deleteDatabase', { database: dbState.name });
      dbState.data = { tables: {}, seq: {} };
      try { localStorage.removeItem(DB_PREFIX + dbState.name); } catch (_) {}
      dbState.opened = false;
      return true;
    },
  };

  /* ------------------------------------------------------------ maps (OpenStreetMap / Google Maps embeds, native navigation, distance) */
  const map = {
    embedUrl(opts = {}) {
      const lat = Number(opts.lat);
      const lng = Number(opts.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return '';
      const zoom = Math.max(3, Math.min(19, Number(opts.zoom) || 14));
      if (String(opts.provider || 'osm').toLowerCase() === 'google') {
        return 'https://maps.google.com/maps?q=' + encodeURIComponent(lat + ',' + lng) + '&z=' + zoom + '&output=embed';
      }
      // OpenStreetMap embed bounding box scaled by zoom level (no API key required)
      const delta = 180 / Math.pow(2, zoom);
      const left = Math.max(-180, lng - delta).toFixed(6);
      const bottom = Math.max(-85, lat - delta * 0.65).toFixed(6);
      const right = Math.min(180, lng + delta).toFixed(6);
      const top = Math.min(85, lat + delta * 0.65).toFixed(6);
      return 'https://www.openstreetmap.org/export/embed.html?bbox=' + [left, bottom, right, top].join('%2C') + '&layer=mapnik&marker=' + lat.toFixed(6) + '%2C' + lng.toFixed(6);
    },
    async open(opts = {}) {
      const lat = Number(opts.lat);
      const lng = Number(opts.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
      const label = opts.label ? encodeURIComponent(String(opts.label)) : '';
      const zoom = Math.max(3, Math.min(19, Number(opts.zoom) || 15));
      if (opts.embed) {
        const res = await browser.open(map.embedUrl({ lat, lng, zoom, provider: opts.provider }), { title: opts.label || 'Map', embed: true });
        return Boolean(res && res.opened);
      }
      const url = platform() === 'ios'
        ? 'https://maps.apple.com/?ll=' + lat + ',' + lng + '&z=' + zoom + (label ? '&q=' + label : '')
        : 'https://www.google.com/maps/search/?api=1&query=' + lat + ',' + lng;
      return system.openUrl(url);
    },
    async directions(opts = {}) {
      const toLat = Number(opts.toLat != null ? opts.toLat : opts.lat);
      const toLng = Number(opts.toLng != null ? opts.toLng : opts.lng);
      if (!Number.isFinite(toLat) || !Number.isFinite(toLng)) return false;
      const mode = String(opts.mode || 'driving').toLowerCase();
      const params = ['api=1', 'destination=' + toLat + ',' + toLng, 'travelmode=' + encodeURIComponent(mode)];
      if (opts.fromLat != null && opts.fromLng != null) {
        params.push('origin=' + Number(opts.fromLat) + ',' + Number(opts.fromLng));
      }
      return system.openUrl('https://www.google.com/maps/dir/?' + params.join('&'));
    },
    distance(a, b) {
      const toRad = (deg) => (deg * Math.PI) / 180;
      const dLat = toRad(Number(b.lat) - Number(a.lat));
      const dLng = toRad(Number(b.lng) - Number(a.lng));
      const sinLat = Math.sin(dLat / 2);
      const sinLng = Math.sin(dLng / 2);
      const h = sinLat * sinLat + Math.cos(toRad(Number(a.lat))) * Math.cos(toRad(Number(b.lat))) * sinLng * sinLng;
      const km = 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
      return { km: Number(km.toFixed(3)), meters: Math.round(km * 1000), miles: Number((km * 0.621371).toFixed(3)) };
    },
    async create(opts = {}) {
      return call('CapacitorGoogleMaps', 'create', opts);
    },
  };

  /* ------------------------------------------------------------ runtime permissions (camera, photos, location, notifications, biometrics) */
  function normalizePerm(raw) {
    const s = String(raw || '').toLowerCase();
    if (s === 'granted' || s === 'limited') return 'granted';
    if (s === 'denied') return 'denied';
    return 'prompt';
  }
  const ANDROID_PERM = {
    camera: 'android.permission.CAMERA',
    photos: 'android.permission.READ_MEDIA_IMAGES',
    location: 'android.permission.ACCESS_FINE_LOCATION',
    notifications: 'android.permission.POST_NOTIFICATIONS',
  };
  const permissions = {
    async check(name) {
      const kind = String(name || '').toLowerCase();
      if (isNative() && ANDROID_PERM[kind] && global.KreftBars && typeof global.KreftBars.checkPermission === 'function') {
        try { return normalizePerm(global.KreftBars.checkPermission(ANDROID_PERM[kind])); } catch (_) { /* fallback */ }
      }
      if (kind === 'camera' || kind === 'photos') {
        const res = await call('Camera', 'checkPermissions');
        if (res) return normalizePerm(kind === 'photos' ? res.photos : res.camera);
        if (kind === 'camera' && global.navigator && navigator.permissions && navigator.permissions.query) {
          try { const q = await navigator.permissions.query({ name: 'camera' }); return normalizePerm(q.state); } catch (_) { /* unsupported in this browser */ }
        }
        return 'prompt';
      }
      if (kind === 'location') {
        const res = await call('Geolocation', 'checkPermissions');
        if (res) return normalizePerm(res.location || res.coarseLocation);
        if (global.navigator && navigator.permissions && navigator.permissions.query) {
          try { const q = await navigator.permissions.query({ name: 'geolocation' }); return normalizePerm(q.state); } catch (_) { /* unsupported */ }
        }
        return 'prompt';
      }
      if (kind === 'notifications') {
        const res = await call('LocalNotifications', 'checkPermissions');
        if (res) return normalizePerm(res.display);
        if (global.Notification) return normalizePerm(Notification.permission === 'default' ? 'prompt' : Notification.permission);
        return 'prompt';
      }
      if (kind === 'biometrics') {
        const bio = await biometrics.isAvailable();
        return bio.available ? 'granted' : 'denied';
      }
      return 'prompt';
    },
    async request(name) {
      const kind = String(name || '').toLowerCase();
      if (isNative() && ANDROID_PERM[kind] && global.KreftBars && typeof global.KreftBars.requestPermission === 'function') {
        const res = await callAndroidBridge('requestPermission', ANDROID_PERM[kind]);
        if (res !== null) return normalizePerm(res);
      }
      if (kind === 'camera' || kind === 'photos') {
        const res = await call('Camera', 'requestPermissions', { permissions: [kind] });
        if (res) return normalizePerm(kind === 'photos' ? res.photos : res.camera);
        if (kind === 'camera' && global.navigator && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: true });
            stream.getTracks().forEach((t) => t.stop());
            return 'granted';
          } catch (_) { return 'denied'; }
        }
        return 'prompt';
      }
      if (kind === 'location') {
        const res = await call('Geolocation', 'requestPermissions');
        if (res) return normalizePerm(res.location || res.coarseLocation);
        const pos = await position.get({ timeout: 8000 });
        return pos ? 'granted' : 'denied';
      }
      if (kind === 'notifications') {
        const res = await notifications.requestPermission();
        return res.granted ? 'granted' : 'denied';
      }
      if (kind === 'biometrics') {
        const bio = await biometrics.isAvailable();
        return bio.available ? 'granted' : 'denied';
      }
      return 'prompt';
    },
    async ensure(name, reason) {
      const current = await permissions.check(name);
      if (current === 'granted') return true;
      const next = await permissions.request(name);
      if (next === 'granted') return true;
      const msg = reason || ('Permission required: ' + name + '. Enable it in your phone settings.');
      if (document.body) dialog.toast(msg, { tone: 'error', duration: 3000 });
      return false;
    },
  };

  /* ------------------------------------------------------------ events and the back button */
  const backStack = []; // the topmost handler gets the back button first (a sheet closes before the page goes back)
  const handlers = {};
  const web = { // events a browser has too
    pause: (fn) => { const f = () => { if (document.hidden) fn(); }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); },
    resume: (fn) => { const f = () => { if (!document.hidden) fn(); }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); },
    network: (fn) => { const f = () => system.network().then(fn); global.addEventListener('online', f); global.addEventListener('offline', f); return () => { global.removeEventListener('online', f); global.removeEventListener('offline', f); }; },
  };
  const nativeEvent = { pause: ['App', 'pause'], resume: ['App', 'resume'], network: ['Network', 'networkStatusChange'], urlOpen: ['App', 'appUrlOpen'], keyboardShow: ['Keyboard', 'keyboardWillShow'], keyboardHide: ['Keyboard', 'keyboardWillHide'] };
  // on('resume' | 'pause' | 'network' | 'urlOpen' | 'keyboardShow' | 'keyboardHide', fn) → a function that stops listening
  function on(event, fn) {
    if (isNative() && nativeEvent[event]) return listen(nativeEvent[event][0], nativeEvent[event][1], fn);
    if (web[event]) return web[event](fn);
    (handlers[event] = handlers[event] || []).push(fn);
    return () => { handlers[event] = (handlers[event] || []).filter((f) => f !== fn); };
  }
  const emit = (event, data) => (handlers[event] || []).slice().forEach((f) => { try { f(data); } catch (e) { if (global.console) console.error(e); } });
  // pushBack(fn): fn() runs when the back button is pressed; return false to let the next one (or the page) go back. Returns a remover.
  function pushBack(fn) { backStack.push(fn); return () => { const i = backStack.lastIndexOf(fn); if (i >= 0) backStack.splice(i, 1); }; }
  let lastBackAt = 0;
  function handleBack() {
    for (let i = backStack.length - 1; i >= 0; i--) { if (backStack[i]() !== false) return true; }
    const r = K.currentRouter && K.currentRouter();
    const atRoot = r && r.route ? r.route.path === '/' : (!global.history || global.history.length <= 1);
    if (atRoot) {
      const now = Date.now();
      if (now - lastBackAt < 2000) {
        lastBackAt = 0;
        system.exit();
        return false;
      }
      lastBackAt = now;
      dialog.toast('Press back again to exit', { duration: 1800 });
      return true;
    }
    if (global.history && global.history.length > 1) { global.history.back(); return true; }
    if (r && r.go) { r.go('/'); return true; }
    return false;
  }

  /* ------------------------------------------------------------ dialogs (look the same everywhere, themed by edge.css) */
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (tag === 'button' || tag === 'input') e.setAttribute('data-edge', ''); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  function layer(cls) { const root = el('div', 'edge-layer ' + cls); document.body.appendChild(root); requestAnimationFrame(() => root.classList.add('on')); return root; }
  function closeLayer(root, after) { root.classList.remove('on'); setTimeout(() => { root.remove(); if (after) after(); }, 180); }
  function modal(build) {
    return new Promise((resolve) => {
      const root = layer('edge-dialog-layer');
      const box = el('div', 'edge-dialog'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
      const off = pushBack(() => { done(null); return true; });
      let finished = false;
      function done(v) { if (finished) return; finished = true; off(); document.removeEventListener('keydown', key); closeLayer(root, () => resolve(v)); }
      function key(e) { if (e.key === 'Escape') done(null); }
      document.addEventListener('keydown', key);
      root.addEventListener('click', (e) => { if (e.target === root) done(null); });
      build(box, done);
      root.appendChild(box);
      const first = box.querySelector('input,button.primary,button'); if (first) setTimeout(() => first.focus(), 30);
    });
  }
  const dialogIcon = (box, icon, tone) => {
    const d = icon && paths[icon];
    if (!d || !document.createElementNS) return;
    box.classList.add('has-ico');
    const wrap = el('div', 'edge-dialog-ico ' + (tone || ''));
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
    wrap.appendChild(svg);
    box.appendChild(wrap);
  };
  const buttons = (box, done, list) => { const row = el('div', 'edge-dialog-actions'); list.forEach((b) => { const bt = el('button', 'edge-dialog-btn ' + (b.cls || ''), b.label); bt.type = 'button'; bt.addEventListener('click', () => done(b.value())); row.appendChild(bt); }); box.appendChild(row); };
  const dialog = {
    alert(message, o = {}) { return modal((box, done) => { dialogIcon(box, o.icon || 'check-circle', o.tone || 'success'); if (o.title) box.appendChild(el('h3', 'edge-dialog-title', o.title)); box.appendChild(el('p', 'edge-dialog-text', message)); buttons(box, done, [{ label: o.button || 'OK', cls: 'primary', value: () => true }]); }).then(() => undefined); },
    confirm(message, o = {}) { return modal((box, done) => { dialogIcon(box, o.icon || (o.danger ? 'warning' : 'help'), o.tone || (o.danger ? 'danger' : 'brand')); if (o.title) box.appendChild(el('h3', 'edge-dialog-title', o.title)); box.appendChild(el('p', 'edge-dialog-text', message)); buttons(box, done, [{ label: o.cancel || 'Cancel', value: () => false }, { label: o.ok || 'OK', cls: 'primary' + (o.danger ? ' danger' : ''), value: () => true }]); }).then((v) => v === true); },
    prompt(message, o = {}) { return modal((box, done) => { dialogIcon(box, o.icon || 'edit', o.tone || 'brand'); if (o.title) box.appendChild(el('h3', 'edge-dialog-title', o.title)); box.appendChild(el('p', 'edge-dialog-text', message)); const input = el('input', 'edge-dialog-input'); input.value = o.value || ''; input.placeholder = o.placeholder || ''; input.type = o.type || 'text'; input.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(input.value); }); box.appendChild(input); buttons(box, done, [{ label: o.cancel || 'Cancel', value: () => null }, { label: o.ok || 'OK', cls: 'primary', value: () => input.value }]); }); },
    // actionSheet({ title, options: [{ label, value, danger }], cancel: 'Cancel' }) → the chosen value, or null
    actionSheet(o = {}) {
      return new Promise((resolve) => {
        const root = layer('edge-sheet-layer');
        const box = el('div', 'edge-action-sheet'); box.setAttribute('role', 'dialog');
        let finished = false;
        const off = pushBack(() => { done(null); return true; });
        function done(v) { if (finished) return; finished = true; off(); closeLayer(root, () => resolve(v)); }
        if (o.title) box.appendChild(el('p', 'edge-sheet-title', o.title));
        (o.options || []).forEach((opt) => { const label = typeof opt === 'string' ? opt : opt.label; const value = typeof opt === 'string' ? opt : (opt.value !== undefined ? opt.value : opt.label); const b = el('button', 'edge-sheet-btn' + (opt.danger ? ' danger' : ''), label); b.type = 'button'; b.addEventListener('click', () => done(value)); box.appendChild(b); });
        const c = el('button', 'edge-sheet-btn cancel', o.cancel || 'Cancel'); c.type = 'button'; c.addEventListener('click', () => done(null)); box.appendChild(c);
        root.addEventListener('click', (e) => { if (e.target === root) done(null); });
        root.appendChild(box);
      });
    },
    toast(message, o = {}) {
      let host = document.querySelector('.edge-toasts');
      if (!host) { host = el('div', 'edge-toasts'); host.setAttribute('aria-live', 'polite'); document.body.appendChild(host); }
      host.classList.toggle('top', o.position === 'top');
      const t = el('div', 'edge-toast ' + (o.tone || ''), message);
      host.appendChild(t);
      requestAnimationFrame(() => t.classList.add('on'));
      setTimeout(() => { t.classList.remove('on'); setTimeout(() => t.remove(), 200); }, o.duration || 2500);
    },
  };

  /* ------------------------------------------------------------ safe area, assets */
  function safeArea() {
    let r = null;
    if (global.KreftBars && global.KreftBars.getInsets) {
      try {
        const parts = String(global.KreftBars.getInsets()).split(',').map((v) => parseFloat(v) || 0);
        if (parts.length === 4 && parts.some((v) => v > 0)) r = { top: parts[0], right: parts[1], bottom: parts[2], left: parts[3] };
      } catch (_) {}
    }
    if (!r) {
      const probe = el('div', 'edge-safe-probe');
      document.body.appendChild(probe);
      const cs = getComputedStyle(probe);
      const n = (v) => parseFloat(v) || 0;
      r = { top: n(cs.paddingTop), right: n(cs.paddingRight), bottom: n(cs.paddingBottom), left: n(cs.paddingLeft) };
      probe.remove();
    }
    const root = document.documentElement.style;
    ['top', 'right', 'bottom', 'left'].forEach((k) => root.setProperty('--edge-safe-' + k, r[k] + 'px'));
    return r;
  }
  const asset = (p) => { try { return new URL(String(p).replace(/^\//, ''), document.baseURI).href; } catch (_) { return p; } };

  /* ------------------------------------------------------------ cheap scrolling
     A backdrop blur (the glass bars) is re-painted for every pixel the page moves. While a finger is on the screen
     the page only needs the tint, so `html.edge-scrolling` drops the blur and it comes back when the scroll stops.
     One passive listener for the whole app; nothing is added per component. */
  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    let idleTimer = 0
    let marked = false
    const markScrolling = () => {
      const root = document.documentElement
      if (!marked) { root.classList.add('edge-scrolling'); marked = true }
      if (idleTimer) window.clearTimeout(idleTimer)
      idleTimer = window.setTimeout(() => { idleTimer = 0; marked = false; root.classList.remove('edge-scrolling') }, 160)
    }
    document.addEventListener('scroll', markScrolling, { passive: true, capture: true })
    window.addEventListener('touchmove', markScrolling, { passive: true })
    window.addEventListener('wheel', markScrolling, { passive: true })
  }

  /* ------------------------------------------------------------ icons */
  // 24x24 outline paths. Add your own: Kreftjs.edgeIcons.add('logo', 'M2 2h20v20H2z')
  const paths = {
    home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-5-5', user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
    users: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2 20c0-3.5 3-5 7-5s7 1.5 7 5M17 4.5a3.5 3.5 0 010 7M18 15c2.5.5 4 2 4 5',
    settings: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4', menu: 'M4 6h16M4 12h16M4 18h16', back: 'M19 12H5M11 6l-6 6 6 6', close: 'M6 6l12 12M18 6L6 18',
    plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', check: 'M5 12l5 5 9-10', 'chevron-right': 'M9 6l6 6-6 6', 'chevron-left': 'M15 6l-6 6 6 6', 'chevron-down': 'M6 9l6 6 6-6', 'chevron-up': 'M6 15l6-6 6 6',
    bell: 'M6 17v-6a6 6 0 1112 0v6l2 2H4zM10 21a2 2 0 004 0', heart: 'M12 20s-8-5-8-11a4.5 4.5 0 018-2.5A4.5 4.5 0 0120 9c0 6-8 11-8 11z',
    star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z', grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', list: 'M8 6h12M8 12h12M8 18h12M4 6h0M4 12h0M4 18h0',
    info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v6M12 7.5h0', warning: 'M12 3l10 18H2zM12 10v5M12 18h0', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
    share: 'M12 15V3M7 8l5-5 5 5M5 13v7h14v-7', camera: 'M4 8h3l2-3h6l2 3h3v12H4zM12 17a4 4 0 100-8 4 4 0 000 8z', mail: 'M3 6h18v12H3zM3 7l9 7 9-7', lock: 'M6 11h12v10H6zM8 11V8a4 4 0 018 0v3',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z', download: 'M12 3v12M7 10l5 5 5-5M5 21h14', upload: 'M12 21V9M7 14l5-5 5 5M5 3h14',
    refresh: 'M20 11a8 8 0 10-2 5.5M20 4v7h-7', more: 'M5 12h0M12 12h0M19 12h0', bookmark: 'M6 3h12v18l-6-4-6 4z', calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2',
    pin: 'M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11zM12 12a2 2 0 100-4 2 2 0 000 4z', image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9h0', file: 'M6 3h8l4 4v14H6zM14 3v4h4', folder: 'M3 6h7l2 2h9v11H3z',
    wifi: 'M2 9a15 15 0 0120 0M5 13a10 10 0 0114 0M8.5 16.5a5 5 0 017 0M12 20h0', battery: 'M3 8h16v8H3zM21 11v2M6 11v2',
    sun: 'M12 16a4 4 0 100-8 4 4 0 000 8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5', moon: 'M20 14A8 8 0 0110 4a8 8 0 1010 10z',
    logout: 'M10 4H4v16h6M15 8l4 4-4 4M19 12H9', navigation: 'M3 11l18-8-8 18-2-8z', copy: 'M8 8h12v12H8zM4 16V4h12', link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',
    play: 'M7 4l13 8-13 8z', pause: 'M7 4h4v16H7zM13 4h4v16h-4z', cart: 'M3 4h3l3 12h10l2-8H7M10 20h0M18 20h0', 'shopping-bag': 'M6 7h12l1 13H5L6 7zM9 7V6a3 3 0 016 0v1', bag: 'M6 7h12l1 13H5L6 7zM9 7V6a3 3 0 016 0v1', chart: 'M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3', book: 'M5 4h10a4 4 0 014 4v12H9a4 4 0 01-4-4zM9 8h6',
    phone: 'M7 3h10v18H7zM11 18h2', code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16',
    'eye-off': 'M3 3l18 18M10.6 5.2A9.8 9.8 0 0112 5c6 0 10 7 10 7a17 17 0 01-3 3.7M6.5 6.6C3.8 8.4 2 12 2 12s4 7 10 7a9.6 9.6 0 004.3-1M9.9 9.9a3 3 0 004.2 4.2', filter: 'M3 5h18l-7 8v6l-4 2v-8z', send: 'M21 3L3 10.5l7 3 3 7zM10 13.5L21 3',
    message: 'M4 5h16v11H9l-5 4z', globe: 'M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
    zap: 'M13 2L4 14h7l-1 8 9-12h-7z', tag: 'M3 12V4h8l10 10-8 8zM7.5 8.5h0', help: 'M12 21a9 9 0 100-18 9 9 0 000 18zM9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1.2-1.5 2.5M12 17h0',
    card: 'M3 6h18v12H3zM3 10h18M7 15h3', 'check-circle': 'M12 21a9 9 0 100-18 9 9 0 000 18zM8 12l3 3 5-6',
  };
  K.edgeIcons = { paths, add(name, d) { paths[name] = d; }, has: (n) => Object.prototype.hasOwnProperty.call(paths, n) };

  /* ------------------------------------------------------------ the edge store: the top bar and the bottom bar */
  // Change it anywhere: edge.setTop({ title: 'Cart', bg: '#111', color: '#fff' })   edge.setBottom({ labels: 'never' })
  //   edge.setBg('#f4f1ea')   edge.setTheme({ bg: '#f4f1ea', accent: '#fb5f02', topBg: '#131c16', topFg: '#fff' })   edge.reset()
  const THEME_KEYS = {
    bg: ['--background', '--edge-bg'],
    background: ['--background', '--edge-bg'],
    fg: ['--foreground', '--edge-fg'],
    color: ['--foreground', '--edge-fg'],
    card: ['--card', '--edge-card'],
    surface: ['--edge-surface'],
    border: ['--border', '--edge-border'],
    accent: ['--primary', '--edge-accent', '--edge-brand'],
    accentSoft: ['--edge-accent-soft'],
    topBg: ['--edge-top-bg'],
    topFg: ['--edge-top-fg'],
    topColor: ['--edge-top-fg'],
    topBorder: ['--edge-top-border'],
    bottomBg: ['--edge-bottom-bg'],
    bottomFg: ['--edge-bottom-fg'],
    bottomColor: ['--edge-bottom-fg'],
    bottomActive: ['--edge-bottom-active'],
    bottomIndicator: ['--edge-bottom-indicator'],
    bottomBorder: ['--edge-bottom-border'],
  };
  const defaults = () => ({
    bg: '',
    top: { show: true, title: '', subtitle: '', back: 'auto', glass: false, bg: '', color: '', border: true, borderColor: '', height: 0, center: false, elevated: false, left: [], right: [], blur: false, large: false, loading: false },
    bottom: { show: true, items: [], glass: false, bg: '', color: '', active: '', activeColor: '', indicatorColor: '', borderColor: '', indicator: 'pill', variant: '', labels: 'always', border: true, height: 0, floating: false, blur: false, haptics: true },
    menu: { open: false, glass: true, title: '', subtitle: '', avatar: '', items: null, bg: '', color: '', activeColor: '', indicatorColor: '', borderColor: '' },
  });
  // The glass covers any bar colour, and the layout starts both bars on glass. So a colour a page gives a bar
  // turns that bar's glass off, or it would never show. Asking for glass in the same call keeps it.
  const showBarColour = (bar) => (bar.bg && bar.glass === undefined ? { ...bar, glass: false } : bar);
  // edge.setup({ glass, top }) asks for glass on every bar, so the bar keeps it even under a colour
  const withSetupGlass = (bar, glass) => (glass !== undefined && bar.glass === undefined ? { ...bar, glass } : bar);
  const currentPath = () => (global.location ? global.location.pathname : '');
  const markPage = (o) => { if (!o || !o.__fromLayout) edge.__pagePath = currentPath(); };
  const initialDisplay = () => {
    try { return display.info(); } catch (_) { return { formFactor: 'phone', sizeClass: 'compact', folded: false, unfolded: false, dualScreen: false }; }
  };
  const d0 = initialDisplay();
  const edge = K.store('edge', {
    ...defaults(),
    __pagePath: '',
    formFactor: d0.formFactor || 'phone',
    sizeClass: d0.sizeClass || 'compact',
    isPhone: d0.formFactor !== 'tablet',
    isTablet: d0.formFactor === 'tablet',
    isFolded: Boolean(d0.folded),
    isUnfolded: Boolean(d0.unfolded),
    isDualScreen: Boolean(d0.dualScreen),
    title(t, sub) { markPage(); this.top.title = t == null ? '' : String(t); if (sub !== undefined) this.top.subtitle = sub == null ? '' : String(sub); },
    toast(message, toneOrOpts) {
      const opts = typeof toneOrOpts === 'string' ? { tone: toneOrOpts } : (toneOrOpts || {});
      return dialog.toast(String(message == null ? '' : message), opts);
    },
    buzz(kind) {
      if (kind === 'success' || kind === 'warning' || kind === 'error') return haptics.notification(kind);
      if (kind === 'light' || kind === 'medium' || kind === 'heavy') return haptics.impact(kind);
      return haptics.selection();
    },
    // the same jobs in everyday words, so a page reads like a sentence: edge.say('Saved'), edge.ask('Delete?')
    say(message, toneOrOpts) { return this.toast(message, toneOrOpts); },
    ask(question, opts) { return dialog.confirm(String(question == null ? '' : question), opts || {}); },
    go(to) { const r = K.currentRouter && K.currentRouter(); if (r && r.go) return r.go(String(to)); },
    back() {
      if (K.native && typeof K.native.back === 'function') return K.native.back();
      if (global.history && global.history.length > 1) global.history.back();
    },
    setBg(color) { markPage(); this.bg = color || ''; },
    setTop(o) {
      if (!o) return;
      markPage(o);
      const next = showBarColour({ ...o });
      delete next.__fromLayout;
      // the layout shows one button at the start of the bar: a page that asks for the menu gets it instead of the
      // automatic back arrow. A page that asks for both (back: true) keeps its back arrow.
      if (next.menu && next.back === undefined) next.back = false;
      if (next.menu || next.logo) {
        const left = Array.isArray(next.left) ? next.left.slice() : [];
        if (next.logo && !left.some((b) => b && b.id === 'logo')) {
          const logoSrc = next.logo;
          left.unshift({ id: 'logo', src: logoSrc, label: next.title || 'Home', onTap: () => { const r = K.currentRouter && K.currentRouter(); if (r) r.go('/'); } });
        }
        if (next.menu && !left.some((b) => b && b.id === 'menu')) {
          left.unshift({ id: 'menu', icon: 'menu', label: 'Menu', onTap: () => edge.openMenu() });
        }
        next.left = left;
        delete next.menu;
        delete next.logo;
      }
      Object.assign(this.top, next);
    },
    setBottom(o) { if (!o) return; markPage(o); const next = showBarColour({ ...o }); delete next.__fromLayout; Object.assign(this.bottom, next); },
    // one line for the whole app: an Apple-glass top bar, bottom bar and drawer (true | 'thin' | 'thick')
    setGlass(mode = true) { markPage(); this.top.glass = mode; this.bottom.glass = mode; this.menu.glass = mode; },
    setMenu(o) { if (!o) return; markPage(o); const next = { ...o }; delete next.__fromLayout; Object.assign(this.menu, next); },
    openMenu() { this.menu.open = true; },
    closeMenu() { this.menu.open = false; },
    toggleMenu() { this.menu.open = !this.menu.open; },
    setup(cfg) {
      if (!cfg) return;
      if (cfg.theme) this.setTheme(cfg.theme);
      if (cfg.bg !== undefined) this.setBg(cfg.bg);
      if (cfg.glass !== undefined) this.setGlass(cfg.glass);
      if (cfg.top) this.setTop(withSetupGlass(cfg.top, cfg.glass));
      if (cfg.bottom) this.setBottom(withSetupGlass(cfg.bottom, cfg.glass));
      if (cfg.menu) this.setMenu(cfg.menu);
    },
    setTheme(vars) {
      if (!vars || typeof document === 'undefined' || !document.documentElement) return;
      const rootStyle = document.documentElement.style;
      for (const [key, val] of Object.entries(vars)) {
        const cssVars = key.startsWith('--') ? [key] : (THEME_KEYS[key] || null);
        if (!cssVars) continue;
        for (const cssVar of cssVars) {
          if (val == null || val === '') rootStyle.removeProperty(cssVar);
          else rootStyle.setProperty(cssVar, String(val));
        }
      }
    },
    clearTheme() {
      if (typeof document === 'undefined' || !document.documentElement) return;
      const rootStyle = document.documentElement.style;
      for (const list of Object.values(THEME_KEYS)) {
        for (const cssVar of list) rootStyle.removeProperty(cssVar);
      }
    },
    reset() { const d = defaults(); this.bg = ''; Object.assign(this.top, d.top); Object.assign(this.bottom, { ...d.bottom, items: this.bottom.items }); Object.assign(this.menu, d.menu); },
    hideBars() { this.top.show = false; this.bottom.show = false; },
    showBars() { this.top.show = true; this.bottom.show = true; },
  });
  // Plain-English mobile shortcuts available in any .kreft action without `if (Kreftjs.native)` checks
  if (typeof global.toast === 'undefined') global.toast = (message, toneOrOpts) => edge.toast(message, toneOrOpts);
  if (typeof global.buzz === 'undefined') global.buzz = (kind) => edge.buzz(kind);
  // Keep reactive foldable/tablet/Apple Duo flags on `edge` synced whenever the screen folds, unfolds, or rotates
  try {
    display.onChange((d) => {
      if (!d) return;
      edge.formFactor = d.formFactor || 'phone';
      edge.sizeClass = d.sizeClass || 'compact';
      edge.isPhone = d.formFactor !== 'tablet';
      edge.isTablet = d.formFactor === 'tablet';
      edge.isFolded = Boolean(d.folded);
      edge.isUnfolded = Boolean(d.unfolded);
      edge.isDualScreen = Boolean(d.dualScreen);
    });
  } catch (_) {}

  /* ------------------------------------------------------------ the animated splash screen */
  // The native splash (made by kreft mobile:splash) covers the first moment only. As soon as the animated #edge-splash from index.html is painted
  // under it, the native one fades away (both have the same background, so there is no flash) and the animation plays. The animated one goes by
  // itself once the app is on the screen and minTime has passed. Change it before that:
  //   Kreftjs.native.splash.set({ minTime: 1500, anim: 'zoom' })     Kreftjs.native.splash.hide()
  let hiding = null;
  function isDarkModeActive() {
    const attr = document.documentElement && document.documentElement.getAttribute && document.documentElement.getAttribute('data-theme');
    if (attr === 'dark') return true;
    if (attr === 'light') return false;
    try {
      const saved = localStorage.getItem('kreft-theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    } catch (_) { /* storage unavailable */ }
    return Boolean(global.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  }
  function syncSplashSafeArea(e) {
    if (!e) return;
    const raw = splash.config.bg || e.getAttribute('data-bg') || '';
    if (raw && isDarkColor(raw) !== null) {
      system.statusBar({ color: raw, style: 'auto', overlay: true });
    } else {
      const dark = isDarkModeActive();
      system.statusBar({ color: dark ? '#111a16' : '#f4f1ea', style: dark ? 'light' : 'dark', overlay: true });
    }
  }
  function restoreAppSafeArea() {
    const shell = document.querySelector && document.querySelector('[data-edge-shell]');
    const raw = (edge && edge.top && edge.top.bg) || (shell && global.getComputedStyle && getComputedStyle(shell).backgroundColor) || (document.body && global.getComputedStyle && getComputedStyle(document.body).backgroundColor) || '';
    const fallback = (global.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) ? '#09090b' : '#f8fafc';
    const color = isDarkColor(raw) === null ? fallback : raw;
    system.statusBar({ color, style: 'auto', overlay: true });
  }
  const splash = {
    config: { minTime: 350, anim: '', src: '', bg: '', full: false }, // minTime: short minimum so the splash feels crisp and never stalls startup
    set(o) {
      Object.assign(splash.config, o || {});
      const e = document.getElementById('edge-splash');
      if (!e) return;
      if (splash.config.anim) e.setAttribute('data-anim', splash.config.anim);
      if (splash.config.full) e.setAttribute('data-full', 'true');
      if (splash.config.bg) e.style.background = splash.config.bg;
      if (splash.config.src) {
        let img = e.querySelector('.edge-splash-logo');
        if (!img) { img = el('img', 'edge-splash-logo'); img.alt = ''; e.insertBefore(img, e.firstChild); }
        img.src = splash.config.src;
        if (/\.gif(\?|#|$)/i.test(splash.config.src)) { img.classList.add('edge-splash-gif'); e.setAttribute('data-anim', 'gif'); }
      }
      syncSplashSafeArea(e);
    },
    show(o = {}) {
      hiding = null;
      let e = document.getElementById('edge-splash');
      if (!e) {
        e = el('div', 'edge-splash');
        e.id = 'edge-splash';
        e.setAttribute('data-web', 'true');
        e.setAttribute('data-anim', o.anim || (o.src && /\.gif(\?|#|$)/i.test(o.src) ? 'gif' : 'pulse'));
        const img = el('img', 'edge-splash-logo' + (o.src && /\.gif(\?|#|$)/i.test(o.src) ? ' edge-splash-gif' : ''));
        img.src = o.src || 'logo-mark.svg';
        img.alt = '';
        e.appendChild(img);
        e.appendChild(el('p', 'edge-splash-name', o.name != null ? o.name : ((K.env && K.env.PUBLIC_APP_NAME) || '')));
        document.body.appendChild(e);
      } else {
        e.classList.remove('leaving');
        e.setAttribute('data-web', 'true');
      }
      splash.set(o);
      if (o.duration || o.minTime) setTimeout(() => splash.hide(), o.duration || o.minTime);
    },
    hide() {
      if (hiding) return hiding;
      hiding = new Promise((resolve) => {
        system.hideSplash();
        const e = document.getElementById('edge-splash');
        if (!e) { restoreAppSafeArea(); return resolve(); }
        e.classList.add('leaving');
        setTimeout(() => { e.remove(); restoreAppSafeArea(); resolve(); }, 220);
      });
      return hiding;
    },
  };
  function autoSplash() {
    const e = document.getElementById('edge-splash');
    if (!e) return;
    if (platform() === 'web' && e.getAttribute('data-web') !== 'true') { e.remove(); return; } // a browser needs no splash
    const mt = Number(e.getAttribute('data-min-time'));
    if (mt > 0) splash.config.minTime = mt;
    const bg = e.getAttribute('data-bg');
    if (bg) e.style.background = bg;
    syncSplashSafeArea(e);
    const name = e.querySelector('.edge-splash-name');
    if (name && !name.textContent) name.textContent = (K.env && K.env.PUBLIC_APP_NAME) || '';
    // two frames later the animated splash is on the screen: now the native one may go, and the animation's minimum time starts
    const now = () => (global.performance ? performance.now() : Date.now());
    let shownAt = 0;
    const reveal = () => { shownAt = now(); system.hideSplash(); };
    if (global.requestAnimationFrame) requestAnimationFrame(() => requestAnimationFrame(reveal)); else reveal();
    const startedAt = now();
    const check = () => {
      const app = document.getElementById('app');
      const ready = app && app.children.length > 0 && shownAt && now() - shownAt >= splash.config.minTime;
      const timedOut = now() - startedAt > 4000;
      if (ready || timedOut) splash.hide(); // never stuck: gone after 4 seconds at most
      else setTimeout(check, 50);
    };
    setTimeout(check, 50);
  }

  /* ------------------------------------------------------------ prevent accidental pinch / double-tap zoom in mobile apps */
  function lockZoom() {
    if (!document.addEventListener) return;
    const stop = (e) => { if (e.cancelable) e.preventDefault(); };
    document.addEventListener('gesturestart', stop, { passive: false });
    document.addEventListener('gesturechange', stop, { passive: false });
    let lastTap = 0;
    document.addEventListener('touchend', (e) => {
      const now = Date.now();
      if (now - lastTap < 300 && e.touches && e.touches.length === 0) {
        const tag = e.target && e.target.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && e.cancelable) e.preventDefault();
      }
      lastTap = now;
    }, { passive: false });
  }

  /* ------------------------------------------------------------ tablet & foldable display awareness */
  function readViewportSegments() {
    const vp = global.viewport || global.visualViewport || global.screen;
    const raw = (global.viewport && global.viewport.segments) || (global.visualViewport && global.visualViewport.segments) || (vp && vp.segments);
    if (!raw || !raw.length) return [];
    return Array.from(raw).map((r) => ({
      left: Math.round(r.left || 0),
      top: Math.round(r.top || 0),
      width: Math.round(r.width || 0),
      height: Math.round(r.height || 0),
    }));
  }
  function computeHinge(segments) {
    if (segments.length < 2) return null;
    const first = segments[0];
    const second = segments[1];
    if (second.left >= first.left + first.width) {
      return {
        orientation: 'vertical',
        x: first.left + first.width,
        y: Math.min(first.top, second.top),
        width: Math.max(0, second.left - (first.left + first.width)),
        height: Math.max(first.height, second.height),
        pane1: first.width,
        pane2: second.width,
      };
    }
    if (second.top >= first.top + first.height) {
      return {
        orientation: 'horizontal',
        x: Math.min(first.left, second.left),
        y: first.top + first.height,
        width: Math.max(first.width, second.width),
        height: Math.max(0, second.top - (first.top + first.height)),
        pane1: first.height,
        pane2: second.height,
      };
    }
    return null;
  }
  function readPosture(hinge) {
    const dp = global.navigator && global.navigator.devicePosture;
    if (dp && typeof dp.type === 'string') return dp.type;
    try {
      if (global.matchMedia && global.matchMedia('(device-posture: folded)').matches) return 'folded';
    } catch (_) { /* media query unsupported */ }
    return hinge ? 'folded' : 'continuous';
  }
  function readDisplayState() {
    const width = Math.round(global.innerWidth || (global.screen && global.screen.width) || 0);
    const height = Math.round(global.innerHeight || (global.screen && global.screen.height) || 0);
    const segments = readViewportSegments();
    const hinge = computeHinge(segments);
    const posture = readPosture(hinge);
    const dualScreen = Boolean(hinge);
    const minSide = Math.min(width, height);
    const maxSide = Math.max(width, height);
    const unfolded = dualScreen || (minSide >= 600 && maxSide > 0 && (maxSide / minSide) <= 1.5);
    const sizeClass = width >= 840 ? 'expanded' : width >= 600 ? 'medium' : 'compact';
    const formFactor = (width >= 768 || minSide >= 600 || dualScreen) ? 'tablet' : 'phone';
    return {
      width,
      height,
      orientation: width >= height ? 'landscape' : 'portrait',
      formFactor,
      sizeClass,
      posture,
      folded: posture === 'folded',
      unfolded,
      dualScreen,
      segments,
      hinge,
    };
  }
  let lastDisplayKey = '';
  let lastPostureKey = '';
  function syncDisplay() {
    const info = readDisplayState();
    const docEl = document.documentElement;
    if (docEl && docEl.setAttribute) {
      docEl.setAttribute('data-edge-form', info.formFactor);
      docEl.setAttribute('data-edge-size', info.sizeClass);
      docEl.setAttribute('data-edge-posture', info.posture);
      docEl.setAttribute('data-edge-unfolded', info.unfolded ? 'true' : 'false');
      docEl.setAttribute('data-edge-dual', info.hinge ? info.hinge.orientation : 'none');
    }
    if (docEl && docEl.style) {
      const h = info.hinge;
      docEl.style.setProperty('--edge-hinge-width', (h && h.orientation === 'vertical' ? h.width : 0) + 'px');
      docEl.style.setProperty('--edge-hinge-height', (h && h.orientation === 'horizontal' ? h.height : 0) + 'px');
      docEl.style.setProperty('--edge-pane-1', h ? h.pane1 + 'px' : '1fr');
      docEl.style.setProperty('--edge-pane-2', h ? h.pane2 + 'px' : '1fr');
    }
    const displayKey = [info.formFactor, info.sizeClass, info.orientation, info.posture, info.hinge ? info.hinge.orientation + ':' + info.hinge.width + 'x' + info.hinge.height : 'none'].join('|');
    const postureKey = info.posture + '|' + (info.hinge ? info.hinge.orientation : 'none');
    if (lastDisplayKey && displayKey !== lastDisplayKey) emit('displaychange', info);
    if (lastPostureKey && postureKey !== lastPostureKey) emit('posturechange', info);
    lastDisplayKey = displayKey;
    lastPostureKey = postureKey;
    return info;
  }
  const display = {
    info: readDisplayState,
    refresh: syncDisplay,
    isTablet: () => readDisplayState().formFactor === 'tablet',
    isPhone: () => readDisplayState().formFactor === 'phone',
    isFolded: () => readDisplayState().folded,
    isUnfolded: () => readDisplayState().unfolded,
    isDualScreen: () => readDisplayState().dualScreen,
    sizeClass: () => readDisplayState().sizeClass,
    posture: () => readDisplayState().posture,
    hinge: () => readDisplayState().hinge,
    onChange: (fn) => on('displaychange', fn),
  };

  /* ------------------------------------------------------------ start */
  const N = { platform, isNative, isDesktop: system.isDesktop, isWeb: system.isWeb, isDarkColor, dir: system.dir, setDir: system.setDir, isRtl: system.isRtl, plugin: call, device, display, haptics, file, system, splash, position, camera, biometrics, scanner, notifications, secure, browser, api, db, sqlite: db, map, permissions, dialog, on, emit, pushBack, back: handleBack, safeArea, asset, edge };
  K.native = N;

  function start() {
    document.documentElement.classList.add('platform-' + platform());
    initDir();
    safeArea();
    syncDisplay();
    lockZoom();
    const onViewportChange = () => { safeArea(); syncDisplay(); };
    global.addEventListener('resize', onViewportChange);
    global.addEventListener('orientationchange', () => setTimeout(onViewportChange, 200));
    if (global.navigator && global.navigator.devicePosture && global.navigator.devicePosture.addEventListener) {
      global.navigator.devicePosture.addEventListener('change', syncDisplay);
    }
    if (isNative()) listen('App', 'backButton', handleBack); // the Android back button: close a sheet first, then go back, then leave the app
    autoSplash();
    // a phone app ships its own files; a service worker left by an older build would keep serving old ones
    if (isNative() && global.navigator && navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
      navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
      if (global.caches && caches.keys) caches.keys().then((ks) => ks.forEach((k) => caches.delete(k))).catch(() => {});
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : globalThis);
