# Kreft Native (Expo) — AI Agent & Developer Guide

This project compiles `.kreft` files directly to **100% Native React Native (Expo)** — no WebView, no DOM, no Capacitor.

## Commands
- `kreft expo:dev` — Live watch + Expo Metro hot reload (add `--web` for browser preview).
- `kreft expo:build` — Compile `frontend/` into `dist-expo/`.
- `kreft expo:check --strict --json` — Verify zero errors and zero React Native compatibility warnings.

## Where the Top Bar, Side Menu and Bottom Bar Live
`frontend/routes/web.kreft` is **routes only**: `Route.view(...)` lines plus, optionally, one `Route.layout('<name>')` line for the whole app. Expo builds read that file for those calls and never compile `routes/*.kreft`, so a `<view>`, `<edge-tabs>` or `<slot>` written there renders nothing — the build warns when it sees one.

Pick **one** shell setup:
- **Layout (recommended):** `frontend/layouts/expo.kreft` is picked up automatically, with no route-file change. A named layout is `layouts/<name>.kreft` plus `Route.layout('<name>')`.
- **Split bars (any file, any name):** put `top.kreft`, `side.kreft`, `bottom.kreft` in any folder (e.g. `layouts/bars/`), `import` them in the layout, and render them. Nothing is imported by a fixed filename. Import paths: relative (`./bars/top.kreft`), or from `frontend/` (`layouts/bars/top.kreft`, `@/layouts/bars/top.kreft`). A missing file, a wrong case or a path outside `frontend/` stops the build with `file:line` and a fix.
- **Per page:** `on ready { edge.setup({ top, bottom, side }) }`; the generated default shell renders it.

A layout is a normal `.kreft` component: it receives `active`, `routes`, `top`, `bottom`, `side` and wraps the page with `<slot />`. Import your own components (`import Card from '../components/Card.kreft'`) and type props (`prop active: string = '/'`).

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
`kreft new my-app --expo --auth` adds `frontend/auth/auth.js`, `pages/auth/Login.kreft`, `pages/auth/Register.kreft` and the `/login` + `/register` routes. Accounts are device-local: salted and hashed passwords in AsyncStorage plus a saved session; there is no server. AsyncStorage is not encrypted, so this is a starter for a single-user/offline app, not a replacement for a real backend.

Protect a page by checking the session before it renders:

```html
use edge
import { requireUser } from '../auth/auth.js'

on ready {
  requireUser().then((user) => { if (!user) $router.go('/login') })
}
```

## Rules for Writing Native `.kreft` Screens
1. **Use Native Edge Components** (`<edge-card>`, `<edge-button>`, `<edge-text-input>`, `<edge-chip>`, `<edge-badge>`, `<edge-toggle>`, `<edge-checkbox>`, `<edge-radio-group>`, `<edge-select>`, `<edge-slider>`, `<edge-progress-bar>`, `<edge-accordion>`, `<edge-avatar>`, `<edge-image>`, `<edge-bottom-sheet>`, `<edge-modal>`, `<edge-alert-dialog>`, `<edge-action-sheet>`, `<edge-fullscreen-modal>`, `<edge-loading-modal>`, `<edge-lazy-grid>`, `<edge-row>`, `<edge-column>`, `<edge-divider>`, `<edge-icon>`).
2. **Use Tailwind Utility Classes** (`flex-row`, `flex-1`, `items-center`, `justify-between`, `gap-3`, `p-4`, `px-4`, `py-2`, `rounded-2xl`, `bg-white`, `bg-[#FFF6EB]`, `text-slate-900`, `font-bold`, `border`, `border-slate-200`).
3. **Never use browser-only APIs**: no `document.*`, no `window.localStorage` (use `saved x = ... as 'key'` instead), no `display: grid` (use `<edge-lazy-grid columns="2">` or Flexbox), no `position: fixed`, no `:hover`, no `calc()`, no DaisyUI.
4. **Navigation & Modals**:
   - Navigate with `$router.go('/path')` and `$router.back()`.
   - Configure bars in `on ready { edge.setup({ top, bottom, side }) }` or `edge.setTop(...)`.
   - A native top bar shows the drawer button itself: `<edge-top-bar menu={true} onMenu={...}>`, and a back arrow with `back={true} onBack={...}` (a `left` node still wins). With `edge.setup({ top })` the shell renders them for you.
   - Bar details: `<edge-top-bar actions={[{ icon: 'bell', onTap }]}>` renders icon buttons (with `badge`), and `<edge-side-nav user="…" userSubtitle="…" avatar="…">` renders the account header above the menu.
   - Trigger overlays with `edge.toast(msg)`, `edge.alert(title, msg)`, `await edge.confirm(...)`, `await edge.prompt(...)`, `edge.sheet(...)`, `edge.loading(true/false)`.
5. **Animate with `k-animate`**: `k-animate="fade"` (also `slide`, `slide-up`, `slide-down`, `slide-left`, `slide-right`, `scale`, `zoom`, `pop`, `spring`, `flip`, `blur`, `sheet`, `pulse`, `shake`) plays Kreft's preset when the element appears, on the native driver. It also works on `k-if`/`k-each`. Enter only: there are no CSS transitions, so leaving elements disappear at once and `.after` has no effect. Use `<edge-animate preset="…" style="…">` when the wrapper needs its own layout style, and `Animated` from `react-native` for anything custom.
6. **Plain HTML works too**: `<form @submit>` (its button and the return key submit), `<input type="checkbox|radio|number|email|password|range">`, `<textarea>`, `<select>` + `<option>`, `<a href>` (a path opens a screen, `https:` the browser), `<img src="logo.png">`, `{for} … {empty}`. `<table>`, `<video>`, `<svg>` have no native version (the build warns).
7. **State and data behave as in the browser**: `items.push(x)` and `item.done = true` redraw and are saved; `load` asks again when what it reads changes; `posts.error.message`; `api.get(path, { query })`. A phone needs the server address: `--api-url https://…` or `PUBLIC_API_URL` in `.env`.
8. **Always verify before finishing**: `kreft expo:check --strict --json && kreft expo:build`.
