# Changelog

## 0.1.12 (latest)

- **Expo Native CLI & Android Emulator Fixes (`bin/expo/index.js`, `bin/expo/runtime-template.js`, `bin/kreftjs.js`, `bin/mobile.js`)**:
  - `kreft expo:dev --android` now checks active Android emulators/devices first (including automatic recovery of a stale `adb` daemon when a `qemu-system` emulator is already running), matches `--avd` by running AVD name, and skips the AVD prompt when one emulator is already active.
  - Enabled Android Emulator Quick Boot snapshots (removed `-no-snapshot-load`) and added timeouts to `adb`/`emulator` calls so boot detection never stalls.
  - Added `open()`, `migrations()`, and `reset()` to `Kreftjs.native.db` in the Expo runtime (`_kreft/runtime.js`).
  - Added `overrides.minimatch >= 11.0.8` to generated `dist-expo/package.json` so `npm install` reports 0 vulnerabilities.
  - `kreft new <name> --mobile --expo --offline` (without `--empty`) now scaffolds the full native Expo template (`Home`, `Explore`, `Profile` with top/bottom/side bars), while `--empty` scaffolds a clean minimal native starter.
  - The `--offline --empty` Expo starter no longer promises SQLite: the Expo runtime's `Kreftjs.native.db` is an in-memory store, so the starter now shows "Offline · On-device" and points to `saved` state for on-device persistence (`bin/expo/index.js`, `test/expo.test.js`).
  - **Expo app shell: where the bars live (`templates/expo/AGENTS.md`, `docs/MOBILE.md`, `bin/expo/index.js`)**: documented the one place for the top bar, side menu and bottom bar — `frontend/layouts/expo.kreft` (picked automatically), `layouts/<name>.kreft` with `Route.layout('<name>')`, `components/TopBar.kreft` / `SideBar.kreft` / `BottomBar.kreft`, or `edge.setup({ top, bottom, side })` per page — and mapped every `<edge-tabs>` prop to its bar. `kreft expo:build` and `kreft expo:check` now warn when a shell is written in `routes/web.kreft`, which Expo reads for `Route.*` calls only and never compiles.
  - Bare `true`/`false` attributes in `.kreft` templates now compile to real booleans for Expo, matching the browser compiler: `<edge-tabs floating=false>` no longer becomes the truthy string `"false"` (which floated the bar anyway), while a quoted `topBack="false"` stays a string prop (`bin/expo/compile-view.js`, `test/expo.test.js`).
  - `kreft expo:build` and `kreft expo:dev` now refuse a folder that is not a Kreft app (no `index.html`, `routes/web.kreft` or `pages/*.kreft`) instead of scanning every folder as frontend: run inside the framework repo, they copied `hangool-redesign/`, `demo/`, `bin/` … into `dist-expo/` (`bin/expo/index.js`, `test/expo.test.js`).
  - Expo rebuilds no longer fail with `EACCES` when an app asset is read-only (mode 400): copied support files are normalised to mode 644, so the next build can overwrite its own output (`bin/expo/index.js`, `test/expo.test.js`).
  - Native `<edge-top-bar>` can now render its own drawer or back button: `menu={true} onMenu={...}` and `back={true} onBack={...}` (an explicit `left` node still wins), so a custom top bar shows the menu without hand-building the button (`bin/expo/edge-native-layout.js`, `test/expo.test.js`).
  - Split Expo bars have their full set of props: `<edge-top-bar actions={[{ icon, onTap, badge }]}>` renders right-side icon buttons, and `<edge-side-nav user="…" userSubtitle="…" avatar="…">` renders the account header. Tree-shaking now keeps `EdgeAvatar` whenever `EdgeSideNav` is used, so a split sidebar with a user header no longer renders a blank screen (`bin/expo/edge-native-layout.js`, `bin/expo/edge-native-template.js`, `test/expo.test.js`).
  - An explicit `Route.layout('…')` never falls back to `layouts/expo.kreft` when the name is wrong: the build fails with the tried paths and the available layouts, and `Route.layout` now accepts `./`, leading `/` and any folder (`bin/expo/index.js`, `test/expo.test.js`).
  - `kreft new <name> --expo --auth` now scaffolds offline accounts instead of silently ignoring `--auth`: `frontend/auth/auth.js` (salted + hashed passwords in AsyncStorage, saved session), `pages/auth/Login.kreft`, `pages/auth/Register.kreft`, `/login` + `/register` routes, and (with `--empty`) a Home that redirects a signed-out visitor to `/login` (`bin/expo/auth-template.js`, `bin/expo/index.js`, `bin/kreftjs.js`, `test/expo.test.js`).
  - **Per-page layouts for Expo (Livewire-style `#[Layout]`)** (`bin/expo/index.js`): a page can say `layout 'layouts/auth.kreft'` (or `layout 'auth'`, or `layout none`) and is rendered inside that layout. Pages sharing one layout keep the existing mounted/keep-alive shell; pages with different layouts render in their own shell. A missing layout named by a page fails the build with the page name and available layouts (`test/expo.test.js`).
  - Smaller Expo hardening: `actions` entries can be `null` without breaking a top bar, and a project whose only screens are nested (`pages/auth/Login.kreft`) is still recognised as a Kreft app.
  - Expo app shells can be split into ordinary bar files under any name and folder (`top.kreft`, `sidebar.kreft`, `bottom.kreft`, …) imported by the layout. `components/TopBar.kreft` / `SideBar.kreft` / `BottomBar.kreft` are no longer auto-imported into `App.js` — the build warns if they exist without a layout. `Route.layout()` now normalises `./` paths and fails with the tried paths when the named layout is missing (`bin/expo/index.js`, `bin/cli/publish.js`, `test/expo.test.js`).
  - **Kreft animations in Expo (`bin/expo/compile-view.js`, `bin/expo/edge-native-layout.js`, `bin/expo/edge-native-template.js`)**: `k-animate="fade"` now works in native screens — the same 15 presets (`fade`, `slide`, `slide-up`, `slide-down`, `slide-left`, `slide-right`, `scale`, `zoom`, `pop`, `spring`, `flip`, `blur`, `sheet`, `pulse`, `shake`) compile to an `EdgeAnimate` wrapper that animates opacity/transform on the native driver and skips motion when the platform asks for reduced motion. Enter animations only (no CSS, so `.after` leave animations stay web-only); `<edge-animate preset="…">` is available when the wrapper needs its own layout style.

## 0.1.11

- Version bump to `0.1.11`.

## 0.1.10

- **Kreft Native (Expo / React Native Compiler — 100% Native, No WebView) (`bin/expo/`, `templates/expo/`, `bin/kreftjs.js`, `bin/cli/help.js`)**:
  - Added `kreft new my-app --expo`, `kreft expo:init` (`kreft make:expo`), `kreft expo:dev` (`kreft expo`), `kreft expo:build` (`kreft build --target expo`), and `kreft expo:check --strict --json`.
  - Compiles `.kreft` files directly into standalone React Native (Expo) JSX and `StyleSheet` objects with zero WebView or Capacitor wrapper — Hermes-compatible scope rewriting (no `with()`), reactive `useKreft` runtime, `saved` AsyncStorage persistence, `$router.go()` / `$router.back()`, pipes, `k-if` / `k-each` / `k-model`, Tailwind utility-to-RN compilation (`bin/expo/tailwind-rn.js`), and native `<edge-*>` components (`EdgeCard`, `EdgeButton`, `EdgeTextInput`, `EdgeBottomSheet`, `EdgeModal`, `EdgeLazyGrid`, etc.) with `edge.setup()`, `edge.toast()`, `edge.alert()`, `edge.confirm()`, `edge.prompt()`, `edge.sheet()`, and `edge.loading()`.
- **Documentation & Website Update (`README.md`, `docs/README.md`, `docs/MOBILE.md`, `templates/app/AGENTS.md`, `demo/pages/`)**:
  - Updated the manual, Mobile Guide, Word books (`npm run book`), CLI help, and `kreftjs.com` (`Start.kreft`, `Platforms.kreft`, and prerendered `dist/kreftjs-com`) to cover Kreft Native (Expo) alongside Capacitor and v0.1.10.

## 0.1.9

- **Native `.kreft` syntax for browser storage, URL params & everyday JS (`kreftjs.js`, `kreftjs.d.ts`, `bin/check.js`, `editors/`)**:
  - Added `session <name> = <value> [as '<key>']` (`sessionStorage`) and `query <name> = <value> [as '<param>']` (two-way URL query string sync with `popstate` support and clean default omission), alongside hardened `saved` (safe fallback on corrupt or wrong-shaped `localStorage` data).
  - Added built-in helpers `toggle(list, item, key?)`, `copy(text)`, `online`, and `media(query)` directly in `.kreft` scripts/views and on `Kreftjs`.

## 0.1.8

- **Apple Liquid Glass on every Edge element (`templates/mobile/edge.css`, `templates/mobile/edge/*.kreft`)**: any element can now wear real glass with `glass` — `true` (regular), `'thin'` or `'thick'` — and the whole kit shares the `--edge-glass-*` tokens, so one theme change reaches every surface. The 44 elements keep their old look when `glass` is not set.
- **`kreft restore`: automatic restore points (`bin/restore.js`, `bin/build.js`, `bin/update.js`, `bin/artisan.js`, `bin/cli/help.js`)**: Kreft now saves a restore point by itself before the three operations that can lose work — `kreft update`, `kreft migrate` / `migrate:fresh` (which also snapshots the database) and `kreft build` replacing a previous `dist/` — and a `pre-restore` snapshot before undoing one. `kreft restore` goes back to the last point, `kreft restore <id>` to a named one, and `list`, `save [label]` and `prune [keep]` manage them (`--dist`, `--db` choose what to bring back). Points live in `.kreft/restore/`.
- **`kreft mobile:components`: the phone kit in plain English (`bin/mobile-components.js`, `bin/cli/help.js`)**: every `<edge-*>` element with what it is for, its props and defaults, the events it sends and the slots it fills, plus the everyday words it answers to. A person reads it to decide what to write; `--json` gives an AI agent the same facts without guessing.
- **JSON data files in apps (`bin/build.js`, `bin/prerender.js`, `bin/ssr/light.js`)**: `import laundry from './data/laundry.json'` now works everywhere — `kreft build` inlines the file as a plain object (a phone app must not fetch its own data, and a browser refuses a `.json` module), while `kreft dev` and `kreft serve` answer it as a module.
- **`server/` scripts in the full-stack contract (`bin/fullstack.js`)**: `kreft types` and `kreft check` now see the routes that `server/` scripts answer — `server/time.js` → `GET /api/time`, `server/notes/[id].js` → `/api/notes/:id` — so a frontend call to one is checked like any other.
- **`kreft update` refreshes the phone bridge (`bin/update.js`)**: a phone app's `frontend/kreftjs-native.js` is updated with the runtime (and backed up first), instead of silently staying on the old copy.
- **Mobile fixes (`bin/mobile.js`, `bin/mobile-ui.js`)**: `kreft mobile:dev` no longer stalls when a server address is missing and clears `androidScheme` for a plain `http://` server so the WebView is not forced to https; the stylesheet layer order now matches older apps so Tailwind/DaisyUI utilities win over the kit's own look; and a new phone app documents itself in its own `AGENTS.md`.
- **Documentation**: `docs/MOBILE.md` is now a complete reference to every Edge element — example, props with defaults, events, slots and where each one is used — with new illustrations in `docs/images/`, and `docs/EDGE_ELEMENTS_AR.md`, `book/ar/19-mobile.md` and the manual cover the glass surfaces.

