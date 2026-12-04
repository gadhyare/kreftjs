# توثيق ملف `bin/build.js`

- **المسار:** [`bin/build.js`](file:///Users/gadhyare/Projects/kreftjs/bin/build.js)
- **عدد الأسطر:** 938 سطرًا (`L1–L938`)
- **الدور:** مصرّف ومُحزّم الإنتاج (`kreft build`) في إطار عمل Kreft، بدون أي اعتمادات خارجية إجبارية (يعتمد على Node.js القياسي، ويستفيد اختياريًا من `esbuild` للتصغير). يحوّل تطبيق `.kreft` إلى ملفات إنتاج سريعة ومتوافقة مع سياسة أمان محتوى صارمة (Strict CSP) عبر التصريف المسبق (AOT) للتعبيرات، تقسيم الشيفرة (`__chunks`)، تقليم مكونات Edge غير المستخدمة، حزم اعتمادات npm، وتوليد ملفات SEO وPWA و`.htaccess` وحزمة النشر `deploy/`.

---

## الهيكل الهرمي للملف

```text
bin/build.js (L1–L938)
├── الترويسة والواردات والثوابت الأساسية (L1–L53)
│   ├── isComp(f) / SERVER_DIRS / TARGETS / TARGET_LINE (L41–L47)
│   ├── stampTarget(src, target) — ختم هدف البناء داخل kreftjs.js (L48–L52)
│   └── SKIP — قائمة الاستبعاد الأمنية (L53)
├── module.exports = build(args) — خط أنابيب البناء الرئيسي (L55–L441)
│   ├── تحليل الخيارات والتحقق من المسارات وحماية المسح (L56–L97)
│   ├── تحميل .env، عزل SERVER_DIRS، واستبعاد دليل docs/ (L98–L114)
│   ├── المرحلة 1: اكتشاف وتقليم وترجمة ملفات .kreft (L116–L187)
│   ├── المرحلة 2: توليد app.js، تقسيم __chunks، التصغير/التعمية، ونسخ الأصول (L189–L331)
│   ├── المرحلة 3 و4: معالجة index.html، حزم npm، CSS، Cache Busters، SEO، PWA، .htaccess (L333–L401)
│   └── التقرير report()، مزامنة الأنواع، حزمة deploy/، والتصيير المسبق --prerender (L403–L441)
├── addCacheBusters(dist) — حقن تجزئة SHA-1 في index.html (L446–L457)
├── writeHtaccess(dist, html) — توليد قواعد Apache / Hostinger (L465–L515)
├── tsToJs(file, project) — تصريف وحدات TypeScript للمتصفح (L518–L522)
├── ترجمة ملف .kreft واحد إلى JS (L524–L620)
│   ├── compileFile(file, rel, root) (L525–L601)
│   └── loadValuesSource(values) (L604–L620)
├── التصريف المسبق للتعبيرات (AOT CSP Precompilation) (L622–L704)
│   ├── EVAL / STMT / ASSIGN (L625–L627)
│   ├── literalSample(expr) — استنتاج نوع افتراضي آمن دون تنفيذ (L631–L638)
│   ├── addFn / addHandler / addEval / addRouterTemplates (L641–L665)
│   └── STRUCTURAL & collectExpressions(template, fns) (L667–L704)
├── ماسح HTML خفيف الوزن (L706–L805)
│   ├── ENTITIES & decode(s) (L708–L716)
│   ├── scanHtml(html, on) (L717–L791)
│   └── skipElement(html, tag, i) (L794–L805)
├── مساعدات الملفات والأمان (L807–L854)
│   ├── copyCss(file, pkgDir, toDir, seen) (L809–L824)
│   ├── PUBLIC_DOTFILES & secretFile(name) (L826–L829)
│   ├── walk(dir, exclude) — المسح الآمن واستبعاد الأسرار (L830–L853)
│   └── toUrlPath(p) (L854)
├── تقليم مكونات Edge وتقسيمها الكسول (L856–L920)
│   ├── extractEdgeRefs(src) (L857–L864)
│   └── analyzeEdgeUsage(jobs, root) (L867–L920)
├── مساعدات الإخراج: indent / write / fail (L921–L926)
└── module.exports.inspectKreft(file, rel, base) — خطاف الفحص لأمر kreft check (L928–L938)
```

---

## الشرح التسلسلي التفصيلي

### 1. الترويسة والواردات والثوابت الأساسية (`L1–L53`)

- **`L1–L31`:** تعليق توثيقي يوضح جميع خيارات `kreft build` والخطوات الخمس الرئيسية للبناء (ترجمة `.kreft` مسبقًا، تحويل التعبيرات إلى دوال حقيقية بدون `eval`، تجميع الأنماط المعزولة في `app.css`، نقل السكربتات المضمّنة إلى `main.js`، ونسخ بقية الأصول).
- **`L32–L39`:** استيراد `fs` و`path` و`../kreftjs.js` (لاستخراج أدوات المصرّف الداخلية من `Kreftjs.__internal`: `expandBlocks`, `prepareTemplate`, `splitKreft`, `splitInterp`, `exactBrace`, `stripBrace`, `interpToExpr`, `quoteBraceAttrs`, `expandSelfClosing`, `scopeCss`, `hashString`, `propType`, `typeCheck`, `caseCond`, `simplePathRE`, `fnExpRE`, `forAliasRE`, `stripTypeScript`)، بالإضافة إلى `./deps.js`.
- **`isComp(f)` (`L41`):** يطابق امتدادات المكونات `.kreft` و`.kreftjs` (لدعم مشاريع الإصدارات التجريبية `0.0.x`).
- **`SERVER_DIRS` (`L42`):** مجموعة `Set` تُملأ لاحقًا بمسارات الخلفية لمنع تسرب أي شيفرة خادمية إلى `dist/`.
- **`TARGETS` (`L46`) و`TARGET_LINE` (`L47`) و`stampTarget(src, target)` (`L48–L52`):**
  - الأهداف المدعومة: `web`, `electron`, `tauri`, `desktop`, `mobile`, `harmony`, `tv`.
  - تبحث `stampTarget` عن السطر الفريد `const BUILD_TARGET = ''; ...` داخل `kreftjs.js` وتستبدله بقيمة الهدف المختار. إذا لم تجد السطر أو وجدته أكثر من مرة، توقف البناء فورًا عبر `fail()`.
  - **سبب التصميم:** أي بناء لغير الويب يُختم داخل نواة الإطار نفسها بحيث يرفض التركيب إذا فُتح في متصفح ويب عادي ويعرض رسالة توضيحية.
- **`SKIP` (`L53`):** مجموعة أسماء المجلدات والملفات المستبعدة تمامًا من المسح والنسخ (`node_modules`, `dist`, `dist-electron`, `electron`, `src-tauri`, `harmony`, `android`, `ios`, `release`, `tests`, `.kreft`, `capacitor.config.json`, `.git`, `.vscode`, `.idea`, `package.json`, `package-lock.json`, `.DS_Store`)، وذلك لحماية مشاريع الجوال وسطح المكتب وما تحويه من مفاتيح توقيع حساسة.

---

### 2. دالة البناء الرئيسية `module.exports = function build(args)` (`L55–L441`)

#### أ. تحليل الخيارات والتحقق من السلامة (`L56–L97`)
- **الخيارات المدعومة (`L56–L76`):** `--out`/`-o`، `--base`، `--url`/`--site`، `--target`/`--target=`، `--pwa`، `--no-htaccess`، `--no-seo`، `--no-minify`، `--obfuscate`، `--with-docs`، `--no-deploy`، `--verbose`، `--no-split`، `--include` (قابل للتكرار)، `--prerender` (يدعم قائمة مسارات مفصولة بفواصل)، `--urls`، ومجلد المصدر الموضعي `folder`.
- **التحققات (`L77–L97`):**
  - التحقق من أن `target` ضمن `TARGETS`، ومنع `--prerender` مع الأهداف غير الويب (`L77–L79`).
  - **حالة البناء المسبق (`L82–L85`):** إذا وُجد `.kreft-deploy` مع `public/index.html` دون `frontend/index.html`، يتوقف برسالة أنه مبني مسبقًا للإنتاج (مفيد على الاستضافات التي تشغّل `npm run build` فوق حزمة `deploy/`).
  - التأكد من وجود `index.html` في `root`، وأن `dist !== root` (`L90–L91`).
  - **حماية من المسح الكارثي (`L95–L97`):** بما أن البناء يفرّغ `dist` أولاً، يمنع أن يكون `dist` مساويًا أو حاويًا لـ `root` أو `project` أو `lay.backend` أو `lay.project` (مثل الخطأ `--out .`).

#### ب. البيئة وعزل الخلفية واستبعاد دليل `docs/` (`L98–L114`)
- يحمّل `.env` عبر `env.loadEnv(project)` لتضمين قيم `PUBLIC_*` في `app.js` كـ `Kreftjs.env`.
- **عزل الخلفية (`L102–L103`):** يضيف `server`, `app`, `routes`, `config` (في المشاريع المسطّحة) و`lay.backend` إلى `SERVER_DIRS`.
- **استبعاد دليل Kreft (`L108–L114`):** يتحقق إن كان `root/docs` يحتوي الملفات الثلاثة (`Docs.kreft`, `markdown.js`, `README.md`)؛ فإذا كان دليل التطوير الافتراضي ولم يُمرّر `--with-docs` أو `--include docs`، يُضاف `'docs/'` إلى `omitted` ويُستبعد من البناء ومن مسارات الموجه.

#### ج. المرحلة 1: اكتشاف وتقليم وترجمة ملفات `.kreft` (`L116–L187`)
- يمسح `kreftFiles` من `root` عبر `walk(root, dist)`، ويضيف قوالب الموجه الداخلية عبر `addRouterTemplates(fns)` (`L117–L124`).
- يجمع مهام الترجمة `jobs` من ملفات التطبيق ومن المجلدات الممررة عبر `--include` (`L127–L134`).
- **تقليم مكونات Edge (`L136–L137`):** يستدعي `analyzeEdgeUsage(jobs, root)` لإزالة مكونات Edge غير المستخدمة وتحديد المكونات المستخدمة في الصفحات الثانوية فقط لتحميلها كسولًا (`lazyEdgeRels`).
- **الوضع المختصر (`brief`, `L141–L143`):** في البيئات غير التفاعلية (CI أو وكلاء الذكاء الاصطناعي) وبدون `--verbose`، يُلغي شريط التقدم والجدول ويطبع سطر ملخص واحدًا لتوفير التوكنات.
- **التقاط التعبيرات المعطوبة (`L145–L147`, `L177–L185`):** يربط `onInvalidExpr` لتسجيل أي تعبير JS غير مكتمل في القوالب، ثم يعرض تحذيرًا بالملف ورقم السطر (عبر `check.js`'s `lineOf`).
- **حلقة الترجمة (`L148–L174`):**
  - **ملفات المسارات (`routes/*.kreft`, `L152–L157`):** تزيل أنواع TypeScript، تتحقق من النحو عبر `new Function('Route', src)`، وتغلفها داخل `Kreft.__routes(rel, function (Route) { ... })`.
  - **ملفات المكونات (`L158–L173`):** تستدعي `compileFile(file, rel, base)`، وتجمع `bare` و`cssImports` و`css`.
  - **تقسيم الشيفرة (Code Splitting, `L163–L170`):** إذا كان `split` مفعّلًا وكان الملف داخل `pages/` أو ضمن `lazyEdgeRels`، يُحفظ في `chunks` مع خريطة تعبيراته المستقلة `chunk.fns` ليُحمّل فقط عند زيارة الصفحة؛ وإلا يُدمج في `components` وخريطة `fns` العامة.
- إذا وُجدت أي أخطاء ترجمة (`errors.length`) يتوقف البناء بـ `fail()` (`L187`).

#### د. المرحلة 2: توليد وكتابة ملفات الإنتاج (`L189–L331`)
- يمسح `dist` ويعيد إنشاءه (`L190–L191`).
- **حقن البيانات الأساسية في `app.js` (`L193–L228`):**
  - `langInject`: ترجمات `lang.js` عبر `Kreftjs.translations(...)`.
  - `pagesInject`: مسارات الملفات الممسوحة عبر `pages.js` في `Kreftjs.__pages('pages/', ...)`.
  - `chunkFiles` و`chunksInject` (`L203–L217`): لكل chunk، يُبنى ملف JS مستقل يحتوي تعبيراته وتعريفه، ويُفحص نحويًا عبر `new Function(body)`، ويُحسب له تجزئة `sha1` من 8 محارف، وتُسجّل خريطة `{ rel: 'pages/Foo.js?v=<hash>' }` في `Kreftjs.__chunks(...)`.
  - `omitted`: يُسجّل عبر `Kreftjs.__omit(...)` ليُسقط الموجه مسارات المجلدات المستبعدة.
  - `appJs`: يجمع `envScript` و`__precompiled` (`F[key] = fn`) وتعريفات المكونات داخل IIFE.
- **التصغير والتعمية (`L229–L253`):**
  - يحمّل `esbuild` عبر `deps.loadEsbuild(root)` عند `minify` **ويتخطاه تحت Bun** (`typeof Bun === 'undefined'`) لتجنب تعليق `worker_threads` في `esbuild.transformSync` (`L230`).
  - `minifyJs` و`minifyCss`: تصغير مع `target: 'es2018'` و`legalComments: 'none'`.
  - `obfuscateJs` (`L241–L249`): عند `--obfuscate` يشفر الشيفرة بمفتاح عشوائي 16 بايت (XOR + Base64) ويغلفها بفك تشفير فوري وتنفيذ عبر `(0, eval)(_s)`.
- **التحقق والكتابة (`L255–L267`):**
  - يفحص `appJs` عبر `new Function(appJs)` (ويُبقيه سكربتًا كلاسيكيًا غير `strict` لأنه يستخدم `with`).
  - يكتب `app.js` (مع إبقاء `envLine` خارج التعمية)، ويكتب كل ملفات `chunkFiles`، ويكتب `app.css` مسبوقًا بأنماط `Kreftjs.__presetCss` حتى تتغلب أنماط التطبيق عليها.
- **نسخ الأصول وتصريف TypeScript (`L269–L295`):**
  - ينسخ جميع ملفات `root` (عدا `.kreft`, `.d.ts`, `index.html`, والمستبعدات)، ويصرّف `.ts` إلى `.js` عبر `tsToJs`، ويصغّر ملفات `.css`.
  - ينسخ الملفات غير المتعارضة من `lay.public` (إن وُجد).
- **كتابة نواة الإطار والملفات الإضافية (`L296–L331`):**
  - يختم `kreftjs.js` عبر `stampTarget(runtimeSrc, target)` ويصغّره بـ `esbuild` إن توفر.
  - يصغّر `kreftjs-native.js` ويصغّر/يعمّي `offline-auth.js` إن وُجدا في `dist/`.
  - ينسخ الملفات غير المكوّنية من مجلدات `--include`.

#### هـ. المرحلتان 3 و4: معالجة `index.html` وحزم npm وSEO وPWA و`.htaccess` والتقرير (`L333–L441`)
- **تعديل `index.html` (`L334–L359`):**
  - يعيد كتابة مسارات `../<included>/` إلى `<included>/`.
  - يستبدل `<script src="…kreftjs.js">` بـ `<script src="kreftjs.js"></script>` متبوعًا بـ `<script src="app.js"></script>` (ويفشل البناء إذا لم يُعثر على وسم `kreftjs.js`).
  - يستخرج كل وسوم `<script>` الكلاسيكية المضمّنة (ويترك `type="module"` والأنواع غير JS مثل `importmap` و`application/ld+json`) ويجمعها في ملف `main.js` واحد متوافق مع Strict CSP.
  - يحوّل روابط `<script src="….ts">` إلى `.js`.
- **تجميع حزم npm وCSS المستوردة (`L361–L387`):**
  - لكل حزمة في `bare`: يحزّمها عبر `deps.bundleSync(project, spec, { minify: true })` داخل `dist/deps/` ويضيفها إلى خريطة `importmap` (مع دمجها إن كان `index.html` يملك `importmap` خاصًا).
  - لكل ملف CSS مستورد من حزمة: ينسخه مع خطوطه وصوره عبر `copyCss` إلى `dist/vendor/<pkg>/`، ثم يحقن جميع روابط `<link rel="stylesheet">` متبوعة بـ `app.css` (`data-kreft-presets`) قبل `</head>`.
- **`--base` وCache Busters وSEO وPWA و`.htaccess` (`L388–L401`):**
  - يضبط أو يضيف `<base href="...">` مع تهريب محارف HTML.
  - يكتب `index.html`، ثم يشغّل `addCacheBusters(dist)`.
  - إذا كان `target === 'web'` و`seo` مفعّلًا: يستدعي `build-seo.applyBuildSeo` لتوليد `sitemap.xml` و`robots.txt` و`llms.txt` وإثراء وسوم `<head>`.
  - يشغّل `pwa.apply` عند `--pwa`، و`writeHtaccess` عند `htaccess`.
- **التقرير، مزامنة الأنواع، `deploy/`، و`--prerender` (`L403–L441`):**
  - `report()` (`L403–L421`): يطبع سطرًا واحدًا في وضع `brief` أو صندوقًا منسّقًا (`renderBox`) بقائمة الملفات وأحجامها بالكيلوبايت.
  - عند وجود خلفية (`withBackend`): يزامن عقد أنواع TypeScript عبر `fullstack.syncTypes` (دون شحنه إلى `dist/`)، وتكتب `writeDeploy()` مجلد `deploy/` الجاهز للرفع عبر `./deploy.js` (ما لم يُمرّر `--no-deploy`).
  - عند تفعيل `--prerender`: يجمع المسارات من `--urls` (إن وُجد) ثم يشغّل `./prerender.js` بشكل غير متزامن قبل استدعاء `report()` و`writeDeploy()`.

---

### 3. `addCacheBusters(dist)` (`L446–L457`)

- **المعاملات:** `dist` (مسار مجلد الإخراج).
- **الآلية:** يمسح وسوم `<script src="...">` و`<link href="...">` في `dist/index.html` التي تشير إلى ملفات `.js`/`.mjs`/`.css` محلية (بلا بروتوكول خارجي وبلا `?` أو `#`)، ويحسب تجزئة `SHA-1` (أول 8 محارف سداسية عشرية) لكل ملف موجود داخل `dist/` ويضيف `?v=<hash>`.
- **سبب التصميم:** منع الاستضافات ذات التخزين المؤقت الطويل (مثل Hostinger) من تقديم نسخ قديمة من `kreftjs.js` أو `app.js` بعد التحديث، مع الحفاظ على التخزين المؤقت للملفات التي لم تتغير.

---

### 4. `writeHtaccess(dist, html)` (`L465–L515`)

- **المعاملات:** `dist`، `html` (محتوى `index.html`).
- **شروط التخطي (`L466–L468`):** لا يكتب شيئًا إذا كان `<base href>` نسبيًا (مثل `./` لتطبيقات سطح المكتب) أو إذا كان للمشروع ملف `.htaccess` مخصص مسبقًا في `dist/`.
- **القواعد المولّدة (`L469–L514`):**
  1. **`mod_rewrite`:** يوسم الطلبات التي تحمل `v=<hash>` بالمتغير البيئي `KREFT_HASHED=1`، ويعيد توجيه المسارات النظيفة (بلا امتداد، ليست `/api/`، وليست ملفًا أو مجلدًا مصيّرًا مسبقًا) إلى `index.html`.
  2. **`mod_headers`:** يفرض `Cache-Control: no-cache` على `index.html`، و`public, max-age=31536000, immutable` على الملفات الموسومة بـ `KREFT_HASHED`، ويضيف ترويسات الأمان (`Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Content-Security-Policy`).
  3. **`mod_deflate`:** يفعّل الضغط للملفات النصية وJS وCSS وJSON وSVG.
  4. **`<FilesMatch>`:** يحظر الوصول إلى الملفات المخفية (باستثناء `.well-known`) وقواعد البيانات والنسخ الاحتياطية والمفاتيح والشهادات (متوافق مع Apache 2.2 و2.4).

---

### 5. `tsToJs(file, project)` (`L518–L522`)

- **المعاملات:** `file` (مسار ملف `.ts`)، `project` (جذر المشروع).
- **القيمة المرجعة:** شيفرة ESM بصيغة JavaScript.
- **الآلية:** تصرّف الملف عبر `transpileTs` (`format: 'esm'`) ثم تستبدل امتداد `.ts` بـ `.js` في جميع الواردات النسبية (`./` و`../`).

---

### 6. ترجمة ملف `.kreft` واحد إلى JavaScript (`L524–L620`)

#### `compileFile(file, rel, root)` (`L525–L601`)
- **المعاملات:** `file` (المسار المطلق)، `rel` (المسار النسبي بصيغة URL)، `root` (جذر التطبيق).
- **القيمة المرجعة:** `{ code, css, template, bare, cssImports }`.
- **الخطوات:**
  1. تقسيم الملف عبر `splitKreft(src, rel)` لاستخراج الاسم والسكربت والقالب والخصائص والأحداث والتخطيط والواردات والأنماط (`L526–L527`).
  2. تغليف السكربت في `function ($scope, $h) { with ($scope) { ... } }` وفحصه نحويًا عبر `new Function` (`L530–L531`).
  3. **ترجمة الخصائص `props` (`L534–L544`):**
     - تستخرج نوع الخاصية من `sp.propTypes` وتضيف `typeText` و`Kreftjs.__typeCheck(...)` و`required: true` للتحقق وقت التشغيل.
     - تستنتج النوع الافتراضي بشكل آمن دون تنفيذ عبر `literalSample(expr)` وتغلف القيم الافتراضية داخل دالة مصنع `function () { return (...); }` حتى تحصل كل نسخة مكون على مرجعها الخاص.
  4. **تحليل الواردات `sp.imports` (`L547–L569`):**
     - تتجاهل استيراد `kreftjs` نفسه.
     - تحوّل مسارات `.ts` النسبية إلى `.js`.
     - واردات `.kreft` تصبح مراجع مكونات في `components`.
     - واردات `.css` تُجمع في `cssImports`.
     - حزم npm (`deps.isBare(spec)`) تُضاف إلى `bare`.
     - الوحدات المحلية تُحسب لها تجزئة `SHA-1` (`version`) لكسر الكاش وتُضاف إلى `values`.
  5. **عزل الأنماط (`L572–L580`):** أي `<style scoped>` يحصل على معرف حتمي `data-s-<hashString(rel)>` ويُعالج بـ `scopeCss`.
  6. إرجاع تعريف `Kreft.__define(rel, { ... })` (`L582–L600`).

#### `loadValuesSource(values)` (`L604–L620`)
- تولّد دالة تعيد سلسلة `Promise` تستدعي `Kreftjs.__import(url)` عند أول استخدام للمكون.
- تحلّ الروابط المحلية نسبةً إلى `document.baseURI` (مع `?v=<hash>` إن وُجد)، وتدعم الاستيراد الافتراضي، واستيراد فضاء الأسماء (`* as x`)، والاستيراد المسمّى مع إعادة التسمية (`{ a, b as c }`).

---

### 7. التصريف المسبق للتعبيرات لتوافق CSP (`L622–L704`)

- **قوالب الدوال (`L625–L627`):**
  - `EVAL(expr)` ← `['$s', 'with($s){return(' + expr + ')}']`
  - `STMT(expr)` ← `['$s,$event,$args', 'with($s){' + expr + '}']`
  - `ASSIGN(expr)` ← `['$s,$v', 'with($s){' + expr + '=$v}']`
  - يستخدم وقت التشغيل في المتصفح نفس المفتاح الدقيق `params + '\u0000' + code` للبحث في `Kreftjs.__precompiled`؛ وبذلك يعمل التطبيق بلا أي `eval` أو `new Function` في المتصفح.
- **`literalSample(expr)` (`L631–L638`):** تستنتج نوع القيمة الحرفية (رقم، منطقي، نصي، دالة) نصيًا فقط عبر تعبيرات نمطية، **دون تنفيذ التعبير أبدًا** لحماية جهاز المطوّر أثناء `kreft build` أو `kreft check` من أي شيفرة خبيثة داخل `prop x = ...`.
- **`addFn(fns, [params, code], shown)` (`L642–L654`):** تمنع التكرار، وتفحص النحو بـ `new Function`؛ وإذا فشل الفحص تحاول إزالة أنواع TypeScript بـ `stripTypeScript` وإعادة الفحص؛ وإن فشل مجددًا تستدعي خطاف `onInvalidExpr`.
- **`addHandler(fns, expr)` (`L655–L659`):** تميّز بين مرجع دالة/تعبير دالة (`EVAL`) وبين جملة أحداث (`STMT`).
- **`addEval(fns, expr)` (`L660`):** تختصر إضافة تعبير تقييم.
- **`addRouterTemplates(fns)` (`L662–L665`):** تصرّف مسبقًا تعبيرات الموجه المدمجة (`href`, `classes`, `navigate($event)`).
- **`STRUCTURAL` (`L667`) و`collectExpressions(template, fns)` (`L669–L704`):**
  - تستدعي `prepareTemplate(template)` ثم تمرّر الناتج إلى `scanHtml`.
  - تعالج كل سمة حسب نوعها: `k-match` (مع تتبع المصفوفة `subjects`)، `k-case` (عبر `caseCond`)، `:attr`/`k-bind`، `@event`/`k-on:`، `k-if`/`k-elif`/`k-key`، `k-each` (استخراج مصدر التكرار عبر `forAliasRE`)، `k-model` (إضافة كل من `EVAL` و`ASSIGN`)، التوجيهات غير البنيوية (`k-show`, `k-text`, `k-html`, والتوجيهات المخصصة)، والسمات العادية المحتوية على `{...}`.
  - في العقد النصية (`text(t)`, `L696–L702`): تفكك الاستيفاءات عبر `splitInterp` وتبني دالة بصيغة `['$s,$d', 'with($s){return ...}']`.

---

### 8. ماسح HTML خفيف الوزن (`L706–L805`)

- **`ENTITIES` (`L708–L709`) و`decode(s)` (`L710–L716`):** تفك ترميز الكيانات المسماة الشائعة والكيانات الرقمية العشرية والست عشرية (`&#...;`, `&#x...;`) مع التحقق من حدود Unicode (`0x10ffff`).
- **`scanHtml(html, on)` (`L717–L791`):**
  - تحاكي سلوك محلل HTML في المتصفح دون الحاجة لمكتبة DOM خارجية.
  - تتخطى التعليقات `<!-- ... -->` ووسوم الإغلاق، وتحلل وسوم الفتح وسماتها (بإشارات اقتباس مزدوجة أو مفردة أو بدون اقتباس).
  - تحترم السمة `k-skip` فتتخطى العنصر ومحتواه كاملًا عبر `skipElement` (لعرض أمثلة الشيفرة المحتوية على `{ }`).
  - تعامل `<script>` و`<style>` كنص خام لا يُصرّف، وتُسقط السطر الجديد الأول بعد `<pre>` و`<textarea>` و`<listing>` تمامًا كما تنص مواصفة HTML5 (`dropNewline`).
- **`skipElement(html, tag, i)` (`L794–L805`):** تتقدم حتى وسم إغلاق `<tag>` المطابق مع عدّ التداخل (`depth`) للعناصر من نفس الاسم.

---

### 9. مساعدات الملفات والأمان (`L807–L854`)

- **`copyCss(file, pkgDir, toDir, seen)` (`L809–L824`):**
  - تنسخ ملف CSS من حزمة npm وتتابع بشكل تكراري (مع حماية من الحلقات عبر `seen`) كل مراجع `url(...)` و`@import` المحلية (متجاهلة `data:`, `http:`, `https:`, `//`, `#`).
  - تتحقق أن كل ملف تابع يقع داخل `pkgDir` (`dep.startsWith(pkgDir + path.sep)`) لمنع تسرب ملفات خارج الحزمة.
- **`PUBLIC_DOTFILES` (`L826`) و`secretFile(name)` (`L827–L829`):**
  - تستثني `.well-known` و`.htaccess` و`.nojekyll` فقط من قاعدة حجب الملفات المخفية، وتحجب `.sql`, `.bak`, `.dump`, `.key`, `.pem`, `.crt`, `.p12`, `.pfx` وملفات Docker وComposer وملفات القفل (`pnpm-lock`, `yarn.lock`, `bun.lockb`).
- **`walk(dir, exclude)` (`L830–L853`):**
  - تمسح المجلد تكراريًا وتستبعد بشكل صارم:
    1. عناصر `SKIP` وأي اسم يبدأ بـ `.kreft-`.
    2. مجلد أو رابط رمزي باسم `storage`.
    3. ملفات قواعد البيانات (`.db`, `.sqlite*`, `-wal`, `-shm`)، ملفات التكوين (`kreftjs.config.json`, `kreft.config.json`, `electron.config.*`, `tauri.config.*`)، ومجلد `database/`.
    4. مسار الإخراج `exclude` ومجلدات الخادم `SERVER_DIRS`.
    5. جميع ملفات `.env` و`.env.*`.
    6. ملفات `secretFile(entry.name)` ومواد التوقيع (`keystore.properties`, `.jks`, `.keystore`).
    7. الروابط الرمزية التي تشير إلى مجلدات (لمنع الحلقات اللانهائية أو الهروب خارج الجذر).
- **`toUrlPath(p)` (`L854`):** توحّد فواصل المسارات إلى `/` على جميع أنظمة التشغيل.

---

### 10. تقليم مكونات Edge وتقسيمها الكسول (`L856–L920`)

- **`extractEdgeRefs(src)` (`L857–L864`):** تستخرج جميع إشارات مكونات Edge من أي نص سواء بصيغة الوسم `<edge-top-bar>` (وتحولها إلى `EdgeTopBar`) أو بالمعرف البرمجي `EdgeTopBar`.
- **`analyzeEdgeUsage(jobs, root)` (`L867–L920`):**
  - تفهرس كل ملفات `components/edge/Edge*.kreft`. إذا لم يوجد أي منها، تعيد `jobs` كما هي.
  - تبني دالة التوسيع العابر `expand(seed)` (بحث بالعرض BFS) لتتبع اعتمادات مكونات Edge بعضها على بعض.
  - تجمع البذور من `index.html` (مع حذف أسطر التسجيل القديمة `.component('Edge...', ...)` حتى لا تُعطّل التقليم، `L895`) ومن جميع ملفات التطبيق الأخرى:
    - الإشارات القادمة من `index.html` أو التخطيطات أو المكونات أو الصفحات الرئيسية (`Home*` / `Index*`) تدخل في `eagerSeeds` و`allSeeds`.
    - الإشارات القادمة حصريًا من الصفحات الثانوية (`pages/*.kreft` عدا `Home*` و`Index*`) تدخل في `allSeeds` فقط.
  - **النتيجة (`L912–L919`):**
    - أي مكون Edge ليس ضمن `allUsed` يُحذف نهائيًا من البناء (`prunedEdgeCount++`).
    - أي مكون Edge مستخدم في `allUsed` وليس في `eagerUsed` يُضاف إلى `lazyEdgeRels` ليُفصل في ملف chunk كسول بدلاً من تضخيم `app.js`.

---

### 11. مساعدات الإخراج وخطاف `inspectKreft` (`L921–L938`)

- **`indent(s)` (`L921`):** تضيف مسافتين لكل سطر غير فارغ لتنسيق الكود المولّد.
- **`write(dir, name, content)` (`L922`):** تكتب ملفًا داخل `dir`.
- **`fail(msg)` (`L923–L926`):** تطبع رسالة الخطأ على `stderr` وتنهي العملية برمز `1`.
- **`module.exports.inspectKreft(file, rel, base)` (`L930–L938`):**
  - واجهة الفحص التي يستدعيها أمر `kreft check` لاختبار ملف `.kreft` واحد بنفس منطق `kreft build` دون كتابة أي ملفات على القرص.
  - تعترض التعبيرات غير الصالحة عبر `onInvalidExpr`، وتستدعي `compileFile` و`collectExpressions` داخل `try/finally` (لإعادة ضبط `onInvalidExpr = null`)، وتعيد مصفوفة `invalid` بالأخطاء التي قد تفشل في المتصفح.
