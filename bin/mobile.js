/*
 * Mobile apps (iOS and Android) for Kreft, with Capacitor.
 *
 *   kreft mobile:init            add Capacitor to this project (capacitor.config.json, package.json entries)
 *   kreft mobile:build [--android|--ios] [--api-url https://…]
 *                                build the site (relative base, PWA files), then `cap add` (first time) and `cap sync`
 *   kreft mobile:open [--android|--ios]    open Android Studio or Xcode
 *   kreft mobile:dev [--android|--ios]     run on a device or emulator with the dev server (live reload)
 *   kreft mobile:help
 *
 * The backend does not run inside the phone: --api-url sets the server the app talks to (written to .env
 * as PUBLIC_API_URL before the build). In the app: Kreftjs.api.setup({ base: Kreftjs.env.PUBLIC_API_URL, token: … }).
 */
const fs = require('fs');
const path = require('path');
const { start: spawn } = require('./win-spawn.js');

const CAP = '^7.0.0';
// Slim core native plugins for fast, lightweight APKs. Heavy/optional plugins install on demand with: kreft mobile:plugin <name>
const PLUGINS = ['app', 'device', 'haptics', 'network', 'status-bar', 'splash-screen', 'keyboard'];
// optional native plugins installable on demand with: kreft mobile:plugin <name>
const OPTIONAL_PLUGINS = {
  camera: { pkg: '@capacitor/camera', ver: CAP, desc: 'Native camera & photo library (Kreftjs.native.camera)' },
  location: { pkg: '@capacitor/geolocation', ver: CAP, desc: 'Native GPS location (Kreftjs.native.position)' },
  filesystem: { pkg: '@capacitor/filesystem', ver: CAP, desc: 'Native device file storage (Kreftjs.native.file)' },
  browser: { pkg: '@capacitor/browser', ver: CAP, desc: 'Native Custom Tabs / SFSafariViewController (Kreftjs.native.browser)' },
  share: { pkg: '@capacitor/share', ver: CAP, desc: 'Native OS share sheet (Kreftjs.native.system.share)' },
  clipboard: { pkg: '@capacitor/clipboard', ver: CAP, desc: 'Native clipboard copy/paste (Kreftjs.native.system.copy)' },
  notifications: { pkg: '@capacitor/local-notifications', ver: CAP, desc: 'Local scheduled notifications (Kreftjs.native.notifications)' },
  push: { pkg: '@capacitor/push-notifications', ver: CAP, desc: 'Push notifications via FCM / APNs (Kreftjs.native.notifications.registerPush)' },
  biometrics: { pkg: '@capgo/capacitor-native-biometric', ver: '^7.0.0', desc: 'Face ID / Touch ID / Fingerprint (Kreftjs.native.biometrics)' },
  scanner: { pkg: '@capacitor/barcode-scanner', ver: '^2.0.0', desc: 'Native QR & barcode scanner (Kreftjs.native.scanner)' },
  secure: { pkg: 'capacitor-secure-storage-plugin', ver: '^0.12.0', desc: 'Keychain / EncryptedSharedPreferences (Kreftjs.native.secure)' },
  sqlite: { pkg: '@capacitor-community/sqlite', ver: '^7.0.0', desc: 'Native SQLite database with first-time migrations (Kreftjs.native.db)' },
  maps: { pkg: '@capacitor/google-maps', ver: CAP, desc: 'Native Google Maps SDK (Kreftjs.native.map)' },
};

// Native permissions required by each plugin (written safely to AndroidManifest.xml and Info.plist)
const PLUGIN_PERMISSIONS = {
  camera: {
    android: ['android.permission.CAMERA', 'android.permission.READ_MEDIA_IMAGES'],
    ios: {
      NSCameraUsageDescription: 'This app uses the camera to take photos.',
      NSPhotoLibraryUsageDescription: 'This app accesses your photo library to pick images.',
      NSPhotoLibraryAddUsageDescription: 'This app saves photos to your photo library.',
    },
  },
  scanner: {
    android: ['android.permission.CAMERA'],
    ios: { NSCameraUsageDescription: 'This app uses the camera to scan QR codes and barcodes.' },
  },
  location: {
    android: ['android.permission.ACCESS_FINE_LOCATION', 'android.permission.ACCESS_COARSE_LOCATION'],
    ios: { NSLocationWhenInUseUsageDescription: 'This app uses your location to show nearby results and maps.' },
  },
  maps: {
    android: ['android.permission.ACCESS_FINE_LOCATION', 'android.permission.ACCESS_COARSE_LOCATION'],
    ios: { NSLocationWhenInUseUsageDescription: 'This app uses your location on the map.' },
  },
  biometrics: {
    android: ['android.permission.USE_BIOMETRIC'],
    ios: { NSFaceIDUsageDescription: 'This app uses Face ID to protect your account.' },
  },
  notifications: {
    android: ['android.permission.POST_NOTIFICATIONS'],
    ios: {},
  },
  push: {
    android: ['android.permission.POST_NOTIFICATIONS'],
    ios: {},
  },
};

function syncPermissions(root, names = []) {
  const added = { android: [], ios: [] };
  const androidPerms = new Set();
  const iosKeys = {};
  for (const raw of names) {
    const entry = PLUGIN_PERMISSIONS[String(raw || '').toLowerCase()];
    if (!entry) continue;
    for (const p of entry.android || []) androidPerms.add(p);
    for (const [k, v] of Object.entries(entry.ios || {})) if (!iosKeys[k]) iosKeys[k] = v;
  }

  // Android: insert missing <uses-permission> tags right before <application
  const manifestPath = path.join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
  if (androidPerms.size && fs.existsSync(manifestPath)) {
    let xml = fs.readFileSync(manifestPath, 'utf8');
    const missing = [];
    for (const perm of androidPerms) {
      if (!xml.includes(perm)) {
        missing.push(`    <uses-permission android:name="${perm}" />`);
        added.android.push(perm);
      }
    }
    if (missing.length && /<application\b/.test(xml)) {
      xml = xml.replace(/([ \t]*<application\b)/, missing.join('\n') + '\n$1');
      fs.writeFileSync(manifestPath, xml);
    }
  }

  // iOS: insert missing NS*UsageDescription keys before closing </dict>
  const plistPath = path.join(root, 'ios', 'App', 'App', 'Info.plist');
  if (Object.keys(iosKeys).length && fs.existsSync(plistPath)) {
    let plist = fs.readFileSync(plistPath, 'utf8');
    const missing = [];
    for (const [key, desc] of Object.entries(iosKeys)) {
      if (!plist.includes(`<key>${key}</key>`)) {
        missing.push(`\t<key>${key}</key>\n\t<string>${desc}</string>`);
        added.ios.push(key);
      }
    }
    if (missing.length && /<\/dict>/.test(plist)) {
      const lastIdx = plist.lastIndexOf('</dict>');
      plist = plist.slice(0, lastIdx) + missing.join('\n') + '\n' + plist.slice(lastIdx);
      fs.writeFileSync(plistPath, plist);
    }
  }
  return added;
}

function syncInstalledPermissions(root) {
  const pkg = readPkg(root);
  const deps = { ...((pkg && pkg.dependencies) || {}), ...((pkg && pkg.devDependencies) || {}) };
  const names = ['camera', 'biometrics', 'notifications'];
  if (deps['@capacitor/geolocation']) names.push('location');
  for (const [name, info] of Object.entries(OPTIONAL_PLUGINS)) {
    if (deps[info.pkg]) names.push(name);
  }
  return syncPermissions(root, names);
}

function projectRoot(start = process.cwd()) {
  const lay = require('./layout.js').layout(start);
  return lay.split ? lay.project : start;
}

