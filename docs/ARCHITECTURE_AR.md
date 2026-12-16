# الدليل المعماري والاستثماري الشامل لإطار العمل KreftJS

هذا المستند يجمع بين **الرؤية التنفيذية والاستثمارية** الموجهة للشركات والمستثمرين، وبين **التشريح الهندسي العميق** للأكواد الرئيسية الموجه للمساهمين والمطورين في إطار العمل **KreftJS** (`v0.1.19`).

### الفهرس

- [1. الملخص التنفيذي والقيمة الاستثمارية (للشركات والمستثمرين)](#1-الملخص-التنفيذي-والقيمة-الاستثمارية-للشركات-والمستثمرين)
- [2. الفلسفة التصميمية والمعمارية العامة ونظام التشجير](#2-الفلسفة-التصميمية-والعمارية-العامة-ونظام-التشجير)
- [3. محرك المتصفح (`kreftjs.js`) — تشريح الطبقات الداخلية](#3-محرك-المتصفح-kreftjsjs--تشريح-الطبقات-الداخلية)
- [4. أداة سطر الأوامر وخادم التطوير (`bin/`)](#4-أداة-سطر-الأوامر-وخادم-التطوير-bin)
- [5. نظام البناء للإنتاج (`bin/build.js`)](#5-نظام-البناء-للإنتاج-binbuildjs)
- [6. الخادم الخلفي (`server.js` و `bin/backend/`)](#6-الخادم-الخلفي-serverjs-و-binbackend)
- [7. دليل المساهم العملي وسير العمل الهندسي](#7-دليل-المساهم-العملي-وسير-العمل-الهندسي)

---

# 1. الملخص التنفيذي والقيمة الاستثمارية (للشركات والمستثمرين)

## 1.1 لماذا KreftJS؟ (المشكلة والحل)

تواجه فرق الهندسة والشركات اليوم تضخماً مكلفاً في تعقيد بناء التطبيقات الحديثة: إطار للواجهة، وأداة تجميع منفصلة، وإطار للخادم الخلفي، وقاعدة كود مختلفة للهواتف، ومشروع مستقل لسطح المكتب، وسلسلة تبعيات `node_modules` ضخمة معرضة للثغرات الأمنية.

يقدّم **KreftJS** بديلاً هندسياً جذرياً: **إطار عمل موحّد، خفيف الوزن، وآمن افتراضياً** يمكّن فريقاً صغيراً من بناء ونشر تطبيقات الويب، الهواتف (iOS / Android / HarmonyOS)، وسطح المكتب (Electron / Tauri)، مع خادم خلفي متكامل بأسلوب Laravel، من **قاعدة كود واحدة بلغة `.kreft` المقروءة**.

> [!IMPORTANT]
> **القيمة الجوهرية للمستثمر والشركات:** تقليص زمن إطلاق المنتجات (Time-to-Market) وتكلفة الصيانة عبر توحيد المكدس التقني بالكامل في أداة واحدة بدون تبعيات في المتصفح، مع جاهزية كاملة للأمان المؤسسي (CSP الصارم) وتكامل أصيل مع وكلاء الذكاء الاصطناعي.

## 1.2 مؤشرات تقنية رئيسية (KPIs)

| المؤشر | القيمة الفعلية في الكود | الأثر التجاري والهندسي |
| :--- | :--- | :--- |
| **تبعيات محرك المتصفح** | **0 تبعيات خارجية** (`kreftjs.js`) | صفر مخاطر سلسلة إمداد في الواجهة، وتحميل فوري بوسم `<script>` واحد. |
| **حجم المحرك الأساسي** | `10,550` سطر موثق ومقسّم | يشمل التفاعلية، مترجم `.kreft`، مزيل TypeScript، الموجه، المتاجر، API، وi18n/RTL. |
| **وحدات الخادم الخلفي** | **+35 وحدة** في `bin/backend/` | ORM، هجرات، طوابير، WebSockets، مصادقة 2FA/CSRF، بث فيديو، وخادم MCP. |
| **المنصات المدعومة** | **6 منصات** من نفس الكود | Web · Android · iOS · HarmonyOS · Electron · Tauri · Expo الأصلي (بالإضافة لـ Laravel PHP/Rust/Go & WordPress). |
| **الاختبارات الآلية** | **+88 ملف اختبار (780+ اختبار)** (`npm test`) | تغطية شاملة للأمان، الأداء، الذاكرة، البناء، تكاملات Laravel، والمنصات عبر مشغّل Node القياسي. |
| **الترخيص التجاري** | **Elastic License 2.0** | حر للشركات والمطورين لبناء وبيع تطبيقاتهم، مع حماية الإطار من استغلاله كخدمة مُدارة منافسة. |

## 1.3 المزايا التنافسية (Competitive Moat)

1. **التكامل الصفري مع الأنظمة القائمة (Zero-Build Adoption)**: عبر أمر `kreft init` واحد، يمكن إدخال KreftJS داخل أي مشروع **Laravel** (بلغة PHP أو Rust أو Go — مع أعلام `--vendor` و`--auth`) أو **WordPress** قائم دون Composer أو Vite أو إعادة بناء، إلى جانب مترجم **Expo الأصلي** لتطبيقات React Native دون WebView.
2. **الأمان المؤسسي من اليوم الأول**:
   - نظام البناء `kreft build` يولّد تطبيقات خالية تماماً من `eval` و `new Function` للعمل تحت سياسة **CSP صارمة**.
   - بوابة أمان الحزم `kreft add` (`bin/security/`) تفحص التراخيص والثغرات وTyposquatting قبل تثبيت أي حزمة npm.
   - حماية مدمجة ضد XSS وCSRF وPrototype Pollution (`safe-json.js`) وPath Traversal وتشفير `scrypt`.
3. **مصمم لعصر وكلاء الذكاء الاصطناعي (AI-Native)**:
   - لغة `.kreft` المختصرة توفر عدداً كبيراً من التوكنات مقارنة بـ React/Next.js (مُقاس في `bench/tokens/`).
   - يتضمن خادم **MCP** مدمج (`kreft mcp`) ومخرجات `--json` في أوامر `kreft make:*` ودليل `AGENTS.md` تلقائي لكل مشروع جديد.
4. **دعم عربي وRTL أصيل**: دعم مدمج للاتجاهين (`$dir()`, `isRtl()`) وتنسيق الأرقام والعملات والتواريخ، مع كتب وتوثيق رسمي باللغتين العربية والإنجليزية.

![مقارنة KreftJS بالأطر الأخرى — الكفاءة والحجم وتقليل التعقيد](assets/kreft-comparison.png)

## 1.4 فرص الشراكة والاستثمار (Business & Ecosystem Roadmap)

- **دعم مؤسسي وتراخيص تجارية (Enterprise Support & SLA)**: للشركات التي تبني منتجات حرجة على KreftJS وتحتاج دعماً مخصصاً وتدقيقاً أمنياً.
- **حزم واجهات ومكونات احترافية (Pro UI Kits & Templates)**: لوحات تحكم، متاجر إلكترونية، وتطبيقات هواتف جاهزة مبنية بـ `.kreft`.
- **منصة استضافة مُدارة (Kreft Cloud)**: استغلال حزمة `deploy/` المدمجة لتوفير نشر بضغطة زر (مُحميّة حصرياً بموجب Elastic License 2.0).
- **التدريب والاعتماد**: برامج تأهيل للمطورين والشركات في الشرق الأوسط والعالم العربي والعالم.

---

# 2. الفلسفة التصميمية والمعمارية العامة ونظام التشجير

## 2.1 الأركان الثلاثة وتدفق البيانات

يتكون KreftJS من ثلاثة أركان متكاملة تعمل بتناغم تام دون الحاجة لتجميع معقد في التطوير:

![الشكل 1: المعمارية الشاملة لإطار العمل KreftJS — الأركان الثلاثة والمنصات](diagrams/fig1-overview.png)

| الركن | نقطة الدخول | الحجم التقريبي | المسؤولية الأساسية |
| :--- | :--- | :--- | :--- |
| **1. محرك المتصفح (Runtime)** | `kreftjs.js` | `10,550` سطر | التفاعلية، مترجم `.kreft`، مزيل TypeScript، مترجم الـ DOM، المكونات، الموجه، المتاجر، API، التحقق، i18n، وDevTools. |
| **2. أداة سطر الأوامر (CLI)** | `bin/kreftjs.js` | `1,508` سطر (+ وحدات `bin/`) | توجيه الأوامر، `kreft new`، خادم التطوير `kreft dev`، خادم الإنتاج `kreft serve`، وأدوات الفحص والأمان والمنصات. |
| **3. نظام البناء (Build)** | `bin/build.js` | `938` سطر | الترجمة المسبقة AOT، توليد الدوال المتوافقة مع CSP، تقسيم الصفحات، تجميع CSS، الختم بالمنصة، والتصيير المسبق. |
| **4. الخادم الخلفي (Backend)** | `server.js` ← `bin/backend/index.js` | `507` سطر (+ `~35` وحدة) | استقبال طلبات `/api/*`، إعادة التحميل التلقائي في التطوير، الوسيطات، المتحكمات، الـ ORM، الهجرات، والطوابير. |

## 2.2 نظام التشجير الهرمي لهيكل المستودع

لفهم مكان كل ملف عند المساهمة أو المراجعة، يوضح المخطط الشجري التالي التوزيع الهرمي الكامل لمستودع `kreftjs`:

![الشكل 2: نظام التشجير الهرمي لهيكل مستودع KreftJS](diagrams/fig2-repo-tree.png)

```text
kreftjs/
├── kreftjs.js              ← المحرك الرئيسي للمتصفح (10,550 سطر — المصدر الوحيد للحقيقة)
├── kreftjs.mjs             ← نسخة ESM مُولَّدة آلياً عبر `node bin/esm.js` (لا تعدّل يدوياً)
├── kreftjs.d.ts            ← تعريفات TypeScript للواجهة
├── server.js / server.d.ts ← نقطة دخول الخادم الخلفي: require('kreftjs/server')
├── bin/
│   ├── kreftjs.js          ← موزع الأوامر الرئيسي + devServer (kreft dev / serve)
│   ├── build.js            ← نظام البناء المسبق AOT وتوليد دوال CSP
│   ├── artisan.js          ← أوامر التوليد والهجرات (make:*, migrate, route:list...)
│   ├── db.js / db-api.js   ← محركات SQLite / MySQL / PostgreSQL وواجهة الجداول
│   ├── security/           ← بوابة أمان الحزم (typosquat, trust, scan, policy)
│   ├── desktop/            ← محولات Electron و Tauri والتحقق من الإعدادات
│   ├── integrations/       ← تكاملات Laravel و WordPress و 7 منصات BaaS
│   └── backend/            ← نواة الخادم الخلفي (+35 وحدة: http, query, model, queue...)
├── tools/                  ← عميل Hot Reload، لوحة DevTools، وإضافة Vite
├── templates/              ← قوالب المشاريع الجديدة (templates/app/ + AGENTS.md)
├── editors/                ← إضافات التلوين والإكمال لـ VS Code, Zed, Sublime, JetBrains, Vim
├── test/                   ← أكثر من 88 ملف اختبار آلي (780+ اختبار، node --test)
├── bench/                  ← اختبارات الأداء وتوفير التوكنات لوكلاء الذكاء الاصطناعي
└── docs/ & book/           ← الأدلة الرسمية والكتب العربية والإنجليزية (.md و .docx)
```

---

# 3. محرك المتصفح (`kreftjs.js`) — تشريح الطبقات الداخلية

يُكتب المحرك كاملاً داخل IIFE (`(function (global) { 'use strict'; ... })`) ويُصدّر `Kreftjs` واختصاره `Kreft`، بالإضافة إلى `module.exports = Kreftjs` عند تحميله في Node.js (وهو ما يسمح لـ `bin/build.js` و `bin/ssr.js` باستيراده مباشرة وإعادة استخدام دوال الترجمة عبر `Kreftjs.__internal`).

## 3.1 خريطة الأقسام الدقيقة في `kreftjs.js`

| القسم | نطاق الأسطر | الوظيفة الهندسية |
| :--- | :--- | :--- |
| التوافقية والأدوات المساعدة | `L1–L117` | Polyfills لمتصفحات الهواتف القديمة (`fromEntries`, `flat`, `flatMap`, `matchAll`)، `getPath` المحمية بـ `BAD_PATH_KEYS`، `safeCall`، `looseEqual`. |
| **محرك التفاعلية** | `L118–L512` | `ReactiveEffect`، `targetMap`، `track`/`trigger`، `reactiveHandlers`، `arrayInstrumentations`، `ref` (`signal`)، `computed` (`derived`)، `readonly`. |
| **نطاقات التأثير** | `L513–L553` | `EffectScope` و `onScopeDispose` لإيقاف كل التأثيرات والمراقبات معاً عند إزالة المكون أو الكتلة. |
| **المجدول (Scheduler)** | `L554–L743` | `queueJob`، `queuePostJob`، `flushJobs`، `nextTick` لتجميع التحديثات في Microtask واحدة. |
| المراقبة والتدويل | `L744–L1096` | `watch` / `watchEffect` (`L744`)، التدويل i18n واتجاه RTL وتنسيق الأرقام والعملات والتواريخ (`L882`). |
| **محرك التعبيرات وSEO** | `L1097–L1474` | `compileFn`، `precompiled`، `walkPath`، `evaluate`، `invokeHandler`، `assign`، و `applySEO` (`L1265`). |
| **مترجم الـ DOM والتوجيهات** | `L1475–L4324` | `compile`، `analyzeNode`، `pipes`، `propTypes`، `{ expr }`، السمات، الأحداث وإيماءات اللمس، `k-model`، `rowPlans`، `k-match`، `k-if`، `k-each`، `<slot>`، `k-animate`، `keep`، `<kreft-view>`، `<kreft-wait>`، `<kreft-portal>`. |
| **المكونات والتطبيق** | `L4325–L5664` | `resolveComponent`، `prepareTemplate`، `createCtx`، `setupComponent`، `share`/`receive`، كشف المنصة (`BUILD_TARGET`)، و `Kreftjs.app`. |
| المتاجر والبيانات والاتصال | `L5665–L6779` | `store`، `saved`، `api`، `realtime` (WebSocket/SSE)، `actions` (Server Actions)، `load`، `bus`، و `lazy`. |
| **لغة `.kreft` ومزيل TS** | `L6780–L7887` | الماسح الدلالي (`L6920`)، `stripTypeScript` بـ 13 مرحلة (`L7046`)، `parseKreftScript` (`L7446`)، و `resolveImports` (`L7841`). |
| الثيم والقوالب والموجه | `L7888–L9181` | `theme`، `render`، الموجه `router` وملفات المسارات `routes/web.kreft` (`L8464–L9181`). |
| التحقق والجداول وDevTools | `L9182–L10001` | `validate`، `table`، `selection`، `hotUpdate` و `devtools` (`L9648`)، تصدير `Kreftjs` و `Kreftjs.__internal`. |

## 3.2 محرك التفاعلية الدقيق وتحديث الـ DOM المباشر

![الشكل 3: دورة محرك التفاعلية وتحديث الـ DOM المباشر في kreftjs.js](diagrams/fig3-reactivity.png)

### 3.2.1 الفئة `ReactiveEffect` وخريطة التبعيات `targetMap` (`L138–L248`)
- كل تحديث في الواجهة أو قيمة مشتقة ملفوف في `ReactiveEffect` يحمل `id` تصاعدياً (`effectUid++`) ومصفوفة `deps`.
- عند كل تشغيل `effect.run()`، تُمسح التبعيات القديمة عبر `cleanupEffect(this)` قبل إعادة التنفيذ لضمان عدم استمرار الفروع الشرطية غير النشطة في إطلاق تحديثات.
- تخزن التبعيات في `targetMap = new WeakMap()` ببنية `WeakMap<Object, DepsByKey>` (و`DepsByKey` كائن صغير بلا نموذج يربط كل مفتاح بـ `Set<ReactiveEffect>`)؛ ما يسمح لجامع القمامة بتحرير الذاكرة تلقائياً عند التخلص من الكائنات.
- تعالج `trigger(target, key, type)` الإضافات والحذف (`ITERATE_KEY` و `length`) وتقلّص المصفوفات، وتمنع التأثير من إعادة تشغيل نفسه (`effect === activeEffect`).

### 3.2.2 وكيل `Proxy` ومعالجة المصفوفات (`L250–L360`)
- **التغليف الكسول (Lazy Proxying)**: لا يُغلَّف الكائن الفرعي بـ `Proxy` إلا عند قراءته فعلياً (`L299`)، وتُستثنى عقد الـ DOM و `Date` و `Map`.
- **أدوات المصفوفات (`arrayInstrumentations`)**: دوال البحث (`includes`, `indexOf`, `lastIndexOf`) تعيد المحاولة بالـ `toRaw` إذا لم تعثر على الـ Proxy؛ بينما دوال التعديل (`push`, `pop`, `splice`, `sort`...) توقف التتبع مؤقتاً عبر `pauseTracking()` / `resetTracking()` لمنع حلقات `.length` اللانهائية.

### 3.2.3 نطاقات التأثير (`EffectScope`) والمجدول (`Scheduler`, `L513–L743`)
- كل مكون أو كتلة `k-if` / `k-each` تنشئ `EffectScope` مرتبطاً بالأب. استدعاء `scope.stop()` يوقف الأبناء وكل التأثيرات والمؤقتات دفعة واحدة.
- يجمع المجدول التحديثات في `Promise.resolve().then(flushJobs)` مع منع التكرار بزمن **$O(1)$** عبر `job.queued`، وترتيب المهام حسب `job.id` لتحديث **الأب قبل الابن**، وحماية ضد التكرار اللانهائي عند حد **100** دورة.

## 3.3 محرك التعبيرات والأمان (`L1097–L1264`)

1. **منع تلوث النماذج**: `FORBIDDEN_EXP_RE` يرفض أي تعبير يحتوي على `constructor` أو `__proto__` أو `prototype`.
2. **المسار السريع الخالي من `eval` (`walkPath`)**: المسارات البسيطة مثل `user.profile.name` تُقرأ مباشرة دون `new Function` — سريعة ومتوافقة مع CSP افتراضياً.
3. **جدول `precompiled` و `fnCache`**: في الإنتاج تُستخدم الدوال الجاهزة من `precompiled` (المولّدة أثناء `kreft build`)، وتُخلى أقدم الدوال من `fnCache` عند تجاوز `3000` دالة.

## 3.4 مترجم الـ DOM المباشر وخوارزمية `k-each` (`L1475–L4324`)

- **تطبيع القالب (`prepareTemplate`, `L4656`)**: `expandSelfClosing` للوسوم المخصصة، `expandBlocks` لتحويل `{if}`/`{elif}`/`{else}`/`{for ... key ... animate ...}`/`{empty}` إلى `<template k-if>` و `<template k-each>`، و `quoteBraceAttrs` لحماية سمات SVG الحساسة.
- **التحليل المسبق (`analyzeNode`, `L1533`)**: يفحص قالب الصف مرة واحدة ويخزّن أعلام `hasK`, `needAttrs`, `hasAnim`, `brace` لتجنب إعادة قراءة سمات DOM عند تكرار آلاف الصفوف.
- **خوارزمية `k-each` بالمفاتيح (`L3376–L3627`)**:
  - مسار سريع لاستخراج المفتاح (`keyDirect`) عبر `walkPath` بدون إنشاء Proxy لكل صف.
  - مسح شامل فائق السرعة (`clearAllListBlocks`) باستخدام `parent.textContent = ''` عند إفراغ قائمة تملك الحاوية (>16 عنصر).
  - **خوارزمية أطول سلسلة متزايدة (LIS)** في `stayMask()` (`L3391`) بزمن $O(n \log n)$ باستخدام `Int32Array` و `Uint8Array` لتثبيت العناصر المرتبة في مكانها دون تحريكها في الـ DOM، مع دعم حركات FLIP عبر `getBoundingClientRect()`.

## 3.5 دورة حياة المكونات ووكيل السياق `createCtx` (`L4325–L5364`)

يبحث `createCtx(instance)` (`L4705`) عند قراءة أي اسم داخل القالب بالترتيب التالي:
`setupState` ← `data` ← `opts` ← `props` (للقراءة فقط) ← `publicGetters` (`$el`, `$props`, `$refs`, `$t`, `$dir`, `env`, `abort`...) ← `globals` ← `Kreftjs`.

## 3.6 مترجم لغة `.kreft` ومزيل TypeScript بلا تبعيات (`L6780–L7887`)

- **مزيل TypeScript (`stripTypeScript`, `L7149–L7444`)**: يعمل بـ **13 مرحلة** بعد تقنيع النصوص والتعليقات (`__KREFT_LIT_N__`) مع الحفاظ على أرقام الأسطر، ويحوّل حتى `enum` إلى كائن JavaScript ثنائي الاتجاه في وقت التشغيل.
- **مترجم الشيفرة (`parseKreftScript`, `L7447–L7824`)**: يحوّل كلمات Kreft (`state`, `derive`, `action`, `saved`, `load`, `watch ... after ... at most ...`, `when`, `every`, `after`, `shared`, `receive`, `layout`, `title`, `middleware`) إلى استدعاءات `$h.*`، ويكشف تلقائياً وجود `await` لتحويل الدالة إلى `async`.

---

# 4. أداة سطر الأوامر وخادم التطوير (`bin/`)

## 4.1 موزع الأوامر الرئيسي (`bin/kreftjs.js`)

- **التحميل الكسول (`commands`, `L46–L127`)**: كل أمر يستدعي وحدته فقط عند التشغيل، ما يبقي زمن بدء CLI فورياً.
- **تفعيل `--gc` التلقائي (`L30–L41`)** وحماية المجلد المحذوف (`bin/guard.js`).
- **مخرجات `--json` للوكلاء الأذكياء (`runMakeJson`, `L154–L180`)** لجميع أوامر `kreft make:*`.
- **الأوامر المخصصة**: تحميل تلقائي لأوامر المشروع في `app/Console/Commands` عبر `bin/artisan-more.js`.

## 4.2 خادم التطوير والإنتاج (`devServer`, `bin/kreftjs.js:L693–L1416`)

1. فصل `frontend/` عن `backend/` عبر `bin/layout.js` والتحقق من صلاحية المشروع عبر `bin/project-check.js`.
2. تحميل `.env` وحقن `PUBLIC_*` فقط في المتصفح (`window.__KREFT_ENV__`).
3. الاتصال بقاعدة البيانات (`bin/db.js`: SQLite / MySQL / PostgreSQL)، وتشغيل الهجرات والبذر تلقائياً في `kreft dev`، وفحص إعدادات الإنتاج الصارم (`bin/production.js`) في `kreft serve`.
4. تشغيل عامل الطوابير (`queue.workOne`) والمجدول (`startScheduler`) في الخلفية، ونقطة فحص الصحة `GET /up`.
5. حل حزم npm في المتصفح عبر `/__kreft/npm/*` (`bin/deps.js`)، وتحديث المكونات الحية عبر SSE Hot Reload (`tools/dev-client.js`) مع الحفاظ على حالة التطبيق.

## 4.3 بوابة أمان حزم npm (`bin/add.js` و `bin/security/`)

قبل تثبيت أي حزمة عبر `kreft add`، تمر بسلسلة فحص تشمل: موثوقية الناشر (`trust.js`)، كشف الأسماء المزيفة (`typosquat.js`)، فحص التراخيص والثغرات وسكريبتات التثبيت الخطرة (`scan.js`, `rules.js`, `policy.js`).

---

# 5. نظام البناء للإنتاج (`bin/build.js`)

![الشكل 4: خط أنابيب نظام البناء المسبق AOT وتوافق CSP الصارم](diagrams/fig4-build-pipeline.png)

## 5.1 المراحل الخمس للبناء المسبق (AOT)

1. **إعادة استخدام دوال المحرك (`Kreftjs.__internal`)**: يستورد `bin/build.js` نفس دوال التحليل والترجمة من `kreftjs.js` لضمان تطابق التطوير والإنتاج بنسبة 100%.
2. **حماية الأسرار والملفات الحساسة**: يستبعد `SERVER_DIRS` و `SKIP` (مثل `android/`, `ios/`, `src-tauri/`, `backend/`) من الوصول إلى `dist/`.
3. **توافق CSP الصارم بلا `eval`**: يستخرج كل تعبير في القوالب ويحوّله إلى دوال حقيقية داخل `Kreftjs.__precompiled`.
4. **تقسيم الكود (`__chunks`) وتجميع CSS**: كل صفحة في `pages/` تصبح ملفاً مستقلاً يُحمّل عند الزيارة، وتُجمع كل الأنماط المعزولة في `app.css`.
5. **ختم المنصة (`stampTarget`, `L46–L52`)**: يكتب `BUILD_TARGET` داخل `kreftjs.js` المبني (`web`, `electron`, `tauri`, `mobile`, `harmony`, `tv`) لمنع تشغيل تطبيقات المنصات الأصلية داخل متصفح عادي.

## 5.2 مخرجات النشر المتقدمة

- `--prerender` (`bin/prerender.js`): توليد صفحات HTML جاهزة لمحركات البحث باستخدام `jsdom`.
- `--pwa` (`bin/pwa.js`): توليد `manifest.webmanifest` و `sw.js` للعمل دون اتصال.
- `deploy/` (`bin/deploy.js`): حزمة نشر كاملة (`public/` + `backend/` + `package.json`) جاهزة للرفع على أي خادم Node.js.

---

# 6. الخادم الخلفي (`server.js` و `bin/backend/`)

![الشكل 5: شجرة الخادم الخلفي ودورة حياة طلب API](diagrams/fig5-backend-flow.png)

## 6.1 محرك الطلبات والمسارات (`bin/backend/index.js`, `507` سطر)

- **`installAlias` ومرونة `MissingController` (`L29–L54`)**: يتيح `require('kreftjs/server')` ودعم TypeScript المباشر؛ وإذا فُقد ملف Controller لا ينهار كامل الـ API بل يُعيد `MissingController` تحذيراً واضحاً لمسارات ذلك المتحكم فقط.
- **إعادة التحميل الساخن (`fresh` / `load`, `L135–L179`)**: يراقب تغيرات `app/` و `routes/` في التطوير ويعيد تحميل المسارات والقنوات وServer Actions تلقائياً.
- **قراءة الجسم والأمان (`readBody`, `isInsideDir`, `SECURITY_HEADERS`)**:
  - قراءة JSON عبر `bin/safe-json.js` لإسقاط `__proto__`، وحد حجم `MAX_BODY_KB` (5MB افتراضياً)، وتفكيك `multipart/form-data`.
  - منع Path Traversal في حل الوسيطات والمتحكمات عبر `isInsideDir()`.
  - إضافة رؤوس الأمان تلقائياً وإخفاء تفاصيل الأخطاء الداخلية في الإنتاج عبر `errorResponse()`.

## 6.2 باني الاستعلامات (`bin/backend/query.js`, `778` سطر)

- جميع القيم تمر كمعاملات `?` دائماً لمنع SQL Injection.
- **عزل المعاملات بـ `AsyncLocalStorage` (`L23–L24`)**: `DB.transaction()` و `DB.using()` يعملان تلقائياً عبر كل الاستدعاءات غير المتزامنة المتداخلة دون تمرير كائن اتصال يدوياً.
- **دعم Read Replicas (`L81–L85`)** بتوزيع Round-Robin، وتغليف الاتصالات (`instrumentConnection`) لرصد الاستعلامات البطيئة، مع دعم CTEs و Joins و Unions و Locking وكاش TTL.

## 6.3 محرك الـ ORM والنماذج (`bin/backend/model.js` و `bin/backend/model-extras.js`)

- نمط **Active Record**: `fillable`, `hidden`, `casts`, `softDeletes`, `appends`, `getXAttribute` / `setXAttribute`، وتتبع التغييرات (`getDirty`, `getChanges`, `wasChanged`).
- **ميزات مؤسسية تتفوق على Laravel Eloquent (`model-extras.js`)**:
  - **القفل التفاؤلي (`static optimisticLock = true`)**: يمنع تعارض التعديلات المتزامنة تلقائياً ويطلق `OptimisticLockError` (`409 Conflict`).
  - **التدقيق الحقلي المدمج (`static auditable = true`)**: يسجّل الفروقات `old_values`/`new_values` تلقائياً في `audit_logs` و `Model.onAudit()` مع إخفاء كلمات المرور والأسرار.
  - **مفاتيح UUIDv4 و ULID الرتيبة (`usesUuids` / `usesUlids`)** والتحويلات المشفرة بـ AES-256-GCM (`'encrypted'`, `'encrypted:json'`) والمحولات المخصصة `{ get, set }`.
  - **حارس منع استعلامات N+1 (`Model.preventLazyLoading(true)`)** مع `static defaultWith` و `.without()` و `loadMissing()`، والنطاقات العامة `static globalScopes`، و `sole()` و `firstWhere()` و `Model.prune()`.
- **التخزين المؤقت للأعمدة (`columnsOf`)** وأحداث النموذج والمراقبون (`fire`: `creating`, `updating`, `deleting`... مع إلغاء العملية عند إرجاع `false`).
- **العلاقات الكاملة**: `belongsTo`, `hasMany`, `hasOne`, `belongsToMany` (مع `.sync()`), `hasManyThrough`, `hasOneThrough`، والعلاقات متعددة الأشكال (`morphOne`, `morphMany`, `morphTo` مع `Model.morphMap`)، والتحميل المسبق المتداخل `.with(...)` و `.withWhereHas(...)` و `.whereRelation(...)`، وتعدد المستأجرين (`tenant.js`).

## 6.4 بقية وحدات الخادم الخلفي

| الوحدة | الوظيفة |
| :--- | :--- |
| `http.js` و `actions.js` | الموجه، الطلب والرد، الوسيطات المدمجة، وتسجيل Server Actions على `/api/_actions/*`. |
| `schema.js` و `migrator.js` | بناء الجداول والترحيلات والتراجع عنها والبذر (`Seeder`). |
| `shield.js`, `html.js`, `support.js` | حماية Rate Limiting، تعقيم `cleanHtml`، تشفير `scrypt`، والروابط الموقعة. |
| `queue.js`, `schedule.js`, `events.js` | الطوابير الخلفية (DB/Redis/Memory)، الجدولة الدورية، ونظام الأحداث. |
| `broadcast.js`, `websocket.js`, `stream.js` | البث الفوري WebSocket/SSE ومصادقة القنوات الخاصة، وبث الفيديو/الصوت الجزئي (Byte-Range). |
| `mcp.js` و `mcp-client.js` | خادم وعميل Model Context Protocol (`kreft mcp`) لتكامل الذكاء الاصطناعي. |

---

# 7. دليل المساهم العملي وسير العمل الهندسي

## 7.1 إعداد البيئة وتشغيل الاختبارات

```bash
git clone https://github.com/gadhyare/kreftjs.git
cd kreftjs
npm install
npm test
```

> [!TIP]
> يتطلب المشروع **Node.js 22.5 أو أحدث** لاستخدام `node:sqlite` ومشغّل الاختبارات المدمج `node --test`.

## 7.2 معايير الجودة (`CODE_STANDARDS.md`)

1. **يُقرأ كالإنجليزية البسيطة**: أسماء كاملة وواضحة؛ التعليقات تشرح **لماذا** لا **ماذا**.
2. **لا كود سباغيتي**: وظيفة واحدة لكل دالة (~40 سطراً)، عمق تداخل لا يتجاوز 3 مستويات (Early Returns)، وتفضيل جداول البيانات على سلاسل `if/else if`.
3. **رسائل خطأ عملية**: تذكر اسم الملف/السطر/المسار والخطوة التالية لإصلاح المشكلة.
4. **اختبارات إلزامية**: أضف اختباراً لكل إصلاح أو ميزة، وسجّل أي ملف اختبار جديد في سطر `"test"` داخل `package.json`.

## 7.3 جدول مزامنة النسخ (قبل فتح أي Pull Request)

| إذا عدّلت... | الإجراء الإلزامي |
| :--- | :--- |
| `kreftjs.js` | `cp kreftjs.js templates/app/frontend/kreftjs.js && node bin/esm.js` |
| أي واجهة API عامة | تحديث `kreftjs.d.ts` أو `server.d.ts` ونسخهما تحت `templates/app/` |
| صياغة `.kreft` | تحديث قواعد التلوين في `editors/vscode/syntaxes/kreftjs.tmLanguage.json` |
| ميزة للمستخدم | تحديث `docs/README.md`، و `templates/app/AGENTS.md`، و `CHANGELOG.md` |

وقبل إنهاء أي مساهمة، يجب أن ينجح الأمر التالي بالكامل:
```bash
node bin/esm.js --check && npm test
```