## 0.1.7

- **Fast Native Android Deploy for `kreft mobile:dev --android` & `kreft mobile:run --android` (`bin/mobile.js`)**:
  - Replaced Capacitor's slow `native-run` JS ADB deploy step (which frequently stalled at `Deploying app-debug.apk` on Android 14–16 emulators and USB devices) with direct native `gradlew assembleDebug` + `adb install -r -d` + `adb shell am start`.
  - Added automatic AVD detection & booting (`emulator -list-avds` / `-no-boot-anim`) with live boot progress before starting `adb reverse`, so emulators always connect cleanly over `localhost` instead of LAN IP.
  - Added automatic Gradle performance tuning (`org.gradle.daemon=true`, `org.gradle.parallel=true`, `org.gradle.caching=true`) in `android/gradle.properties` and guaranteed `JAVA_HOME` detection when invoking `gradlew`. Pass `--cap-run` to opt back into Capacitor's default runner.

## 0.1.6

- **Plain-English Mobile Edge API & `<edge-card>` (`templates/mobile/layouts/mobile.kreft`, `templates/mobile/edge/EdgeCard.kreft`, `templates/mobile/edge/EdgeBottomNav.kreft`, `templates/mobile/kreftjs-native.js`)**:
  - Added `edge.setup({ bg, theme, top, bottom, menu })`, `edge.title(title, subtitle)`, `edge.setBg(color)`, `edge.setTheme(vars)`, `edge.clearTheme()`, `edge.setMenu()`, `edge.openMenu()`, `edge.closeMenu()`, and global `toast(msg, tone)` / `buzz(kind)` shortcuts so mobile pages stay short, plain-English, and readable for both humans and AI.
  - Added `<edge-card>` (bringing the Edge UI kit to **44 components**) with `title`, `subtitle`, `badge`, `price`, `clickable`, `accent`, `hero`, and `trailing` slots.
  - Added 8 ready-made `<edge-bottom-nav>` `variant` presets (`minimal`, `glass`, `floating`, `center-action`, `pill`, `dark`, `gradient`, `line`), `top.menu: true` & `top.logo` shortcuts, and `shopping-bag` / `bag` icons.
  - Fixed `ui.css` button hover/active rules leaking onto `[data-edge]` buttons, fixed `<edge-bottom-nav>` direct-child `.ico` styling on `variant="center-action"`, and fixed layout theme-button & route-watcher race conditions.
- **Automatic Foldable, Apple Duo & Tablet Navigation Rail (`templates/mobile/layouts/mobile.kreft`, `templates/mobile/edge.css`)**:
  - Every mobile app now automatically converts its bottom bar into a left navigation rail (`.edge-rail`) on tablets, iPads, and unfolded foldable/dual-screen devices (`>= 840px`), centers `.edge-page` on wide screens, and exposes reactive `edge.isPhone`, `edge.isTablet`, `edge.isFolded`, `edge.isUnfolded`, `edge.isDualScreen`, `edge.formFactor`, and `edge.sizeClass` properties.
- **Default Theme Cascade, Tailwind CLI & Faster Mobile Startup (`bin/mobile-ui.js`, `bin/cli/publish.js`, `bin/add.js`, `templates/mobile/kreftjs-native.js`)**:
  - Every new mobile app now ships `ui.css` → `edge.css` → `theme.css` in cascade order by default, with `:root[data-theme="light"]` specificity fixed in `theme.css` and `edge.css` visible in VS Code.
  - Added `kreft add tailwind` (with non-blocking `defer` script loading) and tightened default mobile splash timing (`minTime: 350ms`, fade `220ms`) for snappier cold starts.
- **Website Documentation Downloads & SQLite Download Counter (`docs/Docs.kreft`, `docs/downloads.js`, `scripts/web-docs.js`, `demo/app/Http/Controllers/DocDownloadController.js`)**:
  - Published the 4 approved English developer guides (Manual, Mobile Guide, Mobile Edge Elements Guide, and Laravel A–Z Guide) for download on `kreftjs.com/docs` with persistent SQLite download counters (`/api/doc-downloads`).

## 0.1.5-beta

- **Tablets, Foldables & iPhone Duo Support (`templates/mobile/kreftjs-native.js`, `templates/mobile/edge.css`, `templates/mobile/edge/EdgeShell.kreft`, `templates/mobile/edge/EdgeBottomNav.kreft`, `bin/mobile.js`)**:
  - Added `Kreftjs.native.display` (`info()`, `isTablet()`, `isPhone()`, `isFolded()`, `isUnfolded()`, `isDualScreen()`, `sizeClass()`, `posture()`, `hinge()`, `onChange()`) using W3C Viewport Segments & Device Posture APIs with automatic `data-edge-form`, `data-edge-size`, `data-edge-posture`, `data-edge-unfolded`, `data-edge-dual`, and `--edge-hinge-*` / `--edge-pane-*` CSS sync.
  - Added hinge-aware `.edge-split`, `.edge-container`, `.edge-grid-adaptive`, and `.edge-rail` utilities in `edge.css`, an optional `rail` slot in `<edge-shell>`, and centered tablet tab tracks in `<edge-bottom-nav>`.
  - Added `syncLargeScreenSupport(root)` in `bin/mobile.js` to configure `android:resizeableActivity="true"` + fold/resize `configChanges` in `AndroidManifest.xml` and iPad/iPhone Duo multitasking & orientations in `Info.plist`.
- **All-Platform Animation Engine (`kreftjs.js`, `kreftjs.mjs`, `kreftjs.d.ts`)**:
  - Expanded `k-animate` presets to 15 cross-platform animations (`fade`, `slide`, `slide-up`, `slide-down`, `slide-left`, `slide-right`, `scale`, `zoom`, `pop`, `spring`, `flip`, `blur`, `sheet`, `pulse`, `shake`) with automatic `prefers-reduced-motion: reduce` accessibility support.
  - Added programmatic `Kreftjs.animate` API (`run`, `stagger`, `spring`, `register`, `presets`, `reducedMotion`, `setEnabled`) working identically across Web, Mobile (iOS/Android), Tablets/Foldables, Desktop (Tauri/Electron), and TV.
- **Mobile Edge Elements Guides (EN & AR)**: Added element-by-element guides (`docs/EDGE_ELEMENTS.md`, `docs/EDGE_ELEMENTS_AR.md`) and illustrated Word documents (`docs/kreftjs-mobile-edge-elements.docx`, `docs/kreftjs-mobile-edge-elements-ar.docx`).

## 0.1.4-beta

- **Enterprise ORM Upgrade (`bin/backend/model.js`, `bin/backend/model-extras.js`, `bin/backend/index.js`, `server.d.ts`)**:
  - **Polymorphic relations & relation shortcuts**: Added `morphOne`, `morphMany`, `morphTo`, `Model.morphMap()`, `hasOneThrough`, `withWhereHas`, `whereRelation`, and `orWhereRelation` with batched `morphTo` eager loading and `withCount` support.
  - **Optimistic locking**: Added `static optimisticLock = true` / `static versionColumn` throwing `OptimisticLockError` (mapped to HTTP `409 Conflict`) when concurrent writes hit a stale version.
  - **UUIDv4 & monotonic ULID primary keys**: Added `static usesUuids`, `static usesUlids`, `static keyType`, `generateUuid()`, and `generateUlid()`.
  - **Encrypted & custom value casts**: Added `'encrypted'`, `'encrypted:json'`, `'encrypted:array'`, `'encrypted:object'`, `'encrypted:collection'`, `'lowercase'`, `'uppercase'`, `'trim'`, `'slug'`, and custom `{ get, set }` caster objects.
  - **Built-in field-level auditing**: Added `static auditable = true`, `Model.onAudit(fn)`, and automatic `audit_logs` persistence with automatic scrubbing of `hidden`/`password` fields.
  - **N+1 prevention, global scopes & query ergonomics**: Added `Model.preventLazyLoading(true)` (`LazyLoadingViolationError`), `static defaultWith` + `.without()`, `model.loadMissing()`, `static globalScopes` + `withoutGlobalScope(s)`, `sole()` (`MultipleRecordsFoundError`), `firstWhere()`, `getChanges()` / `wasChanged()`, and `Model.prune()`.
- **Core Architecture Documentation, Per-File Arabic Walkthroughs & Slides**: Added English & Arabic architecture guides (`docs/ARCHITECTURE_EN.md`, `docs/ARCHITECTURE_AR.md`), Word documents, 12-slide HTML/PDF decks, and per-file Arabic core code walkthroughs (`docs/code-ar/`).

## 0.1.3-beta

- Release 0.1.3-beta.

## 0.1.1-beta

- **Lightweight Mobile Architecture & Smaller APKs (`kreftjs.js`, `bin/build.js`, `bin/mobile.js`, `bin/mobile-ui.js`)**:
  - **One-line auto-registration (`app.components('edge-', 'components/edge/')`)**: Replaces 43 manual `.component(...)` lines in `index.html` with a single prefix-based resolver (backward-compatible with existing apps).
  - **Edge Component Tree-Shaking, Lazy Chunking & Native Minification (`bin/build.js`)**: Automatically prunes unused `components/edge/Edge*.kreft` files from `dist/`, splits secondary-page-only Edge components into lazy chunks (cutting initial `app.js` by ~42%), and minifies `kreftjs-native.js` (~63% smaller).
  - **Slim Default Plugins & Automatic Android R8 Shrinking (`bin/mobile.js`)**: Trims default Capacitor plugins from 14 to 7 lightweight core plugins (moving heavy plugins like `geolocation`, `camera`, `filesystem`, `browser`, `share`, `clipboard`, `local-notifications` to `kreft mobile:plugin <name>`) and enables `minifyEnabled true` + `shrinkResources true` with Capacitor-safe ProGuard rules (cutting release APK size by ~70%, from ~7.6 MB to ~2.3 MB).
- **Mobile Starters & Instant Preview (`bin/kreftjs.js`, `bin/mobile.js`, `bin/mobile-ui.js`)**:
  - **Instant Phone Preview (`kreft mobile:preview` / `kreft mobile:jump`)**: Starts the dev server over Wi-Fi with a scannable terminal QR code and live reload — no Android Studio or Xcode needed.
  - **Empty & Offline SQLite Mobile Templates**: Added `--empty` (clean blank starter without demo gallery/tasks) and `--offline` / `--local` / `--no-server` (pure on-device SQLite app with no `backend/` or `server.js`) to `kreft new --mobile`, both as CLI flags and interactive prompts.
