<p align="center"><img src="assets/logo.png" alt="Kreft" width="320"></p>

# Kreft

**A small reactive framework with its own component language, and a full Node.js backend to go with it.**

You write components in `.kreft` files in plain words: `state`, `derive`, `action`. The same project also gives you routing, controllers, an Active Record ORM, migrations, queues, mail, sign-in pages with two-factor codes, and a development server with hot reload that keeps your state.

🌐 **[kreftjs.com](https://kreftjs.com)** · 📖 **[Read the documentation](docs/README.md)** ([online](https://kreftjs.com/docs)) · run `npm run dev` and open `/demo/docs` for the searchable version.

```html
<!-- Counter.kreft -->
state count = 0
derive double = count * 2
action add() { count++ }

<view>
  <button @click={add}>{count} × 2 = {double}</button>
</view>
```

## Start in a minute

You need [Node.js](https://nodejs.org) 22.5 or newer.

```bash
npm install -g kreftjs@latest   # once: makes the `kreft` command available everywhere
kreft new my-app        # asks: JavaScript or TypeScript?
cd my-app
npm run dev
```

Open the address in the terminal (normally `http://localhost:8000`). A new project already has sign-in, registration, password reset, a dashboard and a profile page. The development database has a test user, **test@example.com** with the password **password**, for local use only.

The package is **`kreftjs`**. Kreft is a developer tool: install it once with `npm i -g kreftjs`, and run `kreft update` inside an app to refresh that app's copy of the runtime. Version 0.1.20 is published as `latest`.

## Use inside Laravel or WordPress (Zero Build Step)

Already have a Laravel or WordPress project? Attach KreftJS without creating a new project or installing Composer/Vite packages:

```bash
cd my-laravel-app
kreft init                  # auto-detects Laravel or WordPress (or: kreft init laravel / kreft init wordpress)
kreft laravel:page Users    # scaffolds public/kreft/Users.kreft with filters & Livewire-style pagination
```

In any Laravel Controller, return a pure `.kreft` SPA page (Inertia-style, with `Kreft::defer`, `Kreft::lazy`, `Kreft::merge`, `Kreft::can`, named routes `kreft.route`/`kreft.call`, forms, dialogs, toasts, and CSV/Excel/PDF exports) — or drop `<x-kreft is="Counter" />` into any Blade/Livewire view:

```php
use App\Support\Kreft;
return Kreft::render('Users', ['users' => User::latest()->paginate(10)->withQueryString()], 'Users');
```

Laravel also comes in Rust and Go. The same `.kreft` pages run there, and `kreft init laravel --auth` (with `--admin` or `--no-admin`) adds Laravel's sign-in, register, password reset, email verification, dashboard, profile and admin pages for those apps (Laravel Breeze or Jetstream supply the PHP ones). Pass `--vendor` to place the runtime files in `public/vendor/kreft/` (`--js` moves them back to `public/js/`). See the full guides: [Laravel (PHP, Rust & Go)](docs/LARAVEL.md) · [دليل Laravel بالعربية](docs/LARAVEL_AR.md).

## What is inside

| | |
|---|---|
| **The `.kreft` language** | `state`, `derive`, `action`, `watch`, `prop`, `event`, slots, stores, `saved` data, `load` for APIs, forms with validation, animations. |
| **Router** | Nested routes, layouts, guards, error pages, clean URLs. |
| **Backend** | `Route`, controllers, form requests, policies, models with relations, soft deletes and scopes, migrations, seeders, factories, jobs, mail, notifications, cache, Redis, file storage, scheduling. |
| **Authentication** | Cookie sessions with CSRF protection, API tokens with permissions, device list, two-factor codes, email verification, account lockout. |
| **Phone apps** | Two native paths from `.kreft`: **Capacitor** (`kreft new my-app --mobile`, `--offline`, `--empty`, 44 Edge UI components, automatic tablet/foldable navigation rail, SQLite, maps, animated/GIF splash) **or 100% Native React Native (Expo)** (`kreft new my-app --expo`, `kreft expo:dev`, `kreft expo:build`, `kreft expo:check` — compiles `.kreft` directly to native RN components & `StyleSheet`, Tailwind classes styled by NativeWind, no WebView). |
| **BaaS & Integrations** | One-command clients for **Supabase**, **Firebase**, **Appwrite**, **PocketBase**, **Nhost**, **Convex**, and **Directus** (`kreft add supabase\|firebase\|…`) working across Web, Mobile, and Desktop, plus zero-build **Laravel** and **WordPress** integrations (`kreft init`). |
| **Browser extensions** | `kreft add extension` makes the popup and options pages `.kreft` pages; `kreft extension:build --zip` writes a Manifest V3 extension for Chrome and Edge and one for Firefox, with the zips for the stores. |
| **Tooling** | `kreft dev` with hot reload, DevTools, an error monitor, `kreft build` (CSP-safe, minified, optional `--obfuscate`), prerendering, TypeScript, Vite, Electron, Tauri and HarmonyOS support, a safer `kreft add`, an MCP server for AI agents. |

## Put it online

```bash
npm install kreftjs@latest       # the newest version
npm run build                    # the finished site, ready to upload
```

Upload what is inside the output folder (`dist/`; for this repository's own website, `dist/kreftjs-com`) to your host. The kreftjs.com steps, and releasing a new package version with `npm publish`, are in [Publish the website](docs/README.md#publish-the-website-kreftjscom).

## Platforms

One project, every screen. The pages are the same `.kreft` files; each target adds a native shell.

| Target | Systems | How | Status |
|---|---|---|---|
| Web | any browser | `kreft new my-app` | Tested |
| Desktop | macOS, Linux, Windows | Electron or Tauri: `kreft add electron`, `kreft add tauri` | Tested (macOS, Linux and Windows) |
| Mobile | iOS, Android | Capacitor: `kreft new my-app --mobile` | Android tested; iOS supported |
| Mobile (Native) | iOS, Android | Expo / React Native (no WebView): `kreft new my-app --expo` | Tested |
| Mobile | HarmonyOS | ArkTS web view: `kreft new my-app --harmony` | Supported |
| Browser extension | Chrome, Edge, Firefox | Manifest V3: `kreft add extension`, `kreft extension:build` | Tested (Chrome, Edge and Firefox on macOS) |
| TV | Android TV, tvOS, webOS, Tizen | | **Coming soon** (not available yet) |

*Tested* means it was run for real on that system. *Supported* means the same code and commands make the app for it, but Kreft's own tests do not build or run it there: check your app on a device before you ship. Which to choose, what each needs and the TV plan: [Platforms](docs/README.md#one-codebase-every-screen).

## Desktop apps (Electron)

```bash
kreft new my-app --electron      # or: kreft electron:init in an existing app
npm install
kreft electron                   # opens the app in its own window (no browser, no URL)
```

Make installers (build each system on that system; `.deb` and `.rpm` need Linux):

```bash
npm run electron:build:mac     # .dmg and .zip
npm run electron:build:win     # NSIS installer and portable .exe
npm run electron:build:linux   # AppImage, .deb and .rpm
npm run electron:build:all     # all three (same as: kreft electron:build --all)
```

The app icon is `build/icon.png`. Every setting (window, menu, DevTools, security, tray, updates, installers) is in one file, `config/electron.config.js`, which `kreft add electron` writes. The menu is hidden and DevTools are off in the installed app by default. Details: [Desktop apps with Electron](docs/README.md#desktop-apps-with-electron) and [Desktop configuration](docs/README.md#desktop-configuration).

## Desktop apps (Tauri)

Smaller installers than Electron: Tauri uses the web view the system already has. It needs [Rust](https://rustup.rs).

```bash
kreft new my-app --tauri         # or: kreft tauri:init in an existing app
npm install
kreft tauri                      # opens the app in its own window (no browser, no URL)
kreft tauri:build                # installers for the system you are on, in src-tauri/target/release/bundle/
```

Options for `tauri:build`: `--debug`, `--bundles dmg|app|nsis|msi|deb|rpm|appimage`, `--target <rust-triple>`. The first build compiles Rust and takes a few minutes. Settings are in `config/tauri.config.js` (`kreft add tauri` writes it); Electron and Tauri can be installed in the same project. Details: [Desktop apps with Tauri](docs/README.md#desktop-apps-with-tauri) and [Desktop configuration](docs/README.md#desktop-configuration).

## HarmonyOS apps (Huawei)

```bash
kreft new my-app --harmony       # or: kreft harmony:init in an existing app
cd my-app
kreft harmony:build --api-url https://your-server.example
kreft harmony:open               # opens harmony/ in DevEco Studio; press Run
```

The app is a small ArkTS shell with one full-screen web view that loads your built site from its own files. It needs [DevEco Studio](https://developer.huawei.com/consumer/en/deveco-studio/). The generated project follows the DevEco template for HarmonyOS NEXT (API 12); Kreft's own tests do not open it in DevEco Studio, so its build files may need small changes. Details: [HarmonyOS apps](docs/README.md#harmonyos-apps).

## Phone apps (iOS and Android)

Choose **Capacitor** (shared HTML/CSS WebView with 44 `<edge-*>` components) or **Expo** (100% native React Native JSX & `StyleSheet`, no WebView):

```bash
# Option A: Capacitor (WebView + native bridge)
kreft new my-app --mobile        # or: kreft mobile:init in an existing app
cd my-app && npm install
kreft mobile:run --android       # builds, installs and starts the app on an emulator or phone

# Option B: Expo (100% Native React Native, no WebView)
kreft new my-app --expo          # or: kreft expo:init in an existing app
cd my-app
kreft expo:dev                   # live watch + Expo Metro hot reload (press a for Android, i for iOS)
kreft expo:check --strict        # verify React Native compatibility
kreft expo:build                 # compile frontend/ into dist-expo/
```

`kreft mobile:dev` adds live reload and does the first-run setup (`APP_KEY`, storage link, migrations). Android needs Android Studio and a Java from 21 to 23 (the commands find one by themselves); iOS needs a Mac with Xcode. Details, every component and the native API: [Mobile apps](docs/README.md#mobile-apps-ios-and-android).

Ready for the stores? One command makes the signed files: `kreft mobile:release --android` (`.apk` and `.aab`), `--ios` (`.ipa`), `--harmony` (`.hap` and `.app`); `--dry-run` shows every step first. Signing, version numbers and a checklist: [Publishing your app](docs/README.md#publishing-your-app-to-google-play-and-the-app-store).

## Learn more

| I want to… | Read |
|---|---|
| Learn Kreft in Arabic, from basics to advanced tested examples | [كتاب Kreft بالعربية](book/ar/README.md) |
| Understand KreftJS core architecture & source code (for contributors & investors) | **English:** [Guide](docs/ARCHITECTURE_EN.md) · [Word](docs/kreftjs-architecture-en.docx) · [Slides HTML](docs/kreftjs-slides-en.html) · [Slides PDF](docs/kreftjs-slides-en.pdf) \| **العربية:** [الدليل](docs/ARCHITECTURE_AR.md) · [Word](docs/kreftjs-architecture-ar.docx) · [Slides HTML](docs/kreftjs-slides-ar.html) · [Slides PDF](docs/kreftjs-slides-ar.pdf) |
| Learn KreftJS + Laravel from A to Z, with a full Task Board application | [KreftJS + Laravel A–Z](book/kreftjs-laravel-a-z.docx) |
| Build a phone app, the short way | [Mobile guide](docs/MOBILE.md) · [Edge Elements (44 components)](docs/EDGE_ELEMENTS.md), or as Word files: [English](book/kreft-mobile-en.docx) · [العربية](book/kreft-mobile-ar.docx) |
| Build a Chrome, Edge or Firefox extension | [Browser extension guide](docs/EXTENSION.md) · [دليل إضافات المتصفح بالعربية](docs/EXTENSION_AR.md), or as a Word file: [العربية](book/kreft-extension-ar.docx) |
| Build my first page | [Your first app](docs/README.md#your-first-app) and [Components](docs/README.md#components-and-the-kreft-file) |
| Fetch data and handle forms | [Fetching data](docs/README.md#fetching-data), [Forms](docs/README.md#forms-and-validation) |
| Add an API and a database | [Routing](docs/README.md#routing), [Models](docs/README.md#models-and-the-database), [Migrations](docs/README.md#migrations-seeders-and-factories) |
| Understand sign-in | [Authentication](docs/README.md#authentication) |
| Go to production | [Build and deploy](docs/README.md#build-and-deploy), [Production checklist](docs/README.md#production-checklist) |
| Look up a command | [Command line](docs/README.md#command-line), then `kreft list` |

## The demo

In this repository, `npm run dev` serves live examples of every feature at **http://localhost:8000/demo/**: components, forms, loops, animations, the router and layouts, a database page, the backend, and the searchable documentation at `/demo/docs`.

## Repository layout

```text
kreftjs.js, kreftjs.d.ts  the browser runtime and its TypeScript types
server.js, server.d.ts    the backend entry point: require('kreftjs/server')
bin/                      the `kreft` command and the backend modules (bin/backend/)
tools/                    hot reload client, DevTools, Vite plugin
templates/app/            the project that `kreft new` creates
editors/                  editor plugins for .kreft files, with Emmet: vscode (also Antigravity, Cursor),
                          sublime, zed, jetbrains, vim. Install one with `kreft editor <name>`
demo/                     the interactive demo
docs/                     the manual (README.md) and its viewer (Docs.kreft)
test/                     the tests: npm test
```

A fuller map for contributors is in [ARCHITECTURE.md](ARCHITECTURE.md).

## Contributing

Kreft is written to be read and improved by any JavaScript developer, with or without AI tools. Start with
[CONTRIBUTING.md](CONTRIBUTING.md) and the [code standards](CODE_STANDARDS.md). Issues and ideas are welcome in any
language.

## Security

Package installs use a staged npm dependency review, configurable advisory and license policies, integrity verification, and JSON/text reports. See [Package security](docs/package-security.md) for configuration, CI usage, and current limitations.

Views are escaped, logins use HttpOnly cookies with CSRF protection, passwords use scrypt, and `kreft dev` only answers your own computer. The manual has a [Security overview](docs/README.md#security-overview) and a [Production checklist](docs/README.md#production-checklist). Run `npm test` to run the security regression tests.

## Creator

Kreft was created by **[Mohamoud Hussen Abdi](https://github.com/gadhyare)** with Claude AI.

## License

Kreft is released under the [Elastic License 2.0](LICENSE). You may use it, including to build and sell your own applications, copy it and change it. You may not offer Kreft itself to others as a hosted or managed service, and you may not remove or hide its license notices.
