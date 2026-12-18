# Kreft Native (Expo) — AI Agent & Developer Guide

This project compiles `.kreft` files directly to **100% Native React Native (Expo)** — no WebView, no DOM, no Capacitor.

## Commands
- `kreft expo:dev` — Live watch + Expo Metro hot reload (add `--web` for browser preview).
- `kreft expo:build` — Compile `frontend/` into `dist-expo/`.
- `kreft expo:check --strict --json` — Verify zero errors and zero React Native compatibility warnings.

## Where the Top Bar, Side Menu and Bottom Bar Live
`frontend/routes/web.kreft` is **routes only**: `Route.view(...)` lines plus, optionally, one `Route.layout('<name>')` line for the whole app. Expo builds read that file for those calls and never compile `routes/*.kreft`, so a `<view>`, `<edge-tabs>` or `<slot>` written there renders nothing — the build warns when it sees one.

Pick **one** shell setup:
- **Per page (the simplest; what this app starts with):** no `layouts/expo.kreft`; `on ready { edge.setup({ top, bottom, side }) }` on the first page, and the generated shell draws the three bars. They stay on every page; another page changes only what it needs (`edge.setTop({ title })`).
- **Layout (your own design):** `frontend/layouts/expo.kreft` is picked up automatically, with no route-file change. A named layout is `layouts/<name>.kreft` plus `Route.layout('<name>')`. The layout draws the bars, so pass `edge.setup`'s options on (see below).
- **Split bars (any file, any name):** put `top.kreft`, `side.kreft`, `bottom.kreft` in any folder (e.g. `layouts/bars/`), `import` them in the layout, and render them. Nothing is imported by a fixed filename. Import paths: relative (`./bars/top.kreft`), or from `frontend/` (`layouts/bars/top.kreft`, `@/layouts/bars/top.kreft`). A missing file, a wrong case or a path outside `frontend/` stops the build with `file:line` and a fix.
- Never `layouts/mobile.kreft` or `components/edge/` in an Expo app: they are for the Capacitor app and Expo does not draw its bars from them.

A layout is a normal `.kreft` component: it receives `active`, `routes`, `top`, `bottom`, `side` and wraps the page with `<slot />`. Import your own components (`import Card from '../components/Card.kreft'`) and type props (`prop active: string = '/'`).

With a layout, a page's `edge.setup({ top, bottom })` reaches the bars only through the layout's `top` and `bottom` props: pass every option on (`bg={top.bg}`, `fg={top.color}`, `menu={Boolean(top.menu)}` with `@menu`, `variant={bottom.variant}`, `labels={bottom.labels}`, `k-if="top.show !== false"` …), or the page's setting is silently lost. `kreft publish expo-layout` writes a layout that passes them all.

```html
<!-- frontend/layouts/expo.kreft — one shell, three ordinary files with your own names -->
use edge

import Top from './bars/top.kreft'
import Side from './bars/side.kreft'
import Bottom from 'layouts/bars/bottom.kreft'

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

### Per-page layouts (Livewire-style)
A page can name its own layout at the top of the file:

```html
layout 'layouts/auth.kreft'   <!-- or layout 'auth', or layout none -->
```

`layout none` renders the page without a shell. If every page uses the same layout it stays mounted across navigation (tab state kept); pages with different layouts are each wrapped in the layout they name, so moving between them remounts the screen. A page without a directive uses `Route.layout(...)` / `layouts/expo.kreft`; if some pages declare one and another has none with no app-wide layout, the build fails and names that page.

`<edge-tabs>` is a ready-made shell; its props group by prefix:

| Bar | Props |
|---|---|
| Top bar | `topBg`, `topFg`, `homeTitle`, `title`, `user`, `userSubtitle`, `avatar`, `actions`, `menu`, `topBack`, `topStyle` |
| Side menu | `sideBg`, `sideFg`, `sideIconColor`, `sideActiveBg`, `sideActiveColor`, `sideMenu`/`sideItems`, `sideSearch`, `sideSearchPlaceholder`, `sideProps`, `sideWidth`, `sideRadius`, `sidePosition`, `header`, `footer` |
| Bottom bar | `tabs`, `bottomBg`, `bottomFg`, `activeColor`, `activeLabelColor`, `indicatorColor`, `notchColor`, `bubbleBg`, `variant`, `floating`, `indicator`, `labels`, `bottomStyle`, `bottomProps` |

Only the top bar follows per-page `edge.setup({ top })` (title, menu, back, actions); the side menu and the bottom tabs come from the `side*` and `tabs` props.


```html
<!-- frontend/layouts/expo.kreft -->
use edge

