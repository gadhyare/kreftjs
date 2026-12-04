# توثيق ملف `bin/kreftjs.js`

- **المسار:** [`bin/kreftjs.js`](file:///Users/gadhyare/Projects/kreftjs/bin/kreftjs.js)
- **عدد الأسطر:** 1,508 سطرًا (`L1–L1508`)
- **الدور:** نقطة الدخول الرئيسية لواجهة سطر الأوامر (`kreft` / `kreftjs`) في إطار عمل Kreft، بدون أي اعتمادات خارجية (مكتبات Node.js القياسية فقط). يدير الملف توجيه جميع الأوامر، إنشاء المشاريع الجديدة (`kreft new`)، تشغيل خادم التطوير والإنتاج (`kreft dev` / `kreft serve`) مع كامل طبقة الأمان وHMR وSSR وWebSockets، بالإضافة إلى أوامر قاعدة البيانات (`kreft db`) وفحص اتصال Redis (`kreft redis`).

---

## الهيكل الهرمي للملف

```text
bin/kreftjs.js (L1–L1508)
├── الترويسة والواردات الأساسية (L1–L25)
├── إعادة التشغيل التلقائي لجامع القمامة --gc / AUTO_GC=1 (L29–L41)
├── تحليل الوسائط وجدول الأوامر commands (L43–L127)
├── معالجة --app للأوامر المحمولة وحارس المجلدات guard.js وتوجيه التنفيذ (L128–L151)
├── runMakeJson(cmd, args) — مخرجات JSON المدمجة لوكلاء الذكاء الاصطناعي (L153–L180)
├── دوال المساعدة: help() / version() / unknown() (L182–L189)
├── قسم إنشاء المشاريع (kreft new) (L191–L664)
│   ├── createProject(args) (L192–L395)
│   ├── toTypeScript(target, projectPkg) (L398–L477)
│   ├── uiKits() & addUiKit(target, ui) (L480–L505)
│   └── addDatabase(target, kind, projectName) (L508–L664)
├── مساعدات الخادم (L667–L691)
│   ├── contentSecurityPolicy() (L674–L678)
│   ├── warnUnknownOption(option, command) (L681–L684)
│   └── parsePort(raw, fallback) (L687–L691)
├── devServer(args, { production }) — خادم التطوير والإنتاج (L693–L1410)
│   ├── تحليل الخيارات وتحديد المسارات وتحميل .env (L694–L740)
│   ├── التحقق من صلاحية المشروع، قاعدة البيانات، والترحيلات (L741–L804)
│   ├── الواجهة الخلفية backend، الطوابير والمجدول، /up، وserver/ (L806–L850)
│   ├── خريطة MIME، ترويسات الإنتاج، ودالة send() (L852–L929)
│   ├── إعادة التحميل الساخن (HMR / SSE): devFiles() / changed() / watchFolder() (L931–L979)
│   ├── لوحة الإدارة /admin ومراقبة .env وحظر الملفات السرية secret() (L981–L1037)
│   ├── تصيير الصفحات وSSR/SEO: sendPage() / ssr / nearestIndex() (L1038–L1078)
│   ├── حزم npm في المتصفح npmFiles() وعزل المجلدات الخاصة insideServerDir() (L1080–L1121)
│   ├── وضع الصيانة: downInfo() / maintenance() (L1123–L1160)
│   ├── حماية DNS Rebinding وCSRF (crossSiteWrite / crossSiteForm) وWebSockets (L1162–L1212)
│   ├── خط أنابيب معالجة طلبات HTTP: http.createServer(...) (L1213–L1365)
│   └── ربط المنفذ، الترقية التلقائية للمنفذ، وشاشة البدء onListen() (L1367–L1410)
├── مساعدات التكوين وقاعدة البيانات: readConfig / migrationsDir / describeDb (L1412–L1422)
├── dbCommand(args) — أوامر قاعدة البيانات kreft db (L1424–L1477)
├── توثيق واجهة المحاكاة --api db.json (L1479–L1492)
└── redisPingCommand() — فحص الاتصال بـ Redis (L1495–L1508)
```

---

## الشرح التسلسلي التفصيلي

### 1. الترويسة والواردات الأساسية (`L1–L25`)

- **`L1`:** سطر Shebang (`#!/usr/bin/env node`) لتمكين تنفيذ الملف مباشرة كأداة سطر أوامر.
- **`L2–L17`:** تعليق توثيقي يلخص الأوامر الأساسية (`new`, `dev`, `build`, `vscode`, `editor`, `serve`, `db`, `help`) ويؤكد مبدأ العمل دون اعتمادات خارجية.
- **`L18–L25`:** استيراد وحدات Node.js الأساسية (`http`, `fs`, `path`) وملف `package.json`، بالإضافة إلى:
  - `lanShare` من `./share.js` لدعم `--share` على الشبكة المحلية.
  - `{ copyFolder, installVscode }` من `./cli/vscode.js`.
  - `{ createMockApi }` من `./cli/mock-api.js`.
  - بقية الوحدات الفرعية تُحمّل بشكل كسول (`lazy require`) داخل كل أمر لتسريع زمن إقلاع CLI.

---

### 2. إعادة التشغيل التلقائي لجامع القمامة `--gc` (`L29–L41`)

- **الشرط (`L30`):** يتحقق من أن الملف يعمل كنقطة دخول رئيسية (`require.main === module`)، وأن المستخدم طلب `--gc` أو ضبط `AUTO_GC=1`، وأن `global.gc` غير متاح بعد.
- **الآلية (`L31–L40`):** يعيد تشغيل العملية نفسها عبر `child_process.spawn` بتمرير علم V8 `--expose-gc` متبوعًا بنفس وسائط `process.argv.slice(1)` مع وراثة `stdio` و`env`.
- **نقل حالة الخروج (`L36–L39`):** عند انتهاء العملية الابنة، إذا انتهت بإشارة نظام (`sig`) يرسل نفس الإشارة للعملية الأب عبر `process.kill(process.pid, sig)`، وإلا يخرج بنفس رمز الخروج `code ?? 0`.
- **سبب التصميم:** لا يمكن تفعيل `global.gc()` داخل V8 بعد بدء تشغيل Node.js؛ لذا يغلف السكربت نفسه تلقائيًا لضمان توفره عند الحاجة دون إجبار المستخدم على كتابة `node --expose-gc`.

---

### 3. تحليل الوسائط وجدول الأوامر `commands` (`L43–L127`)

- **`L43–L44`:** إزالة `--gc` من `process.argv.slice(2)`، واستخراج الأمر الأول `command` (القيمة الافتراضية `'help'`) وبقية الوسائط في `rest`.
- **`L46–L127`:** تعريف كائن `commands` الذي يربط كل اسم أمر بدالة تنفّذه (مع التحميل الكسول للوحدات):

| الفئة | الأوامر في `commands` | الوحدة المستهدفة | الأسطر |
| :--- | :--- | :--- | :--- |
| أوامر Artisan الأساسية | `...require('./artisan.js').commands` + `link:storage`, `unlink:storage`, `sitemap` | `./artisan.js` | `L47–L50` |
| الإنتاج والمصادقة | `deploy:check`, `make:auth` | `./production.js`, `./no-auth.js` | `L51–L52` |
| التكاملات وBaaS | `init`, `init:laravel`, `laravel:init/page/help`, `init:wordpress`, `wordpress:init`, `init:supabase/firebase/appwrite/pocketbase/nhost/convex/directus` | `./integrations.js` | `L53–L66` |
| الفحص والخرائط والذكاء الاصطناعي والأنواع | `check`, `map`, `ai`, `types` | `./check.js`, `./map.js`, `./ai.js`, `./fullstack.js` | `L67–L70` |
| سطح المكتب (Electron) | `electron`, `electron:dev/build/init/help/config`, `make:electron` | `./electron.js` | `L71–L77` |
| سطح المكتب (Tauri) | `tauri`, `tauri:dev/build/init/help/sync/config/keys/ci`, `make:tauri` | `./tauri.js` | `L78–L87` |
| HarmonyOS | `harmony:init/build/open/help`, `make:harmony` | `./harmony.js` | `L88–L92` |
| الجوال (Mobile) | `mobile:icons/splash/ui/init/plugin/build/release/run/setup/open/dev/preview/jump/help`, `make:home`, `make:mobile` | `./mobile.js`, `./mobile-ui.js`, `./home-variants.js`, `./release.js` | `L93–L108` |
| Vite | `vite`, `vite:dev/build/preview/init`, `make:vite` | `./vite.js` | `L109–L114` |
| خادم MCP | `mcp` (يشغّل `getMcpServer().listenStdio()` ويطبع رسالة البدء على `stderr` حتى لا يلوث قناة `stdio`) | `./backend/mcp.js` | `L115–L119` |
| Redis والحزم | `redis`, `redis:ping`, `add`, `install`, `i`, `publish` | `redisPingCommand`, `./add.js`, `./cli/publish.js` | `L120–L125` |
| الأوامر الجوهرية | `new`, `dev`, `serve` (`devServer(a, { production: true })`), `db`, `vscode`, `editor`/`editors`, `build`, `update`/`upgrade`, `help`/`--help`/`-h`, `--version`/`-v` | دوال داخلية و`./editors.js`, `./build.js`, `./update.js` | `L126` |

---

### 4. معالجة `--app` وحارس المجلدات وتوجيه التنفيذ (`L128–L151`)

- **دعم `--app` لأوامر الجوال (`L129–L137`):** للأوامر التي تبدأ بـ `mobile:` أو الأمر `make:home`، يسمح بتمرير `--app /path/to/my-app` لتغيير مجلد العمل عبر `process.chdir(path.resolve(dir))` وإزالة الخيار من `rest`. إذا فشل المسار أو كان مفقودًا، يطبع رسالة واضحة ويخرج بـ `1`.
- **حماية المجلد المحذوف (`L138–L141`):** يستدعي `guard.checkStart(command)` من `./guard.js` لمنع العمل داخل مجلد حُذف أو نُقل إلى سلة المهملات. وللأوامر المستمرة (`queue:work`, `queue:start`, `schedule:work`) يفعّل المراقبة المستمرة `guard.watch([process.cwd()])`.
- **توجيه التنفيذ (`L142–L151`):**
  1. إذا كان `command` موجودًا في `commands`:
     - إذا بدأ بـ `make:` واحتوى `rest` على `--json`، يستدعي `runMakeJson` مع إزالة `--json` (`L143–L144`).
     - وإلا يستدعي `commands[command](rest)` مباشرة (`L146`).
  2. إذا لم يكن معرفًا ولا يبدأ بـ `-`: يبحث في أوامر المشروع المخصصة داخل `app/Console/Commands` عبر `require('./artisan-more.js').runCustom(command, rest)`؛ فإن لم يجده يستدعي `unknown()` (`L148–L150`).
  3. في غير ذلك يستدعي `unknown()` (`L151`).

---

### 5. `runMakeJson(cmd, args)` — مخرجات JSON لوكلاء الذكاء الاصطناعي (`L153–L180`)

- **المعاملات:** `cmd` (اسم أمر `make:*`)، `args` (بقية الوسائط بدون `--json`).
- **القيمة المرجعة:** `Promise<void>` (تطبع سطر JSON واحدًا على `stdout`).
- **الآلية:**
  - تستبدل مؤقتًا `console.log` و`console.error` لالتقاط المخرجات بعد إزالة رموز ألوان ANSI عبر `stripAnsi` (`L155–L168`).
  - تلتقط الأسطر التي تبدأ بـ `CREATED <path>` في مصفوفة `created`، والتي تبدأ بـ `UPDATED <path>` في `updated`، وأي سطر خطأ في `errors`.
  - تنفّذ `await commands[cmd](args)` داخل كتلة `try/catch/finally` لضمان استعادة `console.log` و`console.error` دائمًا (`L169–L177`).
  - تطبع كائنًا مدمجًا: `{ ok, command, created, updated, ...(errors.length ? { errors } : {}) }` (`L178–L179`).
- **سبب التصميم:** تمكين أدوات الأتمتة ووكلاء الذكاء الاصطناعي من استهلاك نتائج أوامر التوليد بشكل مهيكَل وموثوق دون تحليل نصوص ملوّنة.

---

### 6. دوال المساعدة (`L182–L189`)

- **`help()` (`L183`):** تفوّض طباعة دليل الاستخدام إلى `require('./cli/help.js').printHelp(pkg.version)`.
- **`version()` (`L184`):** تطبع `pkg.version`.
- **`unknown()` (`L185–L189`):** تطبع خطأ `Unknown command "<command>".`، وتعرض المساعدة، وتخرج برمز `1`.

---

### 7. إنشاء مشروع جديد (`kreft new`) (`L191–L664`)

#### `createProject(args)` (`L192–L395`)
- **المعاملات:** `args` (مصفوفة وسائط الأمر `kreft new`).
- **تحليل الخيارات (`L193–L233`):**
  - اللغة: `--ts`/`--typescript` أو `--js`/`--javascript`.
  - وقت التشغيل والمنصات: `--bun`، `--tauri`/`--desktop`، `--harmony`، `--electron`، `--mobile`، `--vite`.
  - وضع الجوال والقوالب: `--offline`/`--local`/`--no-server`، `--empty`/`--blank`، `--ready`، `--template <empty|blank|ready>`.
  - المصادقة والخدمات: `--auth`، `--no-auth`، `--redis`، `--db <sqlite|mysql|mariadb|postgres|pg|postgresql>`، `--ui <tailwind|daisyui|bootstrap|bulma|pico>`.
  - **تفاعل `--offline` و`--auth` (`L220–L223`):** عند اختيار `--offline` دون تحديد `--auth` صراحةً، تُعطَّل المصادقة الخادمية افتراضيًا؛ أما عند تمرير `--auth` صراحةً فتُثبَّت مصادقة SQLite محلية.
  - التحقق من صحة `dbKind` و`ui` ووجود اسم المشروع `name` وأن المجلد الهدف `target` غير موجود أو فارغ (`L224–L242`).
- **الأسئلة التفاعلية (`L243–L292`):** إذا كانت الطرفية تفاعلية (`process.stdin.isTTY && process.stdout.isTTY`) ولم تُحسم الخيارات بالأعلام، تسأل المستخدم عبر `readline` عن:
  1. اللغة (JS أو TS).
  2. وضع الخلفية للجوال (خادم Node/Bun أم Offline SQLite).
  3. تضمين المصادقة (`auth`).
  4. قالب الجوال (`ready` أم `empty`).
- **نسخ القوالب والهيكل الأساسي (`L293–L302`):**
  - نسخ `templates/app` إلى `target`، و`templates/errors` إلى `frontend/errors`.
  - نسخ `kreftjs.js` و`kreftjs.d.ts` إلى `frontend/`، و`server.d.ts` إلى `backend/`.
  - استدعاء `agent-ignore.js` لإخفاء ملفات الإطار عن بحث وكلاء الذكاء الاصطناعي.
- **بناء `package.json` و`.env` (`L304–L334`):**
  - يضبط `main: 'server.js'` والسكربتات (`dev`, `start`, `build`, `preview`, `serve`, `migrate`, `db:seed`, `migrate:fresh`) ويضيف `kreftjs` في `dependencies` حتى تنجح الاستضافات التي تشغّل `npm install && npm run build && npm start` تلقائيًا.
  - يولّد `.env` من `.env.example` مع ملء `APP_NAME` وتوليد مفتاح عشوائي `APP_KEY=base64:<32 bytes>`، ويحوّل `QUEUE_CONNECTION` و`CACHE_STORE` و`BROADCAST_CONNECTION` إلى `redis` إذا مُرِّر `--redis`.
- **التخصيصات الاختيارية والأذونات (`L335–L381`):**
  - استدعاء `addDatabase` (إذا وُجد `--db`)، و`no-auth.removeAuth` (إذا `!auth`)، و`toTypeScript` وتحديث `AGENTS.md` (إذا `ts`)، و`addUiKit` (إذا `ui`).
  - **تأمين أذونات الملفات على macOS/Linux (`L346–L349`):** ضبط `0o700` على مجلدات `backend/` و`0o600` على ملفاتها وعلى `.env` لمنع المستخدمين الآخرين على نفس الجهاز من قراءة الأسرار.
  - تهيئة `electron` و`tauri` و`harmony` عند طلبها (`L351–L353`).
  - **وضع الجوال غير المتصل `mobileOffline` (`L354–L369`):** يحذف `backend/` و`server.js`، ويعطّل `DATABASE_URL` و`KREFT_SSR=off` في `.env` و`.env.example`، ويبسّط `scripts` في `package.json`.
  - تهيئة `mobile` (إضافة `@capacitor-community/sqlite` في وضع offline، وتثبيت `mobile-ui.js`)، وتطبيق `home-variants.js` للواجهات غير الويب، وتهيئة `vite` (`L370–L381`).
- **طباعة الخطوات التالية (`L383–L394`):** تعرض أوامر التثبيت والتشغيل المخصصة حسب الخيارات المختارة.

#### `toTypeScript(target, projectPkg)` (`L398–L477`)
- تحوّل كل ملفات `backend/**/*.js` إلى `.ts` باستخدام `toTs` من `./to-ts.js` وتحذف ملفات `.js` الأصلية (`L400–L407`).
- تكتب `tsconfig.json` وتضيف `typecheck: 'tsc --noEmit'` و`devDependencies` (`esbuild`, `typescript`, `@types/node`) مع `allowScripts: { esbuild: true }` (`L408–L411`).
- تنشئ `frontend/types.ts` (واجهات `User` و`ApiList<T>`) و`frontend/logic/format.ts` (`money`, `ago`)، وتحدّث `Counter.kreft` و`Todos.kreft` (إن وُجدا) بتوصيفات الأنواع (`L413–L476`).

#### `uiKits()` (`L480–L490`) و`addUiKit(target, ui)` (`L491–L505`)
- `uiKits()` تعيد قاموسًا بوسوم CDN لمكتبات `tailwind`, `daisyui`, `bootstrap`, `bulma`, `pico`.
- `addUiKit()` تحقن الوسوم داخل `frontend/index.html` قبل `ui.css` أو قبل `<style>` أو قبل `</head>` بحيث تظل أنماط التطبيق ذات أولوية أعلى.

#### `addDatabase(target, kind, projectName)` (`L508–L664`)
- تنشئ مثال CRUD متكامل لجدول `todos`:
  - ترحيل مؤرخ `backend/database/migrations/<stamp>_create_todos_table.js` (`L511–L529`).
  - نموذج `Todo` (`L530–L539`)، متحكم `TodoController` (`L540–L576`)، وبذّار `TodoSeeder` (`L577–L589`) مع ربطه في `DatabaseSeeder.js` (`L590–L591`).
  - تسجيل `Route.apiResource('todos', TodoController)` محميًا بوسيط `'auth'` داخل `backend/routes/api.js` (`L592–L597`).
  - تحديث `DATABASE_URL` في `.env` و`.env.example` (مع إخفاء كلمة المرور في `.env.example`) (`L598–L602`).
  - إنشاء صفحة `frontend/pages/Todos.kreft` وربطها في `routes/web.kreft` وشريط التنقل `layouts/app.kreft` (`L603–L663`).

---

### 8. مساعدات الخادم (`L667–L691`)

- **`contentSecurityPolicy()` (`L674–L678`):**
  - تعيد قيمة `CONTENT_SECURITY_POLICY` من البيئة إن وُجدت، وإلا السياسة الافتراضية الآمنة غير المعطِّلة: `frame-ancestors 'self'; base-uri 'self'; object-src 'none'`.
  - **سبب التصميم:** كُتبت كدالة (مرفوعة Hoisted) وليست ثابتًا `const` لأن جدول `commands` في أعلى الملف يُنفّذ قبل الوصول إلى هذا السطر.
- **`warnUnknownOption(option, command)` (`L681–L684`):** تنبّه المستخدم بلطف عند تمرير خيار غير معروف بدلاً من معاملته كاسم مجلد.
- **`parsePort(raw, fallback)` (`L687–L691`):** تحوّل القيمة الرقمية إلى `Number` وتُبقي المسارات النصية كما هي لدعم مقابس Unix وأنابيب Windows (مثل بيئة Passenger/cPanel).

---

### 9. `devServer(args, { production = false })` — خادم التطوير والإنتاج (`L693–L1410`)

تخدم هذه الدالة كلا الأمرين `kreft dev` (`production: false`) و`kreft serve` (`production: true`).

#### أ. تحليل الخيارات وتحديد المجلدات (`L694–L740`)
- **`isProd` (`L695`):** يصبح `true` في وضع `production` أو عند ضبط `APP_ENV=production` أو `NODE_ENV=production`.
- **الإعدادات الافتراضية (`L696–L701`):**
  - `port`: `8000` (أو `process.env.PORT` في الإنتاج).
  - `folder`: `'dist'` في الإنتاج، و`'.'` في التطوير.
  - `host`: `'127.0.0.1'` في التطوير (لأمان الجهاز المحلي)، و`process.env.HOST || '0.0.0.0'` في الإنتاج.
  - `hot`: `!production`.
- **الأعلام المدعومة (`L702–L722`):** `--port`/`-p`، `--api`، `--db`، `--migrations`، `--delay`، `--no-save`، `--no-hot`، `--server`، `--backend`، `--seed`، `--force`، `--host`، `--share` (يضبط `host = '0.0.0.0'` و`share = true`)، `--target`، رقم منفذ موضعي، أو مسار مجلد.
- **فصل الواجهة عن الخلفية (`L724–L730`):** يستخدم `./layout.js` لتحديد `frontend/` كجذر تقديم الملفات `root` في المشاريع المقسّمة، ويمنع تشغيل `kreft serve` إذا لم يكن مجلد `dist` موجودًا.
- **تحميل `.env` (`L733–L739`):** يستدعي `env.loadEnv` و`env.normalizeEnv`، ثم يطبّق `PORT` و`HOST` من `.env` في وضع الإنتاج ما لم يُحدَّدا عبر سطر الأوامر.

#### ب. التحقق من المشروع وإعداد قاعدة البيانات (`L741–L804`)
- يقرأ `kreftjs.config.json` عبر `readConfig(root)` ويحدد `dbUrl` و`backendDir` و`apiRoutesFile` (`routes/api.js` أو `.ts`).
- **منع خدمة المجلدات العشوائية (`L751–L763`):** يستدعي `projectCheck.canServe(...)` (ما لم يُمرّر `--force`) لمنع تشغيل الخادم بالخطأ على مجلد المستخدم أو مجلد نظام.
- **حماية الإنتاج (`L765–L770`):**
  - يرفض تشغيل `kreft serve` إذا كان `backendDir` داخل `root` حتى لا تصبح ملفات الخلفية قابلة للتحميل (`L765–L768`).
  - يشغّل `production.startupCheck(...)` للتحقق الشامل من `APP_KEY` و`APP_URL` و`DATABASE_URL` ومشغّل القاعدة (`L770`).
- **قاعدة البيانات والترحيلات (`L771–L804`):**
  - يتصل بقاعدة البيانات عبر `connect(dbUrl, { root: config.dir })`.
  - في التطوير (`!production`): يشغّل الترحيلات الجديدة تلقائيًا، وإذا مُرّر `--seed` وكانت القاعدة جديدة تمامًا (بلا جدول `kreft_migrations`) يشغّل `DatabaseSeeder` (`L777–L785`).
  - في الإنتاج: يشغّل الترحيلات فقط عند التفعيل الصريح `KREFT_MIGRATE_ON_START` (`L786–L793`).
  - ينشئ `dbApi` عبر `createDbApi` (يقيّد الجداول بالقائمة المسموحة في `kreftjs.config.json` عند وجود `production` أو `hasBackend`)، ويربط إغلاق القاعدة النظيف بإشارة `SIGINT` (`L796–L803`).

#### ج. الخلفية والطوابير والمجدول وفحص الصحة و`server/` (`L806–L850`)
- **الخلفية `backend` (`L808–L830`):**
  - ينشئها عبر `createBackend(backendDir, { db, production })`.
  - يشغّل عامل طابور خلفي كل `1000ms` (بحد أقصى 20 مهمة في الدورة، مع `.unref()` حتى لا يعيق إغلاق العملية) ما لم يكن `QUEUE_WORKER=off` أو `QUEUE_CONNECTION=sync` (`L817–L826`).
  - يشغّل المجدول `startScheduler(backendDir)` إذا توفرت قاعدة بيانات ولم يكن `SCHEDULER=off` (`L827`).
- **فحص الصحة (`L833`):** ينشئ معالج `/up` (أو `HEALTH_PATH`) عبر `production.healthCheck`.
- **مسارات `server/` (`L836–L848`):** يحمّل `createServerRoutes` لملفات `server/*.js` إذا وُجد المجلد.
- **خريطة حزم npm (`L850`):** `npmMap()` تعيد `deps.importMap(project)` في وضع التطوير فقط.

#### د. أنواع MIME، ترويسات الإنتاج، ودالة `send(res, file, opts)` (`L852–L929`)
- **`types` (`L852–L857`):** خريطة الامتدادات إلى MIME، تدمج `MEDIA_TYPES` من `./backend/stream.js` مع استثناء `.ts` حتى لا يُقدَّم كـ `video/mp2t`.
- **`prodHeaders` (`L860–L865`):** عند `isProd` تُضاف: `Referrer-Policy: same-origin`، `X-Frame-Options: SAMEORIGIN`، `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`، و`Content-Security-Policy`.
- **`send(res, file, opts)` (`L866–L929`):**
  1. **التصريف الفوري لـ TypeScript في التطوير (`L868–L877`):** أي ملف `.ts`/`.mts`/`.cts` (عدا `.d.ts`) يُصرَّف فوريًا إلى ESM عبر `transpileTs`؛ وفي حال الخطأ يرسل كود JS يرمي `Error` ليظهر في المتصفح.
  2. **الملفات غير HTML (`L886`):** تُرسل عبر `backend/stream.js` بدعم `Range` (للصوت والفيديو والتقديم/التأخير في Safari).
  3. **ملفات HTML في التطوير (`L888–L924`):** تحقن داخل `<head>`:
     - `Kreftjs.env` للقيم التي تبدأ بـ `PUBLIC_`.
     - الترجمات الممسوحة من مجلدات اللغة (`lang.js`).
     - `window.__KREFT_TARGET__` عند تحديد `--target` غير ويب.
     - `<script type="importmap">` (مع الدمج إن كان الملف يحتوي واحدًا مسبقًا).
     - عميل التطوير `<script src="/__kreft/client.js"></script>` عند تفعيل `hot`.
     - وسوم SEO عبر `seo-pages.js` إن وُجدت `opts.seo`.
  4. **ملفات HTML في الإنتاج (`L925–L928`):** تحقن `opts.seo` إن وُجدت، وإلا تبتّ الملف مباشرة عبر `fs.createReadStream`.

#### هـ. إعادة التحميل الساخن (HMR / SSE) ومراقبة الملفات (`L931–L979`)
- **`devFiles(req, res, urlPath)` (`L934–L946`):**
  - `/__kreft/events`: يفتح تدفق `text/event-stream` (`retry: 1000`) ويضيف العميل إلى `clients` ويحذفه عند الإغلاق.
  - `/__kreft/client.js` و`/__kreft/devtools.js`: يقدّمهما من مجلد `tools/`.
- **`ignored(rel)` (`L947`):** يتجاهل `node_modules`, `.git`, `dist`، الملفات المخفية، وملفات المحررات المؤقتة (`~`, `.swp`).
- **`changed(rel)` (`L950–L967`):** يستخدم ارتدادًا زمنيًا (`debounce` بمقدار `60ms`) عبر `pending`، يتجاهل `apiPath` و`insideServerDir(full)`، ويصنّف التغيير إلى:
  - `'kreft'` لملفات المكونات `.kreft`/`.kreftjs` (عدا `routes/` التي تفرض `'reload'`).
  - `'css'` لملفات الأنماط.
  - `'reload'` لباقي الملفات.
- **`watchFolder()` (`L968–L979`):** يجرّب `fs.watch(root, { recursive: true })` ثم يتراجع تلقائيًا لمراقبة كل مجلد فرعي على حدة في أنظمة Linux الأقدم.

#### و. لوحة الإدارة `/admin`، مراقبة `.env`، وحظر الملفات السرية (`L981–L1037`)
- **لوحة الإدارة (`L982–L1025`):**
  - تتفعّل إذا كان المشروع مقسّمًا ووُجد `backend/admin/index.html`، وتُراقَب للتحديث الساخن عند `hot`.
  - `adminFiles(req, res, urlPath)`: تعيد توجيه `/admin` بـ `301` إلى `/admin/`، تتحقق من عدم الخروج من `adminDir` ومن `secret()`، تسمح بـ `index.html` للجميع (كواجهة تسجيل دخول)، ثم تحمي كل بقية ملفات اللوحة بفحص `backend.allows(req)` (تعيد `401` أو `403` عند الرفض).
- **مراقبة `.env` (`L1027–L1033`):** في وضع التطوير، تراقب `.env` عبر `fs.watchFile` كل `500ms`، وتعيد تحميله وترسل حدث `reload` (مع تنبيه إذا تغيّر `DATABASE_URL`).
- **`secret(p)` (`L1035–L1036`):** تمنع تقديم الملفات المخفية، قواعد البيانات والنسخ الاحتياطية والمفاتيح والشهادات (`.db`, `.sqlite*`, `.sql`, `.bak`, `.dump`, `.key`, `.pem`, `.crt`)، ملفات التكوين والحزم والـ Docker (`kreftjs.config.json`, `package.json`, `Dockerfile`, `node_modules`...)، وفي الإنتاج تمنع أيضًا `database/`, `app/`, `routes/`.
- **نبضة SSE (`L1037`):** ترسل `: ping\n\n` كل 25 ثانية للحفاظ على الاتصالات مفتوحة.

#### ز. تصيير الصفحات وSSR/SEO (`L1038–L1078`)
- **`sendPage(req, res, file, urlPath)` (`L1039–L1055`):**
  - تستخرج وسوم SEO عبر `seo-pages.js` لطلبات `GET`/`HEAD`.
  - إذا طلب الوكيل تصييرًا خادميًا (`ssr.wants(req)`) ولم تكن الصفحة مُصيّرة مسبقًا (`data-kreft-ssg`)، تستدعي `ssr.render(urlPath, search, req)`.
  - إذا كانت الصفحة شخصية (`page.personal`)، تضبط `Cache-Control: private, no-store` لمنع تخزينها في أي ذاكرة مؤقتة مشتركة، مع ترويسة `Vary: User-Agent, Cookie, Authorization`.
- **`ssr` (`L1057–L1068`):** تهيئ محرك SSR مع ملف إشارة مسح الكاش `storage/framework/views-cleared` ودالة `origin()` للوصول الذاتي عبر `127.0.0.1`.
- **`nearestIndex(urlPath)` (`L1070–L1078`):** تصعد تدريجيًا في المسار للعثور على أقرب `index.html` لدعم الروابط النظيفة (Clean URLs) في التطبيقات متعددة المستويات.

#### ح. حزم npm في المتصفح وعزل المجلدات الخاصة (`L1080–L1121`)
- **`npmFiles(req, res, urlPath)` (`L1081–L1104`):**
  - تتحقق بصرامة عبر تعبير نمطي (`L1089`) من أن المعرف اسم حزمة صالح ولا يحتوي `..` أو `.`.
  - `/__kreft/npm/*`: تقدم ملفًا ثابتًا من داخل `node_modules`.
  - `/__kreft/deps/*`: تحزّم الحزمة فوريًا كوحدة ESM عبر `deps.bundle(project, spec)`.
- **عزل المجلدات الخاصة (`L1105–L1121`):**
  - تجمع `privateDirs` (`serverDir` ومجلدات الخلفية `app`, `routes`, `database`, `config`, `storage` ومجلد `root/config`).
  - تستخدم `canonical(p)` مع `fs.realpathSync.native` وطيّ حالة الأحرف (`foldCase`) على macOS وWindows لمنع التحايل عبر اختلاف حالة الأحرف مثل `/SERVER/x.js` أو الروابط الرمزية.

#### ط. وضع الصيانة (`L1123–L1160`)
- **`downInfo()` (`L1126–L1133`):** تقرأ `storage/framework/down.json` مع تخزين مؤقت لمدة ثانية واحدة.
- **`maintenance(req, res, urlPath)` (`L1134–L1160`):**
  - تتحقق من كعكة التجاوز `kreft_bypass` بمقارنة ثابتة الزمن `same()` من `./backend/http.js`.
  - إذا زار المستخدم مسار السر `/<secret>`، تضع كعكة `HttpOnly; SameSite=Lax; Max-Age=43200` (مع `Secure` عند الحاجة) وتعيد التوجيه `302` إلى `/`.
  - تسمح بـ `/__kreft/`، وتعيد `503` (بصيغة JSON لمسارات `/api` وHTML منسّق لباقي الصفحات) مع ترويسة `Retry-After` إن وُجدت.

#### ي. حماية DNS Rebinding وCSRF وWebSockets (`L1162–L1212`)
- **حماية DNS Rebinding (`L1165–L1168`):** عند ربط خادم التطوير بالـ loopback (`127.0.0.1` / `localhost` / `::1`)، يقبل فقط أسماء المضيف المحلي أو القائمة البيضاء `KREFT_ALLOWED_HOSTS`.
- **`crossSiteWrite(req)` (`L1170–L1178`):** تحظر طلبات الكتابة العابرة للمواقع (ترويسة `Origin` من نطاق آخر) على واجهات `--api` و`--db` غير المصادَق عليها.
- **`crossSiteForm(req)` (`L1185–L1204`):** تحمي من هجمات Login CSRF عبر رفض طلبات النماذج البسيطة (`application/x-www-form-urlencoded`, `multipart/form-data`, `text/plain`, أو بدون `Content-Type`) القادمة من `Origin` مختلف (المضيف **والمنفذ** معًا)، مع استثناء المضيف نفسه و`APP_URL` و`KREFT_ALLOWED_ORIGINS` ونفس المنفذ على loopback.
- **`realtime` و`realtimeOrigin` (`L1206–L1212`):** تهيئ ترقية WebSockets بنفس قواعد أمان `Origin`.

#### ك. خط أنابيب معالجة طلبات HTTP (`http.createServer`, `L1213–L1365`)
يمر كل طلب وارد بالتسلسل الصارم التالي:
1. **درع الحماية (`L1216`):** `Shield.guard(req, res)` (تحديد المعدل والحظر عند تفعيل `SHIELD=true`).
2. **فحص DNS Rebinding (`L1217–L1220`):** يعيد `403` إذا كان المضيف غير محلي وغير مدرج في `KREFT_ALLOWED_HOSTS`.
3. **فحص الصحة (`L1221`):** الاستجابة لمسار `health.path` (افتراضيًا `/up`).
4. **إلزام HTTPS في الإنتاج (`L1223–L1255`):** يتحقق من `req.socket.encrypted` وترويسات الوكيل الموثوق (`X-Forwarded-Proto` و`TRUSTED_PROXIES`) مع استثناء طلبات SSR الداخلية وطلبات `--share` على الشبكة المحلية، ويعيد التوجيه `301` إلى HTTPS مع HSTS.
5. **فك ترميز المسار (`L1257–L1261`):** يرفض الروابط المشوّهة أو التي تحتوي `\` أو `\0` بـ `400`.
6. **وضع الصيانة (`L1262`):** استدعاء `maintenance()`.
7. **خادم MCP عبر HTTP (`L1264–L1267`):** معالجة `/mcp`, `/mcp/*`, `/api/mcp`.
8. **البث اللحظي SSE (`L1270`):** معالجة `/broadcasting/*` عبر `realtime.handleHttp`.
9. **فحص CSRF للنماذج على `/api` (`L1271–L1274`):** يعيد `403` عند استيفاء `crossSiteForm(req)`.
10. **مسارات الخلفية (`L1275–L1277`):** `await backend(req, res, urlPath)`.
11. **مسارات `server/` (`L1278–L1280`):** `await serverRoutes(req, res, urlPath)`.
12. **حزم npm في التطوير (`L1281`):** `/__kreft/deps/*` و`/__kreft/npm/*`.
13. **واجهة القاعدة والمحاكاة (`L1282–L1292`):** تفحص `crossSiteWrite`، وعند وجود `dbApi` و`mockApi` معًا تعطى الأولوية لجداول القاعدة الحقيقية.
14. **فهرس التوجيه القائم على الملفات (`L1294–L1299`):** `/__kreft/pages.json` مع التحقق من سلامة معامل `dir`.
15. **ملفات التطوير الساخن (`L1300`):** `/__kreft/*` عبر `devFiles`.
16. **لوحة الإدارة (`L1301`):** `/admin*` عبر `adminFiles`.
17. **التخزين العام `/storage/*` (`L1304–L1316`):** يتحقق من عدم هروب الروابط الرمزية عبر `fs.realpathSync` ويرسل الملف مع CSP معزول (`sandbox`) لمنع تنفيذ سكربتات من ملفات HTML/SVG مرفوعة.
18. **حجب الملفات السرية (`L1317`):** `secret(urlPath)` يعيد `404`.
19. **عزل المسارات ونظام Windows (`L1319–L1323`):** التأكد من البقاء داخل `root`، منع مسارات Windows الخاصة (`server.`, `::$DATA`)، وحجب `insideServerDir(file)`.
20. **تقديم الملفات والصفحات (`L1325–L1360`):**
    - إذا كان ملفًا موجودًا: في الإنتاج يعيد كتابة الأصل المحلي في `sitemap.xml`/`robots.txt`/`llms.txt` إلى `APP_URL` عبر `build-seo.rewriteLocalOrigin` (`L1327–L1335`)، ثم يرسله عبر `send()`.
    - في التطوير: إذا طُلب `.js` غير موجود وُجد نظيره `.ts` يُرسل `.ts` بعد تصريفه (`L1338–L1341`).
    - البحث في `lay.public` (`L1342–L1345`).
    - إذا كان مجلدًا يحتوي `index.html`: إعادة توجيه `301` لإضافة `/` ثم `sendPage` (`L1346–L1349`).
    - المسارات النظيفة بلا امتداد: تذهب لأقرب `index.html` عبر `nearestIndex` و`sendPage` (`L1351–L1352`).
    - إعادة توجيه `/` إلى `/demo/` داخل مستودع Kreft نفسه (`L1355–L1358`)، وإلا `404` (`L1359–L1360`).
21. **معالج الأخطاء الشامل (`L1361–L1364`):** يعيد `500` ويخفي تفاصيل الخطأ في الإنتاج (`isProd`).

#### ل. ربط المنفذ، الترقية التلقائية، وشاشة البدء (`L1367–L1410`)
- يربط `Shield.watch(server)` و`realtime.attach(server, ...)` (مع تكرار فحص DNS Rebinding لترقيات WebSocket التي تتجاوز معالج HTTP العادي، `L1371`).
- **معالجة `EADDRINUSE` (`L1374–L1383`):** يجرب تلقائيًا المنفذ التالي حتى 20 محاولة، باستثناء المقابس النصية أو المنفذ الصريح في وضع الإنتاج.
- **`onListen` (`L1384–L1407`):** يشغّل `guard.watch` على مجلدات المشروع، ويطبع لافتة التشغيل عبر `renderDevBanner`، ورسالة المشاركة عبر الشبكة المحلية إذا فُعّل `--share`.

---

### 10. مساعدات التكوين وقاعدة البيانات (`L1412–L1422`)

- **`readConfig(start)` (`L1417`):** يقرأ `kreftjs.config.json` صعودًا في شجرة المجلدات عبر `./kreftjs-config.js`.
- **`migrationsDir(...dirs)` (`L1418–L1421`):** يعيد أول مسار موجود لـ `<dir>/database/migrations`.
- **`describeDb(url)` (`L1422`):** يخفي كلمة المرور في رابط الاتصال (`user:•••@`) قبل طباعته في الطرفية.

---

### 11. `dbCommand(args)` — أوامر قاعدة البيانات (`L1424–L1477`)

- **المعاملات:** `args` (الأمر الفرعي `sub` والوسائط `--db`, `--dir`, `--migrations`).
- **الأوامر الفرعية:**
  - `migrate` و`seed` (`L1456–L1458`): يغلق الاتصال المؤقت ويفوّض التنفيذ إلى `artisan.js` (`migrate` / `db:seed`).
  - `tables` (`L1459–L1464`): يعرض قائمة الجداول وأعمدتها وأنواعها وخصائصها (`key`, `auto`, `required`).
  - `sql "<SQL>"` (`L1465–L1470`): ينفّذ استعلام SQL مباشر؛ يطبع النتائج بـ `console.table` لاستعلامات القراءة (`SELECT`, `WITH`, `PRAGMA`, `SHOW`, `DESCRIBE`, `EXPLAIN`)، ويطبع عدد الصفوف المتأثرة لاستعلامات الكتابة.
- **التنظيف (`L1474–L1476`):** يغلق اتصال القاعدة في `finally` دائمًا.

---

### 12. توثيق `--api` وفحص Redis (`L1479–L1508`)

- **`L1479–L1492`:** تعليق مرجعي يوثّق واجهة المحاكاة `kreft dev --api db.json` (مسارات `GET/POST/PUT/PATCH/DELETE`، `$required`، ورموز الخطأ `404`/`422`).
- **`redisPingCommand()` (`L1495–L1508`):**
  - يثبّت اسم مستعار الخادم عبر `installAlias()`، ويستدعي `Redis.ping()` من `./backend/redis.js`.
  - يطبع نجاح الاتصال (`PONG`) أو رسالة الخطأ، ويغلق جميع الاتصالات عبر `Redis.closeAll()`، ويخرج بـ `0` أو `1`.
