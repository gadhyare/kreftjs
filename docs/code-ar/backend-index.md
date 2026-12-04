# توثيق ملف `bin/backend/index.js` (نواة الخادم الخلفي في Kreft)

- **المسار:** `/Users/gadhyare/Projects/kreftjs/bin/backend/index.js`
- **عدد الأسطر:** 509 أسطر (`L1–L509`)
- **الدور المعماري:** يمثّل هذا الملف المنسّق المركزي (Orchestrator) للخادم الخلفي في إطار Kreft. يتولى تسجيل الأسماء المستعارة للوحدات ودعم TypeScript، تحميل المسارات والوسائط والقنوات وإجراءات الخادم مع إعادة التحميل التلقائي (Hot Reload) في التطوير، معالجة طلبات HTTP (تحليل الجسم والملفات، ترويسات الأمان، تحويل الأخطاء، والتحقق من الصلاحيات)، وتجميع وتصدير كامل واجهة البرمجة العامة لـ `kreftjs/server`.

---

## الشجرة الهيكلية للملف

```text
bin/backend/index.js (L1–L509)
├── التوثيق التمهيدي والاستيرادات الأساسية (L1–L23)
├── تسجيل الأسماء المستعارة وحماية تحميل وحدات التحكم (L25–L54)
│   ├── SERVER_ENTRY, aliased, currentLog (L26–L28)
│   └── installAlias() (L29–L54)
│       ├── registerTypeScript() (L33)
│       ├── تغليف Module._load وإنشاء MissingController (L36–L48)
│       └── تغليف Module._resolveFilename للأسماء المستعارة (L49–L53)
├── الموجه العام وأدوات تحميل الوحدات (L56–L103)
│   ├── Route = http.createRouter() (L56)
│   ├── pascal(), exists(), findFile, pathToFileURL (L58–L61)
│   ├── loadModule(file) — تحميل متزامن مع جسر Proxy لـ ESM (L62–L90)
│   └── loadModuleAsync(file) — تحميل غير متزامن لـ CJS و ESM (L92–L103)
├── مصنع الخادم الخلفي: createBackend(baseDir, opts) (L105–L466)
│   ├── إعداد البيئة، تحذير أمان الجلسة، وبدء Auto-GC (L107–L118)
│   ├── التحقق من routes/api و APP_KEY في الإنتاج (L119–L124)
│   ├── فحص الملفات وإعادة التحميل التلقائي (L126–L179)
│   │   ├── filesIn(dir, out) (L126–L134)
│   │   ├── load() — تحميل App و Kernel و routes و channels و Actions (L135–L165)
│   │   └── fresh() — تقييد 300ms ومنع تداخل التحميل (L166–L179)
│   ├── حماية المسارات وحل الوسائط ووحدات التحكم (L181–L273)
│   │   ├── isInsideDir(target, dir) (L181–L184)
│   │   ├── resolveMiddleware(m) (L187–L214)
│   │   ├── callMiddleware(mw, req, next) (L215–L223)
│   │   ├── resolveController(cname, ns) (L224–L242)
│   │   └── resolveAction(action, ns) (L245–L273)
│   ├── طبقة معالجة الطلب والرد والأخطاء (L275–L388)
│   │   ├── MAX_BODY و SECURITY_HEADERS (L275–L283)
│   │   ├── safe-json و FILES_SYM و readBody(req) (L284–L309)
│   │   ├── send(res, r) (L310–L323)
│   │   └── errorResponse(e, req) (L324–L388)
│   └── معالج الطلب الرئيسي والدوال الملحقة به (L390–L465)
│       ├── handler(req, res, urlPath) (L391–L443)
│       ├── handler.routes() و handler.ready() (L444–L445)
│       ├── handler.allows(req, names) (L448–L462)
│       └── handler.reload() والتحميل المبدئي fresh() (L463–L465)
└── صادرات الوحدة العامة module.exports (L468–L509)
```