function readPkg(root) {
  try { return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')); } catch (_) { return null; }
}

// an app id like com.example.myapp, from the package name
function appId(name) {
  const slug = String(name || 'app').replace(/^@[^/]+\//, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  return 'com.example.' + (/^[a-z]/.test(slug) ? slug : 'app' + slug);
}

function configFor(root) {
  const pkg = readPkg(root) || {};
  const name = pkg.productName || pkg.name || path.basename(root);
  return {
    appId: appId(pkg.name || name),
    appName: String(name),
    webDir: 'dist',
    server: { androidScheme: 'https' },
    android: { adjustMarginsForEdgeToEdge: 'force' }, // Android 15+ draws apps under the status bar: keep the page below it; values/ & values-night/ styles.xml colour the strips
  };
}

// the mobile commands change package.json and write files, so they only run inside a Kreft app (one with an index.html)
function requireApp(dir) {
  const lay = require('./layout.js').layout(dir);
  const pkg = readPkg(dir);
  const isFramework = pkg && pkg.name === 'kreftjs' && fs.existsSync(path.join(dir, 'kreftjs.js')) && fs.existsSync(path.join(dir, 'bin', 'kreftjs.js'));
  if (isFramework || !fs.existsSync(path.join(lay.frontend, 'index.html'))) {
    console.error(`\n  This folder is not a Kreft app${isFramework ? ' (it is the Kreft framework itself)' : ' (no index.html here)'}:\n      ${dir}\n\n  Go into your app first, or make one:\n      kreft new my-app --mobile\n      cd my-app\n`);
    process.exit(1);
  }
}

// a short mobile section in the project's own README, so the next person knows the commands (added once)
function addReadmeSection(root) {
  const file = path.join(root, 'README.md');
  if (!fs.existsSync(file)) return;
  const txt = fs.readFileSync(file, 'utf8');
  if (/^## Mobile app/m.test(txt)) return;
  fs.appendFileSync(file, `${txt.endsWith('\n') ? '' : '\n'}
## Mobile app (iOS and Android)

\`\`\`bash
npm install
kreft mobile:run --android       # builds, installs and starts the app on an emulator or phone (--ios on a Mac)
kreft mobile:dev --android       # live reload, and the first-run setup (APP_KEY, storage link, migrations)
kreft mobile:setup               # the first-run setup alone
kreft mobile:icons logo.png      # the app icon (a 1024x1024 PNG);  kreft mobile:splash splash.png  for the splash screen
\`\`\`

The backend does not run inside the phone: build with \`--api-url https://your-server\` (for the Android emulator, \`http://10.0.2.2:8000\`).
Open \`/edge\` in the app to see every phone component. Everything is explained in the docs: https://kreftjs.com/docs#mobile-apps-ios-and-android
`);
}

function init(target) {
  const root = typeof target === 'string' ? target : projectRoot();
  if (typeof target !== 'string') requireApp(root); // kreft new passes its own new folder
  const cfgFile = path.join(root, 'capacitor.config.json');
  if (!fs.existsSync(cfgFile)) {
    fs.writeFileSync(cfgFile, JSON.stringify(configFor(root), null, 2) + '\n');
    console.log('  Wrote capacitor.config.json');
  }
  const pkgFile = path.join(root, 'package.json');
  const pkg = readPkg(root);
  if (pkg) {
    pkg.dependencies = { ...pkg.dependencies };
    pkg.devDependencies = { ...pkg.devDependencies };
    pkg.scripts = { ...pkg.scripts };
    let changed = false;
    const need = (obj, k, v) => { if (!obj[k]) { obj[k] = v; changed = true; } };
    need(pkg.dependencies, '@capacitor/core', CAP);
    need(pkg.dependencies, '@capacitor/android', CAP);
    need(pkg.dependencies, '@capacitor/ios', CAP);
    for (const n of PLUGINS) need(pkg.dependencies, '@capacitor/' + n, CAP);
    need(pkg.devDependencies, '@capacitor/cli', CAP);
    need(pkg.scripts, 'mobile:build', 'kreft mobile:build');
    need(pkg.scripts, 'mobile:android', 'kreft mobile:build --android');
    need(pkg.scripts, 'mobile:ios', 'kreft mobile:build --ios');
    if (changed) { fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n'); console.log('  Added Capacitor to package.json. Run:  npm install'); }
  }
  addReadmeSection(root);
  const ignore = path.join(root, '.gitignore');
  if (fs.existsSync(ignore)) {
    const txt = fs.readFileSync(ignore, 'utf8');
    const add = ['android/app/build', 'ios/App/Pods', 'ios/App/build'].filter((l) => !txt.includes(l));
    if (add.length) fs.appendFileSync(ignore, (txt.endsWith('\n') ? '' : '\n') + add.join('\n') + '\n');
  }
  // the UI kit (edge components, Kreftjs.native, edge.css). kreft new --mobile asks for the layout and gallery as well.
  if (typeof target !== 'string') { try { require('./mobile-ui.js').install(root, {}); } catch (e) { console.warn('  Could not add the phone UI kit: ' + e.message); } }
  console.log('\n  Mobile support is ready. Next:\n    npm install\n    kreft mobile:build --android --api-url https://your-server.example\n');
}

function platforms(args) {
  const p = ['android', 'ios'].filter((x) => args.includes('--' + x));
  return p;
}

function setApiUrl(root, url) {
  if (!/^https?:\/\/[^\s]+$/i.test(url)) { console.error('  --api-url must be a full address, like https://api.example.com'); process.exit(1); }
  const file = path.join(root, '.env');
  let txt = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const line = 'PUBLIC_API_URL=' + url;
  txt = /^PUBLIC_API_URL=.*$/m.test(txt) ? txt.replace(/^PUBLIC_API_URL=.*$/m, line) : txt + (txt && !txt.endsWith('\n') ? '\n' : '') + line + '\n';
  fs.writeFileSync(file, txt);
  console.log('  PUBLIC_API_URL=' + url + ' (in .env)');
  // A PUBLIC_API_URL set in the terminal would win over .env when the site is built. The address given on the command line is the one to use.
  if (process.env.PUBLIC_API_URL && process.env.PUBLIC_API_URL !== url) console.log(`  Note: this terminal has PUBLIC_API_URL=${process.env.PUBLIC_API_URL}. The address you gave is used instead.`);
  process.env.PUBLIC_API_URL = url;
}

// Capacitor 7 projects use Gradle 8.11: it needs Java 21 to build Android, and cannot start on Java 24 or newer
// ("Unsupported class file major version 69"). An older Java fails with "invalid source release: 21".
// So Android commands run with a Java from 21 to 23: the current one if it fits, else one found on this computer.
const JAVA_MIN = 21, JAVA_MAX = 23;
const javaFits = (n) => n >= JAVA_MIN && n <= JAVA_MAX;
function javaMajor(home) {
  const bin = home ? path.join(home, 'bin', process.platform === 'win32' ? 'java.exe' : 'java') : 'java';
  const r = require('child_process').spawnSync(bin, ['-version'], { encoding: 'utf8' });
  const m = /version "(\d+)(?:\.(\d+))?/.exec((r.stderr || '') + (r.stdout || ''));
  return m ? (m[1] === '1' ? Number(m[2]) : Number(m[1])) : 0;
}
function javaHomes() {
  const home = require('os').homedir();
  const out = [];
  // Java 21 that Gradle downloaded for itself, then installed JDKs, then the Java inside Android Studio
  const jdks = path.join(home, '.gradle', 'jdks');
  const dirs = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(d, e.name)); } catch (_) { return []; } };
  for (const vendor of dirs(jdks)) for (const jdk of dirs(vendor)) for (const sub of ['Contents/Home', '']) out.push(path.join(jdk, sub));
  if (process.platform === 'darwin') {
    for (const v of ['21', '22', '23']) {
      const r = require('child_process').spawnSync('/usr/libexec/java_home', ['-v', v], { encoding: 'utf8' });
      if (r.status === 0 && r.stdout.trim()) out.push(r.stdout.trim());
    }
  }
  out.push('/usr/lib/jvm/java-21-openjdk-amd64', '/usr/lib/jvm/java-21-openjdk', '/usr/lib/jvm/temurin-21-jdk-amd64',
    'C:\\Program Files\\Eclipse Adoptium\\jdk-21', 'C:\\Program Files\\Java\\jdk-21');
  out.push('/Applications/Android Studio.app/Contents/jbr/Contents/Home', 'C:\\Program Files\\Android\\Android Studio\\jbr',
    '/opt/android-studio/jbr', path.join(home, 'android-studio', 'jbr'));
  return out;
}
function findJava21() {
  return javaHomes().find((c) => fs.existsSync(path.join(c, 'bin')) && javaFits(javaMajor(c))) || null;
}
// Write org.gradle.java.home into android/gradle.properties, so Gradle uses a fitting Java from any terminal and from Android Studio,
// whatever JAVA_HOME says. Never changes a line the person wrote.
// The strips behind the status bar and the gesture bar show the Android window background (white by default): make it dark, like the bars.
// Only added once: if you set your own android:windowBackground in styles.xml it is left alone.
function darkWindowBackground(root, color = '#111827') {
  const f = path.join(root, 'android', 'app', 'src', 'main', 'res', 'values', 'styles.xml');
  if (!fs.existsSync(f)) return false;
  const x = fs.readFileSync(f, 'utf8');
  if (x.includes('android:windowBackground')) return false;
  const y = x.replace(/(<style name="AppTheme\.NoActionBar"[^>]*>)/, `$1\n        <item name="android:windowBackground">${color}</item>`);
  if (y === x) return false;
  fs.writeFileSync(f, y);
  return true;
}
function findMainActivity(dir) {
  if (!fs.existsSync(dir)) return null;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { const r = findMainActivity(p); if (r) return r; }
    else if (e.name === 'MainActivity.java') return p;
  }
  return null;
}
function patchMainActivityBars(root) {
  const file = findMainActivity(path.join(root, 'android', 'app', 'src', 'main', 'java'));
  if (!file) return false;
  const src = fs.readFileSync(file, 'utf8');
  const isDefault = /public class MainActivity extends BridgeActivity\s*\{\s*\}/.test(src);
  const isOldKreft = src.includes('KreftBars') && !src.includes('LAYER_TYPE_SOFTWARE');
  if (!isDefault && !isOldKreft) return false;
  const pkg = (/^package\s+[^;]+;/m.exec(src) || ['package com.example.app;'])[0];
  fs.writeFileSync(file, `${pkg}

import android.Manifest;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;

public class MainActivity extends BridgeActivity {
    private static final int REQ_RUNTIME_PERM = 7401;
    private volatile int safeTop = 0, safeRight = 0, safeBottom = 0, safeLeft = 0;
    private String pendingPermCb = null;

    private void resolveJsCallback(final String cbId, final String value) {
        if (cbId == null || bridge == null || bridge.getWebView() == null) return;
        final String safeVal = value == null ? "" : value.replace("\\\\", "\\\\\\\\").replace("'", "\\\\'");
        final String js = "try{window.__kreftNativeCb&&window.__kreftNativeCb('" + cbId + "','" + safeVal + "');}catch(e){}";
        bridge.getWebView().post(() -> bridge.getWebView().evaluateJavascript(js, null));
    }

    private void pushInsetsToWeb() {
        if (bridge == null || bridge.getWebView() == null) return;
        final String js = "try{var s=document.documentElement.style;"
            + "s.setProperty('--edge-safe-top','" + safeTop + "px');"
            + "s.setProperty('--edge-safe-right','" + safeRight + "px');"
            + "s.setProperty('--edge-safe-bottom','" + safeBottom + "px');"
            + "s.setProperty('--edge-safe-left','" + safeLeft + "px');"
            + "}catch(e){}";
        bridge.getWebView().post(() -> bridge.getWebView().evaluateJavascript(js, null));
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_RUNTIME_PERM && pendingPermCb != null) {
            boolean ok = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            String cb = pendingPermCb;
            pendingPermCb = null;
            resolveJsCallback(cb, ok ? "granted" : "denied");
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);

        if (this.bridge != null && this.bridge.getWebView() != null) {
            final View wv = this.bridge.getWebView();
            boolean isEmu = (Build.FINGERPRINT != null && (Build.FINGERPRINT.contains("generic") || Build.FINGERPRINT.contains("emulator")))
                || (Build.HARDWARE != null && (Build.HARDWARE.contains("ranchu") || Build.HARDWARE.contains("goldfish")));
            if (isEmu) wv.setLayerType(View.LAYER_TYPE_SOFTWARE, null);
            ViewCompat.setOnApplyWindowInsetsListener(wv, (v, insets) -> {
                Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
                float d = getResources().getDisplayMetrics().density;
                if (d <= 0) d = 1f;
                safeTop = Math.round(bars.top / d);
                safeRight = Math.round(bars.right / d);
                safeBottom = Math.round(bars.bottom / d);
                safeLeft = Math.round(bars.left / d);
                ViewGroup.LayoutParams lp = v.getLayoutParams();
                if (lp instanceof ViewGroup.MarginLayoutParams) {
                    ViewGroup.MarginLayoutParams mlp = (ViewGroup.MarginLayoutParams) lp;
                    if (mlp.topMargin != 0 || mlp.bottomMargin != 0 || mlp.leftMargin != 0 || mlp.rightMargin != 0) {
                        mlp.setMargins(0, 0, 0, 0);
                        v.setLayoutParams(mlp);
                    }
                }
                v.setPadding(0, 0, 0, 0);
                pushInsetsToWeb();
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(wv);

            this.bridge.getWebView().setWebChromeClient(new BridgeWebChromeClient(this.bridge) {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> {
                        if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                            request.grant(request.getResources());
                        } else {
                            request.deny();
                        }
                    });
                }
            });

            this.bridge.getWebView().addJavascriptInterface(new Object() {
                @JavascriptInterface
                public String getInsets() {
                    return safeTop + "," + safeRight + "," + safeBottom + "," + safeLeft;
                }
                @JavascriptInterface
                public void setBars(final String hex, final boolean lightIcons) {
                    runOnUiThread(() -> {
                        try {
                            int color = Color.parseColor(hex);
                            View dView = getWindow().getDecorView();
                            dView.setBackgroundColor(color);
                            WindowInsetsControllerCompat ctrl = WindowCompat.getInsetsController(getWindow(), dView);
                            if (ctrl != null) {
                                ctrl.setAppearanceLightStatusBars(!lightIcons);
                                ctrl.setAppearanceLightNavigationBars(!lightIcons);
                            }
                        } catch (Exception ignored) {}
                    });
                }
                @JavascriptInterface
                public String checkPermission(final String perm) {
                    int state = ContextCompat.checkSelfPermission(MainActivity.this, perm);
                    return state == PackageManager.PERMISSION_GRANTED ? "granted" : "prompt";
                }
                @JavascriptInterface
                public void requestPermission(final String perm, final String cbId) {
                    runOnUiThread(() -> {
                        if (ContextCompat.checkSelfPermission(MainActivity.this, perm) == PackageManager.PERMISSION_GRANTED) {
                            resolveJsCallback(cbId, "granted");
                            return;
                        }
                        pendingPermCb = cbId;
                        ActivityCompat.requestPermissions(MainActivity.this, new String[]{perm}, REQ_RUNTIME_PERM);
                    });
                }
                @JavascriptInterface
                public void verifyBiometric(final String title, final String subtitle, final String cbId) {
                    runOnUiThread(() -> {
                        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
                            resolveJsCallback(cbId, "unavailable");
                            return;
                        }
                        try {
                            BiometricPrompt.Builder builder = new BiometricPrompt.Builder(MainActivity.this)
                                .setTitle(title != null && !title.isEmpty() ? title : "Authentication")
                                .setSubtitle(subtitle != null ? subtitle : "");
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                                builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
                            } else {
                                builder.setDeviceCredentialAllowed(true);
                            }
                            builder.build().authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                                @Override
                                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                                    resolveJsCallback(cbId, "ok");
                                }
                                @Override
                                public void onAuthenticationError(int errorCode, CharSequence errString) {
                                    resolveJsCallback(cbId, errorCode == BiometricPrompt.BIOMETRIC_ERROR_NO_BIOMETRICS || errorCode == BiometricPrompt.BIOMETRIC_ERROR_HW_NOT_PRESENT ? "unavailable" : "cancel");
                                }
                            });
                        } catch (Exception e) {
                            resolveJsCallback(cbId, "unavailable");
                        }
                    });
                }
            }, "KreftBars");
        }
    }
}
`);
  return true;
}
// Enables R8 code & resource shrinking on Android release builds (typically cuts APK size by 60–75%)
// and adds Capacitor + @JavascriptInterface keep rules so native bridges are never stripped.
function patchAndroidReleaseShrink(root) {
  const gradle = path.join(root, 'android', 'app', 'build.gradle');
  if (!fs.existsSync(gradle)) return false;
  let changed = false;
  let src = fs.readFileSync(gradle, 'utf8');
  if (/minifyEnabled\s+false/.test(src)) {
    src = src
      .replace(/minifyEnabled\s+false/, 'minifyEnabled true\n            shrinkResources true')
      .replace("getDefaultProguardFile('proguard-android.txt')", "getDefaultProguardFile('proguard-android-optimize.txt')");
    fs.writeFileSync(gradle, src);
    changed = true;
  }
  const rulesFile = path.join(root, 'android', 'app', 'proguard-rules.pro');
  const existing = fs.existsSync(rulesFile) ? fs.readFileSync(rulesFile, 'utf8') : '';
  if (!existing.includes('# Kreft R8 rules')) {
    const keep = [
      '',
      '# Kreft R8 rules (keep Capacitor plugins and WebView @JavascriptInterface bridges)',
      '-keep class com.getcapacitor.** { *; }',
      '-keep class * extends com.getcapacitor.Plugin { *; }',
      '-keepclassmembers class * {',
      '    @android.webkit.JavascriptInterface <methods>;',
      '}',
      '',
    ].join('\n');
    fs.writeFileSync(rulesFile, existing.trimEnd() + keep);
    changed = true;
  }
  return changed;
}