- **Mobile UI, QR Scanner & Developer Experience Fixes**:
  - **Full-screen zero-button auto-catch QR scanner (`templates/mobile/kreftjs-native.js`, `templates/mobile/edge.css`)**: Removes bottom buttons/prompts, fixes `BarcodeDetector` `readyState` checks, flashes green + haptics on automatic detection, and closes cleanly.
  - **Tailwind CSS v4 Compatibility & Crisp Mobile Bars**: Renamed internal `.blur`, `.border`, `.fill`, `.center`, and `.ring` classes across `EdgeTopBar`, `EdgeBottomNav`, `EdgeTabRow`, `EdgeBadge`, and `EdgeProgressBar` to prevent collisions with Tailwind utility classes; cleaned up `EdgeTabRow` active/tap animation; fixed Android emulator WebView GPU tile corruption in `MainActivity.java`.
  - **Auth-Gated Mobile Navigation (`layouts/mobile.kreft`, `bin/mobile-ui.js`)**: Hides `Dashboard`, `Users`, and `Profile` tabs until signed in (showing `Sign in` for guests) and keeps mobile auth routes inside the mobile layout.
  - **Laravel-style Cache Clearing & Clean IDE Explorer**: Added `kreft clear`, `kreft clear cache`, and `kreft clear:cache` aliases in `bin/artisan-more.js`, and added `files.exclude` in `templates/app/_vscode/settings.json` to hide internal KreftJS framework files from the editor sidebar.
  - **Documentation**: Added Kreft Mobile vs. NativePHP Mobile architectural comparison to `docs/MOBILE.md` and `book/ar/19-mobile.md`.

## 0.1.0-beta

- **Stable Beta Milestone (`0.1.0-beta`)**:
  - **Android Native Permissions, Live QR Scanner & `BiometricPrompt` (`bin/mobile.js`, `templates/mobile/kreftjs-native.js`)**: Automatic `AndroidManifest.xml` & `Info.plist` permission syncing (`syncPermissions` / `syncInstalledPermissions`), unified runtime `Kreftjs.native.permissions` (`.check`, `.request`, `.ensure`), `MainActivity` runtime permission & WebView `onPermissionRequest` grants for live QR camera scanning, and built-in Android `BiometricPrompt` authentication.
  - **Fast Cold Start & KreftJS Editorial Splash (`templates/mobile/edge.css`, `bin/mobile-ui.js`, `templates/mobile/kreftjs-native.js`)**: Non-blocking external Google Fonts in mobile builds, instant splash readiness check without waiting on `window.load`, and light/dark KreftJS Editorial splash palette (`#f4f1ea`, `#1f3a2e`, `#a8462a`, `#111a16`) with borderless floating logo.
- Release 0.1.0-beta.

## 0.0.90-beta

- **Kreft Mobile Full Platform Upgrade (`templates/mobile/`, `bin/mobile.js`, `bin/mobile-ui.js`, `docs/MOBILE.md`)**:
  - **True Edge-to-Edge Safe Areas & Animated GIF Splash**: Android 15/16 WebView insets bridge (`WindowCompat.setDecorFitsSystemWindows(false)`, `KreftBars.getInsets()` / `setBars()`), day/night `styles.xml` window backgrounds, and `1080 × 1920` full-bleed animated `.gif` splash support in `kreft mobile:splash`.
  - **Full RTL & LTR Support**: Added `Kreftjs.native.dir()`, `.isRtl()`, `.setDir('rtl' | 'ltr' | 'auto')` with `'dirchange'` events, locale auto-detection, live sidebar switcher, and reactive mirroring across `EdgeSideNav`, `EdgeTabRow`, `EdgeBottomNav`, `EdgeTopBar`, `EdgeIcon`, and `edge.css`.
  - **In-App Browser, Mobile API Client & Local SQLite Migrations**: Added `Kreftjs.native.browser` (native Custom Tabs / SFSafariViewController + embedded in-app sheet), `Kreftjs.native.api` (`CapacitorHttp` + `fetch` fallback with secure Bearer tokens), and `Kreftjs.native.db` / `.sqlite` with first-time automatic migrations (`_kreft_migrations`).
  - **Native Plugins CLI & Mobile Starter**: Added `kreft mobile:plugin [name|list]` (`camera`, `biometrics`, `scanner`, `notifications`, `push`, `secure`, `sqlite`), redesigned mobile Home, interactive `/todos` Tasks app, in-app Dark/Light toggle, double-tap back to exit, and redesigned `EdgeTabRow`.
  - **Dedicated Mobile Documentation**: Added standalone [docs/MOBILE.md](docs/MOBILE.md) guide.
- **Mobile guides as Word files (`scripts/build-books.js`)**:
  - `npm run book` now also writes `book/kreft-mobile-en.docx` (from `docs/MOBILE.md`) and `book/kreft-mobile-ar.docx` (from `book/ar/19-mobile.md`): the phone chapters alone, in both languages, with the version on the cover. `npm run book -- mobile` makes just those two.
- **A simple phone app with maps (`book/ar/29-maps.md`, `docs/MOBILE.md`)**: a chapter and a guide section build "My Places" with Kreft alone — `<edge-map>`, the phone's location, places in its SQLite (`Kreftjs.native.db`, migrations once), directions and delete; no package, no plugin, no API key, and only the OpenStreetMap tiles come from outside Kreft. `test/books.test.js` builds the page into a phone app to keep it working.
- **The map example in the phone guide (`docs/MOBILE.md`)**: section 13, "A Small Map App (Saved Places)", builds the same page as the book's chapter — `<edge-map>`, GPS, places in the phone's SQLite, directions — with one route and one tab; `book/kreft-mobile-en.docx` is rebuilt, the Arabic mobile chapter points to the full example, and a test keeps the page code identical in both places. The guide's duplicate "12." heading is fixed (13 and 14 now).
- **A screenshot of the map app (`docs/images/places-app.png`)**: a real capture of "My Places" — the OpenStreetMap map, the location pin, three saved places, the bottom bar — shown in the phone guide's section 13 and in the book's chapter 28. `scripts/build-books.js` now puts pictures (`![caption](path)`) into the Word files with their caption under them, and a missing or non-PNG picture stops the build.
- **Phone starter fixes (`templates/mobile/`)**:
  - `<edge-map>` draws OpenStreetMap tiles itself (`tile.openstreetmap.org`) instead of the CARTO basemap that now answers **API KEY REQUIRED**; the map still pans, zooms, finds you and opens directions, with the OpenStreetMap credit on it — no key, no library, no iframe.
  - The web-view demo embeds `web-demo.html`, a page the app serves itself (`frontend/web-demo.html`, added by `kreft mobile:ui` and `kreft new --mobile`), so it opens offline and no site can refuse to be framed — the iframe no longer needs the network or `example.com`. The bar says "This app" for a page of your own. "Kreft Docs" and the in-app browser demo use the native in-app browser (not an iframe), and the section says why.
  - "Scan QR" says `kreft mobile:plugin scanner` when no camera is available, instead of asking for a code out of the blue.
- **Phone apps: the account pages and the server address (`templates/app/frontend/`, `templates/mobile/edge.css`)**:
  - Login, register, forgot/reset/verify/confirm pages get the `.auth-page` wrapper and phone styles (padding, 46px fields, full-width ember button, readable errors) — before this they ran flush to the screen edges inside the phone shell.
  - `index.html` now calls `Kreftjs.api.setup({ base: Kreftjs.env.PUBLIC_API_URL || '' })`, so `kreft mobile:build --api-url https://…` is enough. A phone app with no server address answers `/api` calls at once with "This app has no server yet…" instead of a "Creating…" that never ends; local files and other sites still load.
  - Offline apps (`--offline`, `offline-auth.js`) answer `/api` themselves and set `window.__KREFT_LOCAL_API__`, so the no-server guard never blocks them.
- **The phone database can no longer hang the app (`templates/mobile/kreftjs-native.js`)**: every native SQLite step of `Kreftjs.native.db` (open, migrate, query, run) now has a 2.5 s bound; if the plugin is missing from the shell or the WebView's database stops answering, the bridge logs a warning and continues on storage inside the app, so a login or a save shows a result instead of a "Logging in…" that never ends.
- **`--empty` is really blank (`bin/mobile-ui.js`)**: `kreft new my-app --mobile --empty` now writes the layout without the side drawer and without the menu button — the top and bottom bars only, as the docs say (the gallery, tasks page and components link were already left out).
- **Phone starter polish (`templates/app/frontend/pages/`, `bin/home-variants.js`, `templates/mobile/edge.css`)**: the dashboard, users and profile pages now pad themselves inside the phone shell (16 px sides, 24 px titles, equal header buttons); the home Quick Actions are a 2×2 grid instead of a strip that cut a card at the right edge; the account pages use the same 16 px gutter and heading size; the Components tile says 43 parts.
- **`--empty --auth` is a one-person app (`bin/mobile-ui.js`, `templates/mobile/pages/empty/`, `templates/mobile/offline-auth.js`)**: the empty starter with auth now ships a personal dashboard (your name, your account, sign out), a `/users` page that shows only the current user instead of an admin list, and a register that stops after the first account — the server answers 403 "This app already has its user. Log in instead." and offline mode does the same, without seeding its demo user when the app is empty.
- **A one-person bottom bar for `--empty --auth` (`bin/mobile-ui.js`)**: the bar is now a floating pill with Home, Dashboard and Profile when signed in (Home and Sign in when not), instead of five flat items with a Users list and a Back button that duplicated the top bar's arrow.
- Release 0.0.90-beta.

## 0.0.89-beta

- **Mobile Edge UI Redesign & Fixes (`templates/mobile/`)**:
  - Upgraded `edge.css` tokens for crisp light (`#f8fafc` canvas, elevated cards, `--edge-brand`) and OLED dark mode (`#09090b` / `#121216` / `#1a1a21` with inner rim highlights), frosted backdrop blur on modals/sheets/dialogs, and `.edge-card-glass` / `.edge-pill` utilities.
  - Enabled adaptive frosted top & bottom bars (`blur: true`) in `templates/mobile/layouts/mobile.kreft`.
  - Fixed blank sidebar drawer in `EdgeSideNav.kreft` (header & items now render directly without being wiped by `<template k-slot:footer>`), redesigned with header card, close button, tinted icon tiles, and sharp corners (`border-radius: 0`).
  - Fixed `EdgeWebView.kreft` & `EdgeGallery.kreft` Overlays WebView 404 by adding a compact browser bar (host pill + external link) and embedding `https://example.com`.
- **Theme & File Inheritance / Cloning (`kreft publish`)**:
  - Added `kreft publish theme|colors|edge [Component]|errors|layout [mobile|app|guest]|extend <src> <dest>` (`bin/cli/publish.js`) to clone or inherit CSS tokens (`@import` + `:root` overrides) and `.kreft` components safely without overwriting unless `--force` is passed.
  - Documented the `.kreft`-first mobile rule in `templates/app/AGENTS.md` and added `## Using Kreft with Bun` to `docs/README.md` and both books.