---

## الشرح التسلسلي التفصيلي

### 1. التوثيق التمهيدي والاستيرادات الأساسية (`L1–L23`)

- **`L1–L12`:** تعليق توثيقي يلخّص هيكل مجلدات المشروع (`routes/api.js`, `app/Http/Controllers/`, `app/Http/Middleware/`, `app/Models/`, `database/migrations/`, `database/seeders/`).
- **`L13–L15`:** وحدات Node.js القياسية: `fs` و `path` و `module` (اللازمة لتعديل `Module._load` و `Module._resolveFilename`).
- **`L16–L23`:** استيراد المكونات الأساسية للخادم:
  - `./http.js`: الموجه (`createRouter`)، `Request`، `Response`، الأخطاء (`HttpError`, `ValidationError`)، والوسائط المدمجة (`builtIn`).
  - `./model.js`: فئات ORM (`Model`, `ModelBuilder`)، الأخطاء المتخصصة (`ModelNotFoundError`, `OptimisticLockError`, `MultipleRecordsFoundError`, `LazyLoadingViolationError`)، مولّدات المعرّفات (`generateUuid`, `generateUlid`)، و `setBaseDir`.
  - `./query.js`: واجهة `DB` و `Builder` و `raw` و `setConnection`.
  - `./collection.js`, `./factory.js`, `./fake.js`, `./migrator.js`, `./schema.js`.

---

### 2. تسجيل الأسماء المستعارة وحماية وحدات التحكم (`L25–L54`)

#### المتغيرات الداخلية (`L26–L28`)
- **`SERVER_ENTRY` (`L26`):** يشير إلى `../../server.js` لتوجيه كل استيرادات الحزمة إليه.
- **`aliased` (`L27`):** علم منطقي يضمن تشغيل `installAlias()` مرة واحدة فقط (Idempotent) لتفادي تكدّس التغليفات على `Module._load` و `Module._resolveFilename`.
- **`currentLog` (`L28`):** مرجع للمسجّل النشط الذي يحدده `createBackend` لطباعة تحذيرات تحميل المسارات.

#### الدالة `installAlias()` (`L29–L54`)
1. **الحراسة ضد التكرار (`L30–L31`):** إذا كان `aliased === true` تعود فوراً.
2. **تفعيل TypeScript (`L33`):** تستدعي `require('./typescript.js').registerTypeScript(process.cwd())` للسماح بتحميل ملفات `.ts` في `routes/` و `app/` و `database/`.
3. **تغليف `Module._load` وفئة `MissingController` (`L36–L48`):**
   - تستدعي `originalLoad` داخل `try/catch`.
   - عند حدوث خطأ `MODULE_NOT_FOUND` وكان المسار المطلوب يطابق `app/Http/Controllers/(.+)` (بعد توحيد الفواصل إلى `/`)، وتأكّد أن رسالة الخطأ تخص `request` نفسه وأن `currentLog` مهيّأ (`L41–L43`):
     - تستخرج اسم وحدة التحكم `name` بدون الامتداد (`L44`).
     - تسجّل تحذيراً واضحاً عبر `currentLog.warn` (`L45`).
     - تُرجع فئة بديلة `class MissingController { static get missing() { return name; } }` (`L46`).
   - **المبرر التصميمي:** إذا حذف المطوّر أو أعاد تسمية ملف Controller واحد، لا ينهار ملف `routes/api.js` بالكامل (مما كان سيعطّل حتى مسارات تسجيل الدخول!). تستمر بقية المسارات بالعمل، بينما ترد مسارات وحدة التحكم المفقودة فقط بخطأ واضح عند استدعائها.
   - **ملاحظة أمنية:** التحقق `String(e.message).includes(request)` يمنع إخفاء أخطاء `MODULE_NOT_FOUND` الناجمة عن تبعيات مفقودة *داخل* وحدة التحكم نفسها؛ يتم اعتراض فقط فقدان ملف وحدة التحكم ذاته.