function syncLargeScreenSupport(root) {
  const updated = { android: false, ios: false };

  // Android: allow tablet/foldable multi-window and keep WebView state alive across fold/unfold/resize
  const manifestPath = path.join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
  if (fs.existsSync(manifestPath)) {
    let xml = fs.readFileSync(manifestPath, 'utf8');
    const neededChanges = ['orientation', 'keyboardHidden', 'keyboard', 'screenSize', 'smallestScreenSize', 'screenLayout', 'density'];
    const next = xml.replace(/<activity\b[^>]*>/, (tag) => {
      let out = tag;
      if (!/android:resizeableActivity=/.test(out)) {
        out = out.replace(/>$/, '\n            android:resizeableActivity="true">');
      }
      if (/android:configChanges="([^"]*)"/.test(out)) {
        out = out.replace(/android:configChanges="([^"]*)"/, (_, current) => {
          const parts = current.split('|').map((s) => s.trim()).filter(Boolean);
          for (const item of neededChanges) if (!parts.includes(item)) parts.push(item);
          return `android:configChanges="${parts.join('|')}"`;
        });
      } else {
        out = out.replace(/>$/, `\n            android:configChanges="${neededChanges.join('|')}">`);
      }
      return out;
    });
    if (next !== xml) {
      fs.writeFileSync(manifestPath, next);
      updated.android = true;
    }
  }

  // iOS: enable iPad & iPhone Duo Split View / multitasking and landscape orientations
  const plistPath = path.join(root, 'ios', 'App', 'App', 'Info.plist');
  if (fs.existsSync(plistPath)) {
    let plist = fs.readFileSync(plistPath, 'utf8');
    const additions = [];
    if (!plist.includes('<key>UIRequiresFullScreen</key>')) {
      additions.push('\t<key>UIRequiresFullScreen</key>\n\t<false/>');
    }
    if (!plist.includes('<key>UISupportedInterfaceOrientations</key>')) {
      additions.push([
        '\t<key>UISupportedInterfaceOrientations</key>',
        '\t<array>',
        '\t\t<string>UIInterfaceOrientationPortrait</string>',
        '\t\t<string>UIInterfaceOrientationLandscapeLeft</string>',
        '\t\t<string>UIInterfaceOrientationLandscapeRight</string>',
        '\t</array>',
      ].join('\n'));
    }
    if (!plist.includes('<key>UISupportedInterfaceOrientations~ipad</key>')) {
      additions.push([
        '\t<key>UISupportedInterfaceOrientations~ipad</key>',
        '\t<array>',
        '\t\t<string>UIInterfaceOrientationPortrait</string>',
        '\t\t<string>UIInterfaceOrientationPortraitUpsideDown</string>',
        '\t\t<string>UIInterfaceOrientationLandscapeLeft</string>',
        '\t\t<string>UIInterfaceOrientationLandscapeRight</string>',
        '\t</array>',
      ].join('\n'));
    }
    if (additions.length && /<\/dict>/.test(plist)) {
      const lastIdx = plist.lastIndexOf('</dict>');
      plist = plist.slice(0, lastIdx) + additions.join('\n') + '\n' + plist.slice(lastIdx);
      fs.writeFileSync(plistPath, plist);
      updated.ios = true;
    }
  }
  return updated;
}