- Release 0.0.89-beta.

## 0.0.88-beta

- **Lightweight Bun Runtime Support & `--bun` CLI Flag (`bin/kreftjs.js`, `bin/db.js`, `bin/check.js`, `bin/build.js`)**:
  - Added `kreft new <name> --bun` to configure new projects for Bun (`"start": "bun server.js"`, `engines.bun`, `bun install` / `bun run dev`).
  - Added native `bun:sqlite` support in `bin/db.js` alongside `node:sqlite`.
  - Safe in-memory ESM/TS syntax checking under Bun via `Bun.Transpiler` in `bin/check.js` (never executes user files), avoided `esbuild.transformSync` worker deadlock under Bun in `bin/build.js`, and protected `bun.lock` alongside `bun.lockb`.
- **Upgraded Starter Dashboard, 2FA QR Fix, Account Deletion Password Confirmation & Blueprint Error Pages**:
  - Redesigned `templates/app/frontend/pages/Dashboard.kreft` and `StatCard.kreft` with modern rounded KPI cards, SVG icons, progress bars, live searchable/filterable Recent Accounts table, System Health panel, and 30s auto-refresh toggle.
  - Fixed blank Two-Factor QR code in `templates/app/frontend/components/profile/TwoFactor.kreft` by rendering native `<svg>` modules directly instead of `k-html` (which strips `<svg>` for XSS safety).
  - Required current-password confirmation on account deletion in both `templates/app/frontend/pages/Profile.kreft` and `templates/app/backend/app/Http/Controllers/ProfileController.js`.
  - Updated `templates/errors/minimal.kreft` (all error pages `401`–`503`) to the Kreft Blueprint Sheet style with the inline Kreft logo, diagnostic metadata, and Blueprint buttons.
- Release 0.0.88-beta.

## 0.0.87-beta

- **Tauri & Desktop Fixes (`bin/tauri.js`, `bin/electron.js`)**:
  - Fixed `.env` loading in `kreft tauri:dev`, `kreft tauri:build`, and `kreft electron:dev` (`env.loadEnv(root)` + `env.normalizeEnv()` instead of the non-existent `env.load(root)`), so `KREFT_TAURI_*`, `TAURI_SIGNING_PRIVATE_KEY`, `APPLE_*`, and `PUBLIC_*` variables in `.env` are properly picked up.
  - Added `'error'` event handlers to the Tauri dev server and static build child processes so spawn errors report clearly instead of throwing unhandled events.
- **AI Token Optimization (`bin/check.js`, `bin/kreftjs.js`, `templates/app/AGENTS.md`)**:
  - Added `kreft check --fix` to automatically fix common LLM Vue/React→Kreft typos (`v-model`, `v-if`, `v-else-if`, `v-else`, `v-show`, `v-html`, `v-text`, `v-for`, `onClick`, `onChange`, `onInput`, `onSubmit`, `className`, and `this.<state>`) while leaving `k-skip` blocks untouched.
  - Added `--json` compact single-line output to all `kreft make:*` generators (`{ ok, command, created, updated }`).
  - Added a compact "Write Kreft, not React/Vue" reference table to `templates/app/AGENTS.md` and skipped generated `playground-runtime.js` in `bin/fullstack.js` route checks.
- **Documentation, Books & Full-Stack Dashboard Benchmark**:
  - Updated `docs/README.md`, `book/ar/` (including Chapter 28 for Laravel & WordPress), and rebuilt `book/kreft-book-ar.docx` and `book/kreft-book-en.docx`.
  - Added `bench/tokens/fullstack/dashboard` comparing Kreft, Next.js, and Nuxt on a real full-stack analytics & orders dashboard.
- Release 0.0.87-beta.

## 0.0.86-beta

- **Laravel & WordPress Integrations (`kreft init`, `kreft init laravel`, `kreft laravel:page`, `kreft init wordpress`)**:
  - Added smart project detection in `kreft init` so adding Kreft to an existing Laravel or WordPress project is separate from `kreft new` (standalone full-stack apps).
  - Full-page `.kreft` SPA mode for Laravel (`app/Support/Kreft.php`): `Kreft::render()`, `Kreft::share()`, `Kreft::defer()`, `Kreft::lazy()`, `Kreft::merge()`, `Kreft::can()`, `Kreft::routes()`, and `Kreft::location()`, plus `<x-kreft>` Blade/Livewire islands, automatic `@vite(['resources/css/app.css'])`, layout wrapping (`<x-layouts.app>` / `<x-app-layout>`), and cache-busted assets.
  - Rich Laravel frontend bridge (`public/js/kreft-bridge.js`, `window.kreft`): `visit`, `prefetch`, `route`, `call`, `submit`, `update`, `put`, `patch`, `delete`, `load`, `reload`, `refresh`, `form` (with automatic `FormData` & `_method` spoofing), `crud`, `filters`, `paginate` with Livewire-style `pg.render()`, `prompt` (single & multi-field dialogs), `confirm`, `toast` (6 positions, 4 types), `config` (custom Tailwind/CSS styling for toasts, confirms, prompts, and pagination), `modal`/`closeModal`, `optimistic`, `exportCsv`/`exportExcel`/`exportJson`/`exportPdf`/`download`, `dnd`/`reorder`, `poll`, `shortcut`, `copy`, and `debounce`.
  - WordPress plugin & widget mount integration (`templates/integrations/wordpress/`) with REST client and `[kreft]` shortcode support.
- **Core Runtime Fixes (`kreftjs.js`, `kreftjs.mjs`, `templates/app/frontend/kreftjs.js`)**:
  - `k-model` now binds before `@input` / `@change` handlers on the same element so event handlers always read the updated state on the same tick.
  - `{for u, i of list | search:q | sortBy:'name.asc'}` now supports comma-separated item/index aliases without requiring parentheses.
- **Modular CLI & Clean Architecture (`bin/integrations/`, `templates/integrations/`, `bin/cli/`, `bin/desktop/tauri-env.js`)**:
  - Extracted all Laravel and WordPress integration templates into real source files under `templates/integrations/` (syntax-checked with `php -l` and Node) and split the CLI into focused modules (`bin/integrations/{shared,laravel,wordpress}.js`, `bin/cli/{help,vscode,mock-api}.js`, `bin/desktop/tauri-env.js`).
  - Updated `bin/add.js` to accept a positional project directory (`kreft add laravel --force <dir>`) and updated `bin/security/install.js` to allow `inBundle: true` entries in `package-lock.json` (Tailwind v4 / Laravel 12 compatibility).
  - Updated `ARCHITECTURE.md`, `README.md`, `templates/app/AGENTS.md`, and `templates/integrations/laravel/public/kreft/AGENTS.md` for both human developers and AI agents.
- **Security Hardening**:
  - Added URL scheme guards (`isSafeUrl`) in `kreft-bridge.js` and `Kreft::location()`, path-traversal guards in `Kreft::render()` and `kreft laravel:page`, prototype-pollution guards in `kreft.query()` / `params()`, and automatic keyboard shortcut cleanup on SPA navigation.
- Release 0.0.86-beta.

## 0.0.85-beta

- **End-to-end type-safe Full-Stack (`kreft types` & `kreft check`)**:
  - Added `kreft types` (`bin/fullstack.js`) to generate `frontend/kreft-api.d.ts` from backend server actions (inferring required/optional/union/primitive types from validation `rules`), API routes, models, and migrations (`--check` for CI, `--json` for AI agents, auto-synced on `kreft build`).
  - `kreft check` now validates frontend calls to `Kreftjs.actions.*`, `Kreftjs.action(...)`, and static `Kreftjs.api.<method>('/api/...')` against backend actions, rules, and routes, and flags unvalidated raw `req.all()` / `req.body` mass-assignment in controllers as a `security` error.
- **High-power Database, Connections & Query Engine (`bin/db.js`, `bin/backend/query.js`, `bin/backend/model.js`)**:
  - Named multi-connections (`DB.addConnection`, `DB.on`, `DB.using`, `Model.on`), automatic read/write replica routing (`DB.configureReadWrite`), transaction deadlock/busy auto-retry (`DB.transaction(fn, { retries })`), query telemetry/slow-query profiling (`DB.listen`, `DB.onSlowQuery`, `DB.enableQueryLog`, `explain()`, `ping()`), and SQLite/MySQL/Postgres pool tuning.
  - Added cross-dialect `upsert()`, `insertOrIgnore()`, O(1) `cursorPaginate()`, `lazy()` / `lazyById()` async streaming, `whereJson()` / `whereJsonContains()` / `whereJsonLength()`, `search()` / `whereAny()` / `whereAll()`, CTEs (`withExpression` / `withRecursive`), `union` / `unionAll`, `lockForUpdate` / `sharedLock`, `remember()` TTL query caching, and Model relation aggregates (`withSum`, `withAvg`, `withMin`, `withMax`, `withExists`).
- **Teams & Multi-Tenant System (`bin/backend/tenant.js`, `kreft make:teams`)**:
  - Added `Tenant` (`Tenant.run`, `Tenant.middleware`, `Tenant.strict`, `Tenant.withoutTenant`, `Tenant.registerDatabase` for database-per-tenant), automatic ORM row isolation (`static tenantScoped = true` / `static tenantColumn`), `TeamRoles` wildcard RBAC, and `kreft make:teams` scaffolding.
- **Controller Validation Safety, Tauri Priority, English-only `lang/`, and `kreft make:auth`**:
  - `kreft make:controller --model` now auto-creates and wires `Store<Model>Request.validate(req)` / `Update<Model>Request.validate(req)`.
  - Tauri is now the default desktop runtime (`kreft new --desktop` and `kreft add desktop` select Tauri; Electron remains optional).
  - Removed `templates/app/lang/ar` so new projects ship with English (`en`) only by default.
  - Added `kreft make:auth` to scaffold and wire full Laravel-style authentication into any project.
- Release 0.0.85-beta.

## 0.0.84-beta