4. **تغليف `Module._resolveFilename` (`L49–L53`):**
   - يعيد توجيه الأسماء `['kreftjs/server', '@kreft/server', 'kreft/server', '@kreft/server']` إلى `SERVER_ENTRY`.
   - **المبرر التصميمي:** يضمن توافق المشاريع القديمة التي تستخدم الأسماء السابقة، ويجعل `require('kreftjs/server')` يعمل حتى عند التثبيت العالمي لـ Kreft.

---

### 3. الموجه العام وأدوات تحميل الوحدات (`L56–L103`)

- **`Route` (`L56`):** نسخة الموجه المركزية `http.createRouter()` التي تُصدَّر لملفات `routes/api.js`.
- **`pascal(s)` (`L58`):** يحوّل السلاسل المفصولة بشرطات أو شرطات سفلية أو مسافات إلى `PascalCase` (تُستخدم لاشتقاق اسم ملف الوسيط مثل `rate-limit` → `RateLimit`).
- **`exists(f)` (`L59`):** يفحص وجود ملف عادي (`isFile()`) بأمان.
- **`findFile` و `pathToFileURL` (`L60–L61`):** `findFile` يبحث عن الملف بالامتدادات `.js` أو `.cjs` أو `.ts`، و `pathToFileURL` يحوّل المسار المحلي إلى `file://` لاستخدامه مع `import()`.
- **`loadModule(file)` (`L62–L90`):**
  - يحاول التحميل المتزامن عبر `require(file)` ويعيد `m.default` إن وُجد.
  - إذا فشل بسبب `ERR_REQUIRE_ESM` (`L67`)، يبدأ `import(pathToFileURL(file).href)` ويعيد كائن `Proxy` يغلّف دالة فارغة:
    - يدعم `await` عبر تمرير الخاصية `then` (`L75`).
    - يمرّر الوصول للخصائص والاستدعاء (`apply`) والبناء (`construct`) إلى الوحدة بعد تحميلها، أو يرمي خطأً واضحاً إذا استُدعيت قبل اكتمال التحميل غير المتزامن (`L78–L85`).
- **`loadModuleAsync(file)` (`L92–L103`):**
  - النسخة غير المتزامنة المفضّلة داخل `createBackend`: تحاول `require(file)` أولاً، وعند `ERR_REQUIRE_ESM` تستخدم `await import(...)` مباشرةً دون الحاجة إلى `Proxy`.

---

### 4. مصنع الخادم الخلفي: `createBackend(baseDir, opts)` (`L105–L466`)

يستقبل `baseDir` وخيارات `{ db = null, production = false, log = console, prefix = '/api' }` ويعيد دالة `handler` أو `null` إذا لم يوجد ملف `routes/api`.

#### أ. التهيئة الأولية وفحوصات أمان التشغيل (`L107–L124`)
- **`isProd` (`L107`):** يُفعَّل إذا كان خيار `production` صحيحاً أو `APP_ENV === 'production'` أو `NODE_ENV === 'production'`.
- **`isDebug` (`L108`):** يُقرأ من `APP_DEBUG` إن كان معرّفاً (`'true'` أو `'1'`)، وإلا يكون `!isProd`.
- **تحذير كعكة الجلسة غير الآمنة (`L110–L112`):** في الإنتاج، إذا كان `SESSION_SECURE_COOKIE=false` (إرث من قوالب قديمة)، يطبع تحذيراً أمنياً لأن كعكة تسجيل الدخول ستُرسل عبر `http://` غير المشفر.
- **جامع القمامة التلقائي (`L113–L114`):** يشغّل `startAutoGarbageCollector` بعتبة `AUTO_GC_THRESHOLD_MB` (الافتراضي `200` ميجابايت).
- **تهيئة الأسماء المستعارة والمسار وقاعدة البيانات (`L115–L118`):** يستدعي `installAlias()`، يضبط `currentLog = log`، يضبط `setBaseDir(baseDir)`، ويربط `db` عبر `setConnection(db)` إن مُرِّر.
- **التحقق من ملف المسارات (`L119–L120`):** يبحث عن `routes/api` عبر `findFile`؛ إن لم يوجد يعيد `null`.
- **فحص `APP_KEY` المبكر في الإنتاج (`L122`):** يستدعي `require('./support.js').appKey()` عند الإقلاع في الإنتاج؛ إذا كان المفتاح مفقوداً أو ضعيفاً يتوقف الخادم فوراً بدلاً من الفشل المفاجئ عند أول تسجيل دخول.
- **متغيرات حالة المراقبة (`L123–L124`):** يراقب مجلدي `app` و `routes`، ويحتفظ بـ `signature`, `loadError`, `checkedAt`, و `kernel`.