// Matches the Android 15+ edge-to-edge safe-area strips to light (#f8fafc) and dark (#09090b) themes automatically,
// and installs KreftBars on untouched MainActivity.java so in-app theme toggles update the top & bottom strips live.
function syncAndroidWindowBackground(root) {
  patchMainActivityBars(root);
  patchAndroidReleaseShrink(root);
  syncLargeScreenSupport(root);
  const lightFile = path.join(root, 'android', 'app', 'src', 'main', 'res', 'values', 'styles.xml');
  if (!fs.existsSync(lightFile)) return false;
  let xml = fs.readFileSync(lightFile, 'utf8');
  let changed = false;
  if (!xml.includes('android:windowBackground')) {
    const next = xml.replace(/(<style name="AppTheme\.NoActionBar"[^>]*>)/, `$1\n        <item name="android:windowBackground">#f8fafc</item>`);
    if (next !== xml) { xml = next; changed = true; }
  }
  if (!xml.includes('android:windowLightStatusBar')) {
    const next = xml.replace(/(<style name="AppTheme\.NoActionBar"[^>]*>)/, `$1\n        <item name="android:windowLightStatusBar">true</item>\n        <item name="android:windowLightNavigationBar">true</item>`);
    if (next !== xml) { xml = next; changed = true; }
  }
  if (changed) fs.writeFileSync(lightFile, xml);
  const nightDir = path.join(root, 'android', 'app', 'src', 'main', 'res', 'values-night');
  const nightFile = path.join(nightDir, 'styles.xml');
  if (fs.existsSync(nightFile)) return changed;
  fs.mkdirSync(nightDir, { recursive: true });
  fs.writeFileSync(nightFile, `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">\n        <item name="android:windowBackground">#09090b</item>\n        <item name="android:windowLightStatusBar">false</item>\n        <item name="android:windowLightNavigationBar">false</item>\n        <item name="windowActionBar">false</item>\n        <item name="windowNoTitle">true</item>\n        <item name="android:background">@null</item>\n    </style>\n</resources>\n`);
  return true;
}

function pinGradleJava(root, home) {
  const file = path.join(root, 'android', 'gradle.properties');
  if (!home || !fs.existsSync(file)) return false;
  const txt = fs.readFileSync(file, 'utf8');
  if (/^\s*org\.gradle\.java\.home\s*=/m.test(txt)) return false;
  fs.appendFileSync(file, `${txt.endsWith('\n') ? '' : '\n'}\n# Gradle runs on Java ${javaMajor(home) || 21} (Capacitor 7 needs 21 to 23). Added by kreft; change it if you like.\norg.gradle.java.home=${home.replace(/\\/g, '/')}\n`);
  console.log('  Gradle will use Java ' + (javaMajor(home) || 21) + ' (written to android/gradle.properties)');
  return true;
}
function tuneGradleProperties(root) {
  const file = path.join(root, 'android', 'gradle.properties');
  if (!fs.existsSync(file)) return false;
  const txt = fs.readFileSync(file, 'utf8');
  const wanted = [
    ['org.gradle.daemon', 'true'],
    ['org.gradle.parallel', 'true'],
    ['org.gradle.caching', 'true'],
  ];
  const missing = wanted.filter(([k]) => !new RegExp(`^\\s*${k.replace(/\./g, '\\.')}\\s*=`, 'm').test(txt));
  if (!missing.length) return false;
  const block = missing.map(([k, v]) => `${k}=${v}`).join('\n');
  fs.appendFileSync(file, `${txt.endsWith('\n') ? '' : '\n'}\n# Faster repeat Android builds (added by kreft)\n${block}\n`);
  return true;
}
let javaEnv = null;
function androidEnv() {
  if (javaEnv) return javaEnv;
  javaEnv = {};
  if (javaFits(javaMajor(process.env.JAVA_HOME))) return javaEnv;
  const found = findJava21();
  if (found) {
    javaEnv = { JAVA_HOME: found, PATH: path.join(found, 'bin') + path.delimiter + (process.env.PATH || '') };
    console.log(`  Using Java ${javaMajor(found)} from ${found}`);
  } else {
    console.warn('\n  Android builds need a Java from 21 to 23 (Capacitor 7 / Gradle 8.11): older and newer ones fail.\n  Install Java 21, then run again:  brew install --cask temurin@21   (or from https://adoptium.net)\n  Or point to it yourself:  export JAVA_HOME="/path/to/jdk-21"\n');
  }
  return javaEnv;
}

function run(cmd, args, cwd) {
  return new Promise((resolve) => {
    const android = args.includes('android') || args.includes('--android') || /gradlew/i.test(String(cmd));
    const p = spawn(cmd, args, { cwd, stdio: 'inherit', env: { ...process.env, ...(android ? androidEnv() : {}) } });
    p.on('error', (e) => { console.error('  Could not run ' + cmd + ': ' + e.message); resolve(1); });
    p.on('exit', (c) => resolve(c || 0));
  });
}

function capBin(root) {
  const bin = path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'cap.cmd' : 'cap');
  return fs.existsSync(bin) ? bin : null;
}

const RETIRE_SW = `// Written by kreft mobile:build. A phone app has no service worker; this one only removes a worker an older build left behind.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
    .then(() => self.registration.unregister())
    .then(() => self.clients.matchAll({ type: 'window' }))
    .then((all) => all.forEach((c) => c.navigate(c.url))));
});
`;