- Fixed `.env` and host-panel environment handling for Node.js hosting deployments (Hostinger `hbuilds`, GoDaddy, cPanel/Passenger, Render, Railway, Docker):
  - `bin/env.js`: strip UTF-8 BOMs, preserve literal `$` inside passwords when unbraced `$word` is not a defined variable, fall back to `.env.production` in production when `.env` is absent, give a clear permission error when `.env` is unreadable, ignore empty host placeholders when `.env` has a real value, and strip outer quotes stored by hosting panels (`cleanValue` / `normalizeEnv`) while safely expanding `${VAR}` in `PUBLIC_*` variables.
  - Database configuration (`bin/db.js`, `bin/production.js`, `bin/deploy.js`): added support for `DB_CONNECTION`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, and `DB_SSL` alongside `DATABASE_URL` (encoding special characters in credentials and detecting `mysql2` / `pg` drivers for `deploy/package.json`).
  - `deploy/` build and `server.js` (`bin/deploy.js`, `templates/app/server.js`, `bin/build.js`): copy `package-lock.json` into `deploy/` only when dependencies match `deploy/package.json`; add a `build` script to `deploy/package.json` and exit cleanly if `kreft build` is run inside `deploy/`; normalize file permissions on non-Windows (`0644`/`0755`) and use `COPY --chown=node:node . .` in `deploy/Dockerfile`; resolve `kreftjs` through `NODE_PATH` (for cPanel/GoDaddy `nodevenv`); filter CLI arguments in `server.js` and ignore host launcher arguments when loaded via `require()`/`lsnode`/Passenger.
  - AI-ready `deploy/` bundles & automatic build-time SEO (`bin/build-seo.js`, `bin/deploy.js`, `bin/build.js`, `bin/kreftjs.js`):
    - Every web `kreft build` now automatically writes `sitemap.xml`, `robots.txt`, and `llms.txt` (`llmstxt.org`) for public pages (excluding `Route.dev`, `auth`/`admin` routes, and omitted folders) without overwriting user-provided files, fills missing Open Graph, Twitter Card, canonical, and JSON-LD `WebSite` tags in `index.html`, and adds `mod_deflate` gzip compression and security headers to `dist/.htaccess` (`--url` sets the site origin; `--no-seo` opts out).
    - `kreft serve` rewrites local build placeholder URLs (`http://localhost:8000`) in `sitemap.xml`, `robots.txt`, and `llms.txt` to the live `APP_URL` automatically (stripping embedded credentials/queries and handling `HEAD` requests).
    - `deploy/` now includes `deploy-manifest.json` (zero-secret JSON map of runtime, SEO, API routes, models, tables, env key names, and maintenance commands) plus `AGENTS.md` and `CLAUDE.md` so AI agents can inspect and maintain deployed apps in one read; all three are blocked by `deploy/.htaccess` and `secret()` so visitors can never download them.
  - Server and path fixes (`bin/kreftjs.js`, `bin/backend/http.js`, `bin/layout.js`, `bin/guard.js`, `bin/ssr.js`): handle socket/named-pipe `PORT` values, do not silently switch ports on `EADDRINUSE` when an explicit production `PORT` is given, recognize `X-Forwarded-Scheme` / `Front-End-Https` / `X-Forwarded-Ssl` and local Unix domain socket proxies in `isTrustedProxy`, prevent `layout()` from climbing out of project roots named `src`/`app`/`public`, tolerate `EACCES`/`EPERM` in `guard.js` on restricted shared hosts, and skip SSR cleanly when listening on a Unix socket.
- Tauri Windows & Linux build reliability (`bin/tauri.js`, `bin/desktop/tauri-adapter.js`):
  - Windows: run `@tauri-apps/cli`'s JS entrypoint directly via Node (avoiding `cmd.exe` outer-quote stripping when paths have spaces), restore `#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]` in `src-tauri/src/main.rs`, discover Rust via `CARGO_HOME`/`USERPROFILE`, and add a pre-flight MSVC `link.exe`/`vswhere.exe` check.
  - Linux: default `NO_STRIP=true` and `APPIMAGE_EXTRACT_AND_RUN=1` on Linux builds (preventing `linuxdeploy` `.relr.dyn` strip crashes and `libfuse.so.2` errors), add a pre-flight check for `webkit2gtk-4.1`, `gtk+-3.0`, and `patchelf`, sanitize `.deb`/`.rpm` `shortDescription`/`publisher` and digit-leading Cargo crate names, and update `kreft tauri:ci` with the full Ubuntu 22.04 Tauri 2 libraries and AppImage env vars.
  - Cross-OS guard & CLI flags: support `--bundles=...` / `--target=...` / short flags in `kreft tauri:build` and stop early with `kreft tauri:ci` guidance when bundling for another OS.
- Release 0.0.84-beta.

## 0.0.83-beta

- The website's content now lives in SQLite (`demo/database/demo.db`): products, their installers and news. The Products page reads `/api/products`, shows a **Built with** field (Kreft, Claude, DeepSeek, Codex …) and counts every download; `/news` shows the release notes. The database README says how to add rows and run the seeders.
- The website has a hidden administrator area at `/kreft/administrator`: sign in with email and password, then a 6-digit code sent by email (printed in the terminal in development), a forgot-password and reset-password page, and a dashboard that adds products, installers and news. There is no register route, no public link to these pages, and every `/api/admin/...` address checks the signed-in cookie, and a change also needs the XSRF header. `demo/.env.example` lists `APP_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `MAIL_URL`.
- Tauri: one page API for both desktop runtimes. A Tauri window now has `window.kreftDesktop` (also `Kreftjs.desktop`) with the same names as Electron's: `getInfo`, `minimize`, `maximize`, `close`, `notify`, `showOpenDialog`, `showSaveDialog`, `showMessageBox`, `getMenu`, `setMenu`, `openDevTools`, `onMenu`, `onTray`, `onUpdate`, `checkForUpdates`, `installUpdate`, `invoke`, `on`. Tauri also has `setTitle`, `setFullscreen`, `setAlwaysOnTop`, `startDragging`, `openExternal`, `copyText`, `readText`, `onShortcut`, `onDeepLink` and `onSecondInstance`. A function whose plugin is missing names the word to add to the settings. `Kreftjs.shell`, `Kreftjs.isElectron` and `Kreftjs.native.platform()` tell a Tauri window from Electron, although both have `kreftDesktop` now.
- Tauri: Rust commands with nothing to wire. Kreft finds every `#[tauri::command]` in `src-tauri/src/` (in `main.rs` and in modules) and registers it, so there is no `generate_handler![…]` to keep up to date. Pages call `kreftDesktop.commands.greet('Ada')` with the arguments in order, or `kreftDesktop.invoke('greet', { name })`. `src-tauri/kreft-desktop.d.ts` types every command from its Rust signature. `kreft tauri:sync` reports a command in a file that is not included, one that is not `pub`, and two with one name. A new `main.rs` has a `greet` example. Remove `.invoke_handler(…)` from an existing `main.rs`: it replaces what Kreft registers. `kreft tauri:dev` and `kreft tauri:build` now stop before compiling while it is still there, and show the file, the line and the one-line fix (an app that skipped the removal opened with the menu, DevTools and its own commands missing).
- Tauri: the official plugins by name. `plugins: ['dialog', 'store', 'sql', 'clipboard', 'fs', 'autostart', 'os', 'log', 'process', 'opener', 'notification', 'window-state', 'single-instance', 'deep-link', 'global-shortcut']` in `config/tauri.config.js` writes the crate, the `.plugin(…)` line and the permission, and takes them away when the word goes. New settings that bring their plugin: `app.singleInstance` (registered first, as Tauri requires), `window.rememberState`, `shortcuts: [{ accelerator, id }]` (global shortcuts, heard with `kreftDesktop.onShortcut`), `deepLinks.schemes` (heard with `kreftDesktop.onDeepLink`, also for the link that started the app).
- Tauri: `backend.url`. The installed app sends `api.get('/api/…')` to your server; `kreft tauri:dev` keeps using the dev server. The address is allowed in the Content-Security-Policy.
- Tauri: smaller and safer by default. `packaging.tauri.optimize: 'size'` writes the release profile the Tauri docs recommend (link-time optimization, one code unit, `panic = "abort"`, stripped) in its own marked block of `Cargo.toml` (`'speed'`, `'none'`; your own `[profile.release]` is kept). `removeUnusedCommands` leaves out plugin commands no permission allows. `security.csp` is `'auto'` for Tauri: a strict policy made for Kreft builds (no `eval`, scripts only from the app, no frames), with `backend.url` and `webview.allowedNavigation` allowed, and none during `tauri:dev`. A config file written earlier keeps its `csp: null` until you change it. A link to another site now opens in the system browser (`webview.openExternalLinksInBrowser`, already on by default; before, it was only blocked). `tauri:build` prints the size of the program and of each installer.
- Tauri releases: `kreft tauri:keys` makes the update key pair, with the private key in `~/.tauri/<app id>.key`, outside the project, and the public one in `src-tauri/kreft-updater.pub`, used when `updates.pubkey` is null. With updates on, `tauri:build` stops before compiling when there is no private key, signs with it by itself, and writes `latest.json` next to the installers. `updates.url` may now be the folder (its `latest.json` is read). Signing settings: `packaging.tauri.macSigningIdentity`, `windowsCertificateThumbprint`, `windowsSignCommand`, `windowsTimestampUrl`; a release build says what will be signed and notarized. `kreft tauri:ci` writes a GitHub Actions workflow that builds for macOS (Apple Silicon and Intel), Windows and Linux and puts the installers on a draft release. On Windows it puts the Visual Studio C++ tools on PATH before the build, so `link.exe` is found (`ilammy/msvc-dev-cmd`).
- Tauri: `kreft tauri:dev` writes `src-tauri/` again when `config/tauri.config.js` or a Rust file changes, so a new menu entry, plugin or command needs no restart.
- AI agents: `kreft map desktop` (and the full map) shows the desktop side: runtimes, window, plugins, permissions, CSP, every Rust command with typed arguments and its line, and the menu, tray, shortcut and deep-link ids the page can hear. `kreft check` reports a call to a Rust command that does not exist, wrong arguments (including a snake_case name Tauri would not see), a `kreftDesktop` function whose plugin the app does not have, and `.invoke_handler` in `main.rs`, each with the fix. New apps' AGENTS.md says how desktop code is written.
- `@tauri-apps/cli` for new Tauri projects is `^2.4.0` (needed by `removeUnusedCommands`).
- Tested for real on macOS: an app with all sixteen plugins, shortcuts, deep links, one instance, tray, updates and Rust commands in two files compiles with Tauri 2.12. Its window ran `kreftDesktop` (a Rust command, app info, menu, an unknown command, a missing plugin), and the policy blocked `eval`. `npm run test:desktop` checks the same. Windows, Linux, signing and the CI workflow were not run.
- Release 0.0.83-beta.

## 0.0.82-beta

- Fewer tokens for AI agents:
  - `kreft map --json` is about 40% smaller: one line of text per entry (`GET /api/posts PostController@index mw=auth L12`), file paths from `frontend/` or `backend/`, API routes grouped by their route file. In a 58-page app with 148 API routes it went from 14,500 tokens to 8,500. Page titles and API route names are left out; `kreft map --json=full` gives the old map, an object per entry, for scripts.
  - `kreft map api` (or `pages`, `components`, `layouts`, `errors`, `actions`, `models`, `tables`, `settings`, `commands`, several at once) gives only those parts: the API alone is 2,800 tokens. A folder named like a part is `./api`.
  - A `.ignore` file leaves Kreft's own files (`frontend/kreftjs.js`, `frontend/kreftjs.d.ts`, `backend/server.d.ts`, about 115,000 tokens) out of searches. ripgrep and the AI agents that search with it read it; the browser, the build and git do not. In a real app a search for `route` gave 8,000 tokens of results, 6,000 of them from `kreftjs.js`. `kreft new` writes it; `kreft update` adds it to older apps, keeping lines already there.
  - `kreft update` keeps its backups in `.kreft/backup/` instead of `frontend/kreftjs.js.bak` (another 80,000 tokens in every search, and a file the browser could be sent). A `.bak` left by an older update is moved there as `.older`.
  - New apps' AGENTS.md says how to ask for one part of the map, and that `kreftjs.js` is the framework.