#### ب. مسح الملفات وإعادة التحميل: `filesIn`, `load`, `fresh` (`L126–L179`)
- **`filesIn(dir, out)` (`L126–L134`):** يمسح المجلد تكرارياً متجاهلاً `node_modules` والملفات المخفية (التي تبدأ بـ `.`)، ويبني قائمة بالمسار مع `mtimeMs` لكل ملف `.js/.cjs/.ts/.mts/.cts/.json`.
- **`load()` (`L135–L165`):**
  1. ينسى ملفات المشروع المخزّنة في كاش `require` عبر `migrator.forgetProjectFiles(baseDir)` (`L136`).
  2. يصفّر المسارات `Route.reset()` ويمسح `loadError` (`L137–L138`).
  3. يشغّل `require('./app.js').boot(baseDir)` لتحميل المستمعين والسياسات والمهام والبريد تلقائياً حسب المجلدات (`L140`).
  4. يحمّل `app/Http/Kernel` إن وُجد ويدمجه مع `{ middleware: [], aliases: {} }` (`L141–L142`).
  5. يحمّل `routes/api`؛ وإذا صدّر دالة `fn` يستدعيها بتمرير `Route` (`L143–L144`).
  6. يصفّر قنوات البث (`Broadcast.resetChannels()`) ويحمّل `routes/channels` إن وُجد (`L146–L152`).
  7. إذا وُجدت قنوات ولم يُسجَّل المسار `POST /broadcasting/auth` يدوياً، يسجّله تلقائياً بوسائط `kernel.broadcasting.middleware || ['auth']` (`L154–L157`).
  8. يسجّل إجراءات الخادم (`app/Actions/*.js`) عبر `actions.registerActions` (`L159`).
  9. يراجع كل مسار مسجّل ويصدر تحذيراً إذا كان `r.action[0] == null` (وحدة تحكم غير معرّفة) (`L160`).
  10. عند أي استثناء، يحفظه في `loadError` ويسجّله دون إسقاط العملية (`L161–L164`).
- **`fresh()` (`L166–L179`):**
  - **في الإنتاج (`L168`):** إذا تم التحميل سابقاً (`signature` غير فارغة) يعود فوراً (لا فحص لنظام الملفات في الإنتاج لتعظيم الأداء).
  - **تقييد التكرار (`L169`):** في التطوير، إذا مرّ أقل من `300ms` على آخر فحص وكانت `signature` موجودة، ينتظر فقط `loadingPromise` إن كان قيد التشغيل ثم يعود.
  - **حساب التوقيع والتزامن (`L170–L178`):** يبني التوقيع من `watchDirs`. إذا تغيّر يحدّث `signature` ويشغّل `loadingPromise = load()` وينتظره؛ وإن لم يتغيّر وكان هناك تحميل جارٍ ينتظر `loadingPromise`.
  - **المبرر التصميمي:** منع حالة السباق (Race Condition) عندما تصل عدة طلبات متزامنة أثناء إعادة التحميل الساخن.

