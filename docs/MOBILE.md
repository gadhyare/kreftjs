# Kreft Mobile Guide (Android & iOS)

Build native Android, iOS, Foldable, Apple Duo, and Tablet apps with `.kreft` components, 44 mobile-first **Edge** UI widgets, automatic tablet/foldable navigation rail, safe-area edge-to-edge layout, RTL/LTR support, animated GIF splash screens, maps, in-app browser, HTTP API client, local SQLite migrations, Capacitor native plugins, and **Apple Liquid Glass** surfaces that any element can wear.

![One page from .kreft to the phone: Edge components, the mobile build and the phone's native APIs](images/diagrams/mobile-flow.png)

### Table of Contents

- [1. Quick Start](#1-quick-start)
- [2. Project Structure (Mobile Files)](#2-project-structure-mobile-files)
- [3. Top Bar, Bottom Bar & Sidebar Menu](#3-top-bar-bottom-bar--sidebar-menu)
- [4. Safe Areas, Edge-to-Edge & Dark/Light Mode](#4-safe-areas-edge-to-edge--darklight-mode)
- [5. Full RTL & LTR Support](#5-full-rtl--ltr-support)
- [5b. Tablets & Foldable Phones (Android & iOS)](#5b-tablets--foldable-phones-android--ios)
- [6. Animated & Full-Screen Splash Screen](#6-animated--full-screen-splash-screen)
- [7. Custom App Icon](#7-custom-app-icon)
- [8. In-App Browser](#8-in-app-browser)
- [9. Mobile HTTP API Client](#9-mobile-http-api-client)
- [10. Local SQLite & First-Time Auto-Migrations](#10-local-sqlite--first-time-auto-migrations)
- [11. Maps, Location & Directions](#11-maps-location--directions)
- [12. Every Edge element, and how we use it](#12-every-edge-element-and-how-we-use-it)
- [13. Using & Customizing Native Plugins](#13-using--customizing-native-plugins)
- [14. Step-by-Step: Creating a Simple Offline Mobile App](#14-step-by-step-creating-a-simple-offline-mobile-app)
- [15. A Small Map App (Saved Places)](#15-a-small-map-app-saved-places)
- [16. Building a Signed Android Release APK](#16-building-a-signed-android-release-apk)
- [17. Kreft Mobile vs. NativePHP Mobile](#17-kreft-mobile-vs-nativephp-mobile)
- [18. Native Mobile Apps with Expo (No WebView)](#18-native-mobile-apps-with-expo-no-webview)

---

## 1. Quick Start

```bash
# Ready template + Node/Bun backend (default)
npx kreft new my-app --mobile

# Clean blank starter (top & bottom bar only: no drawer, no gallery or tasks)
npx kreft new my-app --mobile --empty

# The same, for one person: single-user account, merged Account/Dashboard & Profile, no users list
npx kreft new my-app --mobile --empty --auth

# 100% Offline local SQLite app (no backend/ folder, no server.js)
npx kreft new my-app --mobile --offline

# 100% Offline single-user app with on-device SQLite authentication (zero server)
npx kreft new my-app --mobile --offline --empty --auth

# Mobile app with DaisyUI 5 + Tailwind 4 short semantic classes (or run `kreft add daisyui` in any existing app)
npx kreft new my-app --mobile --ui daisyui

cd my-app
npm install
```

Preview instantly on your phone over Wi-Fi (no Android Studio or Xcode needed):

```bash
npx kreft mobile:preview    # prints a scannable QR code with live reload
```

Run on an Android emulator or device:

```bash
# Live reload during development
npx kreft mobile:dev --android

# Build & run bundled app
npx kreft mobile:run --android
```

On macOS for iOS:

```bash
npx kreft mobile:run --ios
npx kreft mobile:open --ios
```

Open **`/edge`** inside the running app to preview all 44 Edge components and native APIs live.

Ask the kit what it has, in plain English (or as JSON for an AI agent): `npx kreft mobile:components` · `npx kreft mobile:components --json`.

---

## 2. Project Structure (Mobile Files)

| File | Purpose |
| --- | --- |
| `frontend/layouts/mobile.kreft` | App shell: Top Bar, Bottom Bar, Sidebar Menu, automatic Tablet/Foldable Rail, Dark/Light mode, RTL/LTR |
| `frontend/edge.css` | Design tokens (light & dark themes, safe areas, foldable/tablet utilities, dialogs, splash) |
| `frontend/theme.css` | Your app's Light & Dark color overrides (loaded after `ui.css` and `edge.css`) |
| `frontend/kreftjs-native.js` | Unified native bridge (`Kreftjs.native.*`) with web fallbacks |
| `frontend/offline-auth.js` | On-device SQLite auth handler (installed automatically with `--offline --auth`) |
| `frontend/components/edge/*.kreft` | 44 ready-to-use mobile UI components (`<edge-*>`) |
| `frontend/pages/Home.kreft` | Mobile starter home screen |
| `frontend/pages/Dashboard.kreft` | Personal dashboard (in `--empty --auth`, merges Overview + Profile + Password + Sign out) |
| `frontend/pages/Todos.kreft` | Interactive tasks example |
| `frontend/pages/EdgeGallery.kreft` | Live component & native plugin showcase (`/edge`) |
| `frontend/web-demo.html` | The page the gallery shows in its web view; your own static pages live here too |

> Tip: Customize colors safely without editing `edge.css` directly by running `npx kreft publish theme`.

---

## 3. Top Bar, Bottom Bar & Sidebar Menu

Every mobile page inherits `frontend/layouts/mobile.kreft`. Inside a single-user empty app with auth (`--empty --auth`):
- The bottom bar is a floating pill with **Home, Account, and Back** when signed in, and **Home, Sign in, and Back** when signed out.
- **Account** (`/dashboard`) merges Dashboard and Profile into one screen — showing your current user details, Overview, Profile editing, Password update, and Sign out — with no multi-user `/users` list and single-user registration enforced (only one account can be created).

Override bars, background, theme, or sidebar menu per page in plain English with `edge.setup(...)` (or `edge.setTop` / `edge.setBottom` / `edge.setBg` / `edge.setTheme` / `edge.title`):

```js
use edge

on ready {
  edge.setup({
    bg: '#f4f7f5',
    top: {
      title: 'Orders',
      subtitle: '12 pending',
      menu: true,             // adds the sidebar hamburger button
      logo: 'logo-mark.svg',  // optional app logo
      bg: '#0f172a',
      color: '#ffffff',
    },
    bottom: {
      variant: 'center-action', // minimal | glass | floating | center-action | pill | dark | gradient | line
      labels: 'always',         // 'always' | 'active' | 'never'
      items: [
        { label: 'Home', icon: 'home', to: '/' },
        { label: 'New', icon: 'plus', primary: true, onTap: () => edge.go('/orders/new') },  // center-action raises this one
        { label: 'Orders', icon: 'list', to: '/orders' },
      ],
    },
  })
}
```

- **A bar colour shows:** `top.bg` and `bottom.bg` turn off the glass of that bar (the layout starts both on glass, and the glass would cover the colour). Add `glass: true` in the same call to keep the glass.
- **The menu or the back arrow:** the start of the top bar holds one button. `menu: true` puts the menu there in place of the automatic back arrow on a subpage; add `back: true` to keep the arrow instead.
- **The indicator:** each `variant` brings its own (`minimal`, `line`, `dark`: a line; `pill`, `gradient`: a pill; `glass`, `floating`, `center-action`: none). `indicator` applies to the bar with no variant.
- **`bg` is the page colour in light and dark mode alike**, and the text keeps the colour of the mode: a light `bg` under dark-mode text is hard to read. Set colours for both modes in `frontend/theme.css`, or use `edge.setTheme`.

Use global `toast('Saved!', 'success')` and `buzz('light')` in any page without importing anything.

**Foldables, Apple Duo & Tablets (automatic):** On screens `>= 840px` (iPads, Android tablets, and unfolded foldables/dual-screen devices), `layouts/mobile.kreft` automatically turns the bottom bar into a left navigation rail (`.edge-rail`) and centers `.edge-page`. Read reactive `edge.isPhone`, `edge.isTablet`, `edge.isFolded`, `edge.isUnfolded`, `edge.isDualScreen`, `edge.formFactor`, and `edge.sizeClass` in any `.kreft` view.

Hide both bars on full-screen views (e.g. onboarding or camera):

```js
edge.hideBars()
// restore later:
edge.showBars()
```

Edit `buildMenuItems()` in `frontend/layouts/mobile.kreft` to add or reorder Sidebar Menu links and Quick Tools.

---

## 4. Safe Areas, Edge-to-Edge & Dark/Light Mode

Kreft Mobile runs true **edge-to-edge** on Android 15/16+ and iOS (notches, punch-holes, and gesture pills):

- CSS variables `--edge-safe-top`, `--edge-safe-right`, `--edge-safe-bottom`, and `--edge-safe-left` are populated automatically on boot and orientation changes.
- Status bar icon contrast updates automatically based on your top bar background color (`Kreftjs.native.system.statusBar({ color, style: 'auto' })`).
- Users can switch Light/Dark mode live from the top bar or sidebar (`localStorage` key: `kreft-theme`).

---

## 5. Full RTL & LTR Support

Kreft Mobile supports right-to-left (Arabic, Hebrew, Persian, Urdu, etc.) and left-to-right out of the box:

```js
// Switch direction at runtime (persists in localStorage)
Kreftjs.native.setDir('rtl')
Kreftjs.native.setDir('ltr')
Kreftjs.native.setDir('auto') // follow device/HTML language

// Read current direction
Kreftjs.native.dir()    // 'rtl' | 'ltr'
Kreftjs.native.isRtl()  // true | false

// Listen for direction changes
const off = Kreftjs.native.on('dirchange', (dir) => {
  console.log('Direction changed to:', dir)
})
```

In a `.kreft` script, a listener like this one, `native.position.watch(…)` and `native.pushBack(…)` stop by themselves
when the component goes away; `off()` stops it sooner. See "Ownership" in the manual.

- Top bar, bottom bar, sidebar drawer edge (`side="start"`), tab underline, swipe gestures, and directional icons (`back`, `chevron-left`, `chevron-right`, `send`, `logout`) flip automatically.

---

## 5b. Tablets & Foldable Phones (Android & iOS)

Kreft Mobile adapts automatically to **tablets (iPad, Android tablets)** and **foldable phones (iPhone Fold / Duo, Galaxy Z Fold/Flip, Pixel Fold, Surface Duo)** without reloading your app state when the screen folds, unfolds, rotates, or enters split-screen:

- **Runtime Display & Fold API (`Kreftjs.native.display`)**:
  ```js
  const d = Kreftjs.native.display.info()
  // { width, height, orientation, formFactor: 'phone'|'tablet', sizeClass: 'compact'|'medium'|'expanded',
  //   posture: 'continuous'|'folded', folded, dualScreen, segments, hinge }

  Kreftjs.native.display.isTablet()     // true on tablets & unfolded foldables
  Kreftjs.native.display.isFolded()     // true in book or tabletop posture
  Kreftjs.native.display.isUnfolded()   // true on unfolded iPhone Duo / Galaxy Z Fold / Pixel Fold
  Kreftjs.native.display.hinge()        // { orientation: 'vertical'|'horizontal', x, y, width, height, pane1, pane2 } | null

  const off = Kreftjs.native.display.onChange((next) => {
    console.log('Display changed:', next.formFactor, next.posture)
  })
  ```
- **Hinge-Aware & Adaptive CSS Utilities (`edge.css`)**:
  - `.edge-container`: centers wide tablet content (`max-width: var(--edge-content-max, 960px)`).
  - `.edge-split`: 1-column on phones, automatic 2-pane Master-Detail on tablets (`>= 768px`), and automatic hinge-aware split around vertical creases (`horizontal-viewport-segments: 2`) or horizontal tabletop folds (`vertical-viewport-segments: 2`).
  - `.edge-grid-adaptive`: 1 column on phones, 2 on medium/unfolded screens, 3 on wide tablets.
  - `<edge-shell>` supports an optional `<template k-slot:rail>` side navigation rail (`.edge-rail`) on expanded screens (`>= 840px`), and `<edge-bottom-nav>` centers its tab track on tablets.
- **Native Manifest Continuity (`bin/mobile.js`)**: `kreft mobile:build` / `mobile:run` automatically enables `android:resizeableActivity="true"` + full `android:configChanges` (`screenSize|smallestScreenSize|screenLayout|orientation|density`) in `AndroidManifest.xml` and iPad Split View / 4-orientation support (`UIRequiresFullScreen = false`, `UISupportedInterfaceOrientations~ipad`) in `Info.plist`.

---

## 6. Animated & Full-Screen Splash Screen

Generate native splash assets from a PNG or an animated `.gif` (minimum **1080 × 1920** recommended for full-bleed GIFs; pass `--full` to fill the screen with smaller GIFs too):

```bash
# Static PNG splash (2732x2732 square PNG)
npx kreft mobile:splash splash.png --bg "#ffffff" --dark-bg "#09090b"

# Full-screen animated GIF splash
npx kreft mobile:splash frontend/splash.gif --full --bg "#04165c" --duration 1600
```

Where splash images are stored:
- **Default animated logo**: `frontend/logo-mark.svg` (wired in `#edge-splash` inside `frontend/index.html`).
- **Animated GIF**: `frontend/splash.gif` (copied to `dist/splash.gif` on build; `data-full="true"` makes it edge-to-edge).
- **Static PNG**: `assets/splash.png` (and `assets/splash-dark.png`), generated into `android/app/src/main/res/drawable*/splash.png` and `ios/App/App/Assets.xcassets/Splash.imageset/`.

Control the splash from JavaScript:

```js
Kreftjs.native.splash.set({ minTime: 1500, anim: 'zoom' })
Kreftjs.native.splash.hide()
```

---

## 7. Custom App Icon

Generate all Android (`mipmap-*` + adaptive icon) and iOS icon sizes from a `1024 × 1024` PNG:

```bash
npx kreft mobile:icons logo.png --bg #0f172a
```

---

## 8. In-App Browser

Open web pages without leaving your app:

```js
// Native Chrome Custom Tabs (Android) / SFSafariViewController (iOS)
await Kreftjs.native.browser.open('https://kreftjs.com', {
  toolbarColor: '#0f172a',
})

// Embedded full-screen in-app browser sheet (works on Web + Native).
// The page is an iframe, so a site that sends X-Frame-Options (kreftjs.com and many others) cannot be shown:
// for those use the native browser above.
await Kreftjs.native.browser.open('https://example.com', {
  title: 'Example',
  embed: true,
})

// Close programmatically
await Kreftjs.native.browser.close()
```

---

## 9. Mobile HTTP API Client

> **The starter app is already wired:** `index.html` calls `Kreftjs.api.setup({ base: Kreftjs.env.PUBLIC_API_URL || '' })`,
> so `kreft mobile:build --api-url https://your-server` is all the app needs. In a phone app with no server address,
> `/api` calls answer at once with "This app has no server yet…" instead of a request that waits forever. An offline app
> (`kreft new --offline`, `offline-auth.js`) answers `/api` on the phone itself, so the guard leaves it alone.

`Kreftjs.native.api` uses native `CapacitorHttp` on Android/iOS (bypassing WebView CORS) and falls back to `fetch` in browsers:

```js
// Configure once (PUBLIC_API_URL from .env is used automatically if set)
Kreftjs.native.api.configure({
  baseUrl: 'https://api.example.com',
  timeout: 15000,
})

// Save Bearer token securely (auto-attached to every request)
await Kreftjs.native.api.setToken('your-jwt-token')

// Make requests
const list = await Kreftjs.native.api.get('/tasks', { params: { page: 1 } })
const created = await Kreftjs.native.api.post('/tasks', { title: 'Ship v1' })
await Kreftjs.native.api.patch('/tasks/1', { done: true })
await Kreftjs.native.api.delete('/tasks/1')
```

### Using Supabase, Firebase & BaaS Backends on Mobile

Connect your mobile app (as well as Web and Desktop) to Supabase, Firebase, or open-source BaaS backends in one command — every generated client uses `Kreftjs.native.api` (native `CapacitorHttp`, no CORS issues) and `Kreftjs.native.secure` automatically:

```bash
npx kreft add supabase      # frontend/lib/supabase.js
npx kreft add firebase      # frontend/lib/firebase.js
npx kreft add appwrite      # frontend/lib/appwrite.js
npx kreft add pocketbase    # frontend/lib/pocketbase.js
npx kreft add nhost         # frontend/lib/nhost.js
npx kreft add convex        # frontend/lib/convex.js
npx kreft add directus      # frontend/lib/directus.js
```

```js
import { supabase } from './lib/supabase.js'
const rows = await supabase.from('todos').select('*')
```

---

## 10. Local SQLite & First-Time Auto-Migrations

`Kreftjs.native.db` (alias `Kreftjs.native.sqlite`) stores offline data locally and runs migrations **only once** on first launch (tracked in `_kreft_migrations`):

> A native database that stops answering (the SQLite plugin missing from the built shell, a wedged WebView) must not
> freeze the app: after about 2.5 seconds the bridge falls back to persistent storage inside the app and logs a warning,
> so a login or a save cannot spin forever.

```js
// Run on app startup — safe to call every launch
const result = await Kreftjs.native.db.migrate([
  {
    id: '001_create_tasks',
    up: 'CREATE TABLE IF NOT EXISTS tasks (id INTEGER PRIMARY KEY, title TEXT, done INTEGER)',
  },
  {
    id: '002_seed_welcome',
    up: async (db) => {
      await db.execute('INSERT INTO tasks (title, done) VALUES (?, ?)', ['Welcome!', 0])
    },
  },
])
// First launch:  { ran: ['001_create_tasks', '002_seed_welcome'], skipped: [], engine: 'local' | 'native' }
// Next launches: { ran: [], skipped: ['001_create_tasks', '002_seed_welcome'], engine: 'local' | 'native' }

// Query & update
const rows = await Kreftjs.native.db.query('SELECT * FROM tasks WHERE done = ? ORDER BY id DESC', [0])
await Kreftjs.native.db.execute('UPDATE tasks SET done = ? WHERE id = ?', [1, rows[0].id])
```

For native SQLite storage on Android/iOS, install the plugin:

```bash
npx kreft mobile:plugin sqlite
```

---

## 11. Maps, Location & Directions

Drop an interactive map into any page with zero API keys (powered by OpenStreetMap by default, or `provider="google"`):

```html
<edge-map lat={2.0469} lng={45.3182} zoom={14} label="Mogadishu" height={260}></edge-map>
```

Programmatic map & distance helpers (`Kreftjs.native.map`):

```js
// Open a location in native Apple/Google Maps (or in-app browser with embed: true)
await Kreftjs.native.map.open({ lat: 2.0469, lng: 45.3182, label: 'Office' })

// Launch turn-by-turn directions
await Kreftjs.native.map.directions({ toLat: 2.0469, toLng: 45.3182, mode: 'driving' })

// Calculate distance between two coordinates
const d = Kreftjs.native.map.distance({ lat: 2.0469, lng: 45.3182 }, { lat: 2.0371, lng: 45.3438 })
// → { km: 3.046, meters: 3046, miles: 1.893 }
```

For the native Google Maps SDK on Android/iOS:

```bash
npx kreft mobile:plugin maps
```

---

## 12. Every Edge element, and how we use it

The phone kit is **44 elements**, all named `<edge-*>` and all living in `frontend/components/edge/` as plain `.kreft` files that belong to your project. One line in `frontend/index.html` registers every one of them, and `kreft build` removes the ones your app never writes, so a screen pays only for what it uses.

This section is the full reference: every element, what it is for, a working example, every prop with its default, its events and slots, and where this guide's own screens use it — `frontend/layouts/mobile.kreft` (the shell of every page), the Notes app (section 14), the Tasks page, the Places app (section 15), and the live gallery at **`/edge`**, which puts all 44 on one screen.

## 12.1 The one rule

Write the tag, bind with `k-model`, listen with `@event`:

```html
use edge

state query = ''
state open = false

<view>
  <edge-text-input k-model="query" placeholder="Search" icon="search" clearable></edge-text-input>
  <edge-button label="Filters" icon="sliders" full @click="open = true"></edge-button>
  <edge-bottom-sheet k-model="open" title="Filters">
    <edge-toggle k-model="notify" label="Only unread"></edge-toggle>
  </edge-bottom-sheet>
</view>
```

- **No import.** Any `<edge-*>` tag is found by the registrar and loaded on demand.
- **`k-model`** is two-way for the form elements (`edge-text-input`, `edge-select`, `edge-checkbox`, `edge-radio-group`, `edge-toggle`, `edge-slider`, `edge-button-group`, `edge-tab-row`, `edge-accordion`, `edge-pager`, and the three overlays `edge-modal`, `edge-bottom-sheet`, `edge-side-nav`).
- **Events** are sent as `@name`; the value in the event is the last argument (`$event`), e.g. `@select="pick($event)"`.
- **Slots** are filled with `<template k-slot:name>`; the default slot is whatever you put between the tags.
- **`class`, `:class` and `style`** pass through to the element's own root and are **merged**, never replacing the component's internal classes — so `class="order-card"` styles the card itself, and `:deep(.ec-title)` styles text inside it.
- **Plain HTML stays plain HTML.** Write your own `<button data-edge>` or `<input data-edge>` and it picks up the same theme reset as the kit (the Places app does exactly that, and section 12.12 explains why).
- **Every element reads the `--edge-*` tokens** from `edge.css` and follows `dir`, the safe-area insets, and `prefers-reduced-motion`. Touch targets are at least 44px, dialogs close with Esc and the Android back button, and the keyboard focus moves in and back out.

## 12.2 The 44 elements at a glance
| Element | What it is for | Where we used it |
|---|---|---|
| `edge-shell` | The frame that keeps the bars still while the middle scrolls | `layouts/mobile.kreft`, every page |
| `edge-top-bar` | Title, subtitle, back arrow and action buttons | The layout; set per page with `edge.setTop` |
| `edge-bottom-nav` | The tab bar, with badges and 8 styles | The layout tabs (Home, Account, Back) |
| `edge-side-nav` | The drawer menu | The layout menu (Components, theme, share, sign out) |
| `edge-tab-row` | Tabs that scroll sideways | Account screen; the gallery |
| `edge-pager` | Full pages you swipe between | Onboarding; the gallery |
| `edge-row` | Children side by side | Notes Home: field + Add button |
| `edge-column` | Children one under another | Note detail form |
| `edge-stack` | Children on top of each other | A pinned label over an image |
| `edge-spacer` | Pushes neighbours apart | Save button pushed to the end of a row |
| `edge-divider` | A thin line, with an optional label | Between settings rows |
| `edge-card` | An item row, a titled panel, or a hero banner | The quick-note card; product cards |
| `edge-accordion` | Sections that open and close | Shipping and returns, FAQ |
| `edge-scroll-view` | A box that scrolls on its own | A sideways row of filter chips |
| `edge-list` | Rows, like a settings screen | The notes list; account menu |
| `edge-lazy-grid` | A grid that adds items as you scroll | Photo grid |
| `edge-virtual-list` | A very long list that stays fast | The 5,000-row demo |
| `edge-carousel` | Cards you swipe sideways | Deals on Home |
| `edge-image` | Lazy image with a ratio and a fallback | Product photo, avatar |
| `edge-map` | An interactive map, no key | The Places app |
| `edge-web-view` | A page inside the app | `web-demo.html`; terms page |
| `edge-canvas` | A drawing surface | Signature pad; gallery bars |
| `edge-button` | A button made for thumbs | Add, Save, Delete on every screen |
| `edge-button-group` | A segmented control | Day / Week switch |
| `edge-text-input` | The text field that stops iOS zoom | Note title, search, email |
| `edge-select` | The phone's own picker | Country and language |
| `edge-checkbox` | A tick box | Accept the terms |
| `edge-radio-group` | One choice of a few | Plan, delivery option |
| `edge-toggle` | A switch | Notifications |
| `edge-slider` | A value along a line | Volume, price range |
| `edge-modal` | A dialog over the page | "Delete this note?" |
| `edge-bottom-sheet` | A panel from the bottom | Quick options; share |
| `edge-menu` | A small menu from a button | Row overflow: Edit, Delete |
| `edge-fab` | The round button over the page | Compose a note |
| `edge-activity-indicator` | A spinner | While a note saves |
| `edge-progress-bar` | A bar or a ring | Upload progress; daily goal |
| `edge-text` | Text with the usual choices | Headings, hints, empty states |
| `edge-icon` | 68 built-in icons, your SVG, or a glyph | Tabs, arrows, trash |
| `edge-badge` | A number or a dot | Unread count; "New" |
| `edge-chip` | A filter, a tag, a choice | All / Open / Done |
| `edge-shape` | Circle, star, hexagon… | Avatar initials; rating star |
| `edge-pressable` | Anything you can press, with feedback | A whole card that opens a note |
| `edge-gesture-area` | Tells you what the finger did | Swipe a row to delete |
| `edge-refreshable` | Pull down to refresh | Refresh the notes list |


## 12.3 Shell and navigation

![The six shell and navigation elements, live and labelled.](images/edge-group-1.png)

`layouts/mobile.kreft` is built from the first four elements below, and changing them in one place changes every page. The top bar keeps one left icon: Menu on a home page, Back on a subpage, and no menu when the tablet rail is visible; `kreft mobile:ui` patches that rule into an app made before it (the old layout is kept in `.kreft/backup/`).

### `<edge-shell>`
The frame of an app screen: the top bar and the bottom bar stay exactly where they are, only the middle scrolls (no page bounce, no moving bars).

```html
<edge-shell bg="#f6f7f9">
  <template k-slot:top><edge-top-bar title="Home"></edge-top-bar></template>
  <div class="edge-page">…the page…</div>
  <template k-slot:bottom><edge-bottom-nav items={tabs}></edge-bottom-nav></template>
</edge-shell>
```

- **Props:** `scroll=true`, `bg=''`.
- **Slots:** `top`, `rail` (the side rail on tablets, `>= 840px`), default, `bottom`, `overlay` (over everything: a fab, a banner).
- **How we used it:** it wraps every page in the layout, with the top bar in `top`, the tab bar in `bottom`, and the tablet rail in `rail`; the middle box (`.edge-page`) carries `data-edge-scroll`, and a top bar with `large` watches it.

### `<edge-top-bar>`
The bar at the top of the screen, with title, subtitle, back arrow, actions, blur, and a large title that folds into the bar as the page scrolls.

```html
<edge-top-bar title="Orders" subtitle="12 pending" back large
              right={[{ icon: 'search', id: 'search' }, { icon: 'bell', id: 'alerts', badge: 3 }]}
              @action="onAction($event)" @back="goBack()"></edge-top-bar>
```

- **Props:** `title`, `subtitle`, `back=false`, `autoBack=true`, `bg`, `color`, `border=true`, `borderColor`, `height`, `center=false`, `elevated=false`, `blur=false`, `large=false`, `collapse=true`, `loading=false`, `scrollTarget`, `left=[]`, `right=[]`, `glass=false`.
- **Events:** `@back` (with `autoBack={false}` you handle it yourself), `@action` (sends the tapped button).
- **Slots:** `left`, `title`, `right` replace those parts; `below` adds a row under the bar (a search field or tabs).
- **How we used it:** the layout passes `edge.top` into it, so any page can change it with `edge.setTop({ title, subtitle, back, right })`; Notes uses `edge.setTop({ title: 'My Notes' })`, and the Places app gets `Places` from the route's `title`.

### `<edge-bottom-nav>`
The row of buttons at the bottom, with 8 ready-made styles, badges, a sliding indicator, and haptics.

```html
<edge-bottom-nav floating blur labels="always" indicator="pill"
  items={[{ label: 'Home', icon: 'home', to: '/' },
          { label: 'Chat', icon: 'mail', to: '/chat', badge: 3 },
          { id: 'scan', icon: 'plus', primary: true, onTap: scan },
          { label: 'Account', icon: 'user', to: '/dashboard' }]}></edge-bottom-nav>
```

- **Props:** `items=[]`, `active=''`, `labels='always'`, `indicator='pill'`, `variant=''`, `bg`, `color`, `activeColor`, `indicatorColor`, `borderColor`, `height=0`, `border=true`, `floating=false`, `blur=false`, `haptics=true`, `glass=false`.
- **Item:** `{ label, icon, text, src, activeIcon, to, id, badge, disabled, primary, onTap }` — an item with `to` opens that page and lights up on it; `badge: true` draws a dot; `primary: true` makes the raised round button in the middle.
- **Events:** `@select`.
- **How we used it:** `layouts/mobile.kreft` renders the bottom items of `edge.bottom`, filtering `auth: true` items when signed out and `guest: true` items when signed in; `--empty --auth` makes it a floating pill with Home, Account and Back.

### `<edge-side-nav>`
A drawer that slides in from the side; drag it back, tap outside, or press Esc to close.

```html
<edge-side-nav k-model="menuOpen" title="My app" subtitle="you@example.com" avatar="M"
  items={[{ label: 'Home', icon: 'home', to: '/' },
          { label: 'Components', icon: 'grid', to: '/edge', badge: 44 },
          { section: 'Quick Tools' },
          { label: 'Dark mode', icon: 'moon', onTap: toggleTheme }]}></edge-side-nav>
```

- **Props:** `modelValue=false`, `side='start'`, `width=308`, `title`, `subtitle`, `avatar`, `items=[]`, `active=''`, `swipe=true`, `dismissible=true`, `bg`, `color`, `activeColor`, `indicatorColor`, `borderColor`, `glass=false`.
- **Item:** `{ label, subtitle, icon, text, src, to, badge, id, disabled, danger, onTap }`, plus `{ section: 'Title' }` and `{ divider: true }`.
- **Events:** `@update:modelValue`, `@select`, `@close`.
- **Slots:** `header`, default (extra content after the items), `footer`.
- **How we used it:** the layout builds its items in `buildMenuItems()` (pages first, then Quick Tools: theme, direction, in-app browser, file browse, share, device info, sign out) and uses the `footer` slot for the platform and direction badges; the item for the current page is highlighted automatically.

### `<edge-tab-row>`
Tabs in a row; they scroll sideways when there are many, the active one scrolls into view, and the arrow keys move between them.

```html
<edge-tab-row k-model="tab" fill border={false} tabs={[
  { label: 'All', value: 'all' },
  { label: 'Unread', value: 'unread', badge: 4 },
  { label: 'Archived', value: 'archived' }]}></edge-tab-row>
```

- **Props:** `modelValue=''`, `tabs=[]`, `fill=false`, `color`, `variant='line'` (`line` or `pills`), `border=true`, `glass=false`.
- **Events:** `@update:modelValue`.
- **How we used it:** the Account screen switches Overview / Profile / Security with it, and the gallery uses it for its sections.

### `<edge-pager>`
Full pages you swipe between, with dots; it follows the reading direction, so in Arabic the first page is on the right.

```html
<edge-pager k-model="page" height={260}>
  <div class="onb"><edge-icon name="zap" size={40}></edge-icon><edge-text size="xl">Fast</edge-text></div>
  <div class="onb">…second page…</div>
</edge-pager>
```

- **Props:** `modelValue=0`, `count=0`, `dots=true`, `height=0`.
- **Events:** `@update:modelValue`.
- **How we used it:** onboarding (one page per idea) and the gallery; `count` is only needed when the pages are not plain children.

## 12.4 Layout

![The layout elements: row, column, stack, spacer, divider, card, accordion, scroll view.](images/edge-group-2.png)

These eight carry no behaviour; they exist so a page needs no CSS file of its own.

### `<edge-row>`
Children side by side.

```html
<edge-row gap={8}>
  <edge-text-input k-model="title" placeholder="Write a quick note…" @enter="addNote()"></edge-text-input>
  <edge-button label="Add" icon="plus" @click="addNote()"></edge-button>
</edge-row>
```

- **Props:** `gap=8`, `align='center'`, `justify='start'`, `wrap=false`, `pad=0`, `grow=false`.
- **How we used it:** the quick-note row on Notes Home, and the footer of the drawer.

### `<edge-column>`
Children one under another.

```html
<edge-column gap={12} align="stretch">
  <edge-text-input k-model="title" label="Title"></edge-text-input>
  <edge-button label="Save" full @click="save()"></edge-button>
</edge-column>
```

- **Props:** `gap=8`, `align='stretch'`, `justify='start'`, `pad=0`, `grow=false`.
- **How we used it:** the note detail form; the gallery's sections.

### `<edge-stack>`
Children on top of each other, the last one on top.

```html
<edge-stack align="end" height={180}>
  <edge-image src="cover.jpg" ratio="16/9"></edge-image>
  <span class="cap">Nairobi · 2026</span>
</edge-stack>
```

- **Props:** `align='center'`, `height=0`.
- **How we used it:** a caption over a cover image, and a badge on a card.

### `<edge-spacer>`
Space that pushes its neighbours apart inside a row or a column.

```html
<edge-row><edge-text weight={600}>Version</edge-text><edge-spacer></edge-spacer><edge-text muted>0.1.8</edge-text></edge-row>
```

- **Props:** `size=0` (with no size it grows; with `size` it is that many px).
- **How we used it:** pushing the value to the far end of a settings row.

### `<edge-divider>`
A thin line, with an optional label and an inset.

```html
<edge-divider label="or"></edge-divider>
<edge-divider inset={16} space={8}></edge-divider>
```

- **Props:** `vertical=false`, `inset=0`, `color`, `label=''`, `space=0`.
- **How we used it:** between groups of settings, and between "Sign in" and "Create account".

### `<edge-card>`
A ready-made card: an item row, a titled panel, or a hero banner, with no CSS.

```html
<edge-card title="Fresh Produce" subtitle="1 kg · $1.50" badge="Fresh" icon="shopping-bag">
  <template k-slot:trailing><edge-button label="Add" size="sm" @click="add()"></edge-button></template>
</edge-card>

<edge-card hero kicker="FRESH MARKET" title="Khudrad" subtitle="Daily produce"
           logo="logo-mark.svg" bg="#183B2F" color="#fff"></edge-card>
```

- **Props:** `title`, `subtitle`, `kicker`, `badge`, `badgeTone='success'`, `icon`, `logo`, `bg`, `color`, `hero=false`, `pad=16`, `radius=0`, `bordered=true`, `clickable=false`, `glass=false`.
- **Events:** `@click` (sent only when `clickable`; it also gives the press feedback and a haptic tick).
- **Slots:** default (body), `trailing` (a control at the end), `footer`.
- **How we used it:** the quick-note card on Notes Home, the hero card at the top of the gallery, and every empty state.

### `<edge-accordion>`
Sections that open and close.

```html
<edge-accordion k-model="open" title="Shipping">Free over 50.</edge-accordion>

<edge-accordion single inset items={[
  { title: 'Shipping', body: 'Free over 50' },
  { title: 'Returns', body: '30 days' }]}></edge-accordion>
```

- **Props:** `title`, `icon`, `modelValue=false`, `items=[]`, `single=false`, `inset=false`, `glass=false`.
- **Item:** `{ title, body, icon, id, disabled }`.
- **Events:** `@update:modelValue`, `@toggle`.
- **Slots:** default (the body of one section), `item` (draw each section yourself).
- **How we used it:** order details (shipping, returns) and the FAQ screen.

### `<edge-scroll-view>`
A box that scrolls on its own.

```html
<edge-scroll-view horizontal snap hideBar height={44}>
  <edge-chip label="All"></edge-chip>
  <edge-chip label="Open"></edge-chip>
  <edge-chip label="Done"></edge-chip>
</edge-scroll-view>
```

- **Props:** `horizontal=false`, `snap=false`, `hideBar=false`, `height=0`.
- **Events:** `@scroll` sends `{ top, left }`.
- **How we used it:** a sideways row of filters on Home, and the gallery's horizontal demos.

## 12.5 Lists and media

![Lists, grids, the map, the web view and the canvas.](images/edge-group-3.png)

### `<edge-list>`
Rows like a settings screen, or any row you draw yourself.

```html
<edge-list inset margin={0}
  items={notes.map((n) => ({ id: n.id, title: n.title, subtitle: n.body || 'Tap to edit', icon: 'file-text' }))}
  @select="openNote($event)"></edge-list>
```

- **Props:** `items=[]`, `inset=false`, `margin=12`, `divider=true`, `dense=false`, `header=''`, `footer=''`, `glass=false`.
- **Item:** `{ title, subtitle, icon, text, src, color, right, to, id, badge, chevron, checked, danger, disabled, onTap }` — `color` is a coloured tile behind the icon, `to` navigates, `badge: true` is a dot.
- **Events:** `@select`.
- **Slots:** `item` (with `{ item }`) to draw each row.
- **How we used it:** the notes list, the drawer's quick tools, and the account menu; each row already has the right height, ellipsis and press colour.

### `<edge-lazy-grid>`
A grid that draws more items as you scroll toward the end.

```html
<edge-lazy-grid items={photos} columns={3} gap={8}>
  <template k-slot:item="{ item }"><edge-image src={item.url} ratio="1"></edge-image></template>
</edge-lazy-grid>
```

- **Props:** `items=[]`, `columns=2`, `min=0` (as many columns as fit), `gap=8`, `step=24`.
- **Events:** `@more`.
- **Slots:** `item` (with `{ item }`).
- **How we used it:** a photo grid; it must sit inside a scrolling parent (the page or an `edge-scroll-view`).

### `<edge-virtual-list>`
A very long list that stays fast: only the rows on screen exist, so every row must have the same height.

```html
<edge-virtual-list items={rows} itemHeight={56} height={460}>
  <template k-slot:item="{ item, index }"><div class="row">{index}. {item.name}</div></template>
</edge-virtual-list>
```

- **Props:** `items=[]`, `itemHeight=56`, `height=0`, `overscan=6`.
- **Events:** `@end` when the last rows come into view (load more).
- **Slots:** `item` (with `{ item, index }`).
- **How we used it:** the 5,000-row demo in the gallery; a ledger or a chat history.

### `<edge-carousel>`
Cards in a row you swipe sideways, with the next one peeking in.

```html
<edge-carousel items={deals} peek={32} gap={12} autoplay={4000}>
  <template k-slot:item="{ item }"><edge-card title={item.name} subtitle={item.price}></edge-card></template>
</edge-carousel>
```

- **Props:** `items=[]`, `peek=28`, `gap=12`, `dots=true`, `autoplay=0` (ms; it stops when touched, and never runs for people who asked for less motion).
- **Events:** `@change` sends the card number.
- **Slots:** `item` (with `{ item }`).
- **How we used it:** deals on Home and featured cards in the gallery; in Arabic the first card is on the right.

### `<edge-image>`
An image that loads when it is near the screen, keeps its shape, and has a fallback.

```html
<edge-image src="cover.jpg" alt="A cat" ratio="16/9" radius={12} fit="cover"></edge-image>
<edge-image src="avatar.jpg" round width={48} height={48} placeholder="#e2e8f0"></edge-image>
```

- **Props:** `src`, `alt`, `ratio`, `radius=0`, `round=false`, `fit='cover'`, `placeholder=''` (a colour or text while loading or on failure), `width=0`, `height=0`.
- **Events:** `@load`, `@error`.
- **How we used it:** product photos and avatars; the box shimmers while loading and the picture fades in.

### `<edge-map>`
An interactive map drawn by Kreft itself from OpenStreetMap tiles — no key, no library, no iframe.

```html
<edge-map lat={lat} lng={lng} zoom={16} height={300} label={label} @locate="moved($event)"></edge-map>
```

- **Props:** `lat=2.0469`, `lng=45.3182`, `zoom=14` (3–19), `height=260`, `label=''`, `provider='osm'` (or `google`), `showControls=true`.
- **Events:** `@locate` sends `{ lat, lng }` from the GPS; `@directions`.
- **How we used it:** it is the center of the Places app in section 15: pan with a finger, zoom with the buttons, locate with the pin, name the place, save it, and open directions in the phone's maps app.

### `<edge-web-view>`
A web page inside the app, in an isolated sandbox.

```html
<edge-web-view src="web-demo.html" title="A page in the app" height={240} @load="ready()"></edge-web-view>
```

- **Props:** `src` (http, https or a path of your app), `height=0`, `sandbox='allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox'`, `title='Web page'`, `showBar=true`.
- **Events:** `@load`, `@error`.
- **How we used it:** the gallery shows `frontend/web-demo.html` in it; a terms or privacy page works the same way. Only `http(s)` and relative addresses open — `javascript:` and `data:` are refused — and many sites refuse to be framed.

### `<edge-canvas>`
A drawing surface with a 2D context that is scaled for sharp screens.

```html
<edge-canvas height={200} redraw={points.length} @draw="paint($event)" @pointer="touch($event)"></edge-canvas>
```

- **Props:** `width=0`, `height=200`, `redraw=0` (change it to ask for a repaint).
- **Events:** `@draw` sends `{ ctx, width, height }`; `@pointer` sends `{ type: 'down'|'move'|'up', x, y }` in canvas pixels.
- **How we used it:** a signature pad, and the animated bar chart in the gallery.

## 12.6 Input

![Buttons, fields, choices and the slider.](images/edge-group-4.png)

### `<edge-button>`
A button made for thumbs.

```html
<edge-button label="Save changes" icon="check" full @click="save()"></edge-button>
<edge-button label="Delete note" icon="trash" variant="danger" full @click="remove()"></edge-button>
<edge-button icon="plus" square variant="tonal" @click="add()"></edge-button>
```

- **Props:** `label`, `icon`, `iconEnd`, `variant='filled'` (`filled`, `tonal`, `soft`, `outline`, `text`, `danger`, `success`, `glass`), `size='md'` (`sm`, `md`, `lg`), `full=false`, `round=false`, `square=false`, `loading=false`, `disabled=false`, `badge`, `type='button'`, `bg`, `color`, `haptics=true`.
- **Events:** `@click` (not sent while `disabled` or `loading`).
- **Slots:** default (replaces the label).
- **How we used it:** Add on Home, Save and Delete on the detail screen, and every call to action; the danger variant is the one for deleting.

### `<edge-button-group>`
A segmented control: a row of choices where one is picked.

```html
<edge-button-group k-model="view" options={[{ label: 'Day', value: 'day' }, { label: 'Week', value: 'week' }]}></edge-button-group>
```

- **Props:** `modelValue=''`, `options=[]` (objects or plain strings), `full=true`, `size='md'`, `disabled=false`, `bg`, `activeColor`.
- **Events:** `@update:modelValue`.
- **How we used it:** Day / Week on a dashboard, and the language switch in settings.

### `<edge-text-input>`
The text field that does not make iOS zoom (16px text), with label, hint, error, icon, clear button and counter.

```html
<edge-text-input k-model="email" label="Email" type="email" placeholder="you@example.com"
  icon="mail" clearable error={errors.email} autocomplete="email"></edge-text-input>

<edge-text-input k-model="body" multiline rows={6} label="Details" maxlength={400} counter></edge-text-input>
```

- **Props:** `modelValue=''`, `label`, `placeholder`, `type='text'` (`text`, `email`, `password`, `number`, `search`, `tel`, `url`), `icon`, `hint`, `error`, `clearable=false`, `multiline=false`, `rows=3`, `maxlength=0`, `disabled=false`, `readonly=false`, `required=false`, `loading=false`, `counter=false`, `prefix`, `suffix`, `variant='outline'` (`outline` or `filled`), `size='md'` (`md` or `lg`), `autocomplete`, `name`, `border=true` and `shadow=true` (`false` or `"none"` drop the outline or the shadow, on the web and on Expo).
- **Events:** `@update:modelValue`, `@enter` (the send key), `@focus`, `@blur`.
- **How we used it:** the note title with `@enter`, search fields, the login form; `prefix`/`suffix` are for "$" and "kg", and `counter` shows "12/80" when `maxlength` is set.

### `<edge-select>`
A dropdown that opens the phone's own picker (a native `select`).

```html
<edge-select k-model="country" label="Country" icon="globe" placeholder="Choose…"
  options={['Somalia', 'Kenya']}></edge-select>
```

- **Props:** `modelValue=''`, `options=[]` (objects or plain strings), `label`, `placeholder`, `hint`, `error`, `icon`, `variant='outline'` (`outline` or `filled`), `disabled=false`, `required=false`.
- **Events:** `@update:modelValue`.
- **How we used it:** country, language, and a category in a form; the system picker is what users already know.

### `<edge-checkbox>`
A tick box.

```html
<edge-checkbox k-model="agree" label="I agree to the terms" subtitle="You can change this later"></edge-checkbox>
<edge-checkbox k-model="all" label="Select all" indeterminate></edge-checkbox>
```

- **Props:** `modelValue=false`, `label`, `subtitle`, `color`, `disabled=false`, `indeterminate=false`.
- **Events:** `@update:modelValue`.
- **How we used it:** accepting the terms at registration, and "select all" over a list.

### `<edge-radio-group>`
One choice out of a few.

```html
<edge-radio-group k-model="plan" cards options={[
  { label: 'Free', value: 'free', subtitle: '0 per month' },
  { label: 'Pro', value: 'pro', subtitle: '9 per month' }]}></edge-radio-group>
```

- **Props:** `modelValue=''`, `options=[]` (`{ label, value, subtitle, icon, right, disabled }` or plain strings), `horizontal=false`, `cards=false`, `color`.
- **Events:** `@update:modelValue`.
- **How we used it:** the plan chooser, and the delivery option at checkout.

### `<edge-toggle>`
A switch.

```html
<edge-toggle k-model="notify" label="Notifications" subtitle="Sound and a banner" icon="bell"></edge-toggle>
<edge-toggle k-model="dark" label="Dark mode" loading={savingTheme}></edge-toggle>
```

- **Props:** `modelValue=false`, `label`, `subtitle`, `icon`, `color`, `disabled=false`, `loading=false` (a spinner in the knob while you save).
- **Events:** `@update:modelValue`.
- **How we used it:** notifications in settings, and the light/dark switch in the drawer.

### `<edge-slider>`
A value along a line.

```html
<edge-slider k-model="volume" label="Volume" showValue unit="%" iconStart="minus" iconEnd="plus"></edge-slider>
<edge-slider k-model="range" min={10} max={500} step={10} label="Max price" showValue unit=" $"></edge-slider>
```

- **Props:** `modelValue=0`, `min=0`, `max=100`, `step=1`, `label`, `showValue=false`, `unit=''`, `iconStart`, `iconEnd`, `color`, `disabled=false`.
- **Events:** `@update:modelValue` (while dragging), `@change` (when the finger lets go).
- **How we used it:** volume, a price filter, and a font-size control.

## 12.7 Overlays and feedback

![Dialog and sheet triggers, the menu, the floating button, a spinner and a bar.](images/edge-group-5.png)

### `<edge-modal>`
A dialog over the page, with the keyboard focus moved into it and kept inside.

```html
<edge-modal k-model="ask" title="Delete this note?" icon="trash" tone="danger" position="bottom">
  <p>It will be gone for good.</p>
  <template k-slot:footer>
    <edge-row gap={8}>
      <edge-button label="Keep" variant="tonal" full @click="ask = false"></edge-button>
      <edge-button label="Delete" variant="danger" full @click="deleteNote()"></edge-button>
    </edge-row>
  </template>
</edge-modal>
```

- **Props:** `modelValue=false`, `title`, `icon`, `tone='accent'` (`accent`, `danger`, `success`, `warning`), `position='center'` (or `bottom`), `fullscreen=false`, `dismissible=true`, `closeButton=true`, `glass=false`.
- **Events:** `@update:modelValue`, `@close`.
- **Slots:** default, `footer`.
- **How we used it:** "Delete this note?"; `position="bottom"` puts the answer buttons near the thumb, and `fullscreen` is for a form that needs the whole screen.

### `<edge-bottom-sheet>`
A panel that slides up from the bottom; drag it down to close.

```html
<edge-bottom-sheet k-model="sheetOpen" title="Share" subtitle="Drag the handle down to close" closeButton>
  <edge-list items={shareItems} @select="share($event)"></edge-list>
  <template k-slot:footer><edge-button label="Cancel" variant="tonal" full @click="sheetOpen = false"></edge-button></template>
</edge-bottom-sheet>
```

- **Props:** `modelValue=false`, `title`, `subtitle`, `size='auto'` (`auto`, `half`, `full`), `handle=true`, `closeButton=false`, `dismissible=true`, `glass=false`.
- **Events:** `@update:modelValue`, `@close`.
- **Slots:** default, `footer` (stays at the bottom while the middle scrolls).
- **How we used it:** the quick-options sheet in the example at the top of this section, and a share sheet; a slow drag closes it past a third of its height, a quick flick closes it from anywhere.

### `<edge-menu>`
A small menu that opens from a button you put inside it.

```html
<edge-menu items={[{ label: 'Edit', icon: 'edit', value: 'edit' }, { divider: true },
                   { label: 'Delete', icon: 'trash', value: 'delete', danger: true }]}
           @select="onPick($event)">
  <edge-button icon="more" square variant="text"></edge-button>
</edge-menu>
```

- **Props:** `items=[]` (`{ label, subtitle, icon, value, right, checked, danger, disabled }`, `{ section: 'Title' }`, `{ divider: true }`), `align='end'` (or `start`), `sheet=false` (open as a bottom action sheet instead), `glass=false`.
- **Events:** `@select`, `@open`, `@close`.
- **Slots:** default (the trigger).
- **How we used it:** the "more" button on a note row: Edit, Duplicate, Delete; it opens upward by itself when there is no room below.

### `<edge-fab>`
The round button that floats over the page, above the bottom bar.

```html
<edge-fab icon="plus" label="New note" extended @click="compose()"></edge-fab>
<edge-fab icon="plus" position="end" actions={[{ icon: 'camera', label: 'Photo', id: 'photo' },
                                               { icon: 'file', label: 'File', id: 'file' }]}
          @action="attach($event)"></edge-fab>
```

- **Props:** `icon='plus'`, `label`, `extended=false`, `position='end'` (`start`, `end`, `center`, `left`, `right`; `end` is the right in English and the left in Arabic), `bg`, `color`, `size='md'` (`sm`, `md`, `lg`), `variant='filled'` (`filled`, `tonal`, `surface`), `hidden=false`, `loading=false`, `disabled=false`, `actions=[]`, `glass=false`, `bottom` (`bottom={100}` or `"6rem"`: a distance of your own; without it the button sits above the bottom bar).
- **On Expo:** `icon`, `label`, `position` (the same five, and `right`/`left` stay on that side of the screen in Arabic too) and `bottom` in points from the bottom of the screen. Written in any page, it floats over the whole screen, 24 points above the bottom bar by itself (above the home indicator without one); a kept tab that is hidden takes its button away.
- **Events:** `@click`, `@action` (the tapped action button).
- **How we used it:** "New note" floating over the notes list; the `actions` fan out into a speed dial for photo and file attachments.

### `<edge-activity-indicator>`
A spinner.

```html
<edge-activity-indicator size={32}></edge-activity-indicator>
<edge-activity-indicator label="Saving your note…" thickness={4}></edge-activity-indicator>
```

- **Props:** `size=28`, `color=''` (`currentColor` follows the text), `label='Loading'` (for screen readers), `thickness=3`.
- **How we used it:** while a note saves or a list loads; the label is what a screen reader says.

### `<edge-progress-bar>`
A bar, or a ring, that shows how far something has got.

```html
<edge-progress-bar value={40} label="Uploading the photo"></edge-progress-bar>
<edge-progress-bar indeterminate></edge-progress-bar>
<edge-progress-bar circle value={72} showValue size={72} tone="success"></edge-progress-bar>
```

- **Props:** `value=0`, `max=100`, `height=6`, `color`, `tone='accent'` (`accent`, `success`, `warning`, `danger`), `label`, `showValue=false`, `indeterminate=false`, `circle=false`, `size=64`.
- **How we used it:** upload progress, and a daily-goal ring on a dashboard.

## 12.8 Display and touch

![Text, icons, badges, chips, shapes, pressable, gestures and pull to refresh.](images/edge-group-6.png)

### `<edge-text>`
Text with the usual choices, so a page needs no typography CSS.

```html
<edge-text size="xl" weight={700}>My notes</edge-text>
<edge-text muted size="sm">Stored on this phone.</edge-text>
<edge-text k-if="tasks.length === 0" muted>No tasks yet.</edge-text>
```

- **Props:** `value`, `size='md'` (`xs`, `sm`, `md`, `lg`, `xl`, `2xl`, or a number in px), `weight=400`, `color`, `muted=false`, `tone=''` (`accent`, `danger`, `success`, `warning`), `align=''`, `lines=0` (cut after n lines with …), `mono=false`, `upper=false`.
- **Slots:** default (or use `value`).
- **How we used it:** headings, hints, and the empty state "No notes yet." on Home.

### `<edge-icon>`
An icon: one of **68 built-in names**, your own image (`src`), or a glyph or emoji (`text`).

```html
<edge-icon name="home" size={24}></edge-icon>
<edge-icon name="trash" size={16} color="#e11d48"></edge-icon>
<edge-icon name="back" size={22}></edge-icon>
<edge-icon text="M" size={20}></edge-icon>
```

- **Props:** `name`, `size=24`, `color`, `src`, `text`, `stroke=2`, `filled=false`, `mirror='auto'`.
- **Names:** `home`, `search`, `user`, `users`, `settings`, `menu`, `back`, `close`, `plus`, `minus`, `check`, `chevron-right`, `chevron-left`, `chevron-down`, `chevron-up`, `bell`, `heart`, `star`, `grid`, `list`, `info`, `warning`, `trash`, `edit`, `share`, `camera`, `mail`, `lock`, `eye`, `download`, `upload`, `refresh`, `more`, `bookmark`, `calendar`, `clock`, `pin`, `image`, `file`, `folder`, `wifi`, `battery`, `sun`, `moon`, `logout`, `navigation`, `copy`, `link`, `play`, `pause`, `cart`, `shopping-bag`, `bag`, `chart`, `book`, `phone`, `code`, `eye-off`, `filter`, `send`, `message`, `globe`, `shield`, `zap`, `tag`, `help`, `card`, `check-circle`.
- **On Expo:** any other Ionicons name works too (see icons.expo.fyi), such as `car` or `rocket`. Like the names above, it is drawn as its outline, and solid when selected or with `filled`. Write `car-outline` or `car-sharp` to pick the style yourself.
- **Add your own:** `Kreftjs.edgeIcons.add('logo', 'M2 2h20v20H2z')`.
- **How we used it:** the tab icons, the trash and navigation buttons in Places, and the chevrons in list rows; `mirror: 'auto'` turns the pointing arrows around in Arabic.

### `<edge-badge>`
A small number or dot, for icons.

```html
<edge-badge value={3}></edge-badge>
<edge-badge dot pulse></edge-badge>
<edge-badge value="New" tone="accent" soft></edge-badge>
```

- **Props:** `value=''`, `dot=false`, `max=99` (more shows "99+"), `tone='danger'` (`danger`, `accent`, `success`, `warning`, `muted`), `soft=false`, `ring=false`, `pulse=false`.
- **How we used it:** the unread count on the Chat tab, "New" on a product, and the direction badge in the drawer's footer.

### `<edge-chip>`
A small pill: a filter, a tag, a choice.

```html
<edge-chip label="All" selected @click="filter = 'all'"></edge-chip>
<edge-chip label="swift" closable @close="remove('swift')"></edge-chip>
```

- **Props:** `label`, `icon`, `selected=false`, `check=false` (a tick while selected), `closable=false` (shows ×), `disabled=false`, `size='md'` (`sm` or `md`), `tone='neutral'` (`neutral`, `accent`, `success`, `warning`, `danger`), `glass=false`.
- **Events:** `@click`, `@close`.
- **How we used it:** the All / Open / Done filters above the notes list, and removable tags.

### `<edge-shape>`
A coloured shape, with whatever you put inside it centred.

```html
<edge-shape shape="circle" size={48} color="#2563eb">AK</edge-shape>
<edge-shape shape="star" size={32} color="gold"></edge-shape>
```

- **Props:** `shape='circle'` (`circle`, `rect`, `rounded`, `triangle`, `diamond`, `hexagon`, `star`, `pill`), `size=40`, `width=0`, `height=0`, `color`, `border`, `radius=12`.
- **How we used it:** initials as an avatar, a rating star, and the coloured tiles in the gallery.

### `<edge-pressable>`
Anything you can press, with the press feeling you choose.

```html
<edge-pressable feedback="scale" radius={16} haptics @press="openNote(note)" @longpress="menu(note)">
  <div class="edge-card">{note.title}</div>
</edge-pressable>
```

- **Props:** `feedback='opacity'` (`opacity`, `scale`, `highlight`, `none`), `radius=0`, `disabled=false`, `haptics=false`.
- **Events:** `@press`, `@longpress`, `@pressin`, `@pressout`.
- **How we used it:** a whole card that opens a note, with a small scale and a haptic tick; long-press opens the row menu.

### `<edge-gesture-area>`
An area that tells you what the finger did, without stealing the page's scrolling.

```html
<edge-gesture-area @swipeleft="remove(note)" @swiperight="pin(note)" @doubletap="like(note)" @longpress="menu(note)">
  <div class="edge-card">{note.title}</div>
</edge-gesture-area>
```

- **Props:** none.
- **Events:** `@tap`, `@doubletap`, `@longpress`, `@swipe`, `@swipeleft`, `@swiperight`, `@swipeup`, `@swipedown` — each sends `{ type, dx, dy, direction, duration }`.
- **How we used it:** swipe a row left to delete it, right to pin it; the page still scrolls the other way.

### `<edge-refreshable>`
Pull down to refresh.

```html
<edge-refreshable refreshing={busy} height={420} @refresh="reload()">
  <edge-list inset items={notes} @select="openNote($event)"></edge-list>
</edge-refreshable>
```

- **Props:** `refreshing=false`, `threshold=70`, `height=0`.
- **Events:** `@refresh`.
- **How we used it:** wrapping the notes list so a pull re-reads SQLite; set `refreshing` while you work so the spinner stays until the data is in.

## 12.9 Styling one element: `class`, `:class` and `style`

Kreft passes `class`, `:class` and `style` (attribute fallthrough) to the element's root **and merges them with the component's own classes**, so you never lose the element's look:

```html
<edge-card class="order-card mb-4" :class="{ selected: activeId === order.id }"
           style="--edge-radius: 22px;" title="Order #104" subtitle="Delivered" badge="New">
  <p>Order details here…</p>
</edge-card>
```

- **The element itself:** write the rule in `<style scoped>` on your page, or in `frontend/theme.css`: `.order-card { border-width: 2px; border-color: #10b981; }`.
- **Inside it** (e.g. the card's title `.ec-title`): use `:deep(...)` in a scoped style, or an unscoped `<style>` or `theme.css`: `.order-card :deep(.ec-title) { font-size: 18px; }`.
- **Ready-made props** often replace CSS entirely: `bg`, `color`, `pad`, `radius`, `bordered`, `hero` on `<edge-card>`; `tone`, `variant`, `size` on `<edge-button>` and others; plus any `--edge-*` token in `style`.

**A utility class always wins.** Each element's own look lives in the `components` cascade layer, and every page declares `@layer theme, base, components, utilities;` in its `<head>` before any stylesheet loads. So a Tailwind or DaisyUI class — `bg-indigo-500`, `border`, `p-4`, `rounded-2xl` — overrides the element's look without `!important`, even when the utility stylesheet arrives from a CDN.

```html
<edge-button class="bg-indigo-500 border" label="add" icon="plus" @click={addToCart}></edge-button>
```

The kit also ships a small built-in set with the same names — `bg-red-900`, `text-sm`, `p-4`, `gap-2`, `rounded-lg`, `flex`, `items-center`, `w-full` and the common colours — so a class works even with no Tailwind, no CDN and no network. Tailwind or DaisyUI, when present, adds the rest of its palette.

The exception is `.edge-glass`, which decides the surface on purpose: change its colour with the `--edge-glass-*` tokens.

## 12.10 Theme, colours and tokens

Load order in `frontend/index.html` (so your file always wins):

```html
<link rel="stylesheet" href="ui.css">
<link rel="stylesheet" href="edge.css">
<link rel="stylesheet" href="theme.css">
```

Edit `frontend/theme.css` (create it with `kreft publish theme`), never `edge.css`:

```css
:root, :root[data-theme="light"] {
  --background: #f4f6f8;
  --foreground: #0f172a;
  --edge-bg: var(--background);
  --edge-fg: var(--foreground);
  --edge-card: #ffffff;
  --edge-surface: #e2e8f0;
  --edge-border: rgba(15, 23, 42, 0.09);
  --edge-accent: #2563eb;
  --edge-brand: #2563eb;
  --edge-top-bg: #0f172a;
  --edge-top-fg: #ffffff;
  --edge-bottom-bg: #0f172a;
  --edge-bottom-fg: #94a3b8;
  --edge-bottom-active: #60a5fa;
  --edge-radius: 16px;
}

:root[data-theme="dark"], html.dark {
  --background: #09090b;
  --foreground: #f8fafc;
  --edge-bg: var(--background);
  --edge-fg: var(--foreground);
  --edge-card: #121216;
  --edge-surface: #18181f;
  --edge-border: rgba(255, 255, 255, 0.09);
  --edge-top-bg: #09090b;
  --edge-top-fg: #f8fafc;
  --edge-bottom-bg: #09090b;
  --edge-bottom-active: #60a5fa;
}
```

| Token | Light default | What it controls |
|---|---|---|
| `--edge-bg` / `--edge-fg` | `--background` / `--foreground` | Screen background and main text |
| `--edge-muted` | `#64748b` | Secondary text |
| `--edge-card` / `--edge-raised` | `#ffffff` | Cards, fields, lists, dialogs, drawer |
| `--edge-surface` / `--edge-border` | `#f1f5f9` / `rgba(15,23,42,.09)` | Soft buttons, chips, borders, dividers |
| `--edge-accent` / `--edge-brand` | `#2563eb` / `#fb5f02` | Primary buttons, active indicators |
| `--edge-accent-soft` | `rgba(37,99,235,.12)` | The soft background of the active item |
| `--edge-danger` / `--edge-success` / `--edge-warning` | `#e11d48` / `#10b981` / `#f59e0b` | States and alerts |
| `--edge-top-bg` / `--edge-top-fg` / `--edge-top-border` | follow `--edge-bg` / `-fg` / `-border` | `<edge-top-bar>` |
| `--edge-top-height` / `--edge-top-large` | `56px` / `52px` | The top bar and its large title |
| `--edge-bottom-bg` / `--edge-bottom-fg` | follow `--edge-bg` / `--edge-muted` | `<edge-bottom-nav>` |
| `--edge-bottom-active` / `--edge-bottom-indicator` | `--edge-accent` / `--edge-accent-soft` | Active tab and its pill or line |
| `--edge-bottom-border` / `--edge-bottom-height` | `--edge-border` / `64px` | The bar's line and height |
| `--edge-radius-sm` / `--edge-radius` / `--edge-radius-lg` / `--edge-radius-xl` | `10px` / `16px` / `22px` / `28px` | Corners in every element |
| `--edge-safe-top/bottom/left/right` | `env(safe-area-inset-*)` | Notch and gesture areas |

Change the whole theme at runtime, then go back to the file:

```js
use edge

edge.setTheme({ bg: '#f4f1ea', fg: '#1c1f1d', accent: '#fb5f02', card: '#ffffff',
  topBg: '#131c16', topFg: '#fffaf0', bottomBg: '#131c16', bottomActive: '#f5b935' })

edge.clearTheme()   // back to theme.css / edge.css
```

## 12.11 Publish an element, or write your own

```bash
kreft publish theme                 # create frontend/theme.css and link it
kreft publish colors                # create frontend/colors.css
kreft publish edge EdgeCard         # copy one element to edit it freely
kreft publish edge                  # copy all 44 into frontend/components/edge/
kreft publish layout mobile         # copy frontend/layouts/mobile.kreft
```

- **Your own element:** create `frontend/components/OrderCard.kreft` and import it, or drop it in `frontend/components/edge/EdgeOrderCard.kreft` and use `<edge-order-card>` with no import at all:

```html
import OrderCard from '../components/OrderCard.kreft'

<view>
  <OrderCard title="Order #104" total="$24.00" @tap="openOrder(104)"></OrderCard>
</view>
```

- **The copies are yours:** `kreft publish` writes the files, and `kreft mobile:ui` never overwrites an edit you made.
- **Accessibility:** keep touch targets at least 44px, keep the focus rings, close overlays with Esc, and respect `prefers-reduced-motion` (the kit already does).

## 12.12 Touch events on plain HTML

The kit is optional: plain elements get `@tap`, `@longpress` and the four swipes, and they work with a finger, a pen or a mouse, with `.once`, `.prevent` and `.stop`:

```html
<div @tap={open}>Open</div>
<li @swipeleft={remove($event)} @longpress={select}>A row</li>
```

Supported: `@tap`, `@longpress`, `@swipe`, `@swipeleft`, `@swiperight`, `@swipeup`, `@swipedown`; `edge-gesture-area` gives you the same with the direction and distance attached.

## 12.13 Apple Liquid Glass, and a class on every element

Every `<edge-*>` element accepts `class`, `:class`, `style`, `id`, `data-*` and `aria-*`, and Kreft merges them with the element's own classes on its root, so one component can be styled without copying it. The three overlays (`edge-modal`, `edge-bottom-sheet`, `edge-side-nav`) draw in a portal outside the page, so their `class`, `style` and `id` land on the panel itself.

```html
<edge-card class="order-card mb-4" style="--edge-radius: 22px" title="Order #104"></edge-card>
<edge-modal class="confirm" style="--edge-radius: 28px" k-model="ask" title="Delete?">…</edge-modal>
```

**Glass.** `edge.css` ships one material, modelled on Apple's Liquid Glass: a pane that takes its colour from what is behind it, a lit rim, a soft sheen across the top, and a shadow that lifts it off the page. The screenshot below is one page with the bars and three elements on glass. A new app already wears it on the bars and the drawer; change it for the whole shell in one line:

![One page wearing the Apple glass material: a glass top bar, cards, chips and a button over a gradient](images/apple-glass.png)

```js
use edge

on ready { edge.setGlass(true) }     // the top bar, the bottom bar and the drawer: true | 'thin' | 'thick'
```

Or per screen, in the same `edge.setTop` / `edge.setBottom` / `edge.setup` you already call:

```js
edge.setup({
  glass: 'thin',
  top: { title: 'Orders', glass: 'thin' },
  bottom: { glass: true },
})
edge.setMenu({ glass: 'thick' })
```

Every surface component takes the material as a prop — `glass`, `glass="thin"` (bars, chips, a row of tabs) or `glass="thick"` (dialogs, sheets):

| Element | How to wear it |
|---|---|
| `edge-top-bar` | `glass` |
| `edge-bottom-nav` | `glass` (or `variant="glass"`, the ready-made frosted bar) |
| `edge-side-nav` | `glass` |
| `edge-tab-row` | `glass` |
| `edge-card` | `glass`, `glass="thick"` |
| `edge-list` | `glass` (draws the pane on its inset card) |
| `edge-accordion` | `glass` (with `inset`) |
| `edge-chip` | `glass`, `glass="thin"` |
| `edge-menu` | `glass` (the popup, not the button that opens it) |
| `edge-fab` | `glass` |
| `edge-modal` | `glass`, `glass="thick"` |
| `edge-bottom-sheet` | `glass`, `glass="thick"` |
| `edge-button` | `variant="glass"` |

```html
<edge-card glass title="Glass card" subtitle="Takes its colour from the page behind it"></edge-card>
<edge-card glass="thick" title="Dialog weight"></edge-card>
<edge-row gap={8}>
  <edge-chip glass label="Glass chip"></edge-chip>
  <edge-chip glass="thin" tone="accent" label="Thin"></edge-chip>
  <edge-button variant="glass" label="Glass button" icon="heart"></edge-button>
</edge-row>
```

Any plain element can wear it too, with the class instead of the prop:

```html
<div class="edge-glass edge-glass-pane">A pane over whatever scrolls behind it.</div>
<section class="edge-glass edge-glass-thin">A lighter pane, for a bar.</section>
```

Change the glass everywhere with the tokens (or one element with `style`):

| Token | Default (light) | What it does |
|---|---|---|
| `--edge-glass-blur` | `24px` | How far the background is softened |
| `--edge-glass-saturate` | `180%` | The colour boost that makes it feel refractive |
| `--edge-glass-bg` / `-thin` / `-thick` | white at 42% / 28% / 62% | The pane for each weight |
| `--edge-glass-border` | white at 62% | The lit rim |
| `--edge-glass-highlight` / `--edge-glass-shade` | white 90% / ink 8% | The top and bottom edges |
| `--edge-glass-sheen` | white 26% | The soft light across the top |
| `--edge-glass-tint` | `transparent` | Your brand colour inside the glass: `rgba(37, 99, 235, .3)` |
| `--edge-glass-shadow` | two soft shadows | What lifts it off the page |
| `--edge-glass-fallback` | `--edge-card` | The solid colour used when blur is unavailable |
| `--edge-glass-radius` | `--edge-radius` | The corners of `.edge-glass-pane` |

```css
/* theme.css: a warmer glass for the whole app */
:root { --edge-glass-bg: rgba(255, 250, 240, .6); --edge-glass-tint: rgba(251, 95, 2, .12); }
```

For one element, set the tokens inline — a dark bar keeps a dark pane:

```html
<edge-top-bar glass style="--edge-glass-bg: rgba(15, 23, 42, .55); --edge-glass-border: rgba(255,255,255,.18)"></edge-top-bar>
```

The `glass` prop decides the surface, so a `bg` prop no longer paints the pane (a blur behind an opaque colour shows nothing). Give the glass its colour with `--edge-glass-bg` and its brand note with `--edge-glass-tint`, as above.

The material follows the theme: white glass in light, smoke in dark. It also stays honest where it cannot work: a device that cannot blur (older Android WebView) and a reader who asks for less transparency both get the solid `--edge-glass-fallback` pane instead, and `prefers-contrast: more` darkens the rim. Backdrop blur costs the GPU, so keep it to bars, cards and dialogs — not to every row of a 5,000-row list. While a finger or a wheel is moving, the kit takes the blur off the glass and puts it back 160 ms after the scroll stops: the tint stays and the frame budget goes to the scroll. `edge.setGlass(false)` is still the switch for a very old phone.

## 12.14 Plain English: fewer words, less code

The phone kit follows four rules: **plain words**, **sensible defaults**, **one line where other kits need ten**, and a reference that **a person and an AI agent can both read**. These are not slogans; they are what the code does.

### The same prop, in the word you would use

| Write this | It means | Works on |
|---|---|---|
| `value` | `modelValue` | every field, switch, slider, tab row, pager, accordion and dialog |
| `open` | `modelValue` | dialogs, sheets, the drawer, an accordion |
| `look` | `variant` | buttons, bars, tabs, selects, text fields, the floating button |
| `mixed` | `indeterminate` | a checkbox that means "some of them" |

```html
<edge-text-input value="Amina" label="Your name"></edge-text-input>
<edge-toggle :value="on" @update:value="on = $event" label="Notifications"></edge-toggle>
<edge-button look="glass" label="Continue"></edge-button>
<edge-checkbox mixed label="Select all"></edge-checkbox>
<edge-modal open title="Saved">Your note is on this phone.</edge-modal>
```

The long names still work, and `k-model` is still the shortest way to bind two ways. The event follows the word too: `@update:value` and `@update:open` hear `update:modelValue`.

### Everyday helpers on `edge`

| Say this | It does |
|---|---|
| `edge.say('Saved')` | A toast, with an optional second word: `'success'`, `'danger'` |
| `edge.ask('Delete this note?')` | The phone's yes/no question, as a promise: `if (await edge.ask(…))` |
| `edge.go('/notes/4')` | Goes to a page |
| `edge.back()` | The phone's back, exactly as the system expects it |
| `edge.setGlass(true)` | Apple glass on the bars and the drawer |

```js
async function removeNote() {
  if (!(await edge.ask('Delete this note?'))) return
  await Kreftjs.native.db.execute('DELETE FROM notes WHERE id = ?', [id])
  edge.say('Deleted')
  edge.back()
}
```

### Ask the kit what it has: `kreft mobile:components`

```bash
kreft mobile:components              # every element, one line each
kreft mobile:components card         # just the ones about cards
kreft mobile:components --json       # the manifest: props, defaults, events, slots
```

```text
  44 edge components · frontend/components/edge

  edge-card              A ready-made mobile card (standard item row, titled panel…    glass
  edge-list              A list of rows, like a settings screen.
  edge-top-bar           The bar at the top of the screen. Everything about it can be changed.   glass
```

The JSON is what makes the kit friendly to an AI agent: it names every element, what it is for, every prop with its default, every event, every slot, whether it wears glass, and which plain words it answers to. No guessing, no stale memory of another version.

```json
{
  "tag": "edge-chip",
  "summary": "A small pill: a filter, a tag, a choice",
  "props": [{ "name": "label", "default": "''" }, { "name": "glass", "default": "false" }],
  "events": ["click", "close"],
  "slots": ["default"],
  "glass": true,
  "plain": ["value", "open"]
}
```

### What that means when you write a screen

- A card, a list, a chip or a button is **one tag with plain attributes**; no CSS file, no import.
- Big jobs are **one line**: `edge.setGlass(true)`, `edge.setTop({ title })`, `edge.say('Saved')`.
- The kit names things the way you would say them, and the names you might guess also work.
- The reference can be read by your editor, your teammate and your agent from the same command.

## 12.15 Putting it together: a produce market

One page, built the way the kit is meant to be used: a virtual list that stays fast on a long list, a search, a quantity stepper, stock that tells the truth, and a glass basket that survives a reload.

![The market page: search, stock dots, steppers, and the glass basket](images/market-app.png)

The data is a plain JSON file beside the page (`frontend/pages/vegetables.json`). A `.json` import is read once at build time and inlined as a value, so it works offline and never depends on the browser's JSON-module support:

```json
[{ "id": 1, "name": "Tomatoes", "icon": "🍅", "price": 1.5, "available": 24 }]
```

`frontend/pages/Market.kreft`, whole:

```html
<!-- A produce market: search, stock, a quantity stepper, and a glass basket that survives a reload. -->
import vegetables from './vegetables.json'

use edge

saved cart = {}                      // id → how many; kept on the phone after a reload
state query = ''
state basket = false

derive found = query.trim() ? vegetables.filter((v) => v.name.toLowerCase().includes(query.trim().toLowerCase())) : vegetables
derive count = Object.values(cart).reduce((n, q) => n + q, 0)
derive total = vegetables.reduce((sum, v) => sum + (cart[v.id] || 0) * v.price, 0)
derive lines = vegetables.filter((v) => cart[v.id]).map((v) => ({ ...v, qty: cart[v.id] }))

action money(n) { return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(Number(n) || 0) }
action qty(v) { return cart[v.id] || 0 }

action add(v) {
  if (!v.available) return edge.say(v.name + ' is sold out', 'danger')
  cart = { ...cart, [v.id]: qty(v) + 1 }
  edge.buzz('light')
}

action take(v) {
  const next = qty(v) - 1
  const copy = { ...cart }
  if (next) copy[v.id] = next
  else delete copy[v.id]
  cart = copy
  edge.buzz('light')
}

action checkout() {
  if (!count) return
  edge.buzz('success')
  edge.say('Order placed · ' + money(total), 'success')
  cart = {}
  basket = false
}

on ready { edge.setTop({ title: 'Market', subtitle: vegetables.length + ' fresh today' }) }

<view>
  <div class="edge-page market p-3" :class="{ carted: count }">
    <edge-row gap={8}>
      <edge-text-input k-model="query" placeholder="Search the market" icon="search" clearable class="grow"></edge-text-input>
      <edge-chip label={found.length + ' items'}></edge-chip>
    </edge-row>

    <div class="list-wrap">
    <edge-virtual-list k-if="found.length" items={found} itemHeight={64}>
      <template k-slot:item="{ item }">
        <div class="veg-row" :class="{ out: !item.available }">
          <span class="veg-icon" aria-hidden="true">{item.icon}</span>
          <div class="veg-info">
            <div class="veg-name">{item.name}</div>
            <div class="veg-stock"><i class="dot" :class="{ low: item.available < 10 }"></i>{item.available ? item.available + ' in stock' : 'Sold out'}</div>
          </div>
          <div k-if="qty(item)" class="veg-stepper">
            <button data-edge type="button" class="step" aria-label={'One less ' + item.name} @click="take(item)">−</button>
            <b class="qty">{qty(item)}</b>
            <button data-edge type="button" class="step" aria-label={'One more ' + item.name} @click="add(item)">+</button>
          </div>
          <edge-button k-else look="soft" icon="plus" square disabled={!item.available} aria-label={'Add ' + item.name} @click="add(item)"></edge-button>
          <strong class="veg-price">{money(item.price)}</strong>
        </div>
      </template>
    </edge-virtual-list>

    <div k-else class="empty">
      <span class="veg-icon big" aria-hidden="true">🧺</span>
      <edge-text weight={600}>Nothing matches “{query}”</edge-text>
      <edge-button k-if="query" look="soft" label="Show everything" @click="query = ''"></edge-button>
    </div>
    </div>
  </div>

  <div k-if="count" class="cart-bar edge-glass" role="status">
    <edge-badge value={count} soft tone="accent"></edge-badge>
    <div class="cart-copy"><b>{count} in your basket</b><span>{money(total)}</span></div>
    <edge-button look="soft" label="View" icon="chevron-up" @click="basket = true"></edge-button>
  </div>

  <edge-bottom-sheet k-model="basket" glass="thick" title="Your basket" subtitle={count + ' items · ' + money(total)}>
    <div class="lines">
      <div k-each="line in lines" k-key="line.id" class="veg-row">
        <span class="veg-icon" aria-hidden="true">{line.icon}</span>
        <div class="veg-info"><div class="veg-name">{line.name}</div><div class="veg-stock">{money(line.price)} each</div></div>
        <div class="veg-stepper">
          <button data-edge type="button" class="step" aria-label={'One less ' + line.name} @click="take(line)">−</button>
          <b class="qty">{line.qty}</b>
          <button data-edge type="button" class="step" aria-label={'One more ' + line.name} @click="add(line)">+</button>
        </div>
        <strong class="veg-price">{money(line.price * line.qty)}</strong>
      </div>
    </div>
    <template k-slot:footer>
      <edge-row gap={8}>
        <edge-button look="tonal" label="Clear" @click="cart = {}"></edge-button>
        <edge-button label={'Checkout · ' + money(total)} icon="check" class="grow" @click="checkout()"></edge-button>
      </edge-row>
    </template>
  </edge-bottom-sheet>
</view>

<style scoped>
.market { height: 100%; padding: 12px 12px 14px; gap: 10px; box-sizing: border-box; }
.market.carted { padding-bottom: 100px; }
.list-wrap { flex: 1; min-height: 0; }
.veg-row { display: flex; align-items: center; gap: 12px; width: 100%; height: 100%; padding: 0 4px; box-sizing: border-box; border-bottom: 1px solid var(--edge-border); }
.veg-row.out { opacity: .55; }
.veg-icon { flex: none; width: 34px; font-size: 24px; line-height: 1; text-align: center; }
.veg-icon.big { width: auto; font-size: 40px; }
.veg-info { flex: 1; min-width: 0; }
.veg-name { font-size: 15px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.veg-stock { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--edge-muted); }
.dot { width: 6px; height: 6px; border-radius: 50%; background: var(--edge-success); }
.dot.low { background: var(--edge-warning); }
.veg-row.out .dot { background: var(--edge-danger); }
.veg-price { flex: none; font-size: 15px; font-variant-numeric: tabular-nums; }
.veg-stepper { flex: none; display: inline-flex; align-items: center; gap: 2px; padding: 2px; border-radius: 999px; background: var(--edge-surface); }
.step { width: 32px; height: 32px; border: 0; border-radius: 999px; background: transparent; color: var(--edge-fg); font-size: 18px; font-weight: 700; line-height: 1; }
.step:active { background: var(--edge-press); }
.qty { min-width: 20px; text-align: center; font-size: 14px; font-variant-numeric: tabular-nums; }
.empty { display: grid; justify-items: center; gap: 10px; padding: 48px 0; text-align: center; }
.cart-bar { position: fixed; left: 12px; right: 12px; bottom: calc(var(--edge-bottom-height, 64px) + var(--edge-safe-bottom, 0px) + 12px); z-index: 40; display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 14px; border-radius: 20px; }
.cart-copy { flex: 1; min-width: 0; display: grid; gap: 1px; }
.cart-copy b { font-size: 14px; }
.cart-copy span { font-size: 12px; color: var(--edge-muted); }
.lines { display: grid; gap: 2px; max-height: 46vh; overflow-y: auto; }
.lines .veg-row { height: 58px; }
</style>
```

**What to notice.**

- `saved cart = {}` keeps the basket on the phone across a reload; each key is an item id and each value is how many, so "3 tomatoes and 1 carrot" is real data, not a counter.
- `action add` / `action take` change that object, tick the haptics and guard the stock; `derive count/total/lines` are the only places the basket is summarised.
- The row is **exactly** `itemHeight` tall (`height: 100%` inside the list's cell), which is what makes a virtual list smooth; the search filters `found`, and the list measures itself into the space left by the bars.
- The stepper replaces the add button as soon as an item is in the basket, so the same row does both jobs.
- The basket bar is `class="edge-glass"` and sits above the bottom bar with `--edge-bottom-height` and the safe area, so it clears the gesture pill on iOS and the navigation bar on Android.
- The basket itself is an `edge-bottom-sheet` with `glass="thick"`; checkout uses `edge.say` and `edge.buzz`, and an empty search offers one tap back.
- Prices go through `Intl.NumberFormat`, so the symbol and the grouping are right on an Arabic phone too.

---

## 13. Using & Customizing Native Plugins

List and install optional native plugins on demand:

```bash
npx kreft mobile:plugin list
npx kreft mobile:plugin camera
npx kreft mobile:plugin biometrics
npx kreft mobile:plugin scanner
npx kreft mobile:plugin notifications
npx kreft mobile:plugin push
npx kreft mobile:plugin secure
npx kreft mobile:plugin sqlite
npx kreft mobile:plugin maps
```

| Namespace | Capabilities |
| --- | --- |
| `Kreftjs.native.camera` | `takePhoto()`, `pickPhoto()` |
| `Kreftjs.native.biometrics` | `isAvailable()`, `verify({ reason })` |
| `Kreftjs.native.scanner` | `isSupported()`, `scan()` (QR & barcodes) |
| `Kreftjs.native.notifications` | `requestPermission()`, `schedule()`, `cancel()`, `list()`, `registerPush()` |
| `Kreftjs.native.secure` | `set()`, `get()`, `remove()`, `keys()`, `clear()` |
| `Kreftjs.native.file` | `browse()`, `pick()`, `read()`, `write()`, `save()`, `list()`, `remove()` |
| `Kreftjs.native.dialog` | `alert()`, `confirm()`, `prompt()`, `actionSheet()`, `toast()` |
| `Kreftjs.native.haptics` | `impact()`, `notification()`, `selection()` |
| `Kreftjs.native.position` | `get()`, `watch()` |
| `Kreftjs.native.device` | `info()`, `battery()`, `language()` |
| `Kreftjs.native.permissions` | `check(name)`, `request(name)`, `ensure(name, reason)` (`camera`, `photos`, `location`, `notifications`, `biometrics`) |

### Real plugin usage examples

```js
// 1. Camera (with automatic permission check)
if (await Kreftjs.native.permissions.ensure('camera', 'Needed to capture receipts.')) {
  const photo = await Kreftjs.native.camera.takePhoto()
  if (photo && photo.dataUrl) previewSrc = photo.dataUrl
}

// 2. Biometrics (Face ID / Fingerprint)
const check = await Kreftjs.native.biometrics.verify({ reason: 'Confirm payment' })
if (check && check.verified) proceed()

// 3. QR / Barcode scanner
const code = await Kreftjs.native.scanner.scan()
if (code && code.value) Kreftjs.native.dialog.toast('Scanned: ' + code.value)

// 4. Local Notification (5 seconds from now)
await Kreftjs.native.notifications.requestPermission()
await Kreftjs.native.notifications.schedule({ title: 'Reminder', body: 'Check your tasks', delayMs: 5000 })
```

### Customizing & adding third-party Capacitor plugins

1. **Configure plugin defaults in `capacitor.config.json`** — add or edit settings under `"plugins"`:

```json
{
  "plugins": {
    "SplashScreen": { "launchAutoHide": false, "backgroundColor": "#04165c" },
    "Keyboard": { "resize": "body", "style": "DARK" }
  }
}
```

2. **Install & call any Capacitor plugin** — install any npm Capacitor plugin (`npm install @capacitor/clipboard && npx cap sync`), then call it safely through `Kreftjs.native.plugin(name, method, opts)` (returns `null` in plain browsers instead of throwing):

```js
const res = await Kreftjs.native.plugin('Clipboard', 'read')
if (res && res.value) console.log('Clipboard:', res.value)
```

3. **Customize Android/iOS permissions** — `npx kreft mobile:plugin <name>` and `npx kreft mobile:build` automatically add required `<uses-permission>` entries to `android/app/src/main/AndroidManifest.xml` and `NS*UsageDescription` keys to `ios/App/App/Info.plist` without overwriting your custom messages. Edit those strings directly whenever you want custom App Store / Play Store permission explanations.

---

## 14. Step-by-Step: Creating a Simple Offline Mobile App

Let's build a complete, real **Offline Notes** mobile app with single-user login, on-device SQLite storage, haptic feedback, and a custom GIF splash screen — in under 5 minutes, with **zero backend server**.

### Step 1: Create the app

```bash
npx kreft new my-notes --mobile --offline --empty --auth
cd my-notes
npm install
```

This creates a clean mobile project with:
- Local SQLite database (`Kreftjs.native.db`) and on-device single-user auth (`frontend/offline-auth.js`).
- A floating bottom Edge bar (`Home`, `Account`, `Back` when signed in; `Home`, `Sign in`, `Back` when signed out).
- A merged **Account / Dashboard** screen (`frontend/pages/Dashboard.kreft`) where you can edit your profile and password.

### Step 2: Pages the developer works with

In a Kreft mobile app, you spend 95% of your time in these five files:

| File | What you edit here |
| --- | --- |
| `frontend/routes/web.kreft` | Register screens, route params (`/notes/:id`), and auth protection |
| `frontend/layouts/mobile.kreft` | Customize the Top Bar, Bottom Bar tabs, colors, and RTL/theme |
| `frontend/pages/Home.kreft` | Your main screen (list, search, quick actions) |
| `frontend/pages/NoteDetail.kreft` | A detail/edit screen opened from Home |
| `frontend/pages/Dashboard.kreft` | Your merged Account & Dashboard screen (Overview, Profile, Password, Sign out) |

#### 2.1 Routes (`frontend/routes/web.kreft`)

Add your new `/notes/:id` screen alongside Home, Dashboard, and Auth routes:

```js
// frontend/routes/web.kreft
Route.view('/', 'pages/Home.kreft').name('home').title('My Notes').layout('mobile')
Route.view('/notes/:id', 'pages/NoteDetail.kreft').name('notes.show').title('Edit Note').layout('mobile')

Route.middleware('auth').group(() => {
  Route.view('/dashboard', 'pages/Dashboard.kreft').name('dashboard').title('Account').layout('mobile')
})

Route.layout('mobile').group(() => {
  Route.view('/login', 'pages/auth/Login.kreft').name('login').title('Log In')
  Route.view('/register', 'pages/auth/Register.kreft').name('register').title('Register')
})
```

#### 2.2 Top & Bottom Bar (`frontend/layouts/mobile.kreft`)

Edit `base.bottom.items` to control which tabs appear for guests vs. signed-in users:

```js
// frontend/layouts/mobile.kreft (inside const base = { ... })
bottom: {
  items: [
    { label: 'Home', icon: 'home', to: '/' },
    { label: 'Account', icon: 'user', to: '/dashboard', auth: true },
    { label: 'Sign in', icon: 'lock', to: '/login', guest: true },
    { id: 'back', label: 'Back', icon: 'back', onTap: goBackTap },
  ],
  labels: 'always',
  indicator: 'pill',
  activeColor: '#fb5f02',
  glass: true,
  floating: true, blur: true, border: true,
},
```

A new app already wears Apple glass on both bars and the drawer; `glass: false` (or `edge.setGlass(false)`) turns it off, and `edge.setGlass('thin' | 'thick')` changes its weight.

#### 2.3 Main Screen (`frontend/pages/Home.kreft`)

Replace `frontend/pages/Home.kreft` with a SQLite-backed notes list that opens `NoteDetail` on tap:

```html
<!-- Simple Offline Notes app using Kreftjs.native.db (local SQLite) -->
use edge

state title = ''
state notes = []
state ready = false

const MIGRATIONS = [
  { id: '001_notes', up: 'CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, body TEXT, created_at TEXT)' },
]

async function loadNotes() {
  notes = await Kreftjs.native.db.query('SELECT id, title, body, created_at FROM notes ORDER BY id DESC')
}

action addNote() {
  const text = title.trim()
  if (!text) return
  title = ''
  await Kreftjs.native.db.execute('INSERT INTO notes (title, body, created_at) VALUES (?, ?, ?)', [text, '', new Date().toISOString()])
  await loadNotes()
  if (Kreftjs.native) {
    Kreftjs.native.haptics.notification('success')
    Kreftjs.native.dialog.toast('Note saved', { tone: 'success' })
  }
}

action openNote(item) {
  $router.go('/notes/' + item.id)
}

on ready {
  edge.setTop({ title: 'My Notes' })
  await Kreftjs.native.db.migrate(MIGRATIONS)
  await loadNotes()
  ready = true
}

<view>
  <div class="edge-page">
    <div class="edge-card">
      <edge-row gap={8}>
        <edge-text-input k-model="title" placeholder="Write a quick note…" @enter="addNote()"></edge-text-input>
        <edge-button label="Add" icon="plus" @click="addNote()"></edge-button>
      </edge-row>
    </div>

    <edge-list k-if="notes.length" inset margin={0}
      items={notes.map((n) => ({ id: n.id, title: n.title, subtitle: n.body || 'Tap to edit', icon: 'file-text' }))}
      @select="openNote($event)"></edge-list>
    <p k-elif="ready" class="empty">No notes yet. Add one above — it is stored in SQLite on this phone.</p>
  </div>
</view>

<style scoped>
.empty { text-align: center; font-size: 14px; color: var(--edge-muted); margin: 12px 0; }
</style>
```

#### 2.4 Detail & Edit Screen (`frontend/pages/NoteDetail.kreft`)

Create `frontend/pages/NoteDetail.kreft` to edit or delete a selected note and return to Home:

```html
<!-- Edit or delete one note (/notes/:id) -->
use edge

prop id = ''
state title = ''
state body = ''

on ready {
  edge.setTop({ title: 'Edit Note' })
  const rows = await Kreftjs.native.db.query('SELECT id, title, body FROM notes WHERE id = ?', [Number(id)])
  if (rows[0]) { title = rows[0].title || ''; body = rows[0].body || '' }
}

action saveNote() {
  if (!title.trim()) return
  await Kreftjs.native.db.execute('UPDATE notes SET title = ?, body = ? WHERE id = ?', [title.trim(), body, Number(id)])
  if (Kreftjs.native) Kreftjs.native.dialog.toast('Changes saved', { tone: 'success' })
  $router.back()
}

action deleteNote() {
  const yes = await Kreftjs.native.dialog.confirm('Delete this note?', { ok: 'Delete', cancel: 'Cancel', danger: true })
  if (!yes) return
  await Kreftjs.native.db.execute('DELETE FROM notes WHERE id = ?', [Number(id)])
  $router.replace('/')
}

<view>
  <div class="edge-page">
    <div class="edge-card detail">
      <edge-text-input k-model="title" label="Title" placeholder="Note title"></edge-text-input>
      <textarea class="area" k-model="body" rows="6" placeholder="Write details…"></textarea>
      <edge-button label="Save changes" icon="check" full @click="saveNote()"></edge-button>
      <edge-button label="Delete note" icon="trash" tone="danger" variant="soft" full @click="deleteNote()"></edge-button>
    </div>
  </div>
</view>

<style scoped>
.detail { display: flex; flex-direction: column; gap: 12px; }
.area { width: 100%; box-sizing: border-box; padding: 12px; font-size: 16px; border-radius: 12px; border: 1px solid var(--edge-border); background: var(--edge-bg); color: var(--edge-fg); font-family: inherit; }
</style>
```

#### 2.5 Account & Dashboard Screen (`frontend/pages/Dashboard.kreft`)

`--empty --auth` generates a clean, editable `frontend/pages/Dashboard.kreft` with 3 built-in tabs (`Overview`, `Profile`, `Security`) so the user can view their account, update their name/email (`PATCH /api/profile`), change their password (`PUT /api/password`), and sign out — all in one screen:

```html
<!-- Inside frontend/pages/Dashboard.kreft — Overview tab -->
<div class="card">
  <span class="eyebrow">Your workspace</span>
  <h2>Welcome back, {user.name}</h2>
  <p class="muted">Replace this card with your own stats, shortcuts, or recent notes.</p>
</div>
```

Auth screens live in `frontend/pages/auth/Login.kreft` and `frontend/pages/auth/Register.kreft` (wrapped in `.auth-page` for mobile padding and touch-sized fields). In `--offline --empty --auth`, `frontend/offline-auth.js` handles `/api/login`, `/api/register` (single-user only), `/api/profile`, and `/api/password` directly on SQLite.

### Step 3: Add your icon & animated splash screen (optional)

```bash
npx kreft mobile:icons logo.png --bg "#04165c"
npx kreft mobile:splash frontend/splash.gif --full --bg "#04165c" --duration 1600
```

### Step 4: Preview & run on Android / iOS

```bash
# Instant Wi-Fi preview on your phone (scan QR code)
npx kreft mobile:preview

# Or build and run directly on an Android emulator / device
npx kreft mobile:run --android
```

On first launch, tap **Sign in → Register** to create your single personal account. After signing in, tap **Account** in the bottom bar to view your dashboard or edit your profile and password.

---

## 15. A Small Map App (Saved Places)

One page, no backend, no packages: Kreft's own `<edge-map>` draws an OpenStreetMap map (no API key, no account), its pin reads the phone's GPS, and `Kreftjs.native.db` keeps the places in the phone's own SQLite, so they survive a restart and work offline. The one thing from outside Kreft is the map tiles themselves, which every map needs.

![The Places app: the map, the location pin, and three saved places](images/places-app.png)

```bash
kreft new places --mobile
cd places
npm run dev          # the browser preview runs the same page
```

`pages/Places.kreft`, whole:

```html
<!-- A small map app, Kreft only: <edge-map> draws the map, Kreftjs.native.db keeps the places, Kreftjs.native.map
     opens the directions. No packages, no API key; only the map tiles come from OpenStreetMap, which every map needs. -->

state lat = 2.0469
state lng = 45.3182
state label = 'Mogadishu'
state placeName = ''
state problem = ''
state places = []

const db = Kreftjs.native && Kreftjs.native.db     // SQLite on the phone; localStorage in the browser preview
const TABLE = 'CREATE TABLE IF NOT EXISTS places (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL, created_at TEXT)'

on ready { start() }

async function start() {
  try {
    await db.migrate([{ id: '001_create_places', up: TABLE }])   // runs once, on the first launch
    await reload()
  } catch (e) { problem = e.message }
}

async function reload() {
  places = await db.query('SELECT id, name, lat, lng FROM places ORDER BY id DESC')
}

action moved(at) {
  lat = Number(at.lat)
  lng = Number(at.lng)
  label = 'My location'
}

action save() {
  problem = ''
  if (!placeName.trim()) { problem = 'Give the place a name first.'; return }
  try {
    await db.execute('INSERT INTO places (name, lat, lng, created_at) VALUES (?, ?, ?, ?)',
      [placeName.trim(), lat, lng, new Date().toISOString()])
    placeName = ''
    await reload()
    if (Kreftjs.native) Kreftjs.native.dialog.toast('Saved on this phone')
  } catch (e) { problem = e.message }
}

action pick(place) {
  lat = Number(place.lat)
  lng = Number(place.lng)
  label = place.name
}

action directions(place) {
  Kreftjs.native.map.directions({ toLat: Number(place.lat), toLng: Number(place.lng) })
}

action remove(place) {
  db.execute('DELETE FROM places WHERE id = ?', [place.id]).then(reload).catch((e) => { problem = e.message })
}

<view>
  <section class="places">
    <edge-map lat={lat} lng={lng} zoom={16} height={300} label={label} @locate={moved}></edge-map>

    <form class="save" @submit.prevent={save}>
      <input data-edge k-model="placeName" placeholder="Name this place" maxlength="80" aria-label="Place name">
      <button data-edge type="submit" :disabled="!placeName.trim()">Save</button>
    </form>
    <p k-if="problem" class="problem" role="alert">{problem}</p>
    <p class="hint">The pin on the map reads where you are. Name it, then save.</p>

    <ul class="list" k-if="places.length">
      {for place in places key place.id}
        <li>
          <button data-edge type="button" class="row" @click="pick(place)">
            <strong>{place.name}</strong>
            <span>{place.lat}, {place.lng}</span>
          </button>
          <button data-edge type="button" class="icon" @click="directions(place)" aria-label="Directions"><edge-icon name="navigation" size={16}></edge-icon></button>
          <button data-edge type="button" class="icon" @click="remove(place)" aria-label="Delete"><edge-icon name="trash" size={16}></edge-icon></button>
        </li>
      {/for}
    </ul>
    <p k-else class="hint">No places yet.</p>
  </section>
</view>

<style scoped>
.places { display: grid; gap: 12px; padding: 12px 0 28px; }
.save { display: flex; gap: 8px; }
.save input { flex: 1; min-width: 0; min-height: 44px; padding: 0 14px; font-size: 16px; color: var(--edge-fg); background: var(--edge-card); border: 1px solid var(--edge-border); border-radius: 12px; }
.save button { flex: none; min-height: 44px; padding: 0 18px; font-size: 15px; font-weight: 700; color: #fff; background: var(--edge-brand, #fb5f02); border: 0; border-radius: 12px; }
.save button:disabled { opacity: .45; }
.problem { margin: 0; font-size: 13px; color: #dc2626; }
.hint { margin: 0; font-size: 13px; color: var(--edge-muted); }
.list { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.list li { display: flex; align-items: center; gap: 8px; padding: 6px 6px 6px 14px; background: var(--edge-card); border: 1px solid var(--edge-border); border-radius: 14px; }
.row { flex: 1; min-width: 0; display: grid; gap: 2px; padding: 8px 0; text-align: start; background: none; border: 0; color: var(--edge-fg); }
.row strong { font-size: 15px; }
.row span { font-size: 12px; color: var(--edge-muted); font-variant-numeric: tabular-nums; }
.icon { flex: none; width: 40px; height: 40px; display: inline-flex; align-items: center; justify-content: center; color: var(--edge-fg); background: var(--edge-surface); border: 1px solid var(--edge-border); border-radius: 12px; }
</style>
```

Wire it up — one route, one tab:

```js
// frontend/routes/web.kreft
Route.view('/places', 'pages/Places.kreft').name('places').title('Places').layout('mobile')

// frontend/layouts/mobile.kreft — inside base.bottom.items
{ label: 'Places', icon: 'pin', to: '/places' },
```

How the pieces fit:

- `<edge-map>` draws the OpenStreetMap tiles itself — no iframe, no library, no key; its pin button reads the GPS (`Kreftjs.native.position`) and sends `locate` with `{ lat, lng }`.
- `Kreftjs.native.db.migrate` creates the table **once**, on the first launch, then `query` and `execute` read and write places with `?` parameters — never string-built SQL.
- `Kreftjs.native.map.directions` opens the phone's maps app (Google Maps on Android, Apple Maps on iOS).
- In `kreft dev` the same code runs on `localStorage`, so the whole flow can be tried in a browser before a phone is plugged in.

Run it on a device:

```bash
kreft mobile:run --android      # or --ios on a macOS with Xcode
```

> **Note:** the tiles come from OpenStreetMap and need internet; the saved places do not. Keep the OpenStreetMap attribution, and for a busy app use your own tiles or a paid provider. Nothing else to install: `<edge-map>`, `Kreftjs.native.db` and `Kreftjs.native.map` are part of the phone template, with no plugin and no key.

---

## 16. Building a Signed Android Release APK

1. Build and sync your production bundle (minified JS/CSS, `tests/` excluded; add `--obfuscate` to encode compiled app/page JS):

```bash
npx kreft mobile:build --android --api-url https://api.yourapp.com --obfuscate
# Or build & sign in one step (enables Android R8/ProGuard shrinking automatically):
npx kreft mobile:release --android --api-url https://api.yourapp.com --obfuscate --create-keystore
```

2. Generate a release keystore (once):

```bash
keytool -genkeypair -v -storetype PKCS12 \
  -keystore android/app/release.jks -alias release \
  -keyalg RSA -keysize 2048 -validity 10000
```

3. Add `signingConfigs.release` in `android/app/build.gradle` and run:

```bash
./android/gradlew -p android clean assembleRelease
```

4. Your signed APK is ready at:

```text
android/app/build/outputs/apk/release/app-release.apk
```

Test it directly on an emulator or device:

```bash
adb install android/app/build/outputs/apk/release/app-release.apk
```

---

## 17. Kreft Mobile vs. NativePHP Mobile

Developers coming from Laravel often ask how **Kreft Mobile** compares with **NativePHP for Mobile** (v3/v4). Both give you a full-stack workflow for iOS and Android, but they take opposite architectural approaches.

### Architectural overview

- **NativePHP for Mobile**: A Laravel package (`composer require nativephp/mobile`) that embeds a **full PHP runtime (PHP 8.4) inside the mobile app** on iOS and Android. Your Laravel routes, Eloquent models, migrations, and SQLite database run **directly on the device with no external server**. Native UI chrome is drawn with **EDGE** (native top/bottom bars and drawers) and v4's **SuperNative** (SwiftUI / Jetpack Compose screens driven from PHP), with **Jump** for instant on-device previews without Xcode or Gradle.
- **Kreft Mobile**: A JavaScript/Node framework with `.kreft` components. Your mobile app renders the same `.kreft` pages inside a **Capacitor WebView**, while the backend stays on Node/Bun and is reached via `--api-url` (or runs 100% offline with `--offline`). The `Kreftjs.native.*` bridge gives you camera, live QR scanning, biometrics, files, geolocation, notifications, in-app browser, and local SQLite migrations (`Kreftjs.native.db`), alongside **44 tree-shaken & lazy-chunked `<edge-*>` components**, automatic tablet/foldable navigation rail, full RTL/LTR support, ready or `--empty` starters, and shared code across **Web, Desktop (Tauri/Electron), Mobile, and TV**.

### Side-by-side comparison

| Criterion | NativePHP Mobile (v3/v4) | Kreft Mobile (`0.1.20`) |
|---|---|---|
| **Language** | PHP / Laravel + Blade (`<native:…>`) | JavaScript / TypeScript + `.kreft` |
| **UI Engine** | Native UI controls (SwiftUI / Jetpack Compose) via EDGE & SuperNative | HTML/CSS inside Capacitor WebView with 44 `<edge-*>` components |
| **Backend** | Runs **on the device**: full Laravel + SQLite, serverless | Runs **on Node / Bun** (REST/WebSocket API) or **100% offline on-device SQLite** (`--offline`) |
| **Offline-first** | First-class out of the box (entire Laravel app lives on-device) | UI runs offline + local SQLite (`Kreftjs.native.db`) + optional `--offline` single-user auth |
| **Web / Desktop reuse** | Low: native UI is written separately in Blade/EDGE | High: the same `.kreft` pages run on Web, Desktop, Mobile, and TV |
| **Component kit** | Native EDGE navigation & SuperNative primitives | 44 `<edge-*>` components, auto-registered via `.components('edge-', ...)`, tree-shaken & lazy-chunked on build |
| **Tooling & CLI** | `native:install`, `native:run`, Jump app (no Xcode/Gradle needed to preview) | `kreft new --mobile [--empty\|--ready]`, `mobile:preview` (QR Wi-Fi preview, no Xcode/Android Studio), `mobile:dev`, `mobile:run`, `mobile:build`, `mobile:release`, `mobile:plugin`, `mobile:icons`, `mobile:splash` |
| **Device APIs** | Swift/Kotlin bridge to PHP (camera, biometrics, notifications…) | `Kreftjs.native.*` (camera, auto-catch QR scanner, `BiometricPrompt`/Face ID, files, GPS, maps, notifications, SQLite, share) |
| **Performance** | Closest to pure native (especially with SuperNative) | Smooth for real-world apps, with WebView trade-offs on very long lists/transitions |
| **Ecosystem** | Full Laravel ecosystem (Eloquent, packages, queues, testing) | Node/npm & Bun ecosystem, Vite, TypeScript, Tailwind/CSS |

### Three core differences

1. **Where the logic lives**: NativePHP puts the server inside the phone — great for personal or field apps that must work 100% offline. Kreft keeps the UI on the phone and the backend on Node/Bun — ideal for multi-user apps sharing a central database.
2. **How the UI is drawn**: NativePHP bets on **platform-native widgets** (authentic OS feel, separate UI code). Kreft bets on **one web codebase** (shared design across web, desktop, and mobile).
3. **Your team's stack**: If your team lives in PHP/Laravel, NativePHP shortens the path dramatically. If your team writes JavaScript/TypeScript or already has `.kreft` pages, Kreft ships to mobile without rewriting your app.

### When to choose which

- **Choose NativePHP Mobile** for a Laravel team building an iOS/Android app that prioritizes native OS widgets and full on-device offline Laravel execution.
- **Choose Kreft Mobile** for a JS/TS/Node/Bun team that wants **Web + Mobile + Desktop** from one codebase, a shared central API backend, and turnkey CLI tooling (`mobile:icons`, `mobile:splash`, `mobile:plugin`, `mobile:release`) — or choose **Kreft Native (Expo)** below when you want 100% native React Native rendering with no WebView.

---

## 18. Native Mobile Apps with Expo (No WebView)

Starting in **Kreft `0.1.10`**, you can compile `.kreft` components directly into a **100% Native React Native (Expo)** app — no WebView, no DOM, and no Capacitor wrapper. HTML tags and `<edge-*>` components compile straight to React Native primitives (`View`, `Text`, `Pressable`, `TextInput`, `ScrollView`, `Modal`, etc.) and `StyleSheet.create(...)` objects with a Hermes-compatible reactive runtime (`useKreft`).

### Step 1: Create the Expo app

```bash
kreft new my-app --expo          # create a standalone Kreft Native (Expo) app
cd my-app
kreft expo:dev                   # live watch + Expo Metro hot reload (add --web for browser preview)
```

In the Metro terminal, press **`a`** to open in the **Android Emulator**, **`i`** to open in the **iOS Simulator** (macOS with Xcode), or scan the QR code with **Expo Go** on your phone. To add Expo to an existing Kreft project, run `kreft expo:init`.

### Offline accounts (`--auth`)

`kreft new my-app --expo --auth` writes device-local auth: `frontend/auth/auth.js` (salted + hashed passwords in AsyncStorage, plus a saved session), `pages/auth/Login.kreft`, `pages/auth/Register.kreft` and the `/login` and `/register` routes. With `--empty`, `Home.kreft` checks the session and sends a signed-out visitor to `/login`.

This is a starter for an offline, single-user app: AsyncStorage is not encrypted, so use a real backend for production accounts. Guard any page with:

```html
use edge
import { requireUser } from '../auth/auth.js'

on ready {
  requireUser().then((user) => { if (!user) $router.go('/login') })
}
```

### Step 2: Commands

| Command | What it does |
|---|---|
| `kreft new my-app --expo` | Scaffolds a standalone Kreft Native (Expo) starter project with `frontend/` and `AGENTS.md` |
| `kreft expo:init` (alias `kreft make:expo`) | Adds the Expo native target to an existing Kreft project |
| `kreft expo:dev` (alias `kreft expo`) | Watches `.kreft` files, recompiles into `dist-expo/`, and runs Expo Metro with hot reload (`--web` for browser preview) |
| `kreft expo:build` (or `kreft build --target expo`) | Compiles `frontend/` into standalone React Native JSX & `StyleSheet` files in `dist-expo/` |
| `kreft expo:check [--strict] [--json]` | Checks `.kreft` screens for React Native / Hermes compatibility issues and browser-only APIs |
| `kreft publish expo-layout [--force]` | Writes an editable app shell to `frontend/layouts/expo.kreft`; the next build picks it up automatically (no route-file change). `--force` replaces an existing file |

### Step 3: Write Native `.kreft` Screens

- **Native Edge Components:** `<edge-card>`, `<edge-button>`, `<edge-text-input>`, `<edge-chip>`, `<edge-badge>`, `<edge-toggle>`, `<edge-checkbox>`, `<edge-radio-group>`, `<edge-select>`, `<edge-slider>`, `<edge-progress-bar>`, `<edge-accordion>`, `<edge-avatar>`, `<edge-image>`, `<edge-bottom-sheet>`, `<edge-modal>`, `<edge-alert-dialog>`, `<edge-action-sheet>`, `<edge-fullscreen-modal>`, `<edge-loading-modal>`, `<edge-lazy-grid>`, `<edge-row>`, `<edge-column>`, `<edge-divider>`, `<edge-icon>`.
- **Tailwind Utility Classes (NativeWind):** on plain tags (`<div>`, `<p>`, `<button>`, `<img>`, `<input>`) every Tailwind class works, `dark:` and `md:` included: the build gives it to NativeWind 5 as `className`, and writes NativeWind's `global.css`, `metro.config.js`, `postcss.config.mjs` and packages into `dist-expo/` (run `npm install && npx expo install --fix` there after the first build). On `<edge-*>` tags and your own components, Kreft turns the common classes (`flex-row`, `flex-1`, `items-center`, `justify-between`, `gap-3`, `p-4`, `px-4`, `py-2`, `rounded-2xl`, `bg-white`, `bg-[#FFF6EB]`, `text-slate-900`, `font-bold`, `border`, `border-slate-200`) into styles itself, because they set their own styles inline and an inline style wins over a `className`. Scoped `<style>` blocks and `theme.css` classes win over a Tailwind class that sets the same property. `--no-nativewind` (on `kreft new --expo` or a build) or `EXPO_NATIVEWIND=false` in `.env` uses Kreft's own Tailwind everywhere, with no extra packages.
- **Navigation, Persistence & Overlays:** Navigate with `$router.go('/path')` and `$router.back()`, persist state with `saved items = [] as 'key'` (backed by AsyncStorage), configure bars with `edge.setup({ top, bottom, side })`, and trigger `edge.toast(msg)`, `edge.alert(title, msg)`, `await edge.confirm(...)`, `await edge.prompt(...)`, `edge.sheet(...)`, and `edge.loading(true/false)`.
- **No browser-only APIs:** Avoid `document.*`, `window.localStorage`, `display: grid` (use `<edge-lazy-grid columns="2">` or Flexbox), `position: fixed`, `:hover`, `calc()`, or web-only CSS libraries like DaisyUI.

#### Where the shell and the three bars live

`frontend/routes/web.kreft` is **routes only**: `Route.view(...)` lines plus, optionally, one `Route.layout('<name>')` line for the whole app. Expo reads that file for those calls and never compiles `routes/*.kreft`; a `<view>`, `<edge-tabs>` or `<slot>` written there renders nothing, and `kreft expo:build` / `kreft expo:check` warn when they see one.

To start your own shell instead of the generated one, run `kreft publish expo-layout`: it writes `frontend/layouts/expo.kreft` (`--force` replaces an existing file), and the next `kreft expo:dev` or `kreft expo:build` picks it up with no route-file change. The file is ordinary `.kreft` — edit it, import your own components, or add `kreft publish expo-bars` for separate bar files.

Choose **one** shell setup:

| Setup | File | How it is wired |
|---|---|---|
| Layout (your own design) | `frontend/layouts/expo.kreft` (create it with `kreft publish expo-layout`) | Picked automatically — no route-file change. The layout draws the bars; pass `edge.setup`'s options on to them (see below). |
| Named layout | `frontend/layouts/<name>.kreft` | One `Route.layout('<name>')` line in `web.kreft` (Expo uses a single app-wide shell). |
| Split bars (any names) | e.g. `frontend/layouts/bars/top.kreft`, `side.kreft`, `bottom.kreft` (any folder) | The layout imports and renders them; nothing is wired by filename. |
| Per page (the simplest; what a new app does) | `on ready { edge.setup({ top, bottom, side }) }`, with no `layouts/expo.kreft` | The generated default shell (`EdgeHeader` / `EdgeSideNav` / `EdgeTabBar`) renders them. Set them once on the first page; they stay on every page, and a page changes only what it needs (`edge.setTop({ title })`). |

`layouts/mobile.kreft` and `components/edge/` belong to the Capacitor app (`kreft new --mobile`): Expo does not draw its bars from them.

A layout is a normal `.kreft` component: it receives `active`, `routes`, `top`, `bottom` and `side`, and wraps the current page with `<slot />`. It can import components (`import Card from '../components/Card.kreft'`) and declare typed props (`prop active: string = '/'`).

**With a layout, the layout draws the bars, and a page's `edge.setup(...)` reaches them only through it.** `edge.setup({ top: { … } })`, `edge.setTop`, `edge.hideBars()` and the rest arrive as the `top`, `bottom` and `side` props, and the bars show only what the layout passes on. A layout that writes `title={top.title}` alone shows the page's title, but ignores its `bg`, `menu` or `variant`. Pass each option you want a page to control (the layout from `kreft publish expo-layout` passes them all):

```html
<edge-top-bar k-if="top.show !== false" title={top.title || 'My App'} subtitle={top.subtitle || ''}
  bg={top.bg} fg={top.color || top.fg} menu={Boolean(top.menu)} back={Boolean(top.back)}
  actions={top.actions || []} @menu={openMenu} />

<edge-bottom-nav k-if="bottom.show !== false" items={bottom.items || defaultTabs} active={active}
  variant={bottom.variant || ''} labels={bottom.labels || 'always'} indicator={bottom.indicator || 'none'}
  floating={Boolean(bottom.floating)} bg={bottom.bg} fg={bottom.color || bottom.fg}
  activeColor={bottom.activeColor} @select={selectTab} />
```

A fixed value of your own stays the default a page can change: `bg={bottom.bg || '#fff'}`.

A page can also name its own layout, Livewire-style, with a `layout` directive at the top of the file:

```html
layout 'layouts/auth.kreft'   <!-- or layout 'auth', or layout none -->
```

Pages that share one layout keep it mounted across navigation; pages with different layouts render inside their own shell, so switching between them remounts the page. `layout none` renders bare. A page without a directive inherits `Route.layout(...)` or `layouts/expo.kreft`.

`<edge-tabs>` is a ready-made shell for a layout — its props group by prefix:

| Bar | Props |
|---|---|
| Top bar | `topBg`, `topFg`, `homeTitle`, `title`, `user`, `userSubtitle`, `avatar`, `actions`, `menu`, `topBack`, `topStyle` |
| Side menu | `sideBg`, `sideFg`, `sideIconColor`, `sideActiveBg`, `sideActiveColor`, `sideMenu` / `sideItems`, `sideSearch`, `sideSearchPlaceholder`, `sideProps`, `sideWidth`, `sideRadius`, `sidePosition`, `header`, `footer` |
| Bottom bar | `tabs`, `bottomBg`, `bottomFg`, `activeColor`, `activeLabelColor`, `indicatorColor`, `notchColor`, `bubbleBg`, `variant`, `floating`, `indicator`, `labels`, `bottomStyle`, `bottomProps` |

Only the top bar follows per-page `edge.setup({ top })` (title, menu, back, actions); the side menu and the bottom tabs come from the `side*` and `tabs` props.

A native `<edge-top-bar>` can show its own drawer button with `menu={true} onMenu={...}`, and a back arrow with `back={true} onBack={...}`; a `left` node still wins when given. It also takes `actions={[{ icon, onTap }]}` for right-side icon buttons, and `<edge-side-nav>` takes `user`, `userSubtitle` and `avatar` for the account header.



Split the shell into ordinary files with your own names, in any folder (a subfolder of `layouts/` keeps them next to the layout) — the layout is the only place that imports them:

```html
<!-- frontend/layouts/expo.kreft -->
use edge

import Top from './bars/top.kreft'                 <!-- relative to this file -->
import Side from 'layouts/bars/nav/side.kreft'     <!-- from frontend/ -->
import Bottom from '@/layouts/bars/bottom.kreft'   <!-- from frontend/, with @/ -->

prop active = '/'
prop top = {}
prop side = {}
prop bottom = {}
state menuOpen = false

<view>
  <Top title={top.title} onMenu={() => { menuOpen = true }} />
  <Side open={menuOpen} items={side.items || []} onClose={() => { menuOpen = false }} />
  <edge-scroll-view class="flex-1"><slot /></edge-scroll-view>
  <Bottom items={bottom.items || []} active={active} />
</view>
```

A `.kreft` import is resolved when the app builds, in every file (a bar can import from its own folder: `import Top from '../top.kreft'`). `kreft expo:build` and `kreft expo:check` stop on a file that does not exist, a path outside `frontend/`, or a case that differs from the file on disk (macOS finds `./Bars/top.kreft` for `bars/top.kreft`; an EAS or Linux build does not), with the file, the line and the likely fix:

```
Kreft Expo: layouts/expo.kreft:2: import './side.kreft' not found (looked for frontend/layouts/side.kreft). Did you mean './bars/nav/side.kreft'?
```

A shell in `frontend/layouts/expo.kreft`, with `frontend/routes/web.kreft` left as routes:

```html
<!-- frontend/layouts/expo.kreft -->
use edge

<view>
  <edge-tabs
    variant="capsule"
    homeTitle="Welcome back|Maxamuud"
    user="Maxamuud"
    sideBg="#063A2F"
    sideMenu={[{ to: 'home', label: 'Home', icon: 'home-outline' }]}
    tabs={[{ to: 'home', label: 'Home', icon: 'home-outline' }]}
  >
    <slot />
  </edge-tabs>
</view>
```

```
// frontend/routes/web.kreft — routes only
Route.view('/', 'pages/Home.kreft')
```

#### The same page on a phone: HTML, state, data and navigation

Since 0.1.13 a `.kreft` page behaves on Expo the way it does in the browser:

| Written in the page | On Expo |
|---|---|
| `items.push(x)`, `item.done = true` in an action, a handler, a timer or a `watch` | The screen draws again, and a `saved` value is written to the device. |
| `saved items = []` | Read from the device before the first screen draws (no flash of the default), under the browser's key `<Component>.items`, so two pages with `saved items` keep two lists. A value saved by 0.1.12 under `items` is carried over. |
| `derive shown = items.slice(0, limit)` with `prop limit` | Follows new props. |
| `watch query after 300ms { … }`, `at most 5 seconds` | Waits until the changes stop; a run still waiting runs when the screen goes. |
| `load posts = api.get('/api/posts?q=' + search)` | Asks again when `search` changes; an older, slower answer never overwrites a newer one; `posts.error` is an `Error` (`.message`, `.status`, `.data`). |
| `api.get(path, { query, headers })`, `api.setup({ token: () => … })` | The browser's options; the token is only sent to the app's own server. |
| `{for item in items} … {empty} … {/for}`, `{if}` | No extra box around the rows (a `flex-row` stays a row); `{empty}` only when the list is empty. |
| `<form @submit.prevent={add}>` | Its button (one without its own `@click`, not `type="button"`) and the keyboard's return key submit it. |
| `<input type="checkbox|radio|number|email|tel|url|password|range">`, `<textarea>`, `<select>` with `<option>` (static or `{for}`) | A checkbox, a radio, the right keyboard, a multi-line input, a picker. `date`, `time`, `color` and `file` stay text inputs, with a warning. |
| `<a href="/about">`, `<a href="https://…">` | A path opens a screen; `https:`, `mailto:`, `tel:` open outside the app. |
| `<img src="logo.png">`, `<img :src="url">` | An image from `frontend/` comes from the app bundle; a web address loads. `alt` is read by screen readers. |
| `<strong>`, `<em>`, `<h1>`…`<h6>`, `<br>`, `<hr>` | Bold, italic, heading sizes, a line break, a divider; spaces around inline tags are kept. |
| `<table>`, `<video>`, `<svg>`, `<iframe>`, … | No native version: they render as a plain box and the build warns. |

**The server's address.** In a browser `/api/...` goes to the page's own server; a phone has none. Build with `kreft expo:build --api-url https://your-server` or put `PUBLIC_API_URL=https://your-server` in `.env`. Without either, the build warns and a request fails with a message that says so.

**Navigation.** Android's back button goes back one screen (it closes the side menu first) and leaves the app from the first screen. A details screen (`/posts/:id`) starts afresh for each id. Each tab keeps its own scroll position; a page whose root is a scroll view (`<edge-scroll-view>`, `<edge-refreshable>`, `<edge-list>`) is not put inside another one, so pull to refresh works. A path with no route shows "Page not found" (or the page of `Route.view('*', …)`), no longer the first page.

**Checked before Metro.** `kreft expo:build` and `kreft expo:check` parse every compiled file with the parser already installed (dist-expo's Babel after `npm install`, or esbuild) and stop with the file and line if the output is not valid JavaScript; `expo:check --json` says which parser ran (`"syntax"`).

### Secrets in the Keychain and the Keystore (`secure`)

`saved` writes to AsyncStorage, which is plain files on the phone. A sign-in token, a refresh token, an API key or a PIN belongs in the **iOS Keychain** or the **Android Keystore**. Declare it with `secure`, the way you declare `saved`:

```html
use edge

secure token = '' as 'auth.token'     // in the Keychain / Keystore, stored as "kreft.auth.token"
secure pin = ''                       // no "as": the key is "<Component>.pin", as with saved
state email = ''
state password = ''

on ready { api.setup({ secureToken: 'auth.token' }) }   // each request sends "Authorization: Bearer <token>"

action async login() {
  const data = await api.post('/api/login', { email, password })
  token = data.token          // written to the Keychain
}

action logout() { token = null }   // null removes it; the value goes back to ''

<view>
  <edge-button k-if="!token" @click={login}>Sign in</edge-button>
  <edge-button k-else @click={logout}>Sign out</edge-button>
</view>
```

- **Read before the first screen.** The build knows every `secure` declaration, so their values are read while the app starts, as `saved` values are: a signed-in user never sees the signed-out screen for a moment.
- **One key, one value everywhere.** Two screens with `secure token = '' as 'auth.token'` share it, and `secure.set('auth.token', …)` from code redraws both.
- **Kreft puts `kreft.` before every key** in the Keychain, so `auth.token` is stored as `kreft.auth.token`. A `.js` file that calls `expo-secure-store` itself must use `kreft.auth.token`; `Kreftjs.secure.get('auth.token')` adds it for you.
- **Seen at once.** `token = data.token` updates the value during the assignment, so an api call on the next line already sends the new token. The write to the Keychain finishes a moment later.
- **Any JSON value**, like `saved`, but **at most 2048 bytes** in one item (the Keychain's and the Keystore's limit). A bigger value is not saved and the error names it: keep only the secret in `secure` and the rest in `saved`.
- **Keys** use letters, digits, `.`, `-` and `_` only (the Keychain refuses others). A `secure` key with another character stops `kreft expo:build` and `kreft expo:check` with the file and a fix, like `as 'vault-pin'`.
- `kreft expo:check` warns when a value named like a secret (`token`, `refreshToken`, `apiKey`, `password`, `pin`, `secret`, …) is kept with `saved`.

**From code**, in a `.kreft` file or in a helper `.js` file (`Kreftjs.secure`). Every call returns a promise:

| Call | What it does |
|---|---|
| `await secure.get('auth.token', fallback)` | The value, or `fallback` (default `null`) when nothing is saved |
| `await secure.set('auth.token', value, options)` | Saves it; `null` or `undefined` removes it |
| `await secure.delete('auth.token')` (or `remove`) | Removes it |
| `await secure.has('auth.token')` | `true` when something is saved |
| `await secure.available()` | `true` when values reach the Keychain / Keystore, `false` when they are kept in memory only (see below) |
| `secure.canUseBiometrics()` | `true` when the phone has Face ID, Touch ID or a fingerprint set up |

Options for `get`, `set` and `has`:

| Option | What it does |
|---|---|
| `biometrics: true` | Face ID, Touch ID or a fingerprint is asked for to read the item. Read it with the same option. It is never kept in memory, so each read asks again. |
| `prompt: 'Unlock your vault'` | The sentence shown while asking (with `biometrics`) |
| `when: 'unlocked'` | When iOS lets the app read it: `unlocked` (the default), `after-first-unlock` (also while the phone is locked, after it was unlocked once since starting: for background work), `unlocked-this-device`, `after-first-unlock-this-device` and `passcode-this-device` (not moved to a new phone by a backup; the last one only while the phone has a passcode). Any other word is refused with the list, on the phone and in the browser too, so a typo shows up in `kreft dev`. |

```js
// frontend/vault.js: ask for Face ID before showing a saved key
export async function openVault() {
  if (!Kreftjs.secure.canUseBiometrics()) return Kreftjs.secure.get('vault.key')
  return Kreftjs.secure.get('vault.key', null, { biometrics: true, prompt: 'Unlock your vault' })
}
```

A `secure` declaration never uses `biometrics`: it is read while the app starts, and asking for Face ID before the first screen would surprise the user. Use the calls above for those items.

**The api token.** `api.setup({ secureToken: 'auth.token' })` reads the token from secure storage before each request and sends it only to the app's own server (`--api-url` / `PUBLIC_API_URL`), never to another address. A `token` function may now return a promise too: `api.setup({ token: () => secure.get('auth.token') })`. A token that is an object (say you saved the whole login answer) fails with a message that says to save the token text itself.

**What the build adds.** `dist-expo/package.json` lists `expo-secure-store` (run `npm install && npx expo install --fix` in `dist-expo` once, so it gets the version that matches your Expo SDK), and `app.json` adds its config plugin with `configureAndroidBackup: true`, so Android's automatic backup leaves the items out (they could not be read on another phone). When a `.kreft` or `.js` file in `frontend/` uses `biometrics: true`, the plugin also gets the Face ID sentence iOS shows the first time: "Allow $(PRODUCT_NAME) to use Face ID to unlock your saved secrets.", or your own with `FACE_ID_REASON=…` in `.env`. Face ID does not work in Expo Go on iOS; use a development build (`npx expo run:ios`).

**When there is no Keychain.** In `kreft expo:dev --web`, or when `expo-secure-store` is not installed, `secure` values are kept **in memory only**: the app works, values are gone when it closes, and the console says so once. They are never written to AsyncStorage. The same is true in a browser (`kreft dev`, `kreft build`): there is no Keychain in a browser, so `secure` values live in memory, never in `localStorage`, and the same rules for keys and sizes apply, so a screen that works in the browser works on the phone. For a login on the web, let the server set an `httpOnly` cookie instead. A Capacitor app (`kreft mobile:build`) runs in a WebView, so `secure` is memory only there too: use `Kreftjs.native.secure` for its Keychain / Keystore.

**If an item cannot be read.** A read can fail while the phone is locked (see `when` above), or on Android after the app was restored from a backup or (with `biometrics`) after the fingerprints or the lock screen changed. Kreft **never removes the item**: it may be readable again later, and only your app knows whether starting over is right.

- A `secure` declaration writes a warning with the key and the reason, and starts from its default, so the app still opens.
- `secure.get` and `secure.has` reject with an error that names the key and the reason. Catch it to show your own message.
- To start over (say, sign the user in again), call `secure.delete('auth.token')`.
- A Face ID or fingerprint read that the user cancels rejects as well.

### Step 4: Add a Splash Screen & App Icon (Expo)

Every Expo app starts with a **native splash screen** shown immediately while React Native boots, plus an optional **in-app Kreft splash screen** for custom branding or loading states.

#### 1. Native Splash Screen (`dist-expo/app.json`)

1. Place your assets in `dist-expo/assets/`:
   - `splash.png` — your logo/splash image (transparent PNG recommended, e.g. `1024×1024` or `1284×2778`)
   - `icon.png` — `1024×1024` app icon
   - `adaptive-icon.png` — `1024×1024` Android adaptive icon foreground
2. Install `expo-splash-screen` inside `dist-expo/`:
   ```bash
   cd dist-expo
   npx expo install expo-splash-screen
   ```
3. Configure `icon`, `splash`, and the `expo-splash-screen` plugin in `dist-expo/app.json`:
   ```json
   {
     "expo": {
       "name": "My App",
       "slug": "my-app",
       "version": "1.0.0",
       "orientation": "portrait",
       "userInterfaceStyle": "automatic",
       "icon": "./assets/icon.png",
       "splash": {
         "image": "./assets/splash.png",
         "resizeMode": "contain",
         "backgroundColor": "#0F172A"
       },
       "plugins": [
         [
           "expo-splash-screen",
           {
             "backgroundColor": "#0F172A",
             "image": "./assets/splash.png",
             "imageWidth": 200,
             "dark": {
               "image": "./assets/splash-dark.png",
               "backgroundColor": "#09090B"
             }
           }
         ]
       ],
       "ios": { "supportsTablet": true },
       "android": {
         "adaptiveIcon": {
           "foregroundImage": "./assets/adaptive-icon.png",
           "backgroundColor": "#0F172A"
         }
       }
     }
   }
   ```

> **Note:** Native splash screen plugin changes take effect in a development build (`npx expo run:android` / `npx expo run:ios`) or EAS Build (`npx eas build`). Expo Go shows the basic `splash` image and `backgroundColor`.

#### 2. Optional In-App Branded Splash in `.kreft`

If you want a custom branded intro screen (with tagline, progress indicator, or data preloading) right after launch, add a splash state to your entry `frontend/pages/Home.kreft`:

```html
state ready = false

on ready {
  setTimeout(() => { ready = true }, 1200)
}

<view>
  <div k-if="!ready" class="flex-1 items-center justify-center bg-[#0F172A] p-8 gap-3">
    <edge-icon name="sparkles" size="48" color="#38BDF8" />
    <p class="text-2xl font-bold text-white">My App</p>
    <p class="text-sm text-slate-400">Loading your workspace…</p>
  </div>

  <div k-else class="flex-1 p-4 gap-4">
    <edge-card title="Welcome" subtitle="Your Kreft Native app is ready." />
  </div>
</view>
```

### Step 5: Verify & Build for Android / iOS

```bash
kreft expo:check --strict --json && kreft expo:build
cd dist-expo
npm install && npx expo install --fix   # the Expo packages (expo-secure-store too) at the versions of your Expo SDK
npx expo run:android    # build & run native Android app on emulator/device
npx expo run:ios        # build & run native iOS app on simulator/device (macOS)
```
- **For a small serverless/local app** (like the "My Places" map app above): both work well — pick Kreft if you prefer JavaScript, or NativePHP if you prefer PHP/Laravel.