- Release 0.0.82-beta.

## 0.0.81-beta

- Fixed: `$router.replace({ query: { … } })`, `$router.push({ query })` and `<kreft-link :to="{ query }">` with no `path` and no `name` went to the home page `/`. They now stay on the current page and change only the query (or the hash), as in Vue Router, so a search box or a filter no longer has to pass `path: $route.path`.
- Security: the error monitor and the `tests/` pages of a new app are only for the developer now. They sit inside the new `Route.dev(() => { … })` group, so `kreft dev` shows them and a built app leaves them out (visitors get a 404 for `/error-monitor` and `/tests`). The side menu hides their links with the new `$router.has(name)`. In an existing app, wrap those routes in `routes/web.kreft` in `Route.dev(() => { … })`.
- Security: in production every page now carries a `Content-Security-Policy`. The default, `frame-ancestors 'self'; base-uri 'self'; object-src 'none'`, breaks no app. Set `CONTENT_SECURITY_POLICY` in `.env` for a stricter one.
- New: `kreft serve --share` and `kreft dev --share` open the app to phones and computers on the same Wi-Fi. The terminal lists this computer's network addresses and draws a QR code to scan. A production server lets those addresses through over `http://` (there is no certificate for them); the real domain is still sent to `https://`. The banner's Network line now shows the real address instead of `http://0.0.0.0`.
- Fixed: an option `kreft dev` or `kreft serve` does not know (a typo, or one from a newer Kreft) was taken for the folder to serve ("Nothing to serve in …/--share"). It is now named as an unknown option and ignored.
- Security: `kreft dev` and `kreft serve` started in folders that are not a site: the home folder (its hidden `.kreft` settings folder was taken for a `.kreft` page), any folder below a `kreftjs.config.json`, a project's `backend/` (`kreft dev backend`), or any folder when `DATABASE_URL` was set. Now only what is in the folder itself counts (an `index.html`, `.kreft` pages, its own `kreftjs.config.json`), or a project made by `kreft new`, or `--db` / `--api` / `--server` / `--backend`. A folder inside a project says which project to start instead. `--force` still serves any folder.
- Release 0.0.81-beta.

## 0.0.80-beta

- Every new app now opens with a top navigation bar on the first page and on every sign-in page: the project name, Home, a **Docs** link to https://kreftjs.com/docs, Log in / Sign up (or Dashboard when signed in), and a square sun/moon button that switches dark and light mode.
- The first page no longer carries a DeepSeek credit.
- Release 0.0.80-beta.

## 0.0.56-beta

- New projects no longer ship the welcome tour or a copy of the Kreft manual: `pages/Welcome.kreft`, `layouts/docs.kreft` and the `/welcome` and `/docs` routes are gone. Every Documentation link now opens **https://kreftjs.com/docs**, so the manual has one home and a new app stays small.
- The sign-in pages use the same blueprint sheet as a new project's first page: the project title block, a Detail A card showing `Hello, world.`, the component/route/state/runtime table, grid paper with wave contours, and the same flat square controls. Login, register, password reset, email verification and confirmation all share it, on phones too.
- DeepSeek pair mark: the first page and the auth title block carry a small `DS` credit, and the live waves use DeepSeek blue.

## 0.0.55-beta

- Fixed: an app built for a desktop, phone or TV shell also ran when its files were opened in an ordinary web browser. Now only a web build runs in a browser. A build for Electron, Tauri, iOS / Android (Capacitor), HarmonyOS or TV starts only inside its shell; in a browser the app is not mounted and the page says it is a desktop, phone, HarmonyOS or TV app (in Arabic when `<html lang>` is Arabic). `electron:build`, `tauri:build`, `mobile:build` and `harmony:build` record the target themselves, and `kreft build --target web|electron|tauri|desktop|mobile|harmony|tv` says it by hand (`web` is the default, so websites are unchanged). The target is written into the built `kreftjs.js`, the file that mounts the app, so no build can leave the check out; `--prerender` is refused for these targets. New: `Kreftjs.target` and `Kreftjs.shell`.
- During development the app still runs in a browser: `electron:dev`, `tauri:dev` and `mobile:dev` (or `kreft dev --target electron`) show it with a bar saying it is a development preview and the built app will not start in a browser. Inside the shell there is no bar.
- A new project opens on a new start page (`frontend/pages/Home.kreft`), drawn as a blueprint sheet in the style of kreftjs.com: the project name and Kreft version in the title block, a table of what the page is made of, a drawing of the page with labeled parts over lines that bend away from the pointer, and a live "Hello, world." card whose button counts clicks. It is still one small `.kreft` file that teaches the language: change `state name = 'world'` and save. Light and dark, phone width, and no moving lines for people who asked for less motion. The links to Log in, Sign up, the tour and the docs are under the sheet (`--no-auth` removes the sign-in ones).

## 0.0.54-beta

- `watch … after` has a longest wait: `watch draft after 1 second, at most 5 seconds { save() }` runs one second after the changes stop, and never later than five seconds after the first change, so a value that keeps changing (someone typing a long text) is still saved on the way. `kreft check` shows how to write an unclear limit, and VS Code colours `at most`.
- Fixed: a `watch … after` still waiting when its component went away (the visitor opened another page) was dropped, so the last change of a draft saved that way was lost. It now runs at that moment. It still never runs while a page is drawn on the server.

## 0.0.53-beta

- Fixed: a visitor who had opened a built app before could get an empty page after an update (in the console, `Cannot read properties of undefined (reading 'map')`). A module a page imports (`import { x } from './markdown.js'`) had no content hash, so the browser kept its old copy beside the new page. `kreft build` now gives these modules a `?v=` hash too, so an update always reaches the browser. Seen on the kreftjs.com docs.
- Clearing caches, as in Laravel: `kreft view:clear` clears the pages the server drew (every running server empties its page cache within a second, also another process), `kreft optimize:clear` clears the cache and those pages at once, and `config:clear`, `route:clear` and `event:clear` say there is nothing to clear (Kreft caches none of them), so a deploy script written for Laravel still runs. `kreft cache:clear` with the cache in files or Redis no longer needs a database, and with no database set it still empties `backend/storage/cache`.

## 0.0.52-beta

- Fixed: what a component shares (`shared` / `share`) did not reach what is put in its `<slot>`, so a page inside its layout could not `receive` the layout's settings (it showed the raw `{ … }` and warned "Nothing was shared"). Slot content now sees what the component with the `<slot>` shares, as in Vue, while keeping its own scope. Found by building a demo app.
- `npm run book` (for people working on Kreft) makes the two books from their Markdown: the Arabic one from `book/ar/` in the order of its index, the English one from the manual, with the version on the cover. A chapter left out of the index stops it. The Arabic book has a new chapter on AI agents, and both books have the new words (`{if}`, `every` / `after`, `watch … after`, `shared`).

## 0.0.51-beta

- `bench/tokens/`: the same five apps in Kreft, React, Vue and Svelte, and a script that counts their code tokens. Kreft takes the fewest in every app: 561 in all, against 848 (Vue), 851 (Svelte) and 1,077 (React). A test keeps the Kreft versions working and the shortest.
- The Arabic book's mobile chapter pointed to the old chapter number for desktop apps; the mobile-docs test now finds the chapter by its name, so renumbering the book does not break it.
- `kreft map` (`--json` for AI agents): the whole project in one answer: pages with their middleware, components with their props and events, layouts, API routes with their handlers and `file:line`, server actions, models, tables with their columns, setting names and commands. About 16 times smaller than the source files an agent would otherwise read (2,800 tokens instead of 46,000 in a new app). It reads the project as text, runs none of its code and never reads `.env`. New apps' AGENTS.md starts with it.
- Security: `kreft build` (and the new `kreft check`) ran each prop's default value on your computer to learn its type, so a `.kreft` file with `prop x = process.mainModule.require('child_process')…` ran that code when someone built or checked the project (for example an AI agent asked to check a cloned repository). The type is now read from the text (a number, true/false, a text or a function) and nothing is run.
- `{if}` and `{for}` inside a tag's attributes (`class="{if on}x{/if}"`) now stop with a message that shows what to write instead; they used to put a broken `<template>` inside the tag without a word.
- `every` / `after` / `watch … after`: `every second`, `every minute` and `every hour` work as said; a name and its unit need a space (`delay ms`); a slow `every` skips a turn instead of overlapping itself; a time that is not a number does not run, `every` waits at least 10 ms, and a wait longer than about 24.8 days is capped instead of firing at once.
- New words that read like English:
  - `{if user} … {elif other} … {else} … {/if}` in templates, written like `{for}` (the same as `k-if` / `k-elif` / `k-else`).
  - `every 30 seconds { … }` and `after 2 seconds { … }`: timers that start when the component is on the screen and stop by themselves when it goes (an `every` also rests while a kept component is put away). Never while a page is drawn on the server or prerendered. Units: `ms`, `seconds`, `minutes`, `hours`; the time can be a name or an expression.
  - `watch query after 300ms { … }`: runs once the value has stopped changing for that long (for search boxes), with the value from before the changes as `old`.
  - Clear messages for every mistake (`{else} must be inside an {if}`, `{elif} after {else}`, `Write it like: every 30 seconds { … }`), and `kreft check` points at the line in the file. VS Code, Sublime and Vim colour the new words; AGENTS.md teaches them.