<view>
  <edge-tabs variant="capsule" homeTitle="Welcome back|Maxamuud" user="Maxamuud"
    sideMenu={[{ to: 'home', label: 'Home', icon: 'home-outline' }]}
    tabs={[{ to: 'home', label: 'Home', icon: 'home-outline' }]}>
    <slot />
  </edge-tabs>
</view>
```

```
// frontend/routes/web.kreft — routes only
Route.view('/', 'pages/Home.kreft')
```

## Offline Accounts (`--auth`)
`kreft new my-app --expo --auth` adds `frontend/auth/auth.js`, `pages/auth/Login.kreft`, `pages/auth/Register.kreft` and the `/login` + `/register` routes. Accounts are device-local: salted and hashed passwords in AsyncStorage plus a saved session; there is no server. AsyncStorage is not encrypted, so this is a starter for a single-user/offline app, not a replacement for a real backend. A server's token goes in `secure` (below), not in `saved`.

Protect a page by checking the session before it renders:

```html
use edge
import { requireUser } from '../auth/auth.js'

on ready {
  requireUser().then((user) => { if (!user) $router.go('/login') })
}
```

## Secrets (`secure`)
`saved` writes to AsyncStorage, which is not encrypted. Keep tokens, API keys and PINs in the iOS Keychain / Android Keystore (expo-secure-store, added to `dist-expo/package.json` and `app.json` by the build; run `npm install && npx expo install --fix` in `dist-expo` so it matches the Expo SDK):

```html
secure token = '' as 'auth.token'           // read before the first screen; changes are written to the Keychain
on ready { api.setup({ secureToken: 'auth.token' }) }   // each request sends Bearer <token> to the app's server
action async login() { token = (await api.post('/api/login', { email, password })).token }
action logout() { token = null }            // null removes it; the value goes back to ''
```

- From code (`.kreft` or `Kreftjs.secure` in a `.js` file), all async: `secure.get(key, fallback, options)`, `secure.set(key, value, options)`, `secure.delete(key)`, `secure.has(key, options)`, `secure.available()`, `secure.canUseBiometrics()`.
- Kreft stores each key with `kreft.` in front (`auth.token` is `kreft.auth.token`); code that calls expo-secure-store directly must use that name.
- If an item cannot be read (phone locked, backup restore, new lock screen), it is kept: a `secure` declaration warns and starts from its default, and `get` / `has` reject with the key and the reason. Call `secure.delete(key)` to start over.
- Face ID / fingerprint: `secure.set(key, v, { biometrics: true, prompt: '…' })` and read it with the same options; never on a `secure` declaration. The build adds the Face ID sentence (`FACE_ID_REASON` in `.env` to change it). `when: 'after-first-unlock'` lets background work read an item.
- Keys: letters, digits, `.`, `-`, `_` only. Values: JSON, at most 2048 bytes; keep only the secret here and the rest in `saved`. A bad key fails `expo:check`; `saved token` / `saved apiKey` warns.
- With no Keychain (Expo web, a browser in `kreft dev`, or expo-secure-store not installed) values stay in memory only, with one console warning; they are never written to AsyncStorage or localStorage.

## Your Own Font
Put the family's `.ttf` or `.otf` files in `frontend/fonts/`, named as Google Fonts names them (`Cairo-Regular.ttf`, `Cairo-Bold.ttf`, `Cairo-SemiBold.ttf`), and name the family in `frontend/theme.css`: `--edge-font: Cairo;`. Every text then uses it, in the Edge components and in the pages: a text in `font-weight: 700` takes `Cairo-Bold`, and with no file of that weight the closest one. Add the bold file for bold text; one file alone is used for every weight. The app waits for the files before its first screen. A file is also a font of its own name: `font-family: Cairo-Bold` in a class. If `--edge-font` names a family with no file in `frontend/fonts/`, the build says so and the system font is used.

## Right to Left (Arabic, Hebrew, Persian, Urdu)
Put `APP_DIRECTION=rtl` in `.env`: the whole app is laid out right to left (rows, the bottom bar, the side menu, text), whatever the phone's language. Without it, a phone set to one of those languages still lays it out right to left. React Native turns a new direction on at the next start: after changing it, close the app and open it again (in Expo Go: reload). The build adds the `expo-localization` plugin with `forcesRTL` to `dist-expo/app.json` for installed builds. Any other value than `rtl` or `ltr` stops the build with the line to fix.

## Rules for Writing Native `.kreft` Screens
1. **Use Native Edge Components** (`<edge-card>`, `<edge-button>`, `<edge-text-input>`, `<edge-chip>`, `<edge-badge>`, `<edge-toggle>`, `<edge-checkbox>`, `<edge-radio-group>`, `<edge-select>`, `<edge-slider>`, `<edge-progress-bar>`, `<edge-accordion>`, `<edge-avatar>`, `<edge-image>`, `<edge-bottom-sheet>`, `<edge-modal>`, `<edge-alert-dialog>`, `<edge-action-sheet>`, `<edge-fullscreen-modal>`, `<edge-loading-modal>`, `<edge-lazy-grid>`, `<edge-row>`, `<edge-column>`, `<edge-divider>`, `<edge-icon>`).
2. **Use Tailwind Utility Classes** (`flex-row`, `flex-1`, `items-center`, `justify-between`, `gap-3`, `p-4`, `px-4`, `py-2`, `rounded-2xl`, `bg-white`, `bg-[#FFF6EB]`, `text-slate-900`, `font-bold`, `border`, `border-slate-200`). On plain tags (`<div>`, `<p>`, `<button>`, `<img>`, `<input>`) NativeWind styles them, so any Tailwind class works, `dark:` included; after the first build run `npm install && npx expo install --fix` in `dist-expo/`. On `<edge-*>` tags Kreft styles only the common classes above. A class from `<style>` or `theme.css` wins over a Tailwind class for the same property. `EXPO_NATIVEWIND=false` in `.env` turns NativeWind off (Kreft's own Tailwind everywhere).
3. **Never use browser-only APIs**: no `document.*`, no `window.localStorage` (use `saved x = ... as 'key'` instead, or `secure x = ...` for a secret), no `display: grid` (use `<edge-lazy-grid columns="2">` or Flexbox), no `position: fixed`, no `:hover`, no `calc()`, no DaisyUI.
4. **Navigation & Modals**:
   - Navigate with `$router.go('/path')` and `$router.back()`.
   - Configure bars in `on ready { edge.setup({ top, bottom, side }) }` or `edge.setTop(...)`.
   - A native top bar shows the drawer button itself: `<edge-top-bar menu={true} onMenu={...}>`, and a back arrow with `back={true} onBack={...}` (a `left` node still wins). With `edge.setup({ top })` the shell renders them for you.
   - Bar details: `<edge-top-bar actions={[{ icon: 'bell', onTap }]}>` renders icon buttons (with `badge`), and `<edge-side-nav user="…" userSubtitle="…" avatar="…">` renders the account header above the menu.
   - Icons: any Ionicons name (`car`, `book`) is drawn as its outline, like `home` and `user`, and solid when selected or with `filled`; write `car-sharp` or `car-outline` to pick the style.
   - Trigger overlays with `edge.toast(msg)`, `edge.alert(title, msg)`, `await edge.confirm(...)`, `await edge.prompt(...)`, `edge.sheet(...)`, `edge.loading(true/false)`.
5. **Animate with `k-animate`**: `k-animate="fade"` (also `slide`, `slide-up`, `slide-down`, `slide-left`, `slide-right`, `scale`, `zoom`, `pop`, `spring`, `flip`, `blur`, `sheet`, `pulse`, `shake`) plays Kreft's preset when the element appears, on the native driver. It also works on `k-if`/`k-each`. Enter only: there are no CSS transitions, so leaving elements disappear at once and `.after` has no effect. Use `<edge-animate preset="…" style="…">` when the wrapper needs its own layout style, and `Animated` from `react-native` for anything custom.
6. **Plain HTML works too**: `<form @submit>` (its button and the return key submit), `<input type="checkbox|radio|number|email|password|range">`, `<textarea>`, `<select>` + `<option>`, `<a href>` (a path opens a screen, `https:` the browser), `<img src="logo.png">`, `{for} … {empty}`. `<table>`, `<video>`, `<svg>` have no native version (the build warns).
7. **State and data behave as in the browser**: `items.push(x)` and `item.done = true` redraw and are saved; `load` asks again when what it reads changes; `posts.error.message`; `api.get(path, { query })`. A phone needs the server address: `--api-url https://…` or `PUBLIC_API_URL` in `.env`.
8. **What a screen starts stops with it**: `setInterval`, `setTimeout`, `requestAnimationFrame`, `fetch`, `api.*` and `new WebSocket` in a screen's script are stopped or aborted when the screen is removed. No clean-up code is needed; `global.setInterval(…)` is the one that outlives the screen.
9. **Always verify before finishing**: `kreft expo:check --strict --json && kreft expo:build`.
