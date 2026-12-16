# Kreft Browser Extension Guide (Chrome, Edge and Firefox)

![](images/browsers/chrome.svg) **Chrome** · ![](images/browsers/edge.svg) **Edge** · ![](images/browsers/firefox.svg) **Firefox**

Make a browser extension from a Kreft app. The popup that opens from the toolbar, the options page and a side panel
are pages of your app, written in `.kreft` like any other page. One build makes a Manifest V3 extension for Chrome and
Edge and one for Firefox, with the zips to send to the stores.

The manual has the short version of this guide: [Browser extensions](README.md#browser-extensions-chrome-edge-and-firefox).
In Arabic: [دليل إضافات المتصفح](EXTENSION_AR.md).

### Table of Contents

- [1. Quick start](#1-quick-start)
- [2. What you need](#2-what-you-need)
- [3. The files](#3-the-files)
- [4. How a page of the app becomes a page of the extension](#4-how-a-page-of-the-app-becomes-a-page-of-the-extension)
- [5. Write the pages](#5-write-the-pages)
- [6. Keep data: storage.local and saved](#6-keep-data-storagelocal-and-saved)
- [7. The background](#7-the-background)
- [8. Talk between the popup and the background](#8-talk-between-the-popup-and-the-background)
- [9. Add a page: a side panel](#9-add-a-page-a-side-panel)
- [10. Content scripts](#10-content-scripts)
- [11. Talk to your server](#11-talk-to-your-server)
- [12. Build, load and reload](#12-build-load-and-reload)
- [13. What the build checks](#13-what-the-build-checks)
- [14. Chrome, Edge and Firefox: what differs](#14-chrome-edge-and-firefox-what-differs)
- [15. Send it to the stores](#15-send-it-to-the-stores)
- [16. Troubleshooting](#16-troubleshooting)
- [17. Commands](#17-commands)
- [18. What is tested, and what is not yet](#18-what-is-tested-and-what-is-not-yet)

---

## 1. Quick start

In a Kreft project:

```bash
kreft add extension          # or: kreft extension:init
kreft dev                    # work on the pages at /popup and /options in the browser
kreft extension:build        # dist-extension/chrome (Chrome and Edge) and dist-extension/firefox
```

Then load it in Chrome:

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the folder `dist-extension/chrome`.
4. Click the puzzle icon in the toolbar and pin the extension. Click it: the popup opens.

Open the extension's **Options** (right-click its icon > **Options**), change the greeting and save. Open the popup
again: it shows the new greeting.

## 2. What you need

- Node.js, and a Kreft project (`kreft new my-extension`).
- Chrome, Edge or Firefox to load the extension.
- A store account only when you publish (see [Send it to the stores](#15-send-it-to-the-stores)).

No Android Studio, Xcode or Rust: an extension is the built app plus a manifest.

## 3. The files

`kreft add extension` writes these files. It never overwrites a file that exists, so you can run it again safely.

| File | What it is |
|---|---|
| `extension/manifest.json` | The extension's manifest, which you edit: name, description, permissions, the popup, the options page, the background. Leave `version` out and the build takes it from `package.json`. |
| `extension/pages.json` | Which route each page of the extension opens: `{ "popup.html": "/popup", "options.html": "/options" }`. |
| `extension/background.js` | The background. Plain JavaScript, copied as it is (not built). |
| `extension/icon.png` | The icon, copied from `build/icon.png` (or the Kreft logo when the project has none). |
| `frontend/pages/Popup.kreft` | The popup: it shows the greeting, the title of the tab you are on and a counter. |
| `frontend/pages/Options.kreft` | The options page: it saves the greeting in `storage.local`. |

It also changes three files:

| File | Change |
|---|---|
| `frontend/routes/web.kreft` | The routes `/popup` and `/options`, with no layout. |
| `frontend/index.html` | The router gets `mode: /^https?:$/.test(location.protocol) ? 'history' : 'hash'`: the extension uses `#/addresses`, the website keeps its normal ones. A router that already has a `mode` is left alone. |
| `package.json`, `.gitignore` | The script `npm run extension:build`, and `/dist-extension/` in `.gitignore`. |

The starter manifest:

```json
{
  "manifest_version": 3,
  "name": "My Extension",
  "description": "My Extension, made with Kreft.",
  "icons": { "128": "icon.png" },
  "action": { "default_title": "My Extension", "default_popup": "popup.html", "default_icon": "icon.png" },
  "options_ui": { "page": "options.html", "open_in_tab": true },
  "background": { "service_worker": "background.js" },
  "permissions": ["storage", "activeTab"],
  "browser_specific_settings": { "gecko": { "id": "my-extension@example.com", "strict_min_version": "109.0" } }
}
```

Every other file you put in `extension/` (more icons, content scripts, a `_locales/` folder) is copied into the
extension as it is.

## 4. How a page of the app becomes a page of the extension

An extension has no web server. Its pages are files: `popup.html`, `options.html`. A Kreft app has one `index.html`
and a router. `extension/pages.json` joins the two:

```json
{ "popup.html": "/popup", "options.html": "/options" }
```

For each line, `kreft extension:build` writes a copy of the built `index.html` under that file name, which opens the
app at that route. So `popup.html` opens as `popup.html#/popup` and shows `Popup.kreft`. Every page is the same app
with the same files (`app.js`, `pages/…`); only the start route differs.

The manifest names the files (`"default_popup": "popup.html"`), and `pages.json` says which route each file shows. To
show another page in the popup, change its route in `pages.json`; the manifest stays as it is.

The routes of extension pages use `.layout('none')`, so a popup does not get the website's header and menu:

```js
// frontend/routes/web.kreft
Route.view('/popup', 'pages/Popup.kreft').layout('none').name('extension.popup').title('Popup')
Route.view('/options', 'pages/Options.kreft').layout('none').name('extension.options').title('Options')
```

## 5. Write the pages

The browser's own functions are `chrome.*` in Chrome and Edge and `browser.*` in Firefox. Use whichever exists:

```js
const browserApi = globalThis.browser || globalThis.chrome
```

In `kreft dev` the page is a normal web page and neither exists. The starter pages check for it, so they open in
`kreft dev` too and you can work on them with live reload:

```html
<!-- frontend/pages/Popup.kreft -->
const browserApi = globalThis.browser || globalThis.chrome

state greeting = ''
state tab = ''
state inExtension = Boolean(browserApi && browserApi.storage)

on ready {
  if (!inExtension) return
  browserApi.storage.local.get('greeting').then((saved) => { greeting = saved.greeting || 'Hello' })
  // the tab you are on: the activeTab permission gives it while the popup is open
  browserApi.tabs.query({ active: true, currentWindow: true }).then((tabs) => { tab = (tabs[0] && tabs[0].title) || '' })
}

action openOptions() { if (inExtension) browserApi.runtime.openOptionsPage() }

<view>
  <main class="popup">
    <h1>{greeting || 'Hello'}</h1>
    <p k-if="tab">You are on: {tab}</p>
    <button @click={openOptions}>Options</button>
  </main>
</view>

<style scoped>
  .popup { width: 320px; padding: 16px; }
</style>
```

You can also ask Kreft where the page runs: `Kreftjs.shell` is `'extension'` in a `chrome-extension://` or
`moz-extension://` page, and `null` in a plain browser.

Good to know:

- **A popup is small.** At most 800 × 600 pixels, and its size comes from the content: give the root element a width.
- **A popup closes when it loses focus**, and its state goes with it. Keep what must last in storage.
- **Permissions.** Each permission may show a warning when someone installs the extension, so ask for few.
  `activeTab` gives the popup the tab you are on, with no warning.
- **No code from other sites.** Manifest V3 runs only the extension's own files. Put libraries and fonts in the
  project. A Kreft build has no `eval`, so the app itself runs as it is.

## 6. Keep data: storage.local and saved

| | `storage.local` | `saved` (`localStorage`) |
|---|---|---|
| Popup, options page, side panel | Yes | Yes (they are one site) |
| Background | Yes | No (a service worker has no `localStorage`) |
| Content scripts | Yes | No (they see the other site's `localStorage`) |
| Read | `await browserApi.storage.local.get('key')` | `saved name = 'default'` |

Use `saved` for what only the pages need, such as the open tab of a settings page. Use `storage.local` for anything the
background or a content script reads.

To update a page when another page changes a value, listen for the change:

```js
on ready {
  if (!inExtension) return
  browserApi.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.greeting) greeting = changes.greeting.newValue
  })
}
```

## 7. The background

`extension/background.js` runs without a page. Chrome and Edge run it as a service worker, Firefox as a background
script (the build changes the manifest for Firefox). So:

- it has no `window`, no `document` and no `localStorage`;
- the browser stops it when it has nothing to do and starts it again for the next event: keep state in
  `storage.local`, not in variables;
- add its listeners at the top level of the file, not inside a `setTimeout` or after an `await`.

The starter sets a greeting the first time the extension is installed:

```js
// extension/background.js
const browserApi = globalThis.browser || globalThis.chrome

browserApi.runtime.onInstalled.addListener(async () => {
  const { greeting } = await browserApi.storage.local.get('greeting')
  if (!greeting) await browserApi.storage.local.set({ greeting: 'Hello' })
})
```

It is plain JavaScript, not `.kreft`: Kreft pages need a document to draw in.

## 8. Talk between the popup and the background

Send a message from a page and answer it in the background. `sendResponse` with `return true` works the same in
Chrome, Edge and Firefox:

```js
// extension/background.js
browserApi.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'count-tabs') {
    browserApi.tabs.query({}).then((tabs) => sendResponse({ count: tabs.length }))
    return true // the answer comes later
  }
})
```

```html
<!-- frontend/pages/Popup.kreft -->
state tabs = 0

action countTabs() {
  if (!inExtension) return
  browserApi.runtime.sendMessage({ type: 'count-tabs' }).then((answer) => { tabs = answer.count })
}

<view>
  <button @click={countTabs}>Count my tabs</button>
  <p k-if="tabs">{tabs} tabs are open.</p>
</view>
```

## 9. Add a page: a side panel

Every page of the extension is a route of the app. To add a side panel:

**1. Write the page** in `frontend/pages/Panel.kreft`, and add its route:

```js
// frontend/routes/web.kreft
Route.view('/panel', 'pages/Panel.kreft').layout('none').name('extension.panel').title('Panel')
```

**2. Name its file** in `extension/pages.json`:

```json
{ "popup.html": "/popup", "options.html": "/options", "panel.html": "/panel" }
```

**3. Add it to the manifest**, with the `sidePanel` permission:

```json
"side_panel": { "default_path": "panel.html" },
"permissions": ["storage", "activeTab", "sidePanel"]
```

**4. Build.** For Firefox the build turns `side_panel` into a `sidebar_action` and removes the `sidePanel`
permission, which Firefox does not know.

To open the panel when the toolbar icon is clicked (Chrome and Edge), remove `default_popup` from `action` in the
manifest and add this to `background.js`:

```js
if (browserApi.sidePanel) browserApi.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })
```

The same steps add any other page the manifest can name: a new tab page (`chrome_url_overrides.newtab`), a DevTools
page (`devtools_page`) or a second options page. If the manifest names a page that is neither in `pages.json` nor a
file in `extension/`, the build stops and says which line to add.

## 10. Content scripts

A content script runs inside the pages of other sites. Kreft pages do not run there yet: a content script is a plain
`.js` file in `extension/`, copied as it is.

```js
// extension/content.js: marks every link to another site on the pages you open
for (const link of document.querySelectorAll('a[href^="http"]')) {
  if (new URL(link.href).host !== location.host) link.style.outline = '2px dashed orange'
}
```

```json
"content_scripts": [
  { "matches": ["https://*.example.com/*"], "js": ["content.js"] }
]
```

Name only the sites you need in `matches`: `<all_urls>` asks to read and change every site, and the stores review
that closely. A content script reaches the popup and the background with `runtime.sendMessage`, as in
[section 8](#8-talk-between-the-popup-and-the-background).

## 11. Talk to your server

The Kreft backend does not run inside the extension. Deploy it as usual, then build with its address:

```bash
kreft extension:build --api-url https://api.example.com
```

This does two things:

1. Writes `PUBLIC_API_URL=https://api.example.com` to `.env`, so `Kreftjs.api` sends its requests there.
2. Adds `https://api.example.com/*` to `host_permissions` in the built manifests, so the extension may reach it.

Use the full address. An extension cannot reach `localhost` on another computer, so a build without `--api-url` only
reaches a server on the same machine.

## 12. Build, load and reload

```bash
kreft extension:build        # or: npm run extension:build
```

| Browser | Load it |
|---|---|
| Chrome | `chrome://extensions` > turn on **Developer mode** > **Load unpacked** > `dist-extension/chrome` |
| Edge | `edge://extensions` > turn on **Developer mode** > **Load unpacked** > `dist-extension/chrome` |
| Firefox | `about:debugging#/runtime/this-firefox` > **Load Temporary Add-on…** > `dist-extension/firefox/manifest.json` |

After each change:

1. Run `kreft extension:build` again.
2. Press the reload button on the extension's card (Firefox: **Reload**).
3. Close and open the popup.

A temporary add-on in Firefox is removed when Firefox closes; load it again next time.

To see errors, open the DevTools of each part:

| Part | DevTools |
|---|---|
| Popup | Right-click inside the open popup > **Inspect** |
| Options page, side panel | Right-click the page > **Inspect** |
| Background | `chrome://extensions` > the extension's card > **service worker** (Firefox: **Inspect** in `about:debugging`) |
| Content script | The DevTools of the site's page, then pick the extension in the console's context menu |

For most of the work you do not need the extension at all: run `kreft dev` and open `/popup` or `/options` in the
browser. Only the browser's own functions (`chrome.*`, `browser.*`) are missing there.

## 13. What the build checks

`kreft extension:build`:

1. Runs `kreft build --target extension`. The built app starts only as an extension: opened as a web page, it says it
   is a browser extension (in Arabic when the page's `<html lang>` is Arabic).
2. Writes each page of `extension/pages.json` from the built `index.html`, each with its own start route.
3. Copies every other file of `extension/`, and leaves out the website's files (`sitemap.xml`, `robots.txt`,
   `.htaccess`, `404.html`, `sw.js`…).
4. Writes a manifest for each browser (see [the next section](#14-chrome-edge-and-firefox-what-differs)).

It stops, with the fix, when:

- `extension/manifest.json` is not valid JSON, or its `manifest_version` is not `3`;
- a key of `pages.json` is not a file name ending in `.html`, or a route does not start with `/`;
- the manifest names a page that is not in `pages.json` and not a file in `extension/`;
- `index.html` loads a script from another site (`<script src="https://…">`). Download the file into the project.
  For Tailwind, build the CSS file instead of using its browser script.

It leaves out a stylesheet from another site, such as Google Fonts, and names it: the popup would stay blank until it
loads, and without a network it never does. Put the fonts in the project.

## 14. Chrome, Edge and Firefox: what differs

You write one manifest. The build writes one for each browser:

| | Chrome and Edge (`dist-extension/chrome`) | Firefox (`dist-extension/firefox`) |
|---|---|---|
| Background | `background.service_worker` | `background.scripts` (Firefox runs it as a script) |
| Side panel | `side_panel` | `sidebar_action` |
| `sidePanel` permission | Kept | Removed |
| `browser_specific_settings.gecko` | Removed | Kept (Firefox needs the id) |
| `version` | From `package.json` when the manifest has none | The same |
| `--api-url` | Added to `host_permissions` | The same |

The version: a store takes one to four numbers, so `1.2.3-beta` in `package.json` becomes `1.2.3`. To set it yourself,
write `version` in `extension/manifest.json`.

Edge takes the Chrome folder as it is. Safari is not supported yet (it needs Xcode's converter).

## 15. Send it to the stores

```bash
kreft extension:build --zip --api-url https://api.example.com
```

This also writes `dist-extension/<name>-<version>-chrome.zip` and `dist-extension/<name>-<version>-firefox.zip`.

| Store | Upload | Notes |
|---|---|---|
| Chrome Web Store | The `-chrome.zip`, in the Chrome Web Store developer dashboard | Needs a developer account. |
| Edge Add-ons | The same `-chrome.zip`, in Microsoft Partner Center | |
| addons.mozilla.org | The `-firefox.zip` | First change the id `<name>@example.com` in `extension/manifest.json` to an address you own. The build reminds you. |

Before you upload:

- [ ] `name`, `description` and the icon in `extension/manifest.json` are your own.
- [ ] The version in `package.json` is higher than the one in the store.
- [ ] `permissions` and `host_permissions` hold only what the extension uses. Each store asks why you need each one.
- [ ] `content_scripts` match only the sites you need.
- [ ] Firefox: the `gecko` id is an address you own.
- [ ] You loaded the built folders in each browser and tried the popup, the options page and the background.

Each store also asks for screenshots, a privacy policy when the extension handles personal data, and a short text on
what each permission is for.

## 16. Troubleshooting

| Problem | Fix |
|---|---|
| The popup is blank | Run `kreft extension:build` again, then reload the extension. Open the popup's DevTools (right-click in the popup > **Inspect**) and read the console. |
| The popup shows the wrong page, or "not found" | Check that file's route in `extension/pages.json`, and that `routes/web.kreft` has the same route. |
| The popup shows the website's header and menu | Give the route `.layout('none')`. |
| "Refused to load the script" in the console | A script from another site. The build stops for one in `index.html`; one added from a page must be put in the project too. |
| `chrome is not defined` in `kreft dev` | Expected: a normal web page has no `chrome.*`. Check `inExtension` (or `Kreftjs.shell === 'extension'`) before you use it. |
| The background cannot read what a page saved | The page used `saved` (`localStorage`). Use `storage.local`. |
| A value in the background is lost after a while | The browser stopped the service worker. Keep the value in `storage.local`. |
| The extension cannot reach the API | Build with `--api-url https://…` (it adds `host_permissions`). |
| Firefox: "background.service_worker is currently disabled" | Load `dist-extension/firefox`, not `dist-extension/chrome`. |
| Firefox will not sign the add-on | Change the id `<name>@example.com` in `extension/manifest.json` to an address you own. |
| A page reload shows nothing | The router has no `mode` for the extension. Run `kreft add extension` again: it adds the line to `frontend/index.html` when the router has no mode. |

## 17. Commands

| Command | What it does |
|---|---|
| `kreft add extension` | Same as `kreft extension:init`. |
| `kreft extension:init` | Adds `extension/`, the two starter pages and their routes. Overwrites nothing. |
| `kreft extension:build` | Builds `dist-extension/chrome` (Chrome and Edge) and `dist-extension/firefox`. Runs `extension:init` first when `extension/` is missing. |
| `kreft extension:build --api-url <url>` | Also points the app at your server and adds it to `host_permissions`. |
| `kreft extension:build --zip` | Also writes the zips for the stores. |
| `kreft extension:help` | The files, the options and how to load the extension, in the terminal. |
| `kreft dev --target extension` | The dev server, with a bar saying the built app is an extension. |
| `kreft build --target extension` | Only the app part of the build (`extension:build` runs this for you). |

## 18. What is tested, and what is not yet

> [!WARNING]
> **Tested:** a new app made into an extension and loaded in Chrome for Testing, Edge 158 (Load unpacked) and
> Firefox 160 (a temporary add-on) on macOS. The background set a value, the options page changed it, the popup
> showed it, and each page kept its address through a reload, with no console errors.
>
> **Not tested yet:** sending the zips to the stores, Safari, and the side panel, messaging and content script
> examples in this guide (they use the browsers' own functions, not Kreft's).

> [!NOTE]
> Kreft pages do not run inside other sites' pages yet: content scripts are plain `.js` files in `extension/`.