- Built for AI agents: every new app gets an `AGENTS.md` (the commands, where things are, the whole `.kreft` language with an example, and the rules that keep the user's data safe) and a `CLAUDE.md` that loads it, so Claude Code, Cursor, Copilot and other agents write Kreft right from the start. TypeScript apps get the TypeScript version.
- `kreft check` (`--json` for agents and editors): finds the mistakes a build or the browser would hit, without building, in well under a second, each with its file, line and a fix. It also catches broken expressions in templates (`{ count + }`, `k-if="x >"`) that `kreft build` let through and only the browser reported. Exit code 1 when there is a problem.
- Fixed: a new app's README told you to run `npm test`, which new apps do not have; it now shows `npx kreft check`.
- `kreft build` no longer prepares the expressions inside a `k-skip` element, which the browser never runs.
- The kreftjs.com Sharing page no longer logs a warning in the browser console (its `&#123; … &#125;` text was read as an expression).
- `shared`, a new `.kreft` keyword that reads like English: `shared settings = { theme: 'dark', lang: 'en' }` is state this component uses like any `state` and also shares with everything inside it (`receive settings`), the same as `state settings = { … }` followed by `share settings = settings`. A change in the component or in any receiver shows everywhere, also when the whole value is replaced (`settings = { … }`, on either side): receivers get a live reference to the state. A variable named `shared` is still code. VS Code, Sublime and Vim colour the new word, and the kreftjs.com Sharing page uses it.

## 0.0.50-beta

- `kreft build` no longer deletes the app's settings and data when it writes `deploy/` again. Before, every build removed the whole folder, so on a server that builds in place the settings, the database and customer uploads were lost. Now the new code replaces the old (files that are gone from the project are removed), and `.env` / `.env.*` (not `.env.example`), every database file (`*.db`, `*.sqlite` with `-wal`, `-shm`, `-journal`), all of `backend/storage/` (uploads, sessions, cache, logs, queued jobs), `node_modules/`, `public/.well-known/` and the `public/storage` link are kept as they are. The build lists them after `Kept:`.
- Fixed: on a host that builds the project (the new 0.0.49-beta setup), the database and uploads could be deleted. The project's `server.js` started `deploy/server.js`, so a SQLite database (`DATABASE_URL=sqlite:backend/database/app.db`) and uploaded files were saved inside `deploy/`, and `kreft build` deletes and writes `deploy/` again: the next build or redeploy erased them. `server.js` now runs `kreft serve dist` from the project folder (the same as `npm run serve`): the data stays in the project's `backend/`, which a build never touches, and `.env` in the project folder is read. It also checks the Node.js version and says what to do when `dist/` or the kreftjs package is missing. Apps made with 0.0.49-beta: copy `server.js` from a new app (`kreft new`), or set `"start": "kreft serve dist"`.

## 0.0.49-beta

- New apps deploy on Node.js hosts that build the project themselves (Hostinger's *Node.js app* with uploaded files, and similar importers that run `npm install`, `npm run build`, `npm start`). Before, a new app's `package.json` had no dependencies, so the host's build stopped with `sh: kreft: command not found`, and `npm start` was `kreft dev --seed`, the development server with the demo login. Now `kreft new` writes `"dependencies": { "kreftjs": "<this version>" }`, `"engines": { "node": ">=22.5" }`, `npm start` = `node server.js`, and a `server.js` in the project that starts the production server (or says to build first; see 0.0.50-beta). `npm run dev` is unchanged, and the next steps after `kreft new` now say `npm install`. An app made before this version: add `kreftjs` to its dependencies, set `"start": "kreft serve dist"` (not `node deploy/server.js`: see 0.0.50-beta), and run `npm install` to update `package-lock.json` (the manual's deploy chapter has the steps).

## 0.0.48-beta

- Security: with `KREFT_SSR=all` (new apps), any request with a `Cookie` header, even a made-up one, was drawn again for that visitor instead of being answered from the guest cache: about 100 times the work of a cached page, from anyone, without logging in, in the same process as `/api`. Now only a login counts as signed in: the session cookie (`kreft_session`, or `SESSION_COOKIE`), a cookie named in the new `KREFT_SSR_COOKIES`, or an `Authorization` header. Other cookies (analytics, a theme) get the shared guest page, which also makes pages faster for those visitors. Found by a security review of 0.0.47-beta; update if you use `KREFT_SSR=all`.
- The manual has four sections, like the kreftjs.com docs: `/docs` is a start page with a card each for Web, Desktop, Mobile and TV, and `/docs/web`, `/docs/desktop`, `/docs/mobile`, `/docs/tv` show that section's chapters with their own menu. Search covers all of them, and old `/docs#heading` links open the right section. New apps get the same viewer (`/docs/:section`). A new TV apps chapter says what is planned; TV apps are still not available.

## 0.0.47-beta

- Fixes from building a real app (a blog: model, file pages, a server action, build, deploy) before this release:
  - With file-based routing on, a page that a route file already shows is no longer added again by its file name (a new app turning on `'pages/'` got `/home` and `/auth/login` as second addresses of its pages).
  - `kreft sitemap` reads route files the way the browser does: a `prefix` is added (`/tests/about`, not `/about`), and pages inside a `middleware('auth')` group are left out (`guest` pages stay in).
  - `k-for="post in posts"` over a `load` value no longer leaves the page blank with "Cannot read properties of undefined (reading 'query')": the page is drawn and a warning says to write `posts.data`. A `<kreft-link>` or `go()` with no address warns instead of breaking the page.
  - `$router.push(to)` (the same as `go`) and, in the backend, `req.param(name)` (the same as `req.route`), for developers coming from Vue Router, Next and Express.
  - The server banner says PRODUCTION under `node server.js` / `kreft serve` and shows the real start-up time; the "Press h for help" line, which did nothing, is gone.

- Cached server-drawn pages refresh like Next.js ISR: a page older than `KREFT_SSR_TTL` is still sent at once and drawn again in the background for the next visitor (`KREFT_SSR_STALE=off` to wait instead), and `revalidatePage('/posts/hello')` (or `'/posts/*'`, `'*'`) from backend code has a page drawn fresh on the next request.

- `kreft build` splits the app by page, like Next.js and Nuxt: each page of `pages/` becomes its own file (`pages/Users.js?v=<hash>`, kept a year by the browser), loaded the first time it is visited; `app.js` keeps the shell, layouts and shared components (132 KB → 67 KB in a new app). Pages drawn on the server load their file the same way. `--no-split` keeps one `app.js`.

- Server actions: functions in `backend/app/Actions/` wrapped in `action({ rules, public, authorize, middleware }, fn)` are called from pages with `Kreftjs.actions.posts.create(input)` (or `Kreftjs.action('posts/create')`), and work with `form.$submit`. Each is a POST route through the normal middleware; signed-in users only unless `public: true`; only `action()` exports are reachable. `kreft make:action`.

- File-based routing, like Next.js and Nuxt: `Kreftjs.router({ routes: ['routes/web.kreft', 'pages/'] })` makes a route of every page in `frontend/pages/` by its file name (`About.kreft` → `/about`, `posts/[slug].kreft` → `/posts/:slug`, `[[id]]` optional, `[...rest]` catch-all, `(group)` folders, `_parts` skipped). A page sets its route with `title 'Users'` and `middleware auth, admin` lines at the top (next to `layout`). `kreft dev` lists the pages at `/__kreft/pages.json`, `kreft build` puts the list into `app.js`, and `kreft sitemap` includes them.
- Fixed: with `<kreft-view k-animate.after="…">` (new apps have it), moving to another page could hang on the old page in a tab that gets no animation frames (a background tab, a frozen webview): the next page now mounts after 100 ms at the latest.
- Fixed: a page without a `title` now shows the app's own title, not the previous page's.

- Pages drawn on the server for every visitor, like Next.js and Nuxt, with no extra package: a small built-in server DOM (`bin/ssr/dom.js`) and a renderer (`bin/ssr/light.js`) that draws each page in its own sandbox. `KREFT_SSR=all` (the default in new apps) draws every page; the data the page loads with `api.get` is loaded on the server, sent inside the page (`<script id="kreft-data">`), and reused by the browser instead of asking again. A signed-in visitor gets the page drawn with their own data (their cookie or token goes to your server only; new apps' `auth` store starts from `window.__KREFT_SSR_USER__`), sent `private, no-store` and never cached. Guest pages are cached. 8 pages are drawn at once (`KREFT_SSR_CONCURRENCY`); jsdom remains available with `KREFT_SSR_ENGINE=jsdom`.
- Production deploys that run without manual fixing: `deploy/server.js` (the start file cPanel/Passenger, GoDaddy, Hostinger, pm2 and Docker find by themselves; `npm start` and `main` point at it), a start-up check in `kreft serve` that lists every missing or wrong setting (APP_KEY, APP_URL, DATABASE_URL and its `mysql2`/`pg` driver, Node.js 22.5+, writable storage) and exits 1, `KREFT_MIGRATE_ON_START=true`, a `GET /up` health check (`HEALTH_PATH`), `deploy/.htaccess` that serves `public/` and refuses `backend/`, `.env` and the server files when the whole folder lands in `public_html`, `deploy/Dockerfile` + `.dockerignore`, `deploy/ecosystem.config.cjs` (pm2: web, queue worker, scheduler), the `kreft deploy:check` command, and host-by-host steps in `deploy/README.md`. `HOST` is now also read from `.env`.
- `deploy/package.json` lists the database driver your `DATABASE_URL` needs (`mysql2` for MySQL / MariaDB, `pg` for PostgreSQL, at the version your project uses). On a Node.js host (GoDaddy, Hostinger, a VPS) the app stopped at start with "install its driver" when the driver was only installed on your computer.
- The message for a missing database driver names the package to install: `npm install mysql2`, not `kreft add mysql2/promise`.

## 0.0.46-beta

- `kreft build` in a project with a backend also writes `deploy/`: the whole app ready to upload to a Node.js host, in the same folders as the project (like a Laravel app) instead of one file: `public/` (the built site), `backend/` (app, routes, config, migrations… as they are, with empty `storage/` folders), `lang/`, a `package.json` (`npm start` = `kreft serve public`, `npm run migrate`, your packages + kreftjs), `.env.example` and a README. Your `.env`, `node_modules`, the local database, storage contents, keys and hidden files never go in. `dist/` is still written as before; `--no-deploy` skips the new folder, and the desktop and phone builds skip it by themselves.
- `kreft serve` also takes `PORT` from `.env` (it only read the environment before).

- `kreft build` no longer ships the Kreft manual with your app. `kreft new` puts it in `frontend/docs/` for you to read while developing (`kreft dev` serves it at `/docs`); the build now leaves that folder out, does not compile its viewer into `app.js` (about 24 KB less), and the built app has no `/docs` route. The app's own links already go to `PUBLIC_DOCS_URL`. Keep it with `kreft build --with-docs`; a `docs/` folder of your own is still copied.

## 0.0.45-beta (not published: everything below ships in 0.0.46-beta)

- Security: a WebSocket client could make the server keep memory without limit, with no login: thousands of empty fragments of a message that never ends, or pings whose answers it never reads. The server process (the site and `/api` too) could run out of memory. Now every frame counts toward a per-socket limit (`BROADCAST_MAX_FRAMES`, 1000 per window), a message may have at most `BROADCAST_MAX_FRAGMENTS` (128) parts, and pongs are dropped with the socket when it does not read (`BROADCAST_MAX_BUFFER_KB`). Found by a security review of 0.0.44-beta; update if your app uses real-time broadcasting.
- The documentation page is much faster on phones: each chapter is its own section, and the browser only lays out the chapters near the screen (`content-visibility`). The page stays one long page; links, search and the menu work as before.
- Credits: Kreft was created by Mohamoud Hussen Abdi (github.com/gadhyare) with Claude AI. Shown on the website, in the manual, the README, the books and `package.json` (`author`).

## 0.0.44-beta

- Real-time broadcasting, built in with no dependency: a WebSocket server (RFC 6455) on the same port as your app, with Server-Sent Events as fallback. Events with `broadcastOn()` reach the browsers on their channels when you `await event(...)`; `broadcast(e).toOthers(req)` skips the sender; `Broadcast.to('news').emit(...)` needs no class. Private and presence channels are authorized in `routes/channels.js` through `POST /api/broadcasting/auth`, which runs your `auth` middleware (session cookie + XSRF, or an API token) and answers with an HMAC token bound to one socket and one channel. Presence channels list who is here (`here`, `joining`, `leaving`), clients can whisper, and notifications have a `broadcast` channel. `BROADCAST_CONNECTION=redis` shares events and presence across processes and servers through Redis pub/sub.
- In the browser: `Kreftjs.channel(name)`, `Kreftjs.private(name)`, `Kreftjs.presence(name)` with `.listen()`, `.notification()`, `.whisper()`, `.here()`, `.members`; `Kreftjs.echo.state` says whether it is connected. It reconnects by itself (backoff with jitter, and when the network comes back), joins its channels again, falls back to SSE, and `Kreftjs.api` sends `X-Socket-ID`. Typed in `kreftjs.d.ts`; `kreftjs.mjs` exports them.
- Real-time security: Origin and host checks on every upgrade, masked frames and UTF-8 only, no compression, limits on message size, connections per address and in total, channels per socket, messages per window and unsent bytes, banned addresses (Shield) refused. All of them can be set in `.env` (`BROADCAST_MAX_*`).
- Jobs: `timeout`, `failOnTimeout`, `maxExceptions`, `retryUntil()`, `tries = 0` (no limit), `backoff = 'exponential'` or a `backoff()` method, unique jobs (`static unique`, `uniqueId()`, `uniqueFor`), `this.release(seconds)`, `this.fail(error)`, `this.attempts()`, `dispatchIf`, `dispatchUnless`, `dispatchAfterResponse`. Job middleware: `RateLimited`, `WithoutOverlapping`, `ThrottlesExceptions`, `Skip`.
- Chains and batches: `Bus.chain([...]).catch(job)` and `Bus.batch([...]).then(job).catch(job).finally(job).allowFailures()`, with progress, cancel and `add()`, kept in a new `job_batches` table (`kreft queue:batches-table` for existing apps). Callbacks are jobs, never functions, so they can run in any process.
- Workers: queues are taken in the order given (`--queue=high,default`), `*` means every queue, a job whose worker died is taken again after `QUEUE_RETRY_AFTER` seconds (database and Redis), Redis keeps reserved jobs apart so a crash loses none, and `kreft queue:work` stops gracefully on Ctrl+C / SIGTERM and takes `--max-jobs`, `--max-time`, `--memory`, `--sleep`, `--rest`, `--connection`. New `memory` connection for tests.
- New commands: `queue:forget`, `queue:prune-failed`, `queue:monitor`, `queue:batches`, `queue:retry-batch`, `queue:prune-batches`, `queue:batches-table`, `channel:list`, `make:channel`, `make:event --broadcast`. `queue:failed`, `queue:retry` and `queue:clear` work with Redis too.
- Events: wildcard listeners (`Event.listen('user.*', fn)`), subscribers in `app/Listeners`, `Event.once`, `Event.until`, `Event.off`; queued listeners get `tries`, `backoff`, `delay`, `shouldQueue()` and `failed(event, error)`.
- Testing: `Queue.fake()` (`assertPushed`, `assertPushedOn`, `assertNotPushed`, `assertNothingPushed`, `assertCount`), `Bus.assertChained`, `Bus.assertBatched`, `Event.fake()` (`assertDispatched`, `assertNotDispatched`, `assertListening`), `Broadcast.fake()` (`assertBroadcast`, `assertBroadcastOn`), and worker hooks `Queue.before/after/failing/on(...)`.
- Fixed: `backend.ready()` could return while the route files were still loading.

## 0.0.43-beta

- The runtime is also an ES module, `kreftjs.mjs`: `import Kreftjs, { state, app, router } from 'kreftjs'` in bundlers and Node. `require` and `<script src="kreftjs.js">` keep the classic file. The module still sets `window.Kreftjs` and reuses a copy already loaded by a `<script>` tag. It is generated from `kreftjs.js` (`node bin/esm.js`), the named exports are typed in `kreftjs.d.ts`, and `package.json` gains `module`, an `import` condition and an exact `sideEffects` list.

## 0.0.42-beta

- Package security: `kreft add` / `kreft install` check more than any other installer, before anything is installed. New packages are refused when the npm registry signature does not match (ECDSA, checked on every install), when earlier versions were built by CI with provenance and the new one was not (a stolen token), when they are younger than `security.minimumReleaseAgeHours` (72 hours by default, an older version is suggested), when the name is a look-alike of a popular package (`expres`, `lodahs`, `@type/node`), or when a scan of their code finds what malware does (install scripts that fetch code, exfiltration addresses, credential files read and sent, decoded `eval`). See docs/package-security.md.
- The wait never keeps you on a vulnerable version: a young version that fixes a known advisory of the one you have goes through, and `--allow-new name@version` lets one exact version through once. Every other check still applies.
- Install scripts can be allowed for one exact version and its bytes: `kreft install --allow-script esbuild@0.24.2` scans it, records its integrity and runs it; `--forget-script` removes it.
- Security fixes (from an audit): `<kreft-component :is>` only loads `.kreft` files from your own site (never `data:` or another origin); `cleanHtml` decodes `&#X…;` entities and drops `noembed`, `xmp`, `noframes` and `plaintext`; `kreft build` no longer copies hidden files, keys, certificates, dumps, Docker files or a flat `config/` into `dist`, and its `.htaccess` refuses them; `kreft dev` / `kreft serve` keep `server/` and `config/` private whatever the letter case (macOS, Windows).

## 0.0.41-beta

- Phone UI kit, a new look for all of it: one set of colours, sizes, shadows and motion at the top of `edge.css` (light and dark), and every component reads it. Right-to-left languages mirror by themselves, people who asked for less motion get none, and there is a visible keyboard focus.
- Top bar: a `large` title that folds into the bar as the page scrolls, a `loading` line, dot badges, a `below` slot. Bottom bar: the indicator slides to the active button, dot badges, a `primary` raised round button. Side menu: a backdrop, drag to close, Esc, sections, dividers, a header with a name and a picture.
- Components do more: button (`soft`, `success`, `iconEnd`, `square`, `badge`), floating button (`actions`, a speed dial), text input (`prefix`, `suffix`, `counter`, `variant`), list (`header`, `footer`, coloured icon tiles), progress bar (`circle`), radio group (`cards`), tab row (`pills`), modal (`icon`, `tone`, `position`), menu (sections, ticks, opens upward when there is no room), 11 new icons.
- Fixed: a filled button no longer turns see-through while a mouse is on it, or after a tap on a phone.
- The `/edge` page shows all of it, with a new "Bars" tab; the phone home page has coloured shortcut tiles.

## 0.0.40-beta

- Editors: Emmet in `.kreft` files (`ul>li*3` in `<view>`, `m10` in `<style>`) in VS Code, Antigravity, Cursor, Sublime Text and Zed, and two new plugins, for JetBrains IDEs (WebStorm, PhpStorm, IDEA...) and for Vim / Neovim. `kreft editor <name>` installs one: `vscode`, `sublime`, `zed`, `jetbrains`, `vim`. `kreft editor <name> --download` writes it as one file instead (`.vsix`, `.sublime-package`, `.jar`, `.zip`). The manual has a part for each editor: Editor plugins.
- The package and the editor plugins name the website, kreftjs.com, and the repository's new address, github.com/gadhyare/kreftjs.

## 0.0.39-beta

- Release builds: the server address built into an app is the one you decided (a stale PUBLIC_API_URL in the terminal can no longer replace it), and the finished build is checked before anything is signed.
- Website builds never copy signing keys, native projects, release files, security reports or the Capacitor config, also in projects with index.html at the top.
- Package security judges a shared dependency whose version the new package changes, and cancelling or interrupting an install leaves no stage folders behind.
- `kreft electron:build` keeps every electron-builder option with its value (`--publish never`, `--win nsis`, `--mac dmg zip`).
- Tauri on Windows: `tauri dev` passes its settings as a file. The Tauri window refuses to navigate outside the app and `webview.allowedNavigation`.
- Electron grants a permission only to the app's own pages (a frame of unknown address gets none) and refuses redirects of the window to other sites. `kreft add electron` allows the installed Electron's install script in `allowScripts` (an exact version, as npm requires) and `electron:dev` downloads the app if npm did not.
- Checked installs list the packages whose install scripts were not run. A cut-off install restores the old `node_modules`, and the reports folder cannot lead outside the project through a link.
- Android releases: old build outputs are removed before Gradle runs, a missing `apksigner` is reported, and a keystore whose password cannot be saved is removed.
- `kreft electron:build` and `kreft tauri:build` note when `security.csp` is not set.
- Security (found by an outside review): MCP `query_database` asks SQLite itself what a query may read (credential tables are refused, credential columns read as NULL, however the SQL is written) and is turned off, with a message, where the engine gives no such protection (MySQL, PostgreSQL, older Node.js) unless `MCP_DATABASE_RESTRICTED=true` says the connection is limited; a percent sign in a database API address no longer stops the server; `cleanHtml` answers unfinished tags at once (its work grew exponentially); a form that another web site (or another port of the same host) submits to a login or any backend route is refused (login CSRF; `KREFT_ALLOWED_ORIGINS` lists the allowed senders); `kreft add electron|tauri` resolves the whole manifest (all dependency sections) without downloading anything, refuses disallowed packages (by name or version) and addresses that are not on the registry in use, then installs exactly that checked lock file with `npm ci`.
- Fixes: `kreft build --out` refuses a folder that would contain the app, the backend or the project (it was emptied first); the Vite plugin writes valid module code; `harmony:build --api-url` is not overridden by a PUBLIC_API_URL left in the terminal; `watch` of an object reports changes made inside it and a stopped watcher runs its cleanup; the VS Code formatter keeps the spaces inside `<pre>`, `<textarea>` and multi-line template literals; a deleted controller no longer takes the whole API down, and `{ default: Controller }` exports work. `test/backend.test.js` is part of `npm test`.

## 0.0.37-beta

- Show a colored package status report and installation choices without dependency logs in normal CLI output.
- Keep full security findings in reports and verbose output.
- Preserve project policy enforcement and saved allow/deny choices.

## 0.0.36-beta

- Add staged npm package resolution, dependency policy checks, integrity verification and JSON/text security reports.
- Show a numbered installation menu after security checks, with allow once, disallow once, remember an allowed version and deny a package.
- Add project allow/deny rule management and bounded parallel metadata checks with compact progress output.
- Update web documentation and English and Arabic books with package security guidance.
- Include the current desktop, mobile, HarmonyOS and application release tooling in the package.
- Configure public npm publishing under the beta tag and declare Node.js 22.5 or newer.

Package security limitations and supported project types are documented in docs/package-security.md.