#### ج. حماية المسارات وحل الوسائط ووحدات التحكم (`L181–L273`)

##### `isInsideDir(target, dir)` (`L181–L184`)
```js
const isInsideDir = (target, dir) => {
  const t = path.resolve(target), d = path.resolve(dir);
  return t === d || t.startsWith(d + path.sep);
};
```
- **ملاحظة أمنية بالغة الأهمية:** يستخدم `path.resolve` لتطبيع المسارات وحل `..`، ثم يتحقق من التطابق التام أو البداية بـ `d + path.sep` (وليس `d` فقط!) لمنع هجوم مطابقة البادئة الجزئية (مثل قبول `/app-evil/x` عند التحقق من `/app`).

##### `resolveMiddleware(m)` (`L187–L214`)
1. إذا لم يكن `m` نصاً (مثل دالة أو فئة مباشرة)، يعيد `{ fn: m, args: [] }` (`L188`).
2. يفصل الاسم عن الوسائط عند أول `:` (مثل `'abilities:posts:read,posts:write'` → الاسم `'abilities'` والوسائط `['posts:read', 'posts:write']`) (`L189–L191`).
3. **فحص `kernel.aliases` (`L192–L203`):** إذا كان الاسم المستعار نصاً (مساراً داخل `app/Http`)، يتحقق مرتين بـ `isInsideDir(target, httpDir)` و `isInsideDir(resolved, httpDir)` لمنع Path Traversal قبل تحميله.
4. **الوسائط المدمجة (`L204`):** يتحقق من `http.builtIn[name]` (مثل `csrf`, `throttle` وغيرها).
5. **البحث في `app/Http/Middleware` (`L205–L213`):**
   - يطابق الأسماء القياسية المعروفة (`known` في `L208`): `auth` → `Authenticate`, `guest` → `RedirectIfAuthenticated`, `verified` → `EnsureEmailIsVerified`, `password.confirm` → `RequirePassword`, `admin` → `EnsureIsAdmin`, `role` → `EnsureHasRole`, `abilities` → `CheckAbilities`, `ability` → `CheckForAnyAbility`.
   - يبحث بالترتيب عن: `[name, p, p + 'Middleware', known]`.
   - إن لم يجد الملف يرمي خطأً إرشادياً يقترح أمر `kreft make:middleware <Name>` (`L211`).
   - يتحقق أمنياً بـ `isInsideDir(file, path.resolve(baseDir, 'app'))` قبل التحميل (`L212`).

##### `callMiddleware(mw, req, next)` (`L215–L223`)
- يحل الوسيط عبر `resolveMiddleware`.
- يدعم ثلاثة أشكال: فئة ES6 (`/^class\s/`) ينشئ منها كائناً ويربط `o.handle` (`L218`)، أو دالة عادية (`L219`)، أو كائن يحتوي على دالة `handle` (`L220`).
- يمرّر `(req, next, ...args)` ويحوّل الناتج عبر `http.toResponse`.

##### `resolveController(cname, ns)` (`L224–L242`)
- **حماية Traversal متعددة الطبقات:**
  - يوحّد الشرطات المائلة ويزيل البادئة/اللاحقة `/` (`L226`).
  - يرفض صراحةً أي `..` في اسم وحدة التحكم (`L227`) أو في `ns` (`L231`).
  - يزيل البادئة الاختيارية `App/Http/Controllers/` (دون حساسية لحالة الأحرف) (`L228`, `L230`).
  - يدمج مساحة الاسم `ns` إذا لم تكن موجودة بالفعل في بداية المسار (`L232–L234`).
  - يتحقق بـ `isInsideDir` على `resolvedPath` (`L238`) وعلى `file` النهائي بعد `findFile` (`L240`) لضمان بقاء الملف داخل `app/`.