async function build(args = [], opts = {}) {
  const root = projectRoot();
  requireApp(root);
  if (!fs.existsSync(path.join(root, 'capacitor.config.json'))) { console.log('  Capacitor is not set up yet. Initializing…'); init(root); }
  const i = args.indexOf('--api-url');
  if (i >= 0) setApiUrl(root, args[i + 1] || '');
  const plats = platforms(args);

  console.log('\n  Step 1: Building the site (relative base)…');
  const kreftCli = path.join(__dirname, 'kreftjs.js');
  const buildArgs = [kreftCli, 'build', '--base', './', '--no-deploy', '--no-htaccess', '--target', 'mobile'];
  if (args.includes('--obfuscate')) buildArgs.push('--obfuscate');
  const code = await run(process.execPath, buildArgs, root);
  if (code) { console.error('  Build failed with code ' + code); process.exit(code); }
  // A phone app ships its files inside the app, so it needs no service worker (one would keep serving the old files after an update).
  // This sw.js is only for phones that still have the worker an older build registered: it clears its caches and removes itself.
  const distDir = path.join(root, 'dist');
  if (fs.existsSync(distDir)) fs.writeFileSync(path.join(distDir, 'sw.js'), RETIRE_SW);

  const cap = capBin(root);
  if (!cap) { console.error('\n  Capacitor is not installed. Run:  npm install\n'); process.exit(1); }
  for (const p of plats.length ? plats : ['android', 'ios']) {
    if (!plats.length && !fs.existsSync(path.join(root, p))) continue; // no flag: sync only the platforms that exist
    if (!fs.existsSync(path.join(root, p))) {
      console.log(`\n  Adding ${p}…`);
      const c = await run(cap, ['add', p], root);
      if (c) process.exit(c);
    }
  }
  if (fs.existsSync(path.join(root, 'android'))) { pinGradleJava(root, androidEnv().JAVA_HOME); syncAndroidWindowBackground(root); }
  syncInstalledPermissions(root);
  console.log('\n  Step 2: Copying the build into the native projects…');
  const c = await run(cap, ['sync', ...plats], root);
  if (c) process.exit(c);
  if (!opts.quiet) console.log('\n  Done. Open the native project:  kreft mobile:open --android   (or --ios)\n');
}

// kreft mobile:run [--android|--ios] [--target id] [--api-url …]: build, then install and start the app on an emulator or phone
async function runApp(args = []) {
  const root = projectRoot();
  requireApp(root);
  const plat = platforms(args)[0] || 'android';
  const flags = args.filter((a, i) => a !== '--target' && args[i - 1] !== '--target' && !['--android', '--ios', '--cap-run'].includes(a));
  await build([...flags, '--' + plat], { quiet: true });
  const cap = capBin(root);
  if (!cap) { console.error('\n  Capacitor is not installed. Run:  npm install\n'); process.exit(1); }
  console.log(`\n  Step 3: Installing and starting the app (${plat === 'ios' ? 'iOS Simulator or iPhone' : 'Android emulator or phone'})…`);
  if (plat === 'android' && !args.includes('--cap-run')) {
    const serial = await ensureAndroidDevice(args);
    if (serial) {
      const code = await deployAndroidFast(root, { serial });
      if (code) { console.error('\n  The app did not start. If the error mentions Java, run:  kreft mobile:help   and read the Java note in the docs.\n'); process.exit(code); }
      console.log('\n  The app is running. After you change your code, run the same command again (or use kreft mobile:dev for live reload).\n');
      return;
    }
  }
  if (plat === 'android') console.log('  (No emulator running? Capacitor lists them and starts the one you choose.)');
  const target = pickTarget(args, plat);
  const c = await run(cap, ['run', plat, ...(target ? ['--target', target] : [])], root);
  if (c) { console.error('\n  The app did not start. If the error mentions Java, run:  kreft mobile:help   and read the Java note in the docs.\n'); process.exit(c); }
  console.log('\n  The app is running. After you change your code, run the same command again (or use kreft mobile:dev for live reload).\n');
}

async function open(args = []) {
  const root = projectRoot();
  requireApp(root);
  const cap = capBin(root);
  if (!cap) { console.error('\n  Capacitor is not installed. Run:  npm install\n'); process.exit(1); }
  process.exit(await run(cap, ['open', platforms(args)[0] || 'android'], root));
}

