// CLI help screen for `kreft --help` / `kreft help`.
'use strict';

function printHelp(version) {
  console.log(`
  Kreft ${version}

  Usage:
    kreft new <name>        Create a new project in a folder called <name>, with login, register,
                            password reset, email verification and profile pages (on SQLite)
        --db <kind>         …on another database (sqlite, mysql or postgres), plus a Todos example
        --no-auth           …without login, register, profile and users (--auth: with them, the default)
                            with --expo, --auth adds device-local login/register pages and routes
        --redis             …configure Redis for caching, background queues and pub/sub
        --ui <library>      …with a CSS library from a CDN: tailwind, bootstrap, bulma or pico
        --ts                …use TypeScript across frontend (.kreft, .ts) and backend (.ts)
        --js                …use JavaScript (default when non-interactive)
        --bun               …configure the project for Bun (bun server.js, bun install, bun run dev)
        --harmony           …with HarmonyOS support (harmony/ project for DevEco Studio)
        --tauri, --desktop  …with Tauri desktop app support (default desktop runtime, small installers, needs Rust)
        --electron          …with Electron desktop app support (optional: main.js, preload.js, packaging)
        --mobile            …with iOS / Android support (Capacitor; add --offline for local SQLite only with no server, or --empty for a blank starter)
        --expo              …with 100% Native React Native (Expo) mobile app support (no WebView or Capacitor)
          --no-nativewind   …Tailwind classes styled by Kreft's built-in resolver instead of NativeWind
        --vite              …with Vite.js bundling & instant HMR (vite.config.js, npm run vite)
    kreft dev [folder]      Start the dev server (default: this folder)
        --port <number>     Port to use (default: 8000, or the next free one)
        --target <shell>    Preview an app made for electron, tauri, mobile, harmony, tv or extension: it runs here under a notice
        --host <address>    Who may open it (default: 127.0.0.1, only this computer; 0.0.0.0: your network)
        --share             Open it on phones and computers on this Wi-Fi: prints the addresses and a QR code
        --api <file.json>   Serve a REST API from a JSON file at /api (GET, POST, PUT, PATCH, DELETE)
        --delay <ms>        Wait this long before each API answer, to see loading states
        --no-save           Keep API changes in memory only (by default they are written to the file)
        --no-hot            Turn off hot reload, the error overlay and the DevTools button
        --migrations <dir>  Where the migrations are (default: database/migrations)
        --seed              Seed a new database (when migrations ran for the first time)
        --backend <dir>     Where routes/, app/ and database/ are (default: the project)
        --server <dir>      Your own Node.js code for /api (default: server/): server/hello.js → /api/hello
        --db <database>     Serve the tables of a database at /api (new migrations run first):
                              sqlite:database/app.db   (built in, nothing to install)
                              mysql://user:pass@localhost:3306/shop   (kreft add mysql2)
                              postgres://user:pass@localhost:5432/shop  (kreft add pg)
    kreft serve [folder]    Run a built app for real users (folder: dist). Same --port and --db;
                            only the tables listed in kreftjs.config.json are served
                            --share: for phones and computers on this Wi-Fi too (addresses and a QR code)
                            --workers <number|max>: several copies share the port, to use more CPU cores
                            Checks .env first (APP_KEY, APP_URL, DATABASE_URL and its driver) and stops
                            with every problem listed; GET /up answers { status, version, database }
    kreft deploy:check [folder]  What the server needs (settings, database driver, Node.js, storage),
                            for a project or its deploy/ folder, without starting it
    kreft check [folder]    Find mistakes without building: every .kreft file, the expressions in the
                            templates, route files and the backend's JavaScript, each with its line and a fix
                            (--fix: auto-fix Vue/React typos; --json: for AI agents and editors; exit code 1 on a problem)
    kreft map [folder]      The whole project in one answer: pages, components, API routes, server actions,
                            models, tables and columns, settings (names only). --json: compact, for AI agents
                            (--json=full: an object per entry). kreft map api tables: only those parts
    kreft types [folder]    Generate frontend/kreft-api.d.ts from backend actions, routes, models & migrations
                            (--check for CI, --json for agents)
    kreft publish <target>  Clone or inherit theme, colors, edge [Component], errors, layout, or extend <src> <dest>
    kreft restore [id|list|save|prune]  Roll back to a previous automatic or manual restore point (--dist, --db)

  Bundler & Dev Server (Vite.js):
    kreft vite              Start Vite dev server and proxy backend API (alias: kreft vite:dev)
    kreft vite:dev          Start Vite dev server with instant HMR and backend proxy
    kreft vite:build        Build production bundle with Vite and Rollup
    kreft vite:preview      Preview production build locally with Vite
    kreft vite:init         Add Vite configuration to an existing project (alias: kreft make:vite)

  Desktop (Tauri — default, small installers, needs Rust):
    kreft tauri             Open the app in a Tauri desktop window (alias: kreft tauri:dev)
    kreft tauri:build       Build and make installers (--debug, --bundles dmg|nsis|deb|appimage …)
    kreft tauri:init        Add Tauri support to an existing project (alias: kreft make:tauri)
    kreft tauri:config      Check config/tauri.config.js and print the final settings
    kreft tauri:sync        Write src-tauri/ from config/tauri.config.js (dev and build do it)
    kreft tauri:keys        Make the update signing keys (private key outside the project)
    kreft tauri:ci          Write a GitHub Actions workflow that builds for macOS, Windows and Linux
    kreft add tauri         Add Tauri: config/tauri.config.js, src-tauri/, scripts, packages (alias: kreft add desktop)
    kreft tauri:help        Prerequisites, files and options

  Desktop (Electron.js — optional):
    kreft electron          Open the app in a desktop window only: no browser, no URL (alias: kreft electron:dev)
    kreft electron:build    Build and make installers (--mac, --win, --linux; or npm run electron:build:all)
    kreft electron:init     Add Electron support to an existing project (alias: kreft make:electron)
    kreft electron:config   Check config/electron.config.js and print the final settings
    kreft add electron      Add Electron: config/electron.config.js, electron/, scripts, packages (--force, --no-install)
    kreft make:home         Write an app-style home page: --mobile (phone screen) or --desktop (sidebar workspace)
    kreft mobile:run        Build and start the app on an emulator or phone (--android, --ios, --target; see kreft mobile:help)
    kreft mobile:build      Build for iOS / Android with Capacitor (--android, --ios, --api-url; see kreft mobile:help)
    kreft mobile:release    A signed release: .apk and .aab (Android), .ipa (iOS), .hap and .app (HarmonyOS); see --help
    kreft electron:help     Everything about desktop apps: menu, icon, installers, errors

  Native Mobile (Expo / React Native — 100% native, no WebView):
    kreft expo              Live watch + Expo Metro hot reload (alias: kreft expo:dev; --web for browser)
    kreft expo:init         Add Expo native mobile target to an existing project (alias: kreft make:expo)
    kreft expo:build        Compile .kreft files directly into native React Native JSX in dist-expo/ (Tailwind classes via NativeWind; --no-nativewind for the built-in resolver)
    kreft expo:check        Check .kreft screens for React Native compatibility (--strict, --json)

  HarmonyOS (Huawei, needs DevEco Studio):
    kreft harmony:build     Build the site into a HarmonyOS project in harmony/ (--api-url https://…, --hap)
    kreft harmony:open      Open harmony/ in DevEco Studio
    kreft harmony:init      Add HarmonyOS support to an existing project (alias: kreft make:harmony)
    kreft harmony:help      Prerequisites, files and options

  Browser extensions (Chrome, Edge, Firefox; Manifest V3):
    kreft extension:init    Add extension/ (manifest, popup and options pages) to this project (alias: kreft add extension)
    kreft extension:build   Build into dist-extension/chrome (Chrome and Edge) and dist-extension/firefox (--api-url, --zip)
    kreft extension:help    Files, options and how to load it in each browser

  Use Inside Existing Frameworks (Laravel, WordPress):
    kreft init                  Auto-detect Laravel or WordPress in this folder and attach KreftJS
    kreft init laravel          Attach KreftJS to Laravel (pure .kreft Inertia mode + Blade/Livewire islands)
                                (Laravel for Rust: src/kreft.rs; Laravel for Go: the kreft package)
        --vendor                …the runtime files in public/vendor/kreft/, apart from your JavaScript (--js: back to public/js/)
        --auth                  …Laravel for Go and Rust: log in, register, password reset, email verification, dashboard
                                and profile pages; asks whether to add an admin dashboard (--admin / --no-admin answer it)
    kreft laravel:page <Name>   Scaffold public/kreft/<Name>.kreft with filters & Livewire-style pagination
    kreft laravel:help          Quick reference for KreftJS in Laravel (routes, controllers, forms, dialogs)
    kreft init wordpress        Attach KreftJS to WordPress (Headless REST/WooCommerce client, or --plugin)

  The backend (kreft list shows every command, yours too):
    kreft make:auth         Register & scaffold Laravel-style authentication (login, register, reset, 2FA, profile)
    kreft make:teams        Scaffold multi-tenant teams, memberships, invitations, RBAC & EnsureTenant middleware
    kreft key:generate      Set the application encryption key in .env (--show: print only)
    kreft migrate           Run new migrations in database/migrations (.js or .sql)
    kreft migrate:rollback    Undo the last batch of migrations (--step 2: the last two)
    kreft migrate:fresh     Drop every table and migrate again (--seed: then seed)
    kreft migrate:status    Which migrations ran
    kreft db:seed           Run database/seeders/DatabaseSeeder.js (--class PostSeeder: another one)
    kreft route:list        The routes in routes/api.js
    kreft storage:link      Connect public/storage to storage/app/public (--force) (alias: kreft link:storage)
    kreft storage:unlink    Remove the storage link (alias: kreft unlink:storage)
    kreft sitemap           Generate public/sitemap.xml and robots.txt
    kreft log               Tail recent log entries from storage/logs/kreft.log (--lines 50, --level error)
    kreft log:clear         Clear the log file
    kreft cache:clear       Empty the app's cache store (database, file or Redis) (alias: kreft clear cache, kreft clear:cache)
    kreft view:clear        Clear the pages the server drew (KREFT_SSR): running servers draw them again
    kreft optimize:clear    Every cache at once, like Laravel's (alias: kreft clear; also config:clear, route:clear, event:clear)
    kreft make:model Post     app/Models/Post.js (-m -f -s -c -p -r, --route=file, --auth, --all)
    kreft make:controller PostController (--api, --model Post, -r, --route=file, --auth)
    kreft make:request StorePostRequest    app/Http/Requests/StorePostRequest.js (--model Post)
    kreft make:resource PostResource     app/Http/Resources/PostResource.js
    kreft make:rule Uppercase          app/Rules/Uppercase.js
    kreft make:page Post    frontend/pages/Post.kreft (--model Post, -r, --route=file, --auth)
    kreft make:factory PostFactory database/factories/PostFactory.js (--model Post)
    kreft make:migration create_posts_table
    kreft make:seeder PostSeeder
    kreft make:middleware EnsureIsAdmin
    kreft make:job SendWelcomeEmail    app/Jobs/SendWelcomeEmail.js
    kreft make:event OrderShipped      app/Events/OrderShipped.js
    kreft make:listener SendShipmentNotice app/Listeners/SendShipmentNotice.js (--event OrderShipped)
    kreft make:mail WelcomeMail        app/Mail/WelcomeMail.js
    kreft make:notification InvoicePaid    app/Notifications/InvoicePaid.js
    kreft make:policy PostPolicy       app/Policies/PostPolicy.js (--model Post)
    kreft make:observer PostObserver     app/Observers/PostObserver.js (--model Post)
    kreft make:command SendReport      app/Console/Commands/SendReport.js (--command report:send)
    kreft make:errors       The error pages in errors/ (401, 403, 404, 419, 429, 500, 503…)
    kreft make:admin <email>    Let that user open the admin panel at /admin (--remove: take it away)
    kreft make:routes admin     A new route file for pages: frontend/routes/admin.kreft (--api: backend/routes/admin.js)
    kreft db tables         List tables and columns
    kreft db sql "<SQL>"    Run one SQL statement and print the result
    kreft build [folder]    Build for production (default: this folder)
        --out <folder>      Where to write it (default: dist)
        --base <path>       Change the <base href> (for example /)
        --prerender [paths] Also save every page as ready HTML (needs: npm i -D jsdom)
        --include <folder>  Also copy this folder into the output
        --no-deploy         Only dist/ (with a backend, kreft build also writes deploy/: public/ + backend/ + package.json)
        --no-htaccess       Do not write the page-address rules (.htaccess for Apache and Hostinger, _redirects, web.config, nginx-kreft.conf, 404.html)
        --no-seo            Do not auto-generate sitemap.xml, robots.txt, llms.txt or fill missing SEO head tags
        --url <address>     Site URL for sitemap.xml, robots.txt, llms.txt and canonical tags (default: APP_URL)
        --no-minify         Copy kreftjs.js as it is (by default it is minified when esbuild is installed)
        --stealth           Rename kreftjs.js to vendor.<hash>.js and strip Kreft banner comments (or set build.stealth in kreftjs.config.json; --no-stealth to disable)
        --target <name>     web (default) | electron | tauri | desktop | mobile | harmony | tv | extension. Anything but
                            web does not start in a web browser (electron:build, tauri:build, mobile:build, harmony:build
                            and extension:build set it)
    kreft add <packages...>     Install npm packages with strict security gatekeeper (alias: kreft install, kreft i)
        -D, --dev           Install as devDependency
        -y, --yes           Auto-confirm unverified community packages in CI/CD
        --dry-run, --check  Inspect package security report without installing
        --json              Emit a machine-readable security report (scripts are disabled)
        --force             Bypass redundancy blocks, typosquat traps and security warnings
    kreft update [packages]     Update project packages (npm update) and Kreft runtime files
        --latest            Upgrade packages to their latest versions
        --check             Check for outdated packages (npm outdated)
        --core              Update only Kreft runtime files (kreftjs.js, kreftjs.d.ts, server.d.ts)
        --npm               Update only npm dependencies
    kreft vscode            Install .kreft colors, snippets and Emmet in VS Code (also Antigravity, Cursor, Windsurf, VSCodium)
    kreft editor <name>     The same for another editor: sublime, zed, jetbrains, vim (kreft editor: the list)

  Examples:
    kreft new shop
    cd shop
    npm run dev
    kreft update
    npm run build
`);
}

module.exports = { printHelp };