##### `resolveAction(action, ns)` (`L245–L273`)
- يدعم أربع صيغ لتعريف الإجراء:
  1. دالة مباشرة (وليست `class`) (`L246`).
  2. مصفوفة `[Controller, 'method']` — مع دعم كون `Controller` نصاً أو وحدة ES/TS `{ default: Controller }`، ورمي خطأ واضح إذا كان `Controller == null` (`L248–L253`).
  3. نص بصيغة `'Admin\\UserController@index'` (وإن غاب `@method` يفترض `'__invoke'`) (`L254–L257`).
  4. فئة مباشرة (Single-action Controller) تستدعي `__invoke` (`L258–L261`).
- **حماية ضد استغلال سلسلة النموذج الأولي (Prototype Abuse) (`L262–L264`):** يرفض استدعاء `constructor` أو أي خاصية موجودة على `Object.prototype` (مثل `toString`, `__proto__`, `valueOf`).
- ينشئ كائناً من الفئة إذا كانت `class` (`L265–L267`)، ويتحقق من وجود الدالة المطلوبة وإلا يرمي خطأً يذكر اسم الفئة والدالة المفقودة (`L268–L272`).

---

#### د. طبقة معالجة الطلب والرد والأخطاء (`L275–L388`)

##### حدود الجسم وترويسات الأمان (`L275–L283`)
- **`MAX_BODY` (`L275`):** الحد الأقصى لحجم جسم الطلب بالبايت، يُضبط عبر `MAX_BODY_KB` (الافتراضي `5120 KB` = 5 ميجابايت) لمنع استنزاف الذاكرة (DoS).
- **`SECURITY_HEADERS` (`L277–L283`):** تُضاف تلقائياً لكل استجابة API:
  - `X-Content-Type-Options: nosniff` (منع تخمين MIME).
  - `X-Frame-Options: DENY` (منع Clickjacking).
  - `Referrer-Policy: same-origin`.
  - `Cross-Origin-Resource-Policy: same-origin`.
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload` (في الإنتاج `isProd` فقط).

##### `readBody(req)` وحماية `safe-json` (`L284–L309`)
- تستورد `safeObjectFromEntries` و `parseJson` من `../safe-json.js` (`L284`) لتطهير المفاتيح الخطرة (`__proto__`, `constructor`, `prototype`) ومنع تلوث النموذج الأولي (Prototype Pollution).
- تستخدم `FILES_SYM = Symbol('kreft.files')` (`L285`) لإرفاق الملفات المرفوعة بكائن الجسم كخاصية غير قابلة للعدّ (`enumerable: false`) حتى لا تتسرب إلى حقول الجسم العادية.
- تعيد `{}` فوراً لطلبات `GET`, `HEAD`, `OPTIONS` (`L287`).
- أثناء تجميع المقاطع (`req.on('data')` في `L290`): إذا تجاوز `size > MAX_BODY` ترفض الوعد بـ `HttpError(413)` وتستدعي `req.destroy()` فوراً لقطع الاستقبال وحماية الذاكرة.
- عند `end` (`L291–L307`):
  - `multipart/form-data`: تحلّل الحقول والملفات عبر `storage.parseMultipart` وترفق الملفات بـ `FILES_SYM`؛ أخطاء التحليل تتحول إلى `400`.
  - جسم فارغ: تعيد `{}`.
  - `json`: تحلّل بـ `parseJson(raw)`؛ JSON غير صالح يرجع `400`.
  - `x-www-form-urlencoded`: تحلّل بـ `safeObjectFromEntries(new URLSearchParams(raw))`.
  - أي نوع آخر: تعيد `{ body: raw }`.

##### `send(res, r)` (`L310–L323`)
- تتوقف إذا كانت الترويسات أُرسلت بالفعل (`res.headersSent || res.writableEnded`) (`L311`).
- **دعم بث الملفات (`L312–L315`):** إذا احتوى الرد على `r.streamFile` (من `response.stream(file)`)، تفوّض الإرسال إلى `./stream.js` لدعم Byte Ranges (الفيديو والصوت) مع دمج `Cache-Control: no-store` و `SECURITY_HEADERS`.
- **الاستجابات العادية (`L316–L322`):**
  - تحدد `noBody` لرموز `204` و `304` أو عندما يكون `r.body === undefined`.
  - تحدد `Content-Type`: إما `text/html` إن طُلب، أو `application/json; charset=utf-8`.
  - تفرض `Cache-Control: no-store` و `SECURITY_HEADERS` مع إمكانية تجاوز ترويسات محددة عبر `r.headers`.

##### `errorResponse(e, req)` (`L324–L388`)
يحوّل الاستثناءات إلى استجابات HTTP منضبطة وآمنة:
1. **الأخطاء النطاقية المعروفة (`L325–L328`):**
   - `ValidationError` → `422` مع `{ message, errors }`.
   - `ModelNotFoundError` → `404`.
   - `OptimisticLockError` أو `MultipleRecordsFoundError` → `409`.
   - `HttpError` → رمز `e.status` وترويساته الإضافية `e.extra.headers`.
2. **قيود قاعدة البيانات (`L330–L332`):**
   - انتهاك القيد الفريد (`UNIQUE constraint` / `Duplicate entry` / `duplicate key`) → `409` برسالة عامة غير كاشفة لبنية الجدول.
   - انتهاك المفتاح الأجنبي (`FOREIGN KEY constraint`) → `409`.
3. **التسجيل (`L334–L339`):** يسجّل الخطأ غير المتوقع عبر `Log.error` مع `url`, `method`, و `stack`.
4. **وضع التطوير والتصحيح (`!isProd && isDebug`) (`L345–L360`):**
   - إذا كان العميل يقبل HTML (`wantsHtml`): يعرض صفحة خطأ غنية عبر `renderErrorPage` (`L345–L348`).
   - لطلبات JSON: يعيد تفاصيل `message`, `exception`, `file`, `line`, وأول 10 إطارات من `trace` (`L350–L360`).
5. **وضع الإنتاج (الأمني) (`L362–L388`):**
   - يخفي جميع تفاصيل الخطأ وتتبع المكدس (Stack Traces) ومسارات الملفات لمنع تسريب المعلومات الحساسة.
   - يعيد صفحة HTML مبسّطة وآمنة لطلبات HTML (`L363–L385`)، أو `{ message: 'Not found.' | 'Server error.' }` لطلبات JSON (`L387`).

---

#### هـ. معالج الطلب الرئيسي والدوال الملحقة (`L390–L465`)

##### `handler(req, res, urlPath)` (`L391–L443`)
يعيد `true` إذا عالج الطلب، أو `false` إذا لم يطابق أي مسار (ليتيح لمعالجات أخرى مثل SSR أو الملفات الثابتة المحاولة):
1. **فرض HTTPS في الإنتاج (`L392–L405`):**
   - يفحص الترويسة `x-forwarded-proto`؛ إذا كانت `'http'` يحسب الهدف الآمن عبر `http.httpsRedirectTarget(req)` (التي تحمي من تلاعب ترويسة Host).
   - إذا فشل التحقق من الهدف يعيد `400 Bad request`؛ وإلا يعيد `301` إلى HTTPS مع ترويسة `Strict-Transport-Security`.
2. **التحديث والمطابقة مع البادئة (`L406–L409`):**
   - يستدعي `await fresh()`، ثم يتحقق أن `urlPath` يطابق `prefix` (`/api`).
   - إذا كان هناك `loadError` يرد فوراً بـ `errorResponse(loadError, req)` ويعيد `true`.
3. **مطابقة المسار (`L410–L422`):**
   - يفحص المسارات العادية أولاً ثم مسارات `isFallback` (`L413`).
   - يميّز بين عدم وجود المسار (`match === null` → يعيد `false`) وبين وجود المسار بطريقة HTTP مختلفة (`match === false` → يرد بـ `405 Method Not Allowed` ويعيد `true`).
4. **بناء الطلب وتشغيل سلسلة الوسائط والإجراء (`L423–L442`):**
   - يقرأ الجسم عبر `readBody(req)`، يستخرج `files` من `FILES_SYM` ويحذف الرمز من `body` (`L426–L428`).
   - ينشئ كائن `http.Request` مع `query` محمياً بـ `safeObjectFromEntries`، ويرفق `request.files` و `request.routeEntry` (`L429–L431`).
   - يدمج وسائط `kernel.middleware` العامة مع وسائط المسار `match.middlewares` (`L432`).
   - يحل الإجراء عبر `resolveAction(match.action, match.namespace)` (`L433`).
   - ينفّذ السلسلة تكرارياً عبر `run(i, r)` (`L434–L438`)، ويمرر قيم `params` بالترتيب إلى دالة وحدة التحكم.
   - يلتقط أي خطأ في `catch` ويمرره لـ `errorResponse` (`L439–L441`).

##### الدوال الملحقة بـ `handler` (`L444–L465`)
- **`handler.routes()` (`L444`):** تعيد قائمة المسارات المسجلة `Route.list()`.
- **`handler.ready()` (`L445`):** تعيد وعد `fresh()` لضمان اكتمال التحميل.
- **`handler.allows(req, names)` (`L448–L462`):**
  - تُستخدم لحماية ملفات أو مسارات خارجية (مثل لوحة الإدارة Admin Panel) عبر تشغيل سلسلة الوسائط (الافتراضي من `kernel.admin.middleware` أو `['auth', 'admin']`) تماماً كما تفعل المسارات.
  - تعيد `{ ok: true }` إذا كان رمز الاستجابة `< 400`، وإلا `{ status: ... }`.
- **`handler.reload()` (`L463`):** تصفّر `signature` وتستدعي `fresh()` لإجبار إعادة التحميل.
- **`fresh()` (`L464`):** تبدأ التحميل المبدئي مباشرةً عند إنشاء الخادم الخلفي، ثم تعيد `handler` (`L465`).

---

### 5. صادرات الوحدة العامة (`L468–L509`)

تجمع `module.exports` كامل أدوات الخادم المتاحة عبر `require('kreftjs/server')`:
- **التوجيه والبيانات (`L469–L476`):** `Route`, `Model`, `ModelBuilder`, `DB`, `Builder`, `raw`, `Collection`, `collect`, `Factory`, `fake`, `Seeder`, `Request`, `Response`, `response`, `noContent`, `cookieSecure`, `abort*`, الأخطاء، مولّدات UUID/ULID، `createSchema`, `setConnection`, `castIn`, `castOut`.
- **حماية CSRF والمقارنة الآمنة (`L477`):** `VerifyCsrfToken`, `csrf`, `generateCsrfToken`, `verifyCsrfToken`, `same`.
- **الخدمات المساندة (`L478–L506`):** `namespace`, `support` (`Hash`, `Str`, `Crypt`, `Log`, `Http`, `env`, ...), `Mail`/`Mailable`, `Event`/`event`, نظام الطوابير (`Job`, `Queue`, `dispatch`, `Bus`, `Batch`, ووسائط الطوابير), البث الفوري (`Broadcast`, `Realtime`), `revalidatePage`, `action`, `Notification`, `Cache`, `Redis`, `Storage`/`UploadedFile`, `Gate`, `FormRequest`/`JsonResource`, `Schedule`, `Command`, `QR`, `gc`, `mcp`/`mcp-client`, `shield`, `tenant`, `config`, `html` (التعقيم والهروب).
- **أدوات داخلية لأداة سطر الأوامر `kreftjs` (`L507–L508`):** `createBackend`, `installAlias`, `migrator`.