// ---- a free port, and the one running emulator or phone: no questions when there is nothing to choose ----
// Is something already answering on this port? (Binding 0.0.0.0 can succeed on macOS even when another server holds localhost:PORT.)
function answers(port) {
  const net = require('net');
  const one = (host) => new Promise((resolve) => {
    const c = net.connect({ port, host });
    const done = (v) => { c.destroy(); resolve(v); };
    c.setTimeout(500, () => done(false));
    c.once('connect', () => done(true));
    c.once('error', () => done(false));
  });
  return Promise.all([one('127.0.0.1'), one('::1')]).then((r) => r.some(Boolean));
}
function freePort(start, tries = 20) {
  const net = require('net');
  return new Promise((resolve) => {
    const attempt = async (p, left) => {
      const next = () => (left > 0 ? attempt(p + 1, left - 1) : resolve(start));
      if (await answers(p)) return next();
      const srv = net.createServer();
      srv.once('error', next);
      srv.once('listening', () => srv.close(() => resolve(p)));
      srv.listen(p, '0.0.0.0');
    };
    attempt(start, tries);
  });
}
function androidSdkDirs() {
  const home = require('os').homedir();
  return [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, path.join(home, 'Library', 'Android', 'sdk'), path.join(home, 'Android', 'Sdk'), path.join(home, 'AppData', 'Local', 'Android', 'Sdk')].filter(Boolean);
}
function adbBin() {
  const exe = process.platform === 'win32' ? 'adb.exe' : 'adb';
  return androidSdkDirs().map((d) => path.join(d, 'platform-tools', exe)).find((f) => fs.existsSync(f)) || 'adb';
}
function emulatorBin() {
  const exe = process.platform === 'win32' ? 'emulator.exe' : 'emulator';
  return androidSdkDirs().map((d) => path.join(d, 'emulator', exe)).find((f) => fs.existsSync(f)) || 'emulator';
}
function listAvds() {
  const r = require('child_process').spawnSync(emulatorBin(), ['-list-avds'], { encoding: 'utf8', timeout: 5000 });
  if (r.error || r.status !== 0) return [];
  return String(r.stdout).split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^INFO\s*\|/.test(l));
}
function runningAndroid() {
  const r = require('child_process').spawnSync(adbBin(), ['devices'], { encoding: 'utf8', timeout: 5000 });
  if (r.error || r.status !== 0) return [];
  return String(r.stdout).split('\n').slice(1).map((l) => /^(\S+)\s+device\b/.exec(l)).filter(Boolean).map((m) => m[1]);
}
function isAndroidBooted(serial) {
  const r = require('child_process').spawnSync(adbBin(), ['-s', serial, 'shell', 'getprop', 'sys.boot_completed'], { encoding: 'utf8', timeout: 3000 });
  return !r.error && r.status === 0 && String(r.stdout).trim() === '1';
}
function promptChoice(question, choices) {
  if (!process.stdin.isTTY || !choices.length) return Promise.resolve(choices[0] || null);
  const rl = require('readline').createInterface({ input: process.stdin, output: process.stdout });
  console.log(`\n  ${question}`);
  choices.forEach((c, i) => console.log(`    ${i + 1}) ${c}`));
  return new Promise((resolve) => {
    rl.question(`  Choose [1-${choices.length}] (default 1): `, (ans) => {
      rl.close();
      const idx = Math.max(0, Math.min(choices.length - 1, (parseInt(String(ans).trim(), 10) || 1) - 1));
      resolve(choices[idx]);
    });
  });
}
async function bootEmulator(avd, before = []) {
  const emu = emulatorBin();
  console.log(`  Starting Android emulator "${avd}"…`);
  try {
    const child = require('child_process').spawn(emu, ['-avd', avd, '-no-boot-anim'], { detached: true, stdio: 'ignore' });
    child.unref();
  } catch (e) {
    console.error('  Could not start emulator: ' + e.message);
    return null;
  }
  const start = Date.now();
  const limitMs = 120000;
  let serial = null;
  while (Date.now() - start < limitMs) {
    const now = runningAndroid();
    serial = now.find((d) => !before.includes(d) && /^emulator-/.test(d)) || now.find((d) => /^emulator-/.test(d)) || null;
    if (serial && isAndroidBooted(serial)) {
      const sec = ((Date.now() - start) / 1000).toFixed(1);
      console.log(`  ✔ Emulator ready (${serial}) in ${sec}s`);
      return serial;
    }
    const elapsed = Math.round((Date.now() - start) / 1000);
    if (elapsed > 0 && elapsed % 6 === 0) console.log(`  … waiting for ${avd} to finish booting (${elapsed}s)`);
    await new Promise((r) => setTimeout(r, 1500));
  }
  console.warn(`  Emulator "${avd}" took longer than 120s to boot.`);
  return serial;
}
async function ensureAndroidDevice(args = []) {
  const i = args.indexOf('--target');
  const wanted = i >= 0 && args[i + 1] ? args[i + 1] : null;
  const running = runningAndroid();
  if (wanted) {
    if (running.includes(wanted)) return wanted;
    const avds = listAvds();
    if (avds.includes(wanted)) return await bootEmulator(wanted, running);
    return null;
  }
  if (running.length === 1) { console.log(`  Using the running device: ${running[0]}`); return running[0]; }
  if (running.length > 1) return await promptChoice('Choose a running Android device:', running);
  const avds = listAvds();
  if (!avds.length) return null;
  const chosen = avds.length === 1 ? avds[0] : await promptChoice('No emulator running. Choose one to start:', avds);
  return chosen ? await bootEmulator(chosen, running) : null;
}
function patchAndroidLiveConfig(root, url) {
  const file = path.join(root, 'android', 'app', 'src', 'main', 'assets', 'capacitor.config.json');
  if (!fs.existsSync(file) || !url) return () => {};
  const before = fs.readFileSync(file, 'utf8');
  const manifestPath = path.join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
  const beforeManifest = fs.existsSync(manifestPath) ? fs.readFileSync(manifestPath, 'utf8') : null;
  let patchedManifest = false;
  try {
    const cfg = JSON.parse(before);
    const server = { ...(cfg.server || {}), url, cleartext: true };
    if (/^http:\/\//i.test(url)) delete server.androidScheme;
    cfg.server = server;
    fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n');
    // Android 9+ blocks cleartext HTTP unless android:usesCleartextTraffic="true" is on <application> in AndroidManifest.xml
    if (/^http:\/\//i.test(url) && beforeManifest && !/android:usesCleartextTraffic\s*=/.test(beforeManifest)) {
      const nextManifest = beforeManifest.replace(/<application\b/, '<application android:usesCleartextTraffic="true"');
      if (nextManifest !== beforeManifest) {
        fs.writeFileSync(manifestPath, nextManifest);
        patchedManifest = true;
      }
    }
  } catch (_) { return () => {}; }
  return () => {
    try { fs.writeFileSync(file, before); } catch (_) {}
    if (patchedManifest && beforeManifest !== null) { try { fs.writeFileSync(manifestPath, beforeManifest); } catch (_) {} }
  };
}
// Fast native Android build + install using gradlew + adb directly (avoids native-run's slow JS ADB hangs on Android 14-16)
async function deployAndroidFast(root, { serial, url = null, appPkg = null, port = null } = {}) {
  const androidDir = path.join(root, 'android');
  const gradlew = path.join(androidDir, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');
  if (!fs.existsSync(gradlew)) return 1;
  tuneGradleProperties(root);
  const restore = patchAndroidLiveConfig(root, url);
  const t0 = Date.now();
  let code = 0;
  try {
    console.log('  Building Android APK (gradlew assembleDebug)…');
    code = await run(gradlew, ['assembleDebug'], androidDir);
  } finally {
    restore();
  }
  if (code) return code;
  const buildSec = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`  ✔ Gradle build finished in ${buildSec}s`);
  const apk = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
  if (!fs.existsSync(apk)) { console.error('  APK not found at ' + apk); return 1; }
  const t1 = Date.now();
  console.log(`  Installing APK on ${serial} via adb…`);
  const inst = require('child_process').spawnSync(adbBin(), ['-s', serial, 'install', '-r', '-d', apk], { stdio: 'inherit' });
  if (inst.error || inst.status !== 0) {
    console.error('  adb install failed' + (inst.error ? ': ' + inst.error.message : ''));
    return inst.status || 1;
  }
  console.log(`  ✔ Installed in ${((Date.now() - t1) / 1000).toFixed(1)}s`);
  if (port && url && /^http:\/\/localhost:/i.test(url)) adbReverse(serial, port);
  let pkg = appPkg;
  if (!pkg) { try { pkg = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8')).appId; } catch (_) {} }
  if (pkg) {
    adbRun(serial, ['shell', 'am', 'start', '-S', '-n', `${pkg}/.MainActivity`]);
    console.log(`  ✔ Launched ${pkg}`);
  }
  return 0;
}
// --target id wins; with exactly one running Android device that one is used; otherwise Capacitor asks
function pickTarget(args, plat) {
  const i = args.indexOf('--target');
  if (i >= 0 && args[i + 1]) return args[i + 1];
  if (plat === 'android') {
    const d = runningAndroid();
    if (d.length === 1) { console.log(`  Using the running device: ${d[0]}`); return d[0]; }
  }
  return null;
}

// ---- first-run setup: key:generate, storage:link, migrate. Safe to run again: each step does something only when it is needed.
// A good APP_KEY is never replaced (key:generate would log every user out), and the key is never printed.
function appKeyState(envText) {
  if (envText == null) return 'no-file';
  const m = /^APP_KEY=(.*)$/m.exec(envText);
  const v = m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
  return v.length >= 16 ? 'ok' : 'missing';
}
function setupApp(root) {
  const lay = require('./layout.js').layout(root);
  const has = (p) => fs.existsSync(p);
  const hasBackendDir = has(lay.backend === root ? path.join(root, 'routes', 'api.js') : lay.backend);
  if (!hasBackendDir) {
    return [{ name: 'setup', ok: true, text: 'offline app (no backend): SQLite runs on the device' }];
  }
  const kreft = path.join(__dirname, 'kreftjs.js');
  const call = (args) => require('child_process').spawnSync(process.execPath, [kreft, ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  const tail = (r) => String((r.stderr || '') + (r.stdout || '')).replace(/base64:[A-Za-z0-9+/=]+/g, 'base64:…').trim().split('\n').slice(-3).join(' | ');
  const out = [];

  const envFile = path.join(root, '.env');
  const state = appKeyState(has(envFile) ? fs.readFileSync(envFile, 'utf8') : null);
  if (state === 'ok') out.push({ name: 'key', ok: true, text: 'APP_KEY is set' });
  else {
    const r = call(['key:generate']);
    out.push(r.status === 0 ? { name: 'key', ok: true, text: 'APP_KEY created in .env' } : { name: 'key', ok: false, text: 'key:generate failed: ' + tail(r) });
  }

  const l = call(['storage:link']);
  out.push(l.status !== 0 ? { name: 'storage', ok: false, text: 'storage:link failed: ' + tail(l) }
    : { name: 'storage', ok: true, text: /LINKED/.test(l.stdout) ? 'storage linked (public files)' : 'storage already linked' });

  const m = call(['migrate']);
  const ran = /(\d+) migrations? ran/.exec(m.stdout || '');
  out.push(m.status !== 0 ? { name: 'migrate', ok: false, text: 'migrate failed: ' + tail(m) }
    : { name: 'migrate', ok: true, text: ran ? `database: ${ran[1]} migration${ran[1] === '1' ? '' : 's'} ran` : 'database is up to date' });
  return out;
}
function setup(args = []) {
  const root = projectRoot();
  requireApp(root);
  console.log('\n  First-run setup');
  const steps = setupApp(root);
  for (const s of steps) console.log(`    ${s.ok ? '✔' : '✖'} ${s.text}`);
  console.log('');
  if (steps.some((s) => !s.ok)) process.exitCode = 1;
  return steps;
}

// How the app reaches the dev server while you work:
//   usb  an Android phone or emulator that adb can see: `adb reverse` makes the phone's localhost:PORT lead to this computer, through the
//        cable. No Wi-Fi is needed, it works behind any firewall, and the dev server listens on this computer only.
//   lan  iOS, no device connected yet, or --lan: this computer's address on the Wi-Fi (10.0.2.2 for an emulator); the server is shared on the network.
function liveMode({ plat, devices = [], ip = null, target = null, lan = false }) {
  if (plat === 'android' && !lan && devices.length) return { kind: 'usb', host: 'localhost', bind: [] };
  const host = target && /^emulator-/.test(target) ? '10.0.2.2' : (ip ? ip.address : 'localhost');
  return { kind: 'lan', host, bind: ['--host', '0.0.0.0'] };
}
function adbRun(id, args) {
  const r = require('child_process').spawnSync(adbBin(), ['-s', id, ...args], { encoding: 'utf8' });
  return !r.error && r.status === 0;
}
const adbReverse = (id, port) => adbRun(id, ['reverse', `tcp:${port}`, `tcp:${port}`]);
const adbUnreverse = (id, port) => adbRun(id, ['reverse', '--remove', `tcp:${port}`]);

async function dev(args = []) {
  const root = projectRoot();
  requireApp(root);
  const cap = capBin(root);
  if (!cap) { console.error('\n  Capacitor is not installed. Run:  npm install\n'); process.exit(1); }
  const plat = platforms(args)[0] || 'android';
  if (!args.includes('--no-setup')) { console.log('\n  First-run setup (skip with --no-setup)'); for (const st of setupApp(root)) console.log(`    ${st.ok ? '✔' : '✖'} ${st.text}`); }
  // a new app has no android/ or ios/ yet, and `cap run` needs the project and a built dist/: prepare them once (the same steps as mobile:build)
  if (!fs.existsSync(path.join(root, plat)) || !fs.existsSync(path.join(root, 'dist', 'index.html'))) {
    console.log(`\n  The ${plat} project is not ready yet: preparing it (once)…`);
    await build(['--' + plat], { quiet: true });
  }
  if (fs.existsSync(path.join(root, 'android'))) { pinGradleJava(root, androidEnv().JAVA_HOME); tuneGradleProperties(root); syncAndroidWindowBackground(root); }
  syncInstalledPermissions(root);
  const wanted = Number(process.env.PORT) || 8000;
  const port = String(await freePort(wanted));
  if (Number(port) !== wanted) console.log(`  Port ${wanted} is busy: using ${port}`);
  const ip = Object.values(require('os').networkInterfaces()).flat().find((n) => n && n.family === 'IPv4' && !n.internal);
  const useFastAndroid = plat === 'android' && !args.includes('--cap-run');
  const target = useFastAndroid ? await ensureAndroidDevice(args) : pickTarget(args, plat);
  const devices = plat === 'android' ? runningAndroid() : [];
  const lan = args.includes('--lan');
  let mode = liveMode({ plat, devices, ip, target, lan });
  const reversed = [];
  if (mode.kind === 'usb') {
    for (const d of (target && devices.includes(target) ? [target] : devices)) if (adbReverse(d, port)) reversed.push(d); // --target: only that device
    if (!reversed.length) mode = liveMode({ plat, devices: [], ip, target, lan }); // adb would not open the tunnel: use the network instead
  }
  if (mode.kind === 'usb') console.log(`  Dev server: http://localhost:${port}  (${reversed.join(', ')} reaches this computer through the USB cable: no Wi-Fi needed, and the server is not open to your network)`);
  else console.log(`  Dev server: http://${mode.host}:${port}  (${mode.host === '10.0.2.2' ? 'how the emulator reaches this computer' : 'the phone must be on the same Wi-Fi as this computer'}; the server is open to your network)`);
  // on the network the server must also answer the names the phone uses (10.0.2.2 is how the Android emulator names this computer)
  const allowed = [ip && ip.address, '10.0.2.2', process.env.KREFT_ALLOWED_HOSTS].filter(Boolean).join(',');
  const server = spawn(process.execPath, [path.join(__dirname, 'kreftjs.js'), 'dev', '--seed', ...mode.bind, '--port', port], { cwd: root, stdio: 'inherit', env: { ...process.env, PORT: port, KREFT_TARGET: 'mobile', ...(mode.kind === 'lan' ? { KREFT_ALLOWED_HOSTS: allowed } : {}) } });
  // Capacitor's deploy can restart adb, which drops the USB tunnel: keep it open, and restart the app once if it had to be re-opened
  let keeper = null;
  let appPkg = null;
  try { appPkg = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8')).appId; } catch (_) { /* no config */ }
  if (reversed.length) {
    const has = (d) => { const r = require('child_process').spawnSync(adbBin(), ['-s', d, 'reverse', '--list'], { encoding: 'utf8' }); return !r.error && r.stdout.includes(`tcp:${port}`); };
    keeper = setInterval(() => {
      for (const d of reversed) {
        if (has(d)) continue;
        if (adbReverse(d, port) && appPkg) adbRun(d, ['shell', 'am', 'start', '-S', '-n', `${appPkg}/.MainActivity`]);
      }
    }, 2000);
  }
  const cleanup = () => { if (keeper) clearInterval(keeper); try { server.kill('SIGTERM'); } catch (_) {} for (const d of reversed) adbUnreverse(d, port); };
  const stop = () => { cleanup(); process.exit(0); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
  if (useFastAndroid && target && devices.includes(target)) {
    const c = await deployAndroidFast(root, { serial: target, url: `http://${mode.host}:${port}`, appPkg, port });
    if (c) { cleanup(); process.exit(c); }
    console.log(`\n  ✔ Live reload active on ${target} (http://${mode.host}:${port}). Save any file to reload. Press Ctrl+C to stop.\n`);
    await new Promise((resolve) => server.once('exit', resolve));
    cleanup();
    process.exit(0);
  }
  const c = await run(cap, ['run', plat, '--live-reload', '--host', mode.host, '--port', port, ...(target ? ['--target', target] : [])], root);
  cleanup();
  process.exit(c);
}

// ---- app icon and splash screen: kreft mobile:icons logo.png --bg "#ffffff"   kreft mobile:splash splash.png --bg "#ffffff" --dark-bg "#000000"
// Uses Capacitor's own asset tool (npx @capacitor/assets), which makes every size for Android and iOS from one picture.
function pngSize(file) {
  const b = fs.readFileSync(file);
  if (b.length < 24 || b.readUInt32BE(0) !== 0x89504e47 || b.toString('ascii', 12, 16) !== 'IHDR') return null; // not a PNG
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}
function isGif(file) {
  const b = fs.readFileSync(file);
  if (b.length < 10) return false;
  const sig = b.toString('ascii', 0, 6);
  return sig === 'GIF87a' || sig === 'GIF89a';
}
function gifSize(file) {
  const b = fs.readFileSync(file);
  if (b.length < 10) return null;
  const sig = b.toString('ascii', 0, 6);
  if (sig !== 'GIF87a' && sig !== 'GIF89a') return null;
  return { width: b.readUInt16LE(6), height: b.readUInt16LE(8) };
}
function applyGifSplash(root, from, { bg, duration, full } = {}) {
  const front = require('./layout.js').layout(root).frontend;
  const dest = path.join(front, 'splash.gif');
  if (path.resolve(from) !== path.resolve(dest)) fs.copyFileSync(from, dest);
  const idx = path.join(front, 'index.html');
  if (fs.existsSync(idx)) {
    let html = fs.readFileSync(idx, 'utf8');
    const attrs = [`id="edge-splash"`, `class="edge-splash"`, `data-anim="gif"`, `data-web="false"`, full ? `data-full="true"` : '', bg ? `data-bg="${bg}"` : '', duration ? `data-min-time="${duration}"` : '', `aria-hidden="true"`].filter(Boolean).join(' ');
    const el = `<div ${attrs}><img class="edge-splash-logo edge-splash-gif" src="splash.gif" alt=""><p class="edge-splash-name"></p></div>`;
    if (/<div id="edge-splash"[\s\S]*?<\/div>/.test(html)) html = html.replace(/<div id="edge-splash"[\s\S]*?<\/div>/, el);
    else if (/<div id="app"><\/div>/.test(html)) html = html.replace(/(<div id="app"><\/div>)/, `$1\n  ${el}`);
    else html = html.replace(/<\/body>/i, `  ${el}\n</body>`);
    fs.writeFileSync(idx, html);
  }
  const cfgFile = path.join(root, 'capacitor.config.json');
  if (fs.existsSync(cfgFile)) {
    try {
      const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
      cfg.plugins = cfg.plugins || {};
      cfg.plugins.SplashScreen = { launchAutoHide: false, launchFadeOutDuration: 200, showSpinner: false, ...(cfg.plugins.SplashScreen || {}), ...(bg ? { backgroundColor: bg } : {}) };
      fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2) + '\n');
    } catch (_) { /* invalid json */ }
  }
  return dest;
}
function assetPlan(kind, args, root) {
  const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
  const image = args.find((a, i) => !a.startsWith('-') && !['--bg', '--dark-bg', '--duration'].includes(args[i - 1]));
  const bg = flag('--bg'), darkBg = flag('--dark-bg'), duration = Number(flag('--duration')) || 0;
  const colour = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i;
  for (const c of [bg, darkBg]) if (c && !colour.test(c)) throw new Error(`Colours look like "#ffffff" (got "${c}").`);
  if (!image) throw new Error(`Give the picture: kreft mobile:${kind} path/to/${kind === 'icons' ? 'icon' : 'splash'}.png`);
  const from = path.resolve(image);
  if (!fs.existsSync(from)) throw new Error(`${image} does not exist.`);
  if (kind === 'splash' && isGif(from)) {
    const gsize = gifSize(from);
    const warnings = [];
    if (gsize && (gsize.width < 1080 || gsize.height < 1920)) {
      warnings.push(`${image} is ${gsize.width}x${gsize.height}; minimum recommended splash size is 1080x1920 (9:16 portrait).`);
    }
    const full = args.includes('--full') || Boolean(gsize && gsize.width >= 1080 && gsize.height >= 1920);
    return { from, gif: true, bg, duration, full, size: gsize, names: ['splash.gif'], cli: [], warnings };
  }
  const size = pngSize(from);
  if (!size) throw new Error(`${image} must be a PNG${kind === 'splash' ? ' or GIF' : ''} picture.`);
  const need = kind === 'icons' ? 1024 : 2732;
  const warnings = [];
  if (size.width < need || size.height < need) warnings.push(`${image} is ${size.width}x${size.height}; ${need}x${need} gives the sharpest result.`);
  if (size.width !== size.height) warnings.push(`${image} is not square; it will be cropped.`);
  const names = kind === 'icons' ? ['icon-only.png', 'icon-foreground.png'] : ['splash.png', ...(darkBg ? ['splash-dark.png'] : [])];
  const cli = ['--yes', '@capacitor/assets', 'generate', ...['android', 'ios'].filter((p) => fs.existsSync(path.join(root, p))).map((p) => '--' + p)];
  if (kind === 'icons') { if (bg) cli.push('--iconBackgroundColor', bg); if (darkBg) cli.push('--iconBackgroundColorDark', darkBg); }
  else { if (bg) cli.push('--splashBackgroundColor', bg); if (darkBg) cli.push('--splashBackgroundColorDark', darkBg); }
  return { from, names, cli, warnings };
}
async function assetsCmd(kind, args = []) {
  const root = projectRoot();
  requireApp(root);
  let plan;
  try { plan = assetPlan(kind, args, root); } catch (e) { console.error('\n  ' + e.message + '\n'); process.exit(1); }
  if (plan.gif) {
    plan.warnings.forEach((w) => console.warn('  ' + w));
    const dest = applyGifSplash(root, plan.from, { bg: plan.bg, duration: plan.duration, full: plan.full });
    console.log(`\n  Animated GIF splash ready: ${path.relative(root, dest)}${plan.size ? ` (${plan.size.width}x${plan.size.height})` : ''}`);
    console.log(`  Wired into index.html (#edge-splash, data-anim="gif"${plan.full ? ', data-full="true"' : ''}). Build again:  kreft mobile:run --android\n`);
    return;
  }
  if (plan.cli.length === 3) { console.error('\n  There is no android/ or ios/ folder yet. Run:  kreft mobile:build --android\n'); process.exit(1); }
  plan.warnings.forEach((w) => console.warn('  ' + w));
  const dir = path.join(root, 'assets');
  fs.mkdirSync(dir, { recursive: true });
  for (const n of plan.names) fs.copyFileSync(plan.from, path.join(dir, n));
  console.log(`  Copied the picture to assets/${plan.names.join(', assets/')}`);
  const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const c = await run(npx, plan.cli, root);
  if (c) { console.error('\n  The icon tool failed (it needs the internet the first time).\n'); process.exit(c); }
  console.log(`\n  Done. The ${kind === 'icons' ? 'app icons' : 'splash screens'} are in android/ and ios/. Build again:  kreft mobile:build --android\n`);
}

async function pluginCmd(args = []) {
  const name = args.find((a) => !a.startsWith('-'));
  if (!name || name === 'list' || args.includes('--list') || args.includes('--help')) {
    console.log('\n  Available mobile plugins (kreft mobile:plugin <name>):\n');
    for (const [k, info] of Object.entries(OPTIONAL_PLUGINS)) {
      console.log(`    ${k.padEnd(15)} ${info.pkg}  — ${info.desc}`);
    }
    console.log('');
    return;
  }
  const info = OPTIONAL_PLUGINS[name.toLowerCase()];
  if (!info) {
    console.error(`\n  Unknown mobile plugin "${name}". Available: ${Object.keys(OPTIONAL_PLUGINS).join(', ')}\n`);
    process.exit(1);
  }
  const root = projectRoot();
  requireApp(root);
  const pkgFile = path.join(root, 'package.json');
  const pkg = readPkg(root) || {};
  pkg.dependencies = { ...pkg.dependencies, [info.pkg]: info.ver };
  fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n');
  console.log(`\n  Added ${info.pkg}@${info.ver} to package.json.`);
  const perms = syncPermissions(root, [name]);
  if (perms.android.length) console.log(`  Android permissions added: ${perms.android.join(', ')}`);
  if (perms.ios.length) console.log(`  iOS Info.plist keys added: ${perms.ios.join(', ')}`);
  if (args.includes('--no-install')) return;
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const c = await run(npm, ['install'], root);
  if (c) process.exit(c);
  const cap = capBin(root);
  if (cap && (fs.existsSync(path.join(root, 'android')) || fs.existsSync(path.join(root, 'ios')))) {
    await run(cap, ['sync'], root);
  }
  console.log(`\n  Plugin "${name}" is ready. Use it via Kreftjs.native.${name === 'push' ? 'notifications.registerPush()' : name}.\n`);
}

// Instant phone preview over Wi-Fi with a terminal QR code — zero Android Studio or Xcode required (like Expo Go / NativePHP Jump)
async function preview(args = []) {
  const root = process.cwd();
  const portFlag = args.indexOf('--port');
  const port = portFlag >= 0 && args[portFlag + 1] ? Number(args[portFlag + 1]) : await freePort(8000);
  const passArgs = ['dev', '--host', '0.0.0.0', '--port', String(port), '--share', '--target', 'mobile'];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port') { i++; continue; }
    passArgs.push(args[i]);
  }
  console.log('\n  Kreft Mobile Preview — instant live reload on your phone (no Android Studio or Xcode needed).');
  console.log('  Point your phone camera at the QR code below (same Wi-Fi).');
  console.log('  Tip: tap "Add to Home Screen" in your mobile browser for a full-screen app experience.\n');
  const cli = path.join(__dirname, 'kreftjs.js');
  const code = await run(process.execPath, [cli, ...passArgs], root);
  if (code) process.exit(code);
}

function help() {
  console.log(`
  Mobile apps (iOS and Android) with Capacitor

    kreft new my-app --mobile          a new project with mobile support (--empty for blank starter)
    kreft mobile:preview               instant phone preview via QR code over Wi-Fi (no Xcode or Android Studio needed)
    kreft mobile:init                  add Capacitor to this project
    kreft mobile:plugin [name|list]    add an optional native plugin (camera, location, biometrics, scanner, notifications, push, secure, sqlite)
    kreft mobile:build --android       build the site and sync it into android/   (--ios for iOS; no flag: both that exist)
    kreft mobile:build --api-url https://api.example.com
    kreft mobile:release --android --api-url https://api.example.com --create-keystore   a signed .apk and .aab (--ios, --harmony: see kreft mobile:release --help)
                                       the address of your server (the backend does not run inside the phone)
    kreft mobile:run --android         build, then install and start the app on an emulator or phone (--ios; --target <id> picks the device)
    kreft mobile:dev --android         live reload: the phone reaches your computer through the USB cable (--lan: through the Wi-Fi instead)
    kreft mobile:setup                 first-run setup: APP_KEY (key:generate), storage:link and migrate; safe to run again
    kreft mobile:open --android        open Android Studio (--ios: Xcode)
    kreft mobile:icons logo.png --bg "#ffffff"     make the app icon in every size (a 1024x1024 PNG)
    kreft mobile:splash splash.png --bg "#ffffff" --dark-bg "#000000"     make the splash screen (a 2732x2732 PNG)
    kreft mobile:ui [--layout] [--gallery]    add the edge components, Kreftjs.native and edge.css to this app
    kreft mobile:components [word] [--json]    every edge component in plain English: what it is for, props, events, slots

  Also: kreft build --pwa makes a normal website installable and usable offline (manifest.webmanifest + sw.js).
`);
}

module.exports = { darkWindowBackground, syncAndroidWindowBackground, syncLargeScreenSupport, patchMainActivityBars, patchAndroidReleaseShrink, tuneGradleProperties, patchAndroidLiveConfig, deployAndroidFast, listAvds, ensureAndroidDevice, isGif, gifSize, applyGifSplash, liveMode, adbReverse, adbUnreverse, freePort, pickTarget, runningAndroid, RETIRE_SW, PLUGINS, OPTIONAL_PLUGINS, PLUGIN_PERMISSIONS, syncPermissions, syncInstalledPermissions, plugin: pluginCmd, appKeyState, setupApp, setup, pinGradleJava, run: runApp, pngSize, assetPlan, init, icons: (a) => assetsCmd('icons', a), splash: (a) => assetsCmd('splash', a), build, open, dev, preview, help, appId, configFor, androidEnv, javaMajor, findJava21 };
