# الدليل المرجعي الكامل لملف `kreftjs.js` (من السطر 1 إلى السطر 10,001)

> **الغرض من هذا الدليل:** مرجع تقني متكامل موجَّه للمساهمين والمطوّرين يشرح البنية الداخلية لملف النواة [`kreftjs.js`](file:///Users/gadhyare/Projects/kreftjs/kreftjs.js) بترتيب تسلسلي صارم من السطر `L1` حتى `L10001`، مع توثيق كل صنف (Class)، دالة، متغير حالة، قرار تصميمي، وفخّ خفي أو حماية أمنية.
>
> **الفلسفة المعمارية:** ملف واحد مستقل (`v0.1.20`) بدون خطوة بناء إلزامية وبدون Virtual DOM؛ يعتمد على **تفاعلية دقيقة عبر `Proxy`** و**مُترجم يمشي على DOM الحقيقي مباشرةً** مع خطط صفوف مُحسَّنة (`Row Plans`) وجدول تعبيرات مسبقة الترجمة (`precompiled`) لدعم سياسات CSP الصارمة.

---

## شجرة المحتويات الهرمية (Table of Contents)

```text
kreftjs.js (L1–L10001)
├── 1. الغلاف (IIFE)، التوافق (Polyfills)، والأدوات الأساسية (Utils) ──────── L1–L117
│   ├── 1.1 الغلاف التنفيذي وPolyfills ──────────────────────────────────── L1–L64
│   └── 1.2 الأدوات الأساسية وحماية المسارات (Utils & BAD_PATH_KEYS) ──────── L65–L117
├── 2. نظام التفاعلية الأساسي (Reactivity Engine) ─────────────────────────── L118–L512
│   ├── 2.1 التتبّع والصنف ReactiveEffect ─────────────────────────────────── L121–L184
│   ├── 2.2 خريطة التبعيات (targetMap, track, trigger) ────────────────────── L185–L248
│   ├── 2.3 الوكلاء التفاعليون و arrayInstrumentations ────────────────────── L250–L344
│   ├── 2.4 reactive / readonly / shallowReadonly / toRaw / markRaw ───────── L346–L402
│   └── 2.5 الإشارات والمشتقات (RefImpl, ObjectRefImpl, ComputedRefImpl) ──── L404–L512
├── 3. نطاقات التأثيرات (Effect Scopes) ───────────────────────────────────── L513–L553
├── 4. المُجدوِل (Scheduler)، تأثيرات العرض، و k-memo ─────────────────────── L554–L743
│   ├── 4.1 طابور المهام وطابور ما بعد العرض (queue & postQueue) ──────────── L557–L641
│   ├── 4.2 renderEffect و markUpdated ────────────────────────────────────── L643–L696
│   └── 4.3 بوابة التذكّر (k-memo / compileMemo) ──────────────────────────── L698–L742
├── 5. المراقبون (watch / watchEffect) ────────────────────────────────────── L744–L881
├── 6. التدويل والترجمة والتنسيق المحلي (i18n & l10n) ─────────────────────── L882–L1096
├── 7. محرّك التعبيرات، نظام SEO، ونطاقات العرض ──────────────────────────── L1097–L1474
│   ├── 7.1 الترجمة الآمنة للتعبيرات وجدول precompiled (CSP) ──────────────── L1100–L1263
│   ├── 7.2 إدارة وسوم SEO التلقائية ──────────────────────────────────────── L1265–L1434
│   └── 7.3 النطاقات الفرعية والوصول غير الحساس لحالة الأحرف ──────────────── L1436–L1473
├── 8. مُترجم القوالب والـ DOM (DOM Compiler) ─────────────────────────────── L1475–L4324
│   ├── 8.1 المسح المسبق والتحليل والتوجيه الرئيسي ────────────────────────── L1478–L1602
│   ├── 8.2 نظام الأنابيب (Pipes) ─────────────────────────────────────────── L1604–L1894
│   ├── 8.3 فحص أنواع الـ Props وقت التشغيل ───────────────────────────────── L1896–L1964
│   ├── 8.4 الاستيفاء النصي { expr } ──────────────────────────────────────── L1966–L2123
│   ├── 8.5 تعقيم HTML وحماية XSS (cleanHtml / sanitizeNode) ──────────────── L2125–L2260
│   ├── 8.6 ترجمة العناصر وربط السمات و k-show ────────────────────────────── L2262–L2571
│   ├── 8.7 الأحداث وإيماءات اللمس (Events & Touch Gestures) ──────────────── L2573–L2732
│   ├── 8.8 الربط ثنائي الاتجاه k-model والتوجيهات المخصصة والمراجع ────────── L2734–L2900
│   ├── 8.9 الكتل وخطط الصفوف السريعة (Blocks, Row Plans & Selectors) ─────── L2902–L3250
│   ├── 8.10 الشروط (k-match / k-if) والقوائم (k-each + stayMask LIS) ─────── L3252–L3626
│   ├── 8.11 الفتحات (<slot>) والحركات (k-animate & FLIP) ─────────────────── L3628–L3864
│   └── 8.12 keep، المكوّن الديناميكي، <kreft-view>، الأقسام، الانتظار، البوابات ─ L3866–L4324
├── 9. نظام المكوّنات ودورة الحياة (Components & Lifecycle) ───────────────── L4325–L5364
│   ├── 9.1 حلّ المكوّنات وتطبيع الخصائص ──────────────────────────────────── L4328–L4393
│   ├── 9.2 تحضير القوالب وتوسيع كتل {if}/{for} وحماية SVG ────────────────── L4395–L4673
│   ├── 9.3 سياق المكوّن (createCtx) وإعداد المكوّن (setupComponent) ──────── L4675–L4835
│   ├── 9.4 تركيب المكوّن (mountComponent) وتمرير السمات ──────────────────── L4837–L5252
│   └── 9.5 share/receive وخطافات دورة الحياة والمؤقتات ───────────────────── L5254–L5363
├── 10. التحقق من بيئة التشغيل المستهدفة (Target Shell Enforcement) ───────── L5365–L5545
├── 11. إنشاء التطبيق (Kreftjs.app / createApp) ───────────────────────────── L5546–L5664
├── 12. الحالة، المخازن المشتركة، والتخزين الدائم (state / store / saved) ─── L5665–L5890
├── 13. عميل API، إجراءات الخادم، والبث اللحظي (API / Actions / Echo) ─────── L5891–L6622
├── 14. الموارد غير المتزامنة، ناقل الأحداث، والتحميل الكسول ──────────────── L6623–L6779
├── 15. لغة .kreft، مُجرّد TypeScript، السمة theme، وتنفيذ المكوّنات ──────── L6780–L8440
│   ├── 15.1 تحميل ملفات .kreft والأجزاء المقسّمة وحماية الأصل ─────────────── L6797–L6919
│   ├── 15.2 الماسح النحوي (skipLiteral, matchBrace, readExpr, findBlock) ─── L6920–L7045
│   ├── 15.3 مُجرّد TypeScript ذو الـ 13 مرحلة (stripTypeScript) ──────────── L7046–L7445
│   ├── 15.4 مترجم نص .kreft وحلّ الاستيرادات ─────────────────────────────── L7446–L7887
│   ├── 15.5 متحكم السمة (Kreftjs.theme) ──────────────────────────────────── L7888–L7972
│   ├── 15.6 تنفيذ مكوّن .kreft والإجراءات والمؤقتات (runKreft) ───────────── L7973–L8254
│   └── 15.7 التقسيم، البناء، وعزل CSS (splitKreft, compileKreft, scopeCss) ── L8255–L8440
├── 16. محرّك القوالب النصي (Kreftjs.render) ──────────────────────────────── L8441–L8463
├── 17. الموجّه (Router) ──────────────────────────────────────────────────── L8464–L9181
├── 18. التحقق والنماذج، الجداول، والتحديد المتعدد ────────────────────────── L9182–L9647
└── 19. أدوات التطوير، التحديث الساخن (HMR)، والواجهة العامة Kreftjs ──────── L9648–L10001
```

---

## 1. الغلاف (IIFE)، التوافق (Polyfills)، والأدوات الأساسية (Utils) — `L1–L117`

### 1.1 الغلاف التنفيذي وPolyfills (`L1–L64`)

يُغلَّف الملف بالكامل داخل دالة تُنفَّذ فورًا `(function (global) { 'use strict'; ... })(typeof window !== 'undefined' ? window : globalThis);` (`L8–L10001`) لضمان عمله مباشرةً كملف `<script>` في المتصفح وفي Node.js/SSR دون تسريب متغيرات إلى النطاق العام.

- **`defineIfMissing(target, name, implementation)` (`L13–L20`):**
  - **المدخلات:** الكائن الهدف، اسم الخاصية، والدالة البديلة.
  - **السلوك:** تُعرّف الخاصية عبر `Object.defineProperty` (غير قابلة للتعداد `enumerable: false`، وقابلة للكتابة والتهيئة) فقط إذا لم تكن موجودة مسبقًا.
  - **سبب التصميم:** دعم متصفحات الهواتف القديمة (قبل Chrome 73 تقريبًا) دون تلويث حلقات `for..in` على `Array.prototype` أو `String.prototype`.
- **الدوال البديلة المُضافة عند غيابها (`L22–L63`):**
  - `Object.fromEntries` (`L22–L28`): يحوّل أي iterable من أزواج `[key, value]` إلى كائن عادي.
  - `Array.prototype.flat` (`L30–L44`): تسطيح تكراري عبر `flattenLevel` (`L33–L41`) يحترم المصفوفات المتناثرة عبر فحص `i in list`.
  - `Array.prototype.flatMap` (`L46–L49`): يجمع `map` مع `flat(1)`.
  - `String.prototype.matchAll` (`L51–L63`): ينشئ `RegExp` جديدًا بإضافة علم `g` إن غاب، ويعيد مكرّرًا.
  - **فخ تم تفاديه (`L60`):** `if (match[0] === '') globalPattern.lastIndex++;` يمنع الحلقة اللانهائية عند مطابقة سلاسل فارغة الطول.

### 1.2 الأدوات الأساسية وحماية المسارات (`L65–L117`)

- **دوال الفحص وتحويل الأسماء (`L68–L76`):**
  - `isArray`, `isObject` (يتحقق من `value !== null && typeof value === 'object'`), `isFunction`, `hasOwn` (عبر `Object.prototype.hasOwnProperty.call` لحماية الكائنات المنشأة بـ `Object.create(null)`).
  - `camelize` (`foo-bar` → `fooBar`) و`hyphenate` (`fooBar` → `foo-bar`).
  - `normKey` (`L75`): يحوّل النص إلى أحرف صغيرة ويزيل الشرطات `-`. **لماذا؟** لأن محلّل HTML في المتصفح يحوّل أسماء الوسوم والسمات إلى أحرف صغيرة، لذا تُقارن أسماء المكوّنات والخصائص والفتحات بدون حساسية لحالة الأحرف أو الشرطات.
  - `warn` (`L76`): طباعة تحذيرات موحّدة بالبادئة `[Kreft warn]`.
- **`safeCall(fn, context)` (`L78–L88`):**
  - تستدعي الدالة ضمن `try/catch`، وإذا أعادت `Promise` (أي كائن يملك دالة `.then`) تُرفق معالج رفض يمنع `UnhandledPromiseRejection` ويطبع `[Kreft error]`. تُستخدم لخطافات دورة الحياة والمؤقتات والتنظيف.
- **حالة التطوير وDOM (`L90–L93`):**
  - `text()` (`L90`): تنشئ عقدة نصية فارغة `document.createTextNode('')` تُستخدم كمراسي (anchors) غير مرئية للكتل الشرطية والحلقات والمكوّنات.
  - `devMode()` (`L92`): تفحص `global.__KREFT_DEV__` الذي يفعّله `kreft dev`.
  - `liveInstances` (`L93`): `Set` تتبّع جميع نسخ المكوّنات الحيّة لدعم Hot Reload وDevTools.
- **حماية المسارات (`BAD_PATH_KEYS` و`getPath`) (`L94–L103`):**
  - **حارس أمني:** `BAD_PATH_KEYS = new Set(['__proto__', 'constructor', 'prototype'])` (`L94`).
  - `getPath(object, path)` (`L96–L103`): يمشي على المسار المنقّط (`a.b.c`) ويعيد `undefined` فورًا إذا صادف `null`/`undefined` أو أي مفتاح في `BAD_PATH_KEYS` لمنع Prototype Pollution والوصول لسلسلة النماذج الأولية.
- **`looseEqual(a, b)` (`L105–L116`):**
  - مقارنة مرنة تُستخدم في `k-model` (مقارنة قيم `<option>` و`radio` و`checkbox`): تبدأ بـ `Object.is`، ثم للكائنات تقارن عبر `JSON.stringify` داخل `try/catch` (لتفادي فشل المراجع الدائرية أو `BigInt`)، ثم للقيم الأولية تقارن عبر `String(a) === String(b)` (مثل `1` و`'1'`).

---

## 2. نظام التفاعلية الأساسي (Reactivity Engine) — `L118–L512`

### 2.1 التتبّع والصنف `ReactiveEffect` (`L121–L184`)

- **متغيرات الحالة العامة (`L121–L124`, `L136`):**
  - `activeEffect`: التأثير الجاري تنفيذه حاليًا.
  - `activeScope`: نطاق `EffectScope` النشط حاليًا.
  - `shouldTrack` و`trackStack`: علم ومكدّس لإيقاف/استئناف التتبّع بشكل متداخل آمن.
  - `effectUid`: عدّاد تصاعدي يمنح كل `ReactiveEffect` معرّفًا فريدًا `id` يستخدمه المُجدوِل لضمان تحديث المكوّنات الآباء قبل الأبناء.
- **`pauseTracking()` (`L126–L129`) و`resetTracking()` (`L131–L134`):**
  - يدفعان ويسترجعان قيمة `shouldTrack` على المكدّس `trackStack`، ما يسمح بنداءات متداخلة آمنة دون كسر حالة التتبّع المحيطة.
- **الصنف `ReactiveEffect` (`L138–L177`):**
  - **الباني (`L139–L149`):** يسجّل `id`, `fn`, `deps = NO_DEPS` (مصفوفة فارغة مجمّدة مشتركة), `active = true`, `scope = activeScope`, `previousInScope = null`. لا يحفظ `scheduler` في الكائن إلا إذا أُعطي، وإلا فالقيمة من `ReactiveEffect.prototype.scheduler = null`. إذا كان هناك `activeScope` نشط، ينضم التأثير إلى سلسلة تأثيراته عبر `activeScope.addEffect(this)`.
  - **توفير الذاكرة:** أثناء التشغيل تُدفع التبعيات التي يقرؤها التأثير على مكدّس مشترك `collectedDeps`، وفي نهاية التشغيل تنسخها `keepDeps(firstDep)` إلى مصفوفة بالحجم المضبوط تمامًا (المصفوفة التي تكبر بـ `push` تحجز 17 خانة). إذا شُغّل التأثير نفسه مرة أخرى داخل تشغيله، تُضمّ القائمتان معًا حتى يستطيع التشغيل التالي إزالتها كلها.
  - **`run()` (`L151–L170`):**
    - إذا كان التأثير متوقفًا (`!this.active`) ينفّذ `this.fn()` فقط دون تتبّع.
    - يحفظ `prevEffect`, `prevTrack`, `prevScope`، ثم يستدعي `cleanupEffect(this)` **في كل تشغيل** لإزالة التبعيات القديمة؛ **لماذا؟** حتى تتوقف الفروع الشرطية غير النشطة (مثل `cond ? a : b`) عن إطلاق التحديثات عند تغيّر الفرع الخامل.
    - يعيد ضبط المتغيرات السابقة داخل `finally` لضمان عدم فساد الحالة عند حدوث استثناء.
  - **`stop()` (`L172–L176`):** ينظّف التبعيات ويضبط `this.active = false`.
- **`cleanupEffect(effect)` (`L179–L183`):** يحذف التأثير من كل `Set` في `effect.deps` ثم يضبط `effect.deps = NO_DEPS`.

### 2.2 خريطة التبعيات (`targetMap`, `track`, `trigger`) (`L185–L248`)

- **`targetMap` (`L186`) و`ITERATE_KEY` (`L187`):**
  - `WeakMap` يربط الكائن الخام `target` بكائن `DepsByKey` (مفتاح -> `Set<ReactiveEffect>`)، ما يسمح لجامع القمامة (GC) بتحرير الكائنات غير المستخدمة.
  - `DepsByKey` كائن عادي سلسلة نماذجه فارغة (`Object.create(null)`)، فكل مفتاح حتى `constructor` و`__proto__` خاصيةٌ خاصة به. يحفظه V8 كائنًا صغيرًا بخصائص سريعة، أصغر بنحو 60 بايت من `Map` فيه مفتاح أو مفتاحان، ولكل صف في القائمة اثنان منه. المفاتيح دائمًا نصوص أو رموز (ما يصل إلى فخاخ الوكيل)، و`trigger` يمرّ على فهارس المصفوفة بـ `for...in`.
  - `ITERATE_KEY = Symbol('iterate')`: مفتاح رمزي يُستخدم لتتبّع عمليات التكرار (`Object.keys`, `for..in`) على الكائنات.
- **`track(target, key)` (`L189–L202`) و`trackDep(dep)` (`L204–L208`):**
  - لا تفعل شيئًا إذا كان `!shouldTrack || !activeEffect`. تُنشئ البنية الهرمية كسولًا وتضيف العلاقة ثنائية الاتجاه (`dep.add(activeEffect)` و`activeEffect.deps.push(dep)`).
- **`trigger(target, key, type)` (`L210–L236`):**
  - تجمع كل التأثيرات المتأثرة في `effectsToRun = new Set()` لمنع التكرار:
    1. تأثيرات المفتاح `key` نفسه.
    2. عند `type === 'add' || type === 'delete'`: تُجمع أيضًا تأثيرات `'length'` للمصفوفات أو `ITERATE_KEY` للكائنات (`L222–L224`).
    3. **فخ تقليص المصفوفة (`L227–L233`):** إذا كان `target` مصفوفة وتم تعديل `length` مباشرةً (`arr.length = 0`)، تُجمع تأثيرات كل الفهارس الرقمية التي أصبحت `>= target.length`.
- **`triggerEffects(dep)` (`L238–L248`):**
  - **فخ التكرار على `Set` يتغير أثناء الحلقة:** تنسخ المجموعة `[...dep]` قبل الدوران لأن `effect.run()` يستدعي `cleanupEffect` ثم يعيد إضافة التأثير.
  - **حماية التكرار اللانهائي (`L241`):** `if (effect === activeEffect) continue;` تمنع التأثير من إعادة إطلاق نفسه أثناء تنفيذه.
  - تستدعي `effect.scheduler()` إن وُجد، وإلا `effect.run()` فورًا.

### 2.3 الوكلاء التفاعليون و`arrayInstrumentations` (`L250–L344`)

- **رموز التعريف الداخلية (`L250–L253`):**
  - `RAW = '__v_raw'`, `IS_REACTIVE = '__v_isReactive'`, `SKIP = '__v_skip'`, و`reactiveMap = new WeakMap()` لضمان أن لكل كائن خام وكيلاً واحدًا فقط (Identity Preservation).
- **`arrayInstrumentations` (`L256–L284`):**
  - **دوال البحث (`includes`, `indexOf`, `lastIndexOf`) (`L258–L272`):**
    - تتتبّع `length` وجميع الفهارس `0..length-1` على المصفوفة الخام.
    - **فخ الهوية مع الوكلاء (`L266–L269`):** إذا بحثت عن وكيل تفاعلي (`arr.includes(reactiveItem)`) داخل مصفوفة تخزّن كائنات خام وفشل البحث (`-1` أو `false`)، تعيد المحاولة بتفكيك المعاملات عبر `args.map(toRaw)`.
  - **دوال التعديل (`push`, `pop`, `shift`, `unshift`, `splice`, `sort`, `reverse`) (`L274–L284`):**
    - **فخ حلقة `length` اللانهائية:** هذه الدوال تقرأ `length` داخليًا ثم تعدّله؛ استدعاؤها داخل تأثير قد يجعل التأثير يعتمد على `length` ثم يطلقه مجددًا إلى ما لا نهاية. لذا توقف التتبّع بـ `pauseTracking()` وتعيده في `finally`.
- **`reactiveHandlers` (`L286–L344`):**
  - `get` (`L287–L300`): يعيد `true` لـ `IS_REACTIVE` و`target` لـ `RAW`، يعترض دوال المصفوفات عبر `arrayInstrumentations`، يتجاهل تتبّع مفاتيح `symbol`، يفكّ تغليف `Ref` تلقائيًا داخل الكائنات العادية **مع الإبقاء عليها مغلّفة داخل المصفوفات** (`L297`)، ويلفّ الكائنات المتداخلة كسولًا عبر `reactive(value)`.
  - `set` (`L302–L325`): يفكّ `value = toRaw(value)` لمنع تلوث الكائن الخام بالوكلاء. إذا كانت القيمة القديمة `Ref` (في كائن غير مصفوفة) والقيمة الجديدة ليست `Ref`، يُحدّث `oldValue.value` مباشرةً (`L306–L309`). يتحقق من `target === toRaw(receiver)` (`L317`) لتفادي إطلاق `trigger` مرتين عند الكتابة عبر سلسلة الوراثة (prototype chain). يقارن بـ `Object.is` لتجنّب التحديثات الوهمية (بما في ذلك `NaN === NaN`).
  - `deleteProperty` (`L327–L332`), `has` (`L334–L338`), `ownKeys` (`L340–L343`): تغطّي `delete`, المعامل `in`, والتكرار على المفاتيح.

### 2.4 دوال إنشاء الوكلاء وفكّها (`L346–L402`)

- **`reactive(target)` (`L346–L358`):** يتجاهل غير الكائنات وما يحمل `IS_REACTIVE` أو `SKIP`. **تفصيل مهم (`L348–L350`):** يلفّ فقط `[object Object]` و`[object Array]` ويترك `Date`, `Map`, `Set`, وعقد DOM كما هي لتفادي كسر الـ internal slots.
- **`readonly(target)` (`L360–L378`):** وكيل للقراءة فقط يلفّ الكائنات المتداخلة عميقًا عند القراءة، ويطبع تحذيرًا عند محاولة `set` أو `deleteProperty` (مع إعادة `true` لتفادي رمي `TypeError` في الوضع الصارم).
- **`shallowReadonly(target)` (`L380–L390`):** يمنع تعديل المستوى الأول فقط (يُستخدم لتمرير `props` إلى `init()`).
- **`toRaw(value)` (`L392–L395`):** يفكّ الوكلاء المتداخلين تكراريًا حتى الأصل.
- **`isReactive(value)` (`L397`):** فحص `IS_REACTIVE`.
- **`markRaw(object)` (`L399–L402`):** يضيف خاصية `SKIP` غير قابلة للتعداد لمنع تغليف الكائن بـ `Proxy`.

### 2.5 الإشارات والمشتقات (`RefImpl`, `ObjectRefImpl`, `ComputedRefImpl`) (`L404–L512`)

- **`RefImpl` (`L404–L425`):**
  - يحمل `__v_isRef = true` و`this.dep = new Set()`. يحفظ `_raw = toRaw(value)` ويلفّ `_value` بـ `reactive` ما لم يكن `shallow = true`.
  - عند القراءة `get value()` يستدعي `trackDep(this.dep)`؛ وعند الكتابة `set value()` يقارن بـ `Object.is(rawValue, this._raw)` قبل إطلاق `triggerEffects(this.dep)`.
- **`ObjectRefImpl` (`L427–L443`):** يربط خاصية داخل كائن تفاعلي بواجهة `.value` مع قيمة افتراضية `_def` عند `undefined` (لا يحتفظ بـ `dep` خاص به لأنه يفوّض القراءة والكتابة للوكيل الأصلي).
- **الدوال المساعدة (`L445–L473`):** `isRef`, `ref`, `shallowRef`, `unref`, `toValue`, `toRef` (`L451–L463` يدعم دالة getter كـ ref للقراءة فقط), `toRefs` (`L465–L471`), `triggerRef` (`L473`).
- **`ComputedRefImpl` (`L475–L504`) و`computed(getterOrOptions)` (`L506–L511`):**
  - تقييم كسول مع تخزين مؤقت عبر `_dirty = true`.
  - عند تغيّر أي تبعية، لا يعيد الـ `scheduler` حساب القيمة فورًا، بل يكتفي بضبط `_dirty = true` وإطلاق `triggerEffects(this.dep)` (وإذا كان `_dirty` أصلًا `true` يتوقف فورًا لتفادي الإطلاق المتكرر).
  - يدعم `setter` اختياري وإلا يطبع تحذيرًا للقراءة فقط.

---

## 3. نطاقات التأثيرات (Effect Scopes) — `L513–L553`

- **الصنف `EffectScope` (`L517–L547`):**
  - **الغرض:** تجميع كل التأثيرات والمراقبين ودوال التنظيف المنشأة داخل مكوّن أو كتلة `k-if`/`k-each` لإيقافها دفعة واحدة عند الإزالة.
  - **الحقول:** `active`, `lastEffect` (سلسلة التأثيرات، الأحدث أولًا، عبر `effect.previousInScope`), `cleanups`, `beforeStops`, `children`, `parent` (يُضبط إلى `null` إذا مرّرت `detached = true` كما في `createApp`). الحقول `cleanups` و`beforeStops` و`children` تبقى `null` حتى أول استعمال، عبر `addCleanup` و`removeCleanup` و`addBeforeStop` و`addChild`، لأن لكل صف في القائمة نطاقه الخاص.
  - **`run(fn)` (`L528–L536`):** ينفّذ `fn` مع جعل `activeScope = this` وإعادته في `finally`.
  - **`stop()` (`L538–L546`):** ترتيب الإيقاف مقصود ودقيق:
    1. `beforeStops` (مثل خطاف `on destroy` قبل إزالة DOM).
    2. إيقاف النطاقات الأبناء `children` تكراريًا.
    3. إيقاف كل التأثيرات عبر `stopEffects()`، الأقدم أولًا.
    4. تنفيذ `cleanups` (مثل إزالة مستمعات الأحداث، `on destroyed`، وإلغاء `AbortController`).
    5. فصل النطاق عن `this.parent.children`.
- **`effectScope(detached)` (`L549`) و`onScopeDispose(fn)` (`L550–L552`):** تسجيل دالة تنظيف على النطاق النشط حاليًا.

---

## 4. المُجدوِل (Scheduler)، تأثيرات العرض، و`k-memo` — `L554–L743`

### 4.1 طابور المهام وطابور ما بعد العرض (`L557–L641`)

- **البنية (`L557–L562`):** طابوران `queue` (لتحديثات DOM) و`postQueue` (لخطافات `ready`/`update` والتوجيهات)، مع `resolved = Promise.resolve()` لجدولة microtask واحد.
- **`queueFlush()` (`L564–L568`):** يجدول `flushJobs` مرة واحدة لكل دورة أحداث عبر `flushPending`.
- **`queueJob(job)` (`L571–L577`):**
  - **تحسين أداء:** يستخدم علمًا مباشرًا `job.queued = true` لإزالة التكرار في زمن $O(1)$ بدل البحث الخطي `queue.includes(job)`، ما يحافظ على السرعة حتى مع آلاف الصفوف.
- **`queuePostJob(fn, node)` (`L581–L584`):**
  - يربط المهمة اختياريًا بعقدة DOM `node` وبـ `activeScope` الحالي. إذا لم تكن العقدة متصلة بالمستند بعد (`!node.isConnected`) تنتظر حتى يتم إدراجها، وإذا أُلغي نطاقها قبل الاتصال تُهمَل تلقائيًا.
- **`flushJobs()` (`L586–L619`):**
  - يرتّب `queue` تصاعديًا حسب `a.id - b.id` (`L591`) بحيث تُحدَّث المكوّنات الآباء قبل الأبناء (مما يمنع إعادة تحديث ابن سيُزال أصلًا بسبب تحديث أبيه).
  - **حماية ضد الحلقات التكرارية اللانهائية (`L597–L602`):** يحسب `runCounts` لكل مهمة في نفس الـ flush؛ إذا تجاوزت 100 مرة يطبع `Maximum recursive updates exceeded.` ويتخطّاها.
  - في `finally` (`L611–L617`) يضمن تصفير `job.queued = false` وتفريغ الطابور حتى لو وقع خطأ غير متوقع، ثم يستدعي `flushPostJobs()`.
- **`flushPostJobs()` (`L621–L636`):** يدور طالما نُفِّذت أي مهمة جديدة؛ يحتفظ بالمهام المرتبطة بعقد غير متصلة بعد في `postQueue` لاستدعائها لاحقًا فور الإدراج في DOM.
- **`nextTick(fn)` (`L638–L641`):** يعيد `currentFlush || resolved` (أو يربط `fn` به) للانتظار حتى انتهاء تحديثات DOM.

### 4.2 `effect` و`renderEffect` و`markUpdated` (`L643–L696`)

- **`effect(fn, options)` (`L644–L650`):** واجهة داخلية منخفضة المستوى لتأثير متزامن مع دعم `options.lazy` و`options.scheduler`.
- **متغيرات سياق العرض (`L656–L658`):** `onceDepth` (لـ `k-once`), `memoGate` (لـ `k-memo`), `renderOwner` (المكوّن المالك لجدولة `on update`).
- **`renderEffect(fn)` (`L660–L683`):**
  - إذا كان `onceDepth > 0`: ينفّذ `fn()` مرة واحدة مع `pauseTracking()` ويعيد `null` (لا تبعيات ولا تحديثات مستقبلية).
  - وإلا ينشئ `ReactiveEffect` يلتقط `gate = memoGate` و`owner = renderOwner` في الإغلاق؛ عند التغيير: إذا كان داخل `k-memo` يضيف نفسه إلى `gate.dirty` فقط دون تنفيذ، وإلا يجدول نفسه بـ `queueJob` ويستدعي `markUpdated(owner)`.
- **`markUpdated(instance)` (`L686–L696`):** يجدول تنفيذ خطافات `hooks.update` مرة واحدة فقط لكل دفعة تحديثات عبر `instance.updateQueued` و`queuePostJob`.

### 4.3 بوابة التذكّر `k-memo` (`L698–L742`)

- **`sameList(a, b)` (`L698–L701`):** مقارنة سطحية لعناصر المصفوفة بـ `Object.is`.
- **`compileMemo(element, scope, instance)` (`L703–L742`):**
  - يقرأ تعبير الاعتماديات من `k-memo="[a, b]"` ويزيل السمة.
  - ينشئ `gate = { dirty: new Set() }` و`depsEffect` مع `gateCheckJob` يحمل نفس `depsEffect.id` (**نقطة تصميم دقيقة `L731–L732`**: لأنه أُنشئ قبل تأثيرات الأبناء، يضمن رقمه الأصغر أن المُجدوِل يفحص تغيّر مصفوفة التذكّر قبل أي شيء داخله).
  - عند تغيّر التبعيات فقط يفرّغ `gate.dirty` في `queueJob`.

---

## 5. المراقبون (`watch` و`watchEffect`) — `L744–L881`

- **`traverse(value, seen = new Set())` (`L747–L760`):** يمشي عميقًا على كل الخصائص والعناصر لقراءة التبعيات التفاعلية، مع استخدام `seen` لمنع الحلقات اللانهائية في الكائنات الدائرية.
- **`createWatchGetter(source, callback, deep, onCleanup)` (`L762–L797`):**
  - يدعم 4 أنواع مصادر: `Ref`، كائن `reactive` (يفعّل `deep = true` تلقائيًا إن لم يُحدد)، مصفوفة مصادر (`isMulti = true`)، أو دالة getter.
  - في وضع `watchEffect` (`!callback`) يمرّر `onCleanup.register` إلى الدالة ويشغّل التنظيف السابق قبل كل إعادة تشغيل.
- **`doWatch(source, callback, { immediate, deep, flush = 'pre' })` (`L799–L877`):**
  - يدعم أوضاع التفريغ الثلاثة: `'pre'` (عبر `queueJob`، الافتراضي)، `'post'` (عبر `queuePostJob`)، و`'sync'` (فوري).
  - يقارن `newValue` و`oldValue` بـ `Object.is` (أو عنصرًا بعنصر في `isMulti`) ما لم يكن `deep` مفعّلًا.
  - يعيد دالة إيقاف `stop()` تُوقف `watchEffectInstance` وتنفّذ دالة `cleanup` الأخيرة مرة واحدة فقط (`L866–L876`).
- **`watch` (`L879`) و`watchEffect` (`L880`):** غلافان مباشران فوق `doWatch`.

---

## 6. التدويل والترجمة والتنسيق المحلي (i18n & l10n) — `L882–L1096`

- **الثوابت (`L885–L887`):**
  - `RTL_LOCALES`: مجموعة 13 رمز لغة تكتب من اليمين إلى اليسار (`ar`, `fa`, `ur`, `he`, `yi`, `ps`, `sd`, `ug`, `ckb`, `ku`, `dv`, `arc`, `syr`).
  - **حارس أمني:** `BAD_I18N_KEYS` (`__proto__`, `constructor`, `prototype`) لمنع Prototype Pollution أثناء دمج القواميس أو البحث فيها.
  - `PLURAL_CATEGORIES`: الفئات الست القياسية لـ CLDR (`zero`, `one`, `two`, `few`, `many`, `other`).
- **`isRtlLocale(locale)` (`L889–L893`):** يستخرج رمز اللغة الأساسي قبل `-` أو `_` ويفحصه ضد `RTL_LOCALES`.
- **`selectPluralCategory(locale, count)` (`L895–L902`):** يستخدم `Intl.PluralRules(locale).select(count)` مع تراجع آمن `count === 1 ? 'one' : 'other'`.
- **`parseChoice(template, count, locale)` (`L904–L944`):**
  - محلّل صيغ الجمع المتقدمة المفصولة بـ `|` (على غرار Laravel):
    1. مطابقة عدد دقيق: `{0} لا عناصر`.
    2. مطابقة نطاق: `[1,10] بعض العناصر` أو `[2,*] متعدد`.
    3. مطابقة فئة CLDR صريحة: `{few} :count كتب` (مهم جدًا للغة العربية ذات الـ 6 فئات جمع).
    4. تراجع موضعي: قسمان → مفرد/جمع، أكثر من قسمين → فهرسة حسب `PLURAL_CATEGORIES`.
- **`deepMergeDict(target, source)` (`L946–L960`):** دمج عميق آمن يتخطى `BAD_I18N_KEYS`.
- **الحالة التفاعلية للغة (`L962–L965`):** `currentLocaleRef` (تبدأ من `document.documentElement.lang` أو `'en'`)، `fallbackLocaleRef` (`'en'`)، و`translationsStore = reactive({})` بحيث تتحدّث القوالب تلقائيًا عند تبديل اللغة أو إضافة ترجمات.
- **`setDocAttributes(locale)` (`L967–L973`):** يحدّث `lang` و`dir` على `<html>` تلقائيًا عند استدعاء `getLocale(lang)` (`L975–L983`).
- **`addTranslations` (`L994–L1005`) مقابل `registerTranslations` (`L1007–L1010`):**
  - **سبب الفصل:** `addTranslations` لا يلمس الكائن `Kreftjs` لأنه يُستدعى في `L1080–L1082` لتحميل `window.__KREFT_LANG__` أثناء تهيئة الملف وقبل تعريف `Kreftjs` في `L9807`.
- **`replacePlaceholders(line, replace)` (`L1016–L1034`):** يستبدل `:key` وكذلك `:KEY` (أحرف كبيرة) و`:Key` (حرف أول كبير) عبر `split().join()` لتجنّب تعامل `String.prototype.replace` الخاص مع `$&`/`$1`.
- **`lookupTranslationInLocale` (`L1036–L1052`) و`getTranslation` (`L1054–L1067`):** يبحث أولًا بالمفتاح الحرفي المباشر (مثل `'Sign In'` أو `'auth.failed'`) ثم بالمسار المنقّط المتداخل، مع التراجع إلى `fallbackLocale`، ثم إرجاع المفتاح نفسه إن لم يوجد.
- **`hasTranslation` (`L1069–L1071`) و`choiceTranslation` (`L1073–L1078`)**: يحقن `count: number` تلقائيًا في بدائل الاستبدال.
- **منسّقات `Intl` التفاعلية (`L1084–L1095`):** `formatNumber`, `formatCurrency`, `formatDate` — تقرأ `currentLocaleRef.value` افتراضيًا فتتحدّث تلقائيًا عند تغيّر اللغة.

---

## 7. محرّك التعبيرات، نظام SEO، ونطاقات العرض — `L1097–L1474`

### 7.1 الترجمة الآمنة للتعبيرات وجدول `precompiled` (CSP) (`L1100–L1263`)

- **التخزين المؤقت وحدود الذاكرة (`L1102–L1103`):**
  - `fnCache = new Map()` بحد أقصى `FN_CACHE_MAX = 3000`؛ عند تجاوز الحد تُحذف أقدم مدخلة (`fnCache.keys().next().value`) لمنع تسريب الذاكرة في التطبيقات ذات القوالب الديناميكية.
- **جدول CSP (`precompiled`) (`L1105`):**
  - `const precompiled = Object.create(null);` يملؤه أمر `kreft build` بدوال مُترجمة مسبقًا (بمفتاح `params + '\0' + code`). عند تشغيل التطبيق المبني، يجد `compileFn` الدالة هنا فلا يستدعي `new Function` أبدًا، ما يسمح بالتشغيل تحت سياسة `Content-Security-Policy` صارمة بدون `'unsafe-eval'`.
- **الحارس الأمني `FORBIDDEN_EXP_RE` (`L1106`):**
  - `/(?:^|[^$\w])(?:constructor|__proto__|prototype)(?:[^$\w]|$)/` يمنع أي محاولة للهروب من نطاق القالب أو تسميم النموذج الأولي (مثل `"".constructor.constructor("alert(1)")()`).
- **`compileFn(code, params = '__s')` (`L1108–L1137`):**
  - يفحص `FORBIDDEN_EXP_RE` أولًا ويرمي خطأً أمنيًا فوريًا.
  - يبحث في `fnCache` ثم في `precompiled`.
  - إذا لم يجدها، يستدعي `new Function(...paramList, code)`؛ وإذا فشل بسبب صياغة TypeScript مضمّنة (مثل `as string`)، يعيد المحاولة بعد تمرير الكود على `stripTypeScript(code)` (`L1123–L1128`).
- **المسار السريع بدون `eval` (`exprInfo`, `exprPath`, `walkPath`, `evaluate`) (`L1139–L1190`):**
  - `simpleIdentifierPathRE` (`L1139`) يتعرّف على المسارات البسيطة والمنقّطة مثل `user.name` أو `count`.
  - `exprCache` (بحد 5000 مدخلة) يخزّن التحليل `{ trimmed, parts, fn }`.
  - `walkPath(start, parts)` (`L1160–L1168`): يمشي مباشرةً على الكائن، يحظر `BAD_PATH_KEYS`، ويفكّ أي `Ref` في الطريق.
  - `evaluate(scope, expression, element)` (`L1170–L1190`): يتعامل مع الثوابت `true/false/null/undefined` والمسارات البسيطة **بصفر `eval`** (آمن لـ CSP وأسرع بكثير)، ثم يتراجع للتعبيرات المعقّدة عبر `compileFn('with($s){return(' + expression + ')}', '$s')`.
- **`invokeHandler(scope, expression, args, passArgs)` (`L1192–L1209`):**
  - يميّز بين مرجع دالة/مسار (`simplePathRE` أو `fnExpRE`) وبين جملة برمجية (`count++`).
  - **سلوك مقصود (`L1195–L1203`):** لأحداث DOM، `@click={add}` يستدعي `add()` **بدون معاملات** (لتفادي تمرير `MouseEvent` خطأً كمعامل أول لدالة مثل `add(n = 1)`!)، بينما الدوال السهمية `@click={(e) => ...}` وأحداث المكوّنات (`passArgs = true`) تتلقّى المعاملات كاملة.
- **`assign(scope, expression, value)` (`L1211–L1239`):** يملك مسارًا سريعًا بدون `eval` للمسارات البسيطة والمنقّطة (مع فحص `BAD_PATH_KEYS` ودعم `Ref`)، ويتراجع إلى `with($s){${expression}=$v}` للتعبيرات المركّبة (مثل `items[i].name`).
- **`toDisplayString(value)` (`L1241–L1253`):** يفكّ `Ref`، يعيد `''` لـ `null`/`undefined`، ويحوّل المصفوفات والكائنات العادية إلى `JSON.stringify(value, null, 2)` مع حماية ضد المراجع الدائرية.
- **`slug(input, separator = '-')` (`L1255–L1263`):** يطبّع النص بـ `NFKD`، يزيل علامات التشكيل، ويدعم كل أحرف Unicode عبر `\p{Letter}\p{Number}` مع تهريب الفاصل.

### 7.2 إدارة وسوم SEO التلقائية (`L1265–L1434`)

- **آلية الاستعادة النظيفة بين الصفحات:**
  - `seoState` و`baseTitle` (`L1267–L1268`): يحفظان الحالة الحالية وعنوان `index.html` الأصلي (بما فيه `data-kreft-orig` في حالات SSR).
  - `claimSeoTag(element, attrName)` (`L1270–L1276`): عند تعديل وسم موجود أصلًا في `index.html`، يحفظ قيمته الأصلية في `data-kreft-orig` ويضع علامة `data-kreft-seo`.
  - `resetPreviousSeoTags()` (`L1302–L1319`): عند الانتقال لصفحة جديدة، يحذف الوسوم التي أنشأتها الصفحة السابقة ويستعيد القيم الأصلية لوسوم `index.html`. يحترم وسوم `data-kreft-ssr` في التحميل الأول ويزيل علامة SSR فقط لتُدار طبيعيًا في التنقّل التالي.
- **الدوال المساعدة:**
  - `setSeoMeta` (`L1278–L1288`) و`setSeoLink` (`L1290–L1300`).
  - `syncHtmlLangAndDir` (`L1321–L1337`): يسمح لصفحة بتجاوز `<html lang dir>` مع استعادة القيمة الأصلية تلقائيًا عند مغادرتها.
  - `applyAlternateLinks` (`L1339–L1363`): يولّد وسوم `<link rel="alternate" hreflang="...">` بروابط مطلقة عبر `new URL`.
  - `applySocialSeoTags` (`L1365–L1389`): يضبط وسوم Open Graph (`og:*`) وTwitter Cards (`twitter:*`) مع استنتاج تلقائي لنوع البطاقة (`summary_large_image` عند وجود صورة).
  - `applyJsonLd` (`L1391–L1401`): يحقن `<script type="application/ld+json">` للبيانات المهيكلة.
  - `applySEO(seo, replace = true)` (`L1403–L1434`): نقطة الدخول الرئيسية؛ يستدعيها الموجّه بـ `replace = true` (استبدال كامل) بينما `Kreftjs.seo()` / `useSeo()` تستدعيها بـ `replace = false` (دمج سطحي مع دمج الكائنات الفرعية `og`/`openGraph`/`twitter`).

### 7.3 النطاقات الفرعية والوصول غير الحساس لحالة الأحرف (`L1436–L1473`)

- **`LOCALS_KEY` (`L1437`) و`createChildScope(parent, locals)` (`L1438–L1451`):**
  - وكيل يُستخدم لمتغيرات الحلقات (`k-each`) والفتحات (`<slot>`): يبحث في `locals` أولًا ثم يرجع إلى `parent`.
  - عند الكتابة (`set`): إن كان المفتاح في `locals` يعدّله محليًا، وإلا يكتبه على `parent` (ما يسمح لـ `k-model` داخل حلقة بتعديل متغيرات المكوّن الأب).
  - الاستعلام بالرمز `scope[LOCALS_KEY]` يكشف كائن `locals` مباشرةً لتحسين `bindSelectorClass` في خطط الصفوف.
- **`ciProxy(object)` (`L1454–L1473`):** غلاف Proxy غير حساس لحالة الأحرف والشرطات عبر `normKey`، يُستخدم لـ `$slots` وخصائص الفتحات لأن HTML يحوّل أسماء السمات إلى أحرف صغيرة.

---

## 8. مُترجم القوالب والـ DOM (DOM Compiler) — `L1475–L4324`

يمشي المُترجم مباشرةً على شجرة DOM الحقيقية دون Virtual DOM، ويربط كل توجيه أو استيفاء بتأثير تفاعلي (`renderEffect`) يُحدّث العقدة المستهدفة مباشرةً.

### 8.1 المسح المسبق والتحليل والتوجيه الرئيسي (`L1478–L1602`)

- **`childList(element)` (`L1478–L1484`):** يلتقط لقطة ثابتة للأبناء عبر `firstChild`/`nextSibling` لأن عملية الترجمة قد تزيل عقدًا (مثل `k-if` أو `k-each`) أو تستبدلها أثناء الدوران.
- **`compileNodes(parent, nodes, scope, instance, infos)` (`L1486–L1495`):** يتحقق من `node.parentNode === parent` قبل ترجمة كل عقدة، لأن `k-if` مثلًا يلتهم إخوته `k-elif`/`k-else` ويزيلهم من الأب قبل أن يصل إليهم الدور.
- **ثوابت ASCII السريعة (`L1498–L1501`):** `CHAR_K (107)`, `CHAR_DASH (45)`, `CHAR_COLON (58)`, `CHAR_AT (64)` — لتفادي إنشاء سلاسل فرعية في `startsWith` عند فحص كل سمة.
- **`scanElementAttributes(element)` (`L1503–L1529`):** يمسح سمات العنصر دفعة واحدة ويعيد `{ hasK, needAttrs, hasAnim }`.
- **`analyzeNode(node)` (`L1533–L1544`):** يحلّل شجرة القالب مرة واحدة ويخزّن الأعلام (`t`, `brace`, `hasK`, `needAttrs`, `hasAnim`, `tag`, `kids`) لتفادي استدعاءات DOM المتكررة عند استنساخ صفوف القوائم آلاف المرات.
- **`compile(node, scope, instance, info)` (`L1546–L1602`):** الموزّع المركزي:
  - للعقد النصية (`nodeType === 3`): يستدعي `compileText` فقط إذا احتوت على `{`.
  - **أولوية التوجيهات البنيوية المقصودة (`L1557–L1587`):**
    1. `k-skip`: يوقف الترجمة تمامًا للعنصر وأبنائه.
    2. `k-once`: يرفع `onceDepth++` ثم يترجم العنصر ويعيد خفضه في `finally`.
    3. `k-match` → `compileMatch`.
    4. `k-if` **قبل `k-each`** (`L1569`) → `compileIf` (ويحذّر ويزيل أي `k-elif`/`k-else` يتيم).
    5. `k-each` (مع دعم الاسم البديل `k-for`) → `compileFor` (ويحذّر ويزيل أي `k-empty` يتيم).
    6. `k-memo` **بعد `k-each`** (`L1586`) حتى يحصل كل صف في القائمة على بوابة تذكّر مستقلة.
  - **الوسوم الخاصة المدمجة (`L1589–L1597`):** `slot`, `kreft-component`, `kreft-view`, `kreft-portal`, `kreft-section`, `kreft-yield`, `kreft-wait`, `template` (`unwrap`).
  - ثم يحلّ المكوّنات عبر `resolveComponent` → `mountComponent`، وإلا يترجم العنصر العادي بـ `compileElement`.

### 8.2 نظام الأنابيب (Pipes) (`L1604–L1894`)

- **`topLevel(source, targetChar)` (`L1608–L1654`) و`cutAt(source, indices)` (`L1656–L1665`):**
  - يبحثان عن مواقع الحرف `targetChar` على المستوى الأعلى فقط (خارج `()`, `[]`, `{}`, السلاسل النصية، وتعبيرات Regex المميّزة عن القسمة عبر `prevToken`).
  - لـ `|`، يطابق فقط الأنبوب المفرد ويتجاهل `||` و`|=` (`L1645–L1646`).
- **`applyPipes(expression)` (`L1667–L1713`):**
  - مخبأ في `pipeCache` (بحد 5000).
  - يحوّل `"price | currency:'EUR' | upper"` إلى استدعاءات متداخلة لـ `Kreftjs.__pipe("name", typeof name === "function" ? name : null)(val, ...args)`.
  - يدعم صيغتي المعاملات: `pipe:arg1:arg2` و`pipe(arg1, arg2)`. **ميزة مهمة:** أي دالة محلية في نطاق المكوّن بنفس الاسم لها أولوية على الأنبوب المدمج.
  - إذا فشل تحليل أي مقطع، يتراجع إلى التعبير الأصلي دون تعديل (مثل معامل Bitwise OR `a | 1`).
- **الدوال المساعدة والأنابيب المدمجة الـ 22 (`L1715–L1882`):**
  - `toDate(value)` (`L1720–L1726`): **فخ توقيت قواعد البيانات:** السلاسل مثل `"2026-11-05 15:39:58"` بلا منطقة زمنية تُحوَّل صراحةً إلى UTC بإضافة `T` و`Z`.
  - `searchList(list, query, fields)` (`L1728–L1750`): بحث متعدد الكلمات (AND بين كل الكلمات، غير حساس لحالة الأحرف) عبر الحقول المحددة أو كل القيم الأولية للكائن.
  - `RELATIVE_TIME_STEPS` (`L1752–L1758`) والأنابيب: `upper`, `lower`, `capitalize`, `trim`, `truncate`, `currency`, `number`, `percent`, `date`, `time`, `ago` (باستخدام `Intl.RelativeTimeFormat`), `json`, `fallback`, `join`, `first`, `last`, `slice`, `reverse` (لا يعدّل المصفوفة الأصلية), `sortBy` (يدعم `field.desc`, `field.asc`, `-field`, ومقارنة `localeCompare` الرقمية), `search`, `count`, `bytes`.
- **`definePipe(name, fn)` (`L1884–L1887`) و`lookupPipe(name, localFn)` (`L1889–L1894`):** تسجيل أنبوب عام واسترجاعه مع تحذير ودالة هوية `(v) => v` عند غيابه.

### 8.3 فحص أنواع الـ Props وقت التشغيل (`L1896–L1964`)

- **`typeCheck(typeText)` (`L1899–L1932`):** يحوّل نص نوع TypeScript (مثل `'sm' | 'lg'` أو `number | null` أو `string[]` أو `Date`) إلى دالة فحص وقت تشغيل `(value) => boolean`. يعيد `null` لأنواع المستخدم المخصصة أو `any`/`unknown` لعدم فحصها وقت التشغيل.
- **`SIMPLE_PROP_TYPES` (`L1934`) و`simpleType` (`L1935`):** يربط `string`/`number`/`boolean` بالبانيات الأصلية لتفعيل التحويل التلقائي (مثل Boolean prop `<Comp disabled>`).
- **`describeValue` (`L1937–L1946`), `checkProp` (`L1948–L1952`), `typedProp` (`L1954–L1964`):** تُخرج تحذيرات مقروءة واضحة للمطوّر عند تمرير قيمة لا تطابق نوع الـ prop المعلن في `.kreft`.

### 8.4 الاستيفاء النصي `{ expr }` (`L1966–L2123`)

- **`splitInterp(str)` (`L1970–L1977`) و`splitInterpRaw(str)` (`L1979–L2023`):**
  - تفصل النص إلى أجزاء `{ text }` و`{ expr }` مع تخزين مؤقت `interpCache` (بحد 5000).
  - تدعم تهريب القوس `\{`، وتتعامل مع `{{ x }}` تمامًا مثل `{ x }` عبر فحص `exactBrace(expr)` (`L2004–L2005`)، وتطبّق `applyPipes` على كل تعبير.
- **`exactBrace` / `exactBraceRaw` (`L2026–L2049`) و`stripBrace` (`L2051–L2054`):** تتحقق هل النص بالكامل محصور داخل `{ ... }` مفرد (مع `braceCache`).
- **`interpToExpr` / `interpToExprRaw` (`L2057–L2085`) و`exprOf` (`L2070–L2073`):** تحوّل `"btn {active ? 'on' : ''}"` إلى قالب نصي JS آمن يحوّل `null`/`undefined` إلى `""`.
- **`textPlan(template)` (`L2087–L2105`) و`compileText(node, scope)` (`L2107–L2123`):** تبني خطة مخبأة في `textCache` تجمع الأجزاء بدالة `$d` (`toDisplayString`)، ثم تربط العقدة النصية بـ `renderEffect`.

### 8.5 تعقيم HTML وحماية XSS (`L2125–L2260`)

- **`ESC_MAP` / `UNESC_MAP` (`L2125–L2130`)، `escapeHtml` (`L2132–L2134`)، `decodeEntities` (`L2136–L2149`)، `stripTags` (`L2151–L2160`):**
  - **أهمية `decodeEntities`:** تفكّ الكيانات العشرية والسداسية والاسمية (بما في ذلك `&colon;`, `&tab;`, `&newline;`) قبل فحص الروابط، لإحباط هجمات إخفاء `javascript:` عبر الترميز (مثل `java&#x09;script:` أو `&#106;avascript:`).
- **`isUnsafeAttrUrl(value)` (`L2162–L2168`):** تفكّ الكيانات، تزيل محارف التحكم والمسافات `[\x00-\x20\s]`، وتحظر `javascript:`, `vbscript:`, `data:`, `file:`, `blob:` مع استثناء وحيد لصور base64 الآمنة (`data:image/(png|jpeg|jpg|gif|webp);base64,...`).
- **`DROP_TAGS` (`L2171–L2175`) و`URL_ATTRS` (`L2176–L2179`):** قائمة 23 وسمًا خطرًا تُحذف مع كامل شجرتها الفرعية (بما في ذلك `script`, `style`, `iframe`, `svg`, `math`, `form`, `base`, `meta`, `template`, `portal`, `xmp`, `plaintext`)، و13 سمة رابط.
- **`sanitizeNode(parent)` (`L2181–L2217`):**
  - تحذف التعليقات ووسوم `DROP_TAGS`.
  - تحذف كل سمات `on*`, `srcdoc`, `is`.
  - تستبدل الروابط الخطرة في `URL_ATTRS` بـ `'#'`، وتفحص `srcset`، وتحذف `style` إذا احتوى على `url(`, `expression`, `javascript`, `@import`, `behavior`, `binding`.
- **`cleanHtmlDom(html)` (`L2221–L2227`) و`cleanHtml(raw)` (`L2229–L2260`):**
  - **تصميم أمني متين:** في المتصفح، تستخدم `document.implementation.createHTMLDocument('')` (مستند خامل Inert Document لا يحمّل صورًا ولا ينفّذ نصوصًا برمجية) حتى يطابق التحليل سلوك محلّل المتصفح الحقيقي بدقة.
  - في البيئات التي تفتقر لـ DOM (مثل Node/SSR)، تتراجع إلى حلقة تنظيف Regex متكررة (`do ... while (html !== previous)`) لمنع تجاوزات التداخل مثل `<scr<script>ipt>`.

### 8.6 ترجمة العناصر، ربط السمات، و`k-show` (`L2262–L2571`)

- **`compileElement(element, scope, instance, needAttrs, hasAnim, info)` (`L2264–L2359`):**
  - تفحص السمات الخاصة (`:`, `@`, `k-*`, أو قيمة تحتوي `{` وليست `on*`).
  - تعالج `k-bind` / `:`, `@` / `k-on:` / `k-click..keyup`, `k-ref`, `k-model`, `k-show` / `k-modal` / `k-dialog`, `k-text`, `k-html` (تُمرَّر دائمًا عبر `cleanHtml`), `k-cloak`, والتوجيهات المخصصة.
  - **ترتيب مقصود وحرج (`L2335–L2358`):**
    1. تترجم الأبناء أولًا (`compileNodes`).
    2. تربط `k-model` **بعد الأبناء** حتى تكون عناصر `<option>` داخل `<select>` موجودة بالفعل.
    3. تربط الأحداث `pendingEvents` **بعد `k-model`** حتى ترى معالجات `@input`/`@change` الحالة المحدَّثة بالفعل.
    4. تجدول حركة الدخول عبر `queuePostJob` إن وُجد `anim` ولم يكن هناك `k-show`.
- **`unwrap(element, scope, instance)` (`L2361–L2368`):** تفكّ `<template>` وتدرج أبناءه مكان العنصر ثم تترجمهم.
- **إدارة `class` و`style` المجزّأة (`L2371–L2435`):**
  - `normalizeClass` و`normalizeStyle` (تدعم السلاسل والمصفوفات والكائنات).
  - `setClassPart` (`L2396–L2404`)، `initStyle`/`setStylePart`/`renderStyle` (`L2406–L2435`): كل مصدر (السمة الثابتة `base`، الربط `:class`، النشر `k-bind`، والسمات الممرَّرة من الأب `fallthrough`) يملك "جزءًا" (`partId`) مستقلاً فلا يطمس أحدها الآخر؛ و`renderStyle` يدعم متغيرات CSS (`--*`) ويحافظ على `element._vshowHidden` (`display: none`).
- **حراس الأمان في `setAttr(element, key, value)` (`L2437–L2495`):**
  - `DANGEROUS_URI_ATTRS` (`L2439`) و`BLOCKED_DYNAMIC_TAGS` (`L2440`).
  - يرفض `BAD_PATH_KEYS` وأي سمة تبدأ بـ `on[a-z]` (`L2443`).
  - يعقّم `innerHTML` و`srcdoc` تلقائيًا عبر `cleanHtml`.
  - يفحص `DANGEROUS_URI_ATTRS` بـ `isUnsafeAttrUrl` ويحذف السمة مع تحذير أمني إن كانت خطرة.
  - يحفظ القيمة الحقيقية غير النصية في `element._value` لعناصر `VALUE_TAGS` (كي يعمل `k-model` مع الكائنات والأرقام في `<option>` و`radio`).
  - يصحّح حساسية حالة الأحرف لسمات SVG مثل `viewBox` و`preserveAspectRatio` (`L2486–L2488`).
- **`bindAttr` (`L2497–L2507`), `syncDialogVisibility` (`L2509–L2528`), `bindShow` (`L2530–L2571`):**
  - دعم أصيل لعنصر `<dialog>` مع `k-show`/`k-modal`/`k-dialog`: يستدعي `showModal()`/`close()` ويربط حدث `close` لإعادة إسناد التعبير إلى `false` عند إغلاق الحوار بزر Escape.

### 8.7 الأحداث وإيماءات اللمس (`L2573–L2732`)

- **`eventConfig(rawEventName)` (`L2584–L2603`):** يحلّل ويخبّئ في `eventConfigs` (بحد 500) نوع الحدث ومعدّلات التدفق (`prevent`, `stop`, `self`, `once`, `capture`, `passive`, `exact`)، معدّلات النظام (`ctrl`, `shift`, `alt`, `meta`)، ومفاتيح لوحة المفاتيح/أزرار الفأرة (`keyAliases`, `mouseButtons`). إذا لم توجد معدّلات (`plain = true`) يولّد معالجًا مباشرًا بصفر فحوصات إضافية.
- **`matchesKeyOrMouseModifiers` (`L2605–L2617`) و`bindEvent` (`L2619–L2640`):** يوجّه الأحداث إلى `bindGesture` إذا كان النوع ضمن `gestureTypes`.
- **أحداث تسمعها القائمة مرة واحدة (`SHARED_EVENT_TYPES`, `shareRowEvent`, `dispatchSharedEvent`):**
  - في صف له خطة، يُحفظ الحدث العادي (بلا معدّلات، من أنواع `SHARED_EVENT_TYPES` مثل `click` و`input`) على عنصره تحت رمز (`sharedEventKey`)، ويُضاف مستمع واحد لكل نوع على العنصر الذي تدخل فيه الصفوف. فقائمة من 1,000 صف فيها `@click` على عنصرين لا تضيف 2,000 مستمع (نحو 180 بايت لكل واحد في المتصفح).
  - يستمع العنصر في طور الالتقاط (`capture`)، ثم يمرّ من هدف الحدث صعودًا كما لو كان الحدث يصعد: معالجات الصف تعمل قبل معالجات القائمة نفسها وما فوقها، و`$event.stopPropagation()` يوقفها، و`$event.currentTarget` هو عنصر الصف أثناء المعالج.
  - `markSharedEvents` (في `buildPlan`) لا يشارك نوعًا إذا كان لأي مستمع منه في الصف معدّل (`@click.stop`)، فتبقى مستمعات ذلك النوع على عناصرها بترتيبها المعتاد. في قائمة داخل قائمة يقوم عنصر القائمة الخارجية بالعمل كله مرة واحدة.
- **`bindGesture(element, type, mods, scope, expr)` (`L2647–L2732`):**
  - مبني على `Pointer Events` (`pointerdown`, `pointermove`, `pointercancel`, `pointerup`) ليعمل مع اللمس والقلم والفأرة.
  - القواعد: `tap` (حركة أقل من 10px ومدة أقل من 500ms)، `longpress` (ثبات 500ms بدون حركة > 10px)، `swipe`/`swipeleft`/`swiperight`/`swipeup`/`swipedown` (مسافة ≥ 40px خلال ≤ 800ms).
  - يضبط `element.style.touchAction` تلقائيًا (`pan-y` للسحب الأفقي و`pan-x` للعمودي) للحفاظ على التمرير الأصلي للمتصفح (`L2677–L2680`).

### 8.8 الربط ثنائي الاتجاه `k-model`، التوجيهات المخصصة، والمراجع (`L2734–L2900`)

- **`toNumber` (`L2735–L2738`), `valueOf` (`L2740`), `bindModel` (`L2742–L2834`):**
  - `checkbox` (`L2749–L2768`): يدعم القيمة المنطقية أو مصفوفة قيم عبر `looseEqual` و`push`/`splice`.
  - `radio` (`L2770–L2778`): يقارن عبر `looseEqual` و`valueOf`.
  - `SELECT` (`L2780–L2810`): يدعم `multiple` والمفرد، **ويستخدم `MutationObserver` (`L2790–L2802`)** مع `pauseTracking()` لإعادة مزامنة التحديد تلقائيًا إذا أُضيفت عناصر `<option>` لاحقًا بواسطة `k-each` (مع فصله في `onScopeDispose`).
  - حقول النص والأرقام (`L2812–L2833`):
    - **فخ الأرقام العشرية (`L2816`):** لا يكتب فوق الحقل أثناء كتابة المستخدم لرقم غير مكتمل مثل `"1."` طالما `toNumber(element.value) === modelValue`.
    - **دعم IME (`L2822`, `L2828`):** يتجاهل أحداث `input` أثناء `event.isComposing` ويعيد إطلاق `input` عند `compositionend`.
    - يدعم المعدّلات `.lazy`, `.trim`, `.number`.
- **التوجيهات المخصصة (`resolveFrom` `L2837–L2844`, `bindCustomDirective` `L2846–L2878`):** تدعم خطافات `ready`, `update`, `destroy` (أو دالة واحدة تُستخدم لـ `ready` و`update`) مع آلة حالة من 3 مراحل (`0` ابتدائي، `1` في طابور التركيب، `2` مُركَّب).
- **مراجع القالب `setRef(instance, name, value)` (`L2881–L2900`):** تملأ `instance.refs[name]` وكذلك متغير `state` أو `signal` مطابق في `instance.setupState` إن وُجد، وتعيدهما إلى `null`/تحذفهما في `onScopeDispose` فقط إذا لم تُستبدل القيمة بمرجع أحدث.

### 8.9 الكتل وخطط الصفوف السريعة (Blocks, Row Plans & Selectors) (`L2902–L3250`)

هذا أحد أهم تحسينات الأداء في Kreft (مصمّم لتسريع جداول وقوائم تضم آلاف الصفوف):

- **`removeRange(start, end)` (`L2903–L2911`):** يزيل كل العقد بين `start` و`end` شاملة الطرفين.
- **خطط الصفوف (`Row Plans`) (`L2912–L3163`):**
  - الثوابت: `PLAN_SKIP_TAGS`, `OP_TEXT_EFFECT (0)`, `OP_TEXT_PLAIN (1)`, `OP_ATTR (2)`, `OP_EVENT (3)`.
  - **`buildPlan(root, instance)` (`L2940–L2990`):** يزور شجرة القالب مرة واحدة؛ إذا كانت كلها عناصر عادية بدون توجيهات `k-*` أو مكوّنات أو فتحات أو وسوم مخصصة، ينتج قائمة عمليات مسطّحة تحمل مسار الفهارس `path` لكل عقدة مستهدفة. عند استنساخ صف لاحقًا، تقفز `runPlan` (`L3101–L3128`) عبر `nodeAt(root, path)` (`L2992–L3001`) مباشرةً دون مشي DOM كامل.
  - **تحسين المُختار (Selector Optimization) (`parseSelector` `L2929–L2938`, `makeSelector` `L3005–L3035`, `bindSelectorClass` `L3037–L3099`):**
    - يتعرّف على النمط الشائع `class={selected === row.id ? 'danger' : ''}` حيث يكون أحد الطرفين محليًا للصف (`locals`) والآخر حالة مشتركة على مستوى القائمة.
    - بدلًا من إنشاء 10,000 تأثير تعيد التقييم عند تغيير `selected`، ينشئ **مراقبًا واحدًا مشتركًا (`makeSelector`)** على نطاق القائمة مع جدول اشتراكات `Map<key, subscriber | Set>` يُخطر **فقط الصف القديم والصف الجديد** في زمن $O(1)$!
    - مكان كل صف في هذا الجدول كائن واحد من الصنف `SelectorEffect`: هو التأثير الذي يتبع مفتاح الصف، وإيقافه (`stop`) يخرجه من الجدول، بدل تأثير و closure واشتراك ودالة تنظيف لكل صف.
  - **`getCachedTemplatePlan(rawTemplate, instance)` (`L3131–L3163`):** مخبأ في `tplInfo = new WeakMap()`. **ملاحظة ذكية:** في أول تركيب للقالب يكتفي بتسجيله دون تكلفة تحليل؛ وفي التركيب الثاني فما بعده يبني `infos` و`plan` (ويبطل الخطة إذا تغيّر `compVersion` بعد تسجيل مكوّنات جديدة).
- **`mountBlock(parent, before, rawTemplate, scope, instance, customMount, listRow)` (`L3167–L3250`):**
  - `listRow` يُعطى لصف من قائمة `{for}`: `{ eventRoot, compact }`. `eventRoot` هو العنصر الذي تدخل فيه الصفوف، وتُسمع عنده أحداث الصف العادية (انظر `shareRowEvent`).
  - عند `compact = true` وكون الكتلة عنصرًا واحدًا عاديًا (مثل `<tr>` في قائمة)، يستغني عن إنشاء عقدتي `start`/`end` النصيتين ويستخدم العنصر نفسه كبداية ونهاية لتقليل عدد عقد DOM.
  - يعيد كائنًا من الصنف `Block` فيه `start` و`end` و`scope`، ودواله `stop()` و`remove()` و`leave(anim, onDone)` و`move(targetParent, targetBefore)` مشتركة على النموذج (prototype)، لا closures جديدة لكل صف.

### 8.10 الشروط (`k-match`, `k-if`) والقوائم (`k-each` + `stayMask` LIS) (`L3252–L3626`)

- **`caseCond` (`L3259–L3263`) و`compileMatch` (`L3265–L3299`):** يعيد كتابة `k-match`/`k-case`/`k-default` إلى `k-if`/`k-elif`/`k-else` ثم يمررها إلى `compile` حتى تعمل الحركات والمكوّنات والقوالب بشكل متطابق تمامًا.
- **`collectIfBranches` (`L3302–L3332`) و`compileIf` (`L3334–L3374`):**
  - يلتقط كل الإخوة المتتالين (`k-if`, `k-elif`, `k-else`) متجاهلًا المسافات والتعليقات.
  - يستخدم عدّاد `generation` (`L3345`, `L3353`, `L3358`) لمنع سباق الحركات (race condition) عند التبديل السريع مع `k-animate.after`.
- **القوائم `k-each` (`L3376–L3626`):**
  - `forAliasRE` (`L3377`): يدعم `(item, index) in list`, `item in list`, `(val, key, idx) of obj`.
  - `toEntries(source)` (`L3379–L3387`): يطبّع الأرقام (1..N)، السلاسل، المصفوفات، أي `Iterable`، والكائنات العادية.
  - **خوارزمية أطول تتابع متزايد `stayMask(indices)` (`L3391–L3419`):**
    - **المشكلة:** عند إعادة ترتيب قائمة ذات مفاتيح `k-key`، نريد تحريك أقل عدد ممكن من عقد DOM.
    - **الحل:** خوارزمية LIS القياسية بزمن $O(N \log N)$ باستخدام البحث الثنائي على `tails` ومصفوفتين مدمجتين `Int32Array(prev)` و`Uint8Array(mask)`. العناصر الجديدة تأخذ `-1` فتُتخطّى؛ العناصر التي تحمل `mask[i] === 1` تبقى في مكانها دون أي `insertBefore`!
  - **التفريغ السريع للحاوية (`BLANK_OK`, `onlyThisList`, `clearAllListBlocks`) (`L3423–L3466`):**
    - إذا أُزيلت جميع الصفوف وكان عددها > 16 وبدون حركة، ووجدت `onlyThisList` أن القائمة هي المحتوى الوحيد في الأب، تستخدم `parent.textContent = ''` + إعادة المرساة (أسرع بكثير من حذف العقد واحدة تلو الأخرى)، وإلا تستخدم `Range.deleteContents()`.
  - **`extractEmptyTemplate` (`L3437–L3448`):** تلتقط العنصر الشقيق `k-empty` لعرضه عندما تكون القائمة فارغة.
  - **`compileFor` (`L3470–L3626`):**
    - يزيل المسافات المحيطة داخل `<template>` في الجداول/القوائم (`BLANK_OK`) ليظل الصف عنصرًا واحدًا مؤهلًا لـ `compact` و`Row Plans`.
    - **مسار سريع للمفاتيح `keyDirect` (`L3504–L3506`):** لـ `k-key="row.id"` يقرأ المفتاح مباشرةً بـ `walkPath(locals, keyDirect)` دون إنشاء `createChildScope` لكل صف.
    - **تنبيه المطوّر (`warnedLoads` `L3468`, `L3526–L3531`):** إذا حاول المطوّر التكرار على كائن `load` مباشرةً (`__kreftLoad`) بدلًا من `users.data`، يطبع تحذيرًا واضحًا مرة واحدة ويعامله كقائمة فارغة.
    - يجمّع الصفوف الجديدة المتجاورة داخل `DocumentFragment` واحد (`batchFragment`) لإدراجها في عملية DOM واحدة (`flushBatch`)، ويدعم حركات FLIP عبر `beforeRects` و`playMoves`.

### 8.11 الفتحات (`<slot>`) والحركات (`k-animate` وFLIP) (`L3628–L3864`)

- **`buildSlotLocals` (`L3629–L3658`) و`compileSlot` (`L3660–L3699`):**
  - تدعم الفتحات المسماة والافتراضية وScoped Slots مع تفكيك الكائنات والقيم الافتراضية (`{ item: row = {} }`).
  - **تفصيل معماري مهم (`L3695–L3697`):** تُترجم الفتحة في نطاق الأب (`slot.scope`) لكن مع وراثة `provides` من المكوّن المالك لـ `<slot>` عبر `Object.create(slot.inst, { provides: { value: instance.provides, ... } })` حتى تصل القيم التي يشاركها الـ Layout عبر `share` إلى الصفحة المدرجة داخل فتحته!
- **نظام الحركات `k-animate` (`L3701–L3864`):**
  - `PRESET_CSS` (`L3706–L3717`) و`addPresets()` (`L3721–L3730`): يحقن أنماط `fade`, `slide`, `scale`, `pop` و`*-move` في بداية `<head>` مرة واحدة (ما لم تكن محقونة مسبقًا بـ `data-kreft-presets` من `kreft build`).
  - `readAnimate(element)` (`L3732–L3748`): يقرأ `k-animate`, `.first`, `.after`.
  - **`raf(fn)` (`L3752–L3762`):** **فخ تبويبات الخلفية:** يستدعي `requestAnimationFrame` مع مهلة أمان `setTimeout(runOnce, 100)` حتى لا يتجمد `k-animate.after` إلى الأبد إذا كان التبويب في الخلفية أو الـ WebView مجمّدًا.
  - `animTime(element)` (`L3765–L3780`): يحسب أطول مدة (مدة + تأخير) بين `transition` و`animation` من `getComputedStyle`.
  - `animate` (`L3782–L3811`): يطبّق `*-from` ثم بعد إطارين (`raf(() => raf(...))`) يبدّل إلى `*-to`، ويطلق أحداث `animate-in`/`animate-out` و`*-end`، ويدعم إلغاء الحركة الجارية عبر `element._kreftAnim()`.
  - `rangeEls` (`L3813–L3819`), `firstEl` (`L3821`), `animateRange` (`L3824–L3839`), و**حركة FLIP `playMoves` (`L3842–L3864`)**: تحسب الفارق `(dx, dy)`، تطبّق الإزاحة العكسية بدون انتقال، تجبر إعادة التدفق (`void element.offsetHeight`)، ثم تضيف `*-move` وتزيل الإزاحة لينزلق العنصر بسلاسة.

### 8.12 الإبقاء `keep`، المكوّن الديناميكي، `<kreft-view>`، الأقسام، الانتظار، والبوابات (`L3866–L4324`)

- **الإبقاء `keep` و`makeSwitch` (`L3866–L3969`):**
  - `currentKeep` (`L3868`) و`keepHooks(keepContext, hookName)` (`L3870–L3879`): تُشغّل خطافات `on show` / `on hide` على جميع المكوّنات الداخلية عند إخفاء أو استعادة عرض محفوظ.
  - `makeSwitch(anchor, { anim, keep, max })` (`L3882–L3957`): يدير تبديل عرض واحد أمام `anchor` مع ذاكرة LRU (`Map`) بحد أقصى `max` (عند الإخفاء ينقل العقد إلى `DocumentFragment` خارج الشاشة دون إيقاف تأثيراتها أو تدمير حالتها، وعند تجاوز `max` يزيل أقدم مدخلة).
  - `readSwitchOptions` (`L3959–L3969`): يقرأ `k-animate` و`keep="5"`.
- **`<kreft-component :is>` (`compileDynamic` `L3972–L4017`):**
  - **حارسان أمنيان:**
    1. إذا كان `:is` مسار `.kreft`، يفحص `ownComponentUrl(is)` (`L3994–L3998`) ويرفض التحميل من أصل خارجي.
    2. إذا كان اسم وسم HTML ديناميكيًا، يتحقق من النمط `/^[a-zA-Z][a-zA-Z0-9-]*$/` ويحظر `BLOCKED_DYNAMIC_TAGS` (`script`, `iframe`, `object`, `embed`, `style`, `meta`, `link`, ...) (`L4007–L4010`).
- **`<kreft-view>` والتخطيطات (`NO_LAYOUT`, `layoutDef`, `compileView`, `showPages`) (`L4019–L4159`):**
  - يدعم التوجيه المتداخل (بحساب `viewDepth` من سلسلة الآباء) والتخطيطات `layout` التي تبقى مُركَّبة وتحافظ على حالتها عند التنقل بين صفحات تستخدم نفس التخطيط.
  - **آلية البوابة `pageGates` (`L4028`, `L4046`, `L4070–L4128`):** عند تحميل صفحة غير متزامنة قد تعلن عن `layout` خاص بها داخل ملف `.kreft`، ينتظر المستوى الأعلى تحميلها أولًا (`loadDef`) قبل تمريرها عبر `approvedLevel` و`k-page` حتى لا يومض تخطيط خاطئ.
  - عند فشل تحميل الصفحة ووجود مجلد `errors` في الموجّه، يستدعي `router.abort(500, ...)` تلقائيًا (`L4092–L4107`).
- **الأقسام والمواضع `<kreft-section>` و`<kreft-yield>` (`L4161–L4208`):**
  - مخزن تفاعلي `sections = reactive({})` يحفظ مكدّسًا لكل اسم قسم؛ آخر صفحة مُركَّبة تفوز (`stack[stack.length - 1]`).
  - تبقى الكتلة مرتبطة بنطاق الصفحة وحالتها وأنماطها (`topEntry.owner.run(...)`) رغم ظهورها داخل موضع التخطيط.
- **الانتظار `<kreft-wait>` (`waitFor` `L4220–L4230`, `compileWait` `L4232–L4310`):**
  - يلتقط تلقائيًا كل الوعود المسجّلة أثناء تركيب المحتوى (ملفات `.kreft` الكسولة، بيانات `load`، وخطافات `on start` غير المتزامنة) عبر المتغيرين `currentWait` و`setupWaits`.
  - يبني المحتوى داخل `offscreenHolder` خارج المستند، ويعرض قالب `k-waiting` حتى تسوية كل الوعود، ثم ينقل المحتوى دفعة واحدة أو يعرض قالب `k-failed="error"` عند الفشل.
- **البوابات `<kreft-portal to="body">` (`compileTeleport` `L4313–L4323`):** ينقل المحتوى إلى العنصر المطابق للمحدّد CSS ويزيل نطاق العقد تلقائيًا في `onScopeDispose`.

---

## 9. نظام المكوّنات ودورة الحياة (Components & Lifecycle) — `L4325–L5364`

### 9.1 حلّ المكوّنات وتطبيع الخصائص (`L4328–L4393`)

- **حالة النظام (`L4328–L4333`):** `compUid` (عدّاد معرّفات النسخ)، `currentInstance` (النسخة النشطة أثناء `init`/`ready`)، `getCurrentInstance()`، و`compVersion` (يزيد عند كل `app.component()` أو `app.components()` لإبطال ذاكرات التخزين المؤقت).
- **`resolveComponentDir(name, dirs)` (`L4335–L4346`):** يحوّل اسم الوسم (مثل `ui-card`) إلى مسار PascalCase (`dir + 'UiCard.kreft'`) للتحميل التلقائي من مجلدات المكوّنات المسجّلة عبر `app.components(prefix, dir)`.
- **`resolveComponent(name, instance)` (`L4348–L4365`):** يخبّئ نتيجة البحث في `instance.compMemo` (مُبطَلة عند تغيّر `compVersion`) وفق الأولوية: المكوّنات المحلية `instance.def.components` ← مكوّنات التطبيق العامة `appContext.components` ← مجلدات التحميل التلقائي `componentDirs`.
- **`normalizePropsOptions(raw)` (`L4367–L4379`), `hasType` (`L4381`), `resolvePropValue` (`L4383–L4393`):**
  - تدعم تعريف الـ props كمصفوفة أو كائن؛ تُطبّع الأسماء بـ `camelize`.
  - تستدعي الدوال الافتراضية (`default()`) ما لم يكن نوع الـ prop نفسه `Function` (`L4386`).
  - للخصائص المنطقية (`Boolean`): غيابها يعطي `false`، ووجودها بلا قيمة (`<Comp disabled>`) يعطي `true` ما لم يُسمح لها أيضًا بـ `String` (`L4388–L4391`).

### 9.2 تحضير القوالب وتوسيع كتل `{if}`/`{for}` وحماية SVG (`L4395–L4673`)

- **`VOID_RE` (`L4395`) و`expandSelfClosing(html)` (`L4397–L4401`):**
  - **سبب التصميم:** محلّل HTML5 لا يفهم الوسوم المخصصة ذاتية الإغلاق (`<MyCard />`) ويعاملها كوسوم مفتوحة تبتلع ما بعدها؛ لذا تُوسَّع كل الوسوم غير الفارغة (غير `VOID_RE`) إلى `<MyCard></MyCard>`.
- **`SVG_TAGS` (`L4405`), `SVG_VALIDATED_ATTR_RE` (`L4406`), `quoteBraceAttrs(html)` (`L4408–L4461`):**
  - يضيف علامات تنصيص حول `attr={expr}` لأن HTML يقطع القيم غير المقتبسة عند المسافات.
  - **فخ SVG الدقيق (`L4440–L4449`):** سمات SVG التي يتحقق منها المتصفح لحظة التحليل (مثل `d`, `points`, `viewBox`, `transform`, `x`, `y`, `cx`, `r`...) تُطلق أخطاء في الكونسول إذا رآها محلّل SVG بقيمة `{pathData}`. لذا يعيد `quoteBraceAttrs` كتابتها إلى `:d="pathData"` كي لا يلمسها محلّل SVG قبل ترجمة Kreft.
- **`escAttr` (`L4464`), `isIfBlock(braceText)` (`L4466–L4484`), `expandBlocks(html)` (`L4486–L4654`):**
  - يحوّل صياغة الكتل الشبيهة بـ Svelte (`{if cond} ... {elif} ... {else} ... {/if}` و`{for x in list key x.id animate slide} ... {empty} ... {/for}`) إلى `<template k-if="...">` و`<template k-each="..." k-key="..." k-animate="...">`.
  - **تفصيل ذكي في `isIfBlock` (`L4475–L4482`):** يميّز بين كتلة القالب `{if (a || b)}` وبين تعبير جافاسكربت مضمّن مثل `{ if (a) b() }` بفحص هل القوس `(` يغلق عند نهاية الكتلة أم لا.
  - يتحقق عبر `openStack` من التداخل الصحيح ويعطي رسائل `SyntaxError` دقيقة برقم السطر (بما في ذلك منع وضع `{if}` أو `{for}` داخل سمات وسم HTML `L4532–L4538`).
  - يتجاوز تعبيرات `{...}` العادية كوحدة واحدة حتى لا يربك وجود `<` أو `>` داخلها علم `inTag` (`L4541–L4553`).
- **`prepareTemplate` (`L4656`) و`getTemplate(def)` (`L4658–L4673`):** يمرّر المصدر عبر `expandSelfClosing` → `expandBlocks` → `quoteBraceAttrs`، يدعم محدّدات `#id`، ويطبّق `markScope` لعزل `<style scoped>`، ثم يخبّئ `DocumentFragment` في `def.__tpl`.

### 9.3 سياق المكوّن (`createCtx`) وإعداده (`setupComponent`) (`L4675–L4835`)

- **`publicGetters` (`L4675–L4702`):** يوفر `$el`, `$props`, `$attrs`, `$slots` (مغلف بـ `ciProxy`), `$refs`, `$send`/`send`, `$parent`, `$root`, `$tick`, `$bus`, `$store`, `env`/`$env`, `abort`, `$watch`, ودوال الترجمة (`$t`, `$trans`, `$__`, `$choice`, `$trans_choice`, `$locale`, `$dir`).
- **`createCtx(instance)` (`L4705–L4741`):**
  - الوكيل الذي تقرأ وتكتب منه القوالب و`this` في Options API.
  - ترتيب أولوية القراءة (`get`): `setupState` ← `data` ← `opts` ← `props` ← `publicGetters` ← `appContext.config.globals` ← `Kreftjs`.
  - عند الكتابة (`set`): يرفض تعديل `props` بتحذير، وإلا يكتب في المخزن المطابق أو في `instance.data`.
- **`setupComponent(instance)` (`L4743–L4820`):**
  - يستدعي `def.init(shallowReadonly(instance.props), { send, attrs, slots, expose })` ويحفظ النتيجة التفاعلية في `instance.setupState`.
  - يعالج `def.receive` (مصفوفة أو كائن مع `from`/`fallback`)، ثم يمسح خصائص `def` (متجاهلًا `RESERVED_KEYS` `L4822–L4825` وما يبدأ بـ `__`): الـ getters تصبح `computed`، الدوال تُربط بـ `ctx`، والقيم العادية تُنسخ بـ `cloneState` (`L4827–L4835`) حتى لا تشترك النسخ في نفس الكائن بينما تبقى الـ stores والـ refs و`markRaw` مشتركة عمدًا.
  - يسجّل `def.watch`، `def.share`، `def.saved` (عبر `storage` و`keepSaved`)، `def.start` (ممرّرًا إلى `waitFor` لدعم `<kreft-wait>`)، وخطافات دورة الحياة.

### 9.4 تركيب المكوّن (`mountComponent`) وتمرير السمات (`L4837–L5252`)

- **`parseComponentTagAttributes(element, propNorm, parentScope)` (`L4837–L4916`):** يفرز سمات وسم المكوّن إلى: `staticProps`, `dynamicProps`, `attrs`, `dynamicAttrs`, `listeners` (مع تحويل `k-model:foo` إلى prop `foo` + مستمع `update:foo`), `refName`, `showExpr`, `spreadExpr`.
- **`bindComponentProps(...)` (`L4918–L4983`):** يربط الخصائص الثابتة والديناميكية، و`options.props`، و`options.liveProps` (الممرّرة من `<kreft-view>` لـ route params)، و`k-bind` spread، مع تشغيل `checkProp` وتحذيرات `required`.
- **`extractComponentSlots(element, parentScope, parentInstance)` (`L4985–L5014`):** يستخرج الفتحات المسماة (`<template k-slot:name="pattern">`) والفتحة الافتراضية (`default`).
- **`mountComponent(element, def, parentScope, parentInst, options)` (`L5016–L5232`):**
  - **المسار غير المتزامن (`L5022–L5052`):** للمكوّنات الكسولة (`__loader`) أو ذات `templateUrl`، يضع مرساة نصية، يحفظ `ownerScope`/`currentWait`/`currentKeep`، يحمّل التعريف بـ `loadDef`، ثم يركّبه في مكانه مع إبقاء سياق `<kreft-wait>` و`keep` نشطًا.
  - ينشئ كائن `instance` الكامل (`provides` يرث من الأب أو التطبيق عبر `Object.create`)، ويسجّله في `liveInstances` مع بيانات `instance.hot` في وضع التطوير (`L5098–L5108`).
  - يربط `instance.scope.beforeStops` بـ `destroy` و`cleanups` بـ `destroyed` وحذف النسخة من `keep` و`liveInstances`.
  - **تأجيل عرض القالب داخل `<kreft-wait>` (`L5135–L5227`):** إذا جمع `setupComponent` وعودًا في `setupDone` (من `load` أو `async on start`)، يؤجّل استدعاء `buildView()` حتى تنتهي `Promise.all(setupDone)` كي لا يُعرض القالب ببيانات ناقصة.
  - **تمرير السمات (Attribute Fallthrough) (`L5151–L5163`, `applyFallthrough` `L5234–L5252`):** إذا كان للمكوّن عنصر جذر واحد ولم يُعطَّل `passAttrs: false`، يمرّر `class` و`style` (عبر `partId = 'a' + instance.uid`) وبقية السمات غير المعلنة والمستمعات الأصلية إلى الجذر تلقائيًا.
  - يجدول `mountedJob` عبر `queuePostJob(..., start)` ليُشغّل `on ready` (و`on show` إن كان داخل `keep`) بمجرد اتصال العقدة بالـ DOM، مع ضبط `currentInstance` و`instance.scope.run` حتى تُنظَّف أي مؤقتات أو مراقبين أُنشئوا داخل `on ready` تلقائيًا عند التدمير.

### 9.5 `share`/`receive` وخطافات دورة الحياة والمؤقتات (`L5254–L5363`)

- **`share(key, value)` (`L5255–L5258`) و`receive(key, fallback)` (`L5260–L5267`):** حقن تبعيات هرمي عبر سلسلة نماذج `provides`.
- **`createLifecycleHook` (`L5269–L5286`):** يولّد `onReady`, `onDestroy`, `onDestroyed`, `onUpdate`, `onShow`, `onHide` ومرادفات Vue (`onMounted`, `onUnmounted`, `onBeforeUnmount`, `onUpdated`).
- **`useInterval` (`L5289–L5293`) و`useTimeout` (`L5295–L5299`):** مؤقتات تنظّف نفسها تلقائيًا في `activeScope.cleanups`.
- **`useInactivityTimer(options)` (`L5303–L5363`):**
  - مراقب خمول للوحات التحكم يقرأ المهلة والتحذير من الإعدادات أو `env.PUBLIC_SESSION_TIMEOUT` (الافتراضي 15 دقيقة)، ويستمع لأحداث التفاعل بـ `{ passive: true }`، وينظّف نفسه في `activeScope.cleanups`.
  - **حارس أمني ضد Open Redirect (`L5316`):** `const redirectUrl = /^\/(?!\/)/.test(rawRedirect) ? rawRedirect : '/login?reason=inactive';` يسمح فقط بمسارات نسبية تبدأ بـ `/` مفردة (ويمنع `//evil.com` أو `https://...`).

---

## 10. التحقق من بيئة التشغيل المستهدفة (Target Shell Enforcement) — `L5365–L5545`

- **ثوابت الأهداف (`L5374–L5414`):**
  - `BUILD_TARGET = ''` (`L5374`): سطر محجوز يستبدله `kreft build --target ...` بالهدف الفعلي (`electron`, `tauri`, `desktop`, `mobile`, `harmony`, `tv`).
  - `TARGET_SHELLS` (`L5376–L5384`): يربط كل هدف بالأغلفة المسموح بها (مثل `desktop` → `['electron', 'tauri']`، `tv` → `['capacitor', 'webos', 'tizen']`).
  - `TARGET_KIND` و`TARGET_TEXT` (بالعربية والإنجليزية).
- **`detectShell()` (`L5417–L5439`):**
  - **تفصيل مهم (`L5422–L5423`):** يفحص Tauri (`__TAURI_INTERNALS__` / `__TAURI__`) **قبل** Electron لأن Tauri يوفّر أيضًا `window.kreftDesktop`.
  - يفحص Electron، Capacitor (`isNativePlatform()`), HarmonyOS (`__KREFT_HARMONY__` أو `protocol === 'resource:'`), webOS، وTizen.
- **`appTarget()` (`L5442–L5451`), `targetCheck()` (`L5454–L5460`), `targetText()` (`L5462–L5465`):** في وضع `kreft dev` يقرأ التلميح `window.__KREFT_TARGET__` ويسمح بالمعاينة في المتصفح تحت شريط تنبيه قابل للإغلاق (`showDevTargetNotice` `L5506–L5531`)؛ أما في البناء الإنتاجي (`dev: false`) فيستبدل الصفحة بصفحة توضيحية (`showNotInBrowser` `L5471–L5503`) ويمنع تركيب التطبيق.
- **الفحص المبكر (`L5534–L5544`):** يُنفَّذ فور جاهزية DOM حتى لو لم يستدعِ كود التطبيق `mount()`.

---

## 11. إنشاء التطبيق (`Kreftjs.app` / `createApp`) — `L5546–L5664`

- **`renderingString` (`L5549`):** علم داخلي يُضبط إلى `true` أثناء `Kreftjs.render()` لتجاوز فحص `targetCheck()`.
- **`createApp(rootComponent, rootProps)` (`L5551–L5663`):**
  - ينشئ `context` (`components`, `componentDirs`, `directives`, `provides`, `config.globals`) ويعيد واجهة متسلسلة:
    - `component(name, def)`: يسجّل مكوّنًا عامًا ويرفع `compVersion++`.
    - `components(prefix, dir)`: يسجّل مجلد تحميل تلقائي للمكوّنات دون تكرار ويرفع `compVersion++`.
    - `directive(name, def)`, `share(key, value)`, `use(plugin, ...options)`.
    - **`mount(target)` (`L5606–L5653`):**
      - يتحقق من `targetCheck()` ويمنع البدء في المتصفح إذا كان بناءً أصيلًا غير تطويري.
      - **دعم SSG/SSR (`L5625–L5630`):** إذا كان للحاوية سمة `data-kreft-ssg` يقرأ القالب الأصلي غير المترجم من `<template data-kreft-ssg-source>`.
      - ينسخ تعريف المكوّن الجذر بـ `Object.getOwnPropertyDescriptors` للحفاظ على الـ `getters` كقيم مشتقة (`L5634`).
      - يزيل `k-cloak`/`s-cloak`، ينشئ `EffectScope(true)` منفصل (`appScope`)، ويركّب المكوّن الجذر، ثم يفرّغ `flushPostJobs()`.
    - **`unmount()` (`L5655–L5659`):** يوقف `appScope` ويفرّغ الحاوية.

---

## 12. الحالة، المخازن المشتركة، والتخزين الدائم (`state`, `store`, `storage`, `saved`) — `L5665–L5890`

### 12.1 `state` والمخازن المشتركة `store` (`L5665–L5760`)

- **`state(obj)` (`L5673–L5691`):** ينشئ كائنًا تفاعليًا بلا `.value`، حيث تتحوّل كل `get` إلى `computed` مربوط بـ `proxy` وتُربط كل دالة بـ `proxy`.
- **`stores` (`L5695`) و`store(name, obj, options)` (`L5697–L5710`):**
  - إذا لم يكن المعامل الأول نصًا يعيد `state(name)` مباشرةً.
  - للمخازن المسماة: يسجّلها في `stores[name]` (المتاحة كـ `$store.name`)، يضيف أدوات المخزن عبر `addStoreTools`، وإذا مُرّر `{ saved: true | ['field'] }` يحفظ الحقول تلقائيًا بـ `keepFields(..., 'store.' + name)`.
- **`storeLog` (`L5713`), `addStoreTools(storeProxy, name)` (`L5715–L5750`), `dataKeys(obj)` (`L5753–L5759`):**
  - تضيف خصائص غير قابلة للتعداد: `$name`, `$reset()` (تعيد الحقول للقطة الابتدائية المنسوخة بـ `cloneState`), `$patch(fn | obj)`, و`$watch(fn)`.
  - في وضع التطوير (`devMode()`), تغلّف كل دوال المخزن لتسجيل استدعاءاتها في `storeLog` (بحد 200 سجل) للعرض في DevTools.

### 12.2 التخزين الدائم `storage` و`saved` (`L5761–L5890`)

- **`STORAGE_PREFIX = 'kreft:'` (`L5769`) و`getLocalStorage()` (`L5771–L5778`):** وصول آمن داخل `try/catch` لتفادي الأخطاء في التصفح الخاص أو `iframe` المعزولة.
- **`storage` (`L5780–L5843`):** واجهة JSON كاملة (`has`, `get`, `set`, `remove`, `clear`, `keys`). ميزة مهمة: `clear()` و`keys()` تعملان فقط على المفاتيح التي تبدأ بـ `'kreft:'` فلا تمس بيانات التطبيق الأخرى.
- **`keepSaved(get, set, key)` (`L5846–L5860`):**
  - تراقب `get` بعمق (`deep: true`) وتكتب في `storage.set` عند كل تغيير.
  - تستمع لحدث `window.addEventListener('storage', onStorage)` لمزامنة التغييرات تلقائيًا بين تبويبات المتصفح، وتزيل المستمع في `onScopeDispose`.
- **`keepFields` (`L5863–L5880`) و`saved(key, initial)` (`L5882–L5889`):** تخزين حقول متعددة تحت مفتاح واحد، أو إنشاء إشارة `ref` محفوظة تلقائيًا.

---

## 13. عميل API، إجراءات الخادم، والبث اللحظي (`API`, `Actions`, `Echo`) — `L5891–L6622`

### 13.1 عميل HTTP (`ApiError`, `createApi`, `api`) (`L5891–L6188`)

- **الصنف `ApiError` (`L5902–L5911`):** يرث من `Error` ويحمل `status`, `data`, `errors` (`data.errors` لأخطاء التحقق 422), و`response`.
- **`isBodyAsIs` (`L5913–L5919`) و`joinUrl` (`L5921–L5924`):** لا يحوّل `FormData`, `Blob`, `URLSearchParams`, `ArrayBuffer`, أو السلاسل إلى JSON.
- **`takeServerData(key)` (`L5928–L5948`):** يستهلك مرة واحدة استجابات `GET` المحقونة من SSR/Prerender داخل `<script id="kreft-data">` ثم يزيل الوسم من DOM؛ ما يمنع إعادة طلب البيانات فور الـ hydration.
- **`buildApiHeaders(method, fullUrl, options, body)` (`L5950–L5993`):**
  - **حماية أمنية ضد تسريب الرموز (Token Leak Guard) (`L5951–L5983`):** يحسب `sameOrigin` و`baseOrigin` عبر `new URL`.
    - ترويسات `X-Requested-With`, `X-CSRF-TOKEN` (من `<meta name="csrf-token">`), `X-XSRF-TOKEN` (من الكوكيز), و`X-Socket-ID` (لاستبعاد التبويب الحالي في `broadcast().toOthers()`) تُرسل **فقط لـ `sameOrigin`**.
    - ترويسة `Authorization: Bearer <token>` تُرسل **فقط لـ `trusted = sameOrigin || baseOrigin`**، ولا تُرسل أبدًا لروابط طرف ثالث.
- **`createApi(defaults)` (`L5995–L6180`):**
  - يدعم `base`, `headers`, `timeout` (افتراضيًا 30 ثانية عبر `AbortController`), `credentials: 'same-origin'`, `query`, `signal`, `full: true`, و`handler` مخصص (للاختبارات أو الوضع غير المتصل).
  - **تنظيف تلقائي (`L6033–L6035`):** يربط `controller.abort()` بـ `activeScope.cleanups` لإلغاء الطلبات الجارية تلقائيًا عند إزالة المكوّن.
  - خطافات `before`, `after`, `onError` (كلها تعيد دالة إلغاء اشتراك)، ويتتبّع `apiInflight` لعدد الطلبات النشطة.
  - يحلّل الاستجابة تلقائيًا كـ JSON إذا طابق `content-type` النمط `/json/i` وإلا كنص.
- **`api` الافتراضي (`L6183–L6187`):** يقرأ `window.__KREFT_API_BASE__` تلقائيًا في تطبيقات Tauri المثبّتة.

### 13.2 إجراءات الخادم (Server Actions) (`L6198–L6224`)

- **`serverAction(name)` (`L6204–L6211`):**
  - **حارس أمني ضد Path Traversal (`L6206`):** يرفض `..` أو أقل من مقطعين أو أي أحرف خارج `/^[\w$-]+$/`، ثم يعيد دالة تستدعي `api.post('/api/_actions/' + parts.join('/'), ...)`.
- **`actionsOf(prefix)` (`L6213–L6223`):** وكيل Proxy متكرّر على دالة يمكّن الصياغة `Kreftjs.actions.posts.create({ title })`.
  - **فخ `Promise` المُلغى (`L6216`):** يتحقق من `key !== 'then'` حتى لا يظن محرك JS أن الكائن `thenable` عند إرجاعه من دالة `async`!

### 13.3 البث اللحظي (`createEcho` / `echoInstance`) (`L6225–L6622`)

- **`currentSocketId` (`L6225`):** يُشارَك مع `buildApiHeaders` لإرسال `X-Socket-ID`.
- **`createEcho(options)` (`L6227–L6618`):**
  - حالة تفاعلية `connectionState = ref('idle')` (`idle`, `connecting`, `connected`, `reconnecting`, `offline`).
  - **نقل مزدوج مع تراجع تلقائي (`openConnection` `L6346–L6416`):** يبدأ بـ `WebSocket` (`/broadcasting/ws`)؛ إذا فشل مرتين قبل وصول `kreft:connected` (`wsFailures >= 2`) يتحوّل تلقائيًا إلى `EventSource` SSE (`/broadcasting/sse`) مع إرسال الرسائل الصادرة عبر `POST /broadcasting/sse/:socketId`.
  - **إعادة الاتصال ونبضات القلب (`scheduleReconnect` `L6269–L6278`, `handleMessage` `L6301–L6344`):**
    - تأخير أُسّي مع عشوائية jitter: `min(maxDelay, 500 * 2^attempt) + random(0..1000)`.
    - يرسل `kreft:ping` كل `activityIntervalSec` (25 ثانية) وينتظر `kreft:pong` خلال 10 ثوانٍ وإلا يقطع ويعيد الاتصال.
    - يحفظ الرسائل المرسلة قبل الاتصال في `outbox` ويفرّغها فور الاتصال.
  - **القنوات (`makeChannel` `L6428–L6550`, `channelFor` `L6552–L6560`):**
    - تدعم `public`, `private-` (تتفوّض عبر `authorizeChannel` إلى `/api/broadcasting/auth` مع فحص `activeSocketId !== socketId` لتفادي سباق إعادة الاتصال), و`presence-` (تدير `members = ref([])` وأحداث `here`/`joining`/`leaving`).
    - تدعم `listen` (تُنظّف تلقائيًا في `activeScope.cleanups` عند إزالة المكوّن), `listenToAll`, `stopListening`, `notification`, `whisper` (`client-*`), `listenForWhisper`.
  - تستمع لأحداث المتصفح `online`/`offline` (`L6603–L6615`) لإعادة الاتصال فور عودة الشبكة.

---

## 14. الموارد غير المتزامنة، ناقل الأحداث، والمكوّنات الكسولة — `L6623–L6779`

- **`resource(fn, options)` (`L6630–L6701`):**
  - ينشئ كائنًا تفاعليًا `{ data, loading, error, loaded, reload }` مع علامة `__kreftLoad: true` غير قابلة للتعداد (كي يحذّر `k-for` إذا مرّر المطوّر الكائن بدل `res.data`).
  - **حماية ضد سباق الطلبات (Race Condition Guard) (`L6640`, `L6644`, `L6649`, `L6656`):** عدّاد `runId` يضمن تجاهل أي استجابة قديمة وصلت بعد انطلاق طلب أحدث.
  - يعمل داخل `doWatch` بحيث يعيد التحميل تلقائيًا كلما تغيّر أي متغير تفاعلي مقروء داخل `fn()`، مع إيقاف التتبّع (`pauseTracking`) أثناء تعديل `loading`/`error` لمنع الحلقات.
  - يتكامل مع `<kreft-wait>`: في التشغيل الأول يمرّر الوعد إلى `waitFor(...)` ويكتم تحذير الكونسول الأول إذا كان `<kreft-wait>` يعرض `k-failed` (`suppressFirstErrorWarn`).
- **`createBus()` (`L6708–L6746`) و`bus` (`L6748`):**
  - ناقل أحداث `on`, `once`, `off`, `send`.
  - يزيل المستمعات المسجّلة داخل مكوّن تلقائيًا عبر `onScopeDispose(unsubscribe)` (`L6715`)، ويسجّل أحداث `bus` العام في `busLog` (بحد 200) في وضع التطوير.
- **`lazy(loader)` (`L6755`) و`loadDef(def)` (`L6757–L6778`):**
  - يخبّئ الوعد في `def.__loading` لمنع التحميل المزدوج؛ يدعم وحدات ES (`mod.default`)، مسارات `.kreft`، و`templateUrl` خارجي.

---

## 15. لغة `.kreft`، مُجرّد TypeScript، السمة `theme`، وتنفيذ المكوّنات — `L6780–L8440`

### 15.1 تحميل ملفات `.kreft` والأجزاء المقسّمة وحماية الأصل (`L6797–L6919`)

- **الامتدادات والتوافق الرجعي (`L6798–L6824`):** `EXT = '.kreft'` مع دعم `.kreftjs` لمشاريع `0.0.x` عبر `altExts` و`fetchComponent` (تجربة الامتداد البديل عند `404`).
- **الحارس الأمني `ownComponentUrl(url)` (`L6829–L6839`):**
  - لأن ملفات `.kreft` تُنفّذ كود JavaScript، يُمنع تحميلها من `data:`, `blob:`, `javascript:`, `vbscript:`, `about:` أو من أي أصل خارجي (`parsed.origin !== location.origin`).
- **`kreftComponent(url)` (`L6841–L6850`):** يخبّئ في `kreftCache` كائن `lazy(() => loadKreft(absoluteUrl))` بعد التحقق من `ownComponentUrl`.
- **`fileHeaders(absoluteUrl)` (`L6853–L6862`):** يرسل نفس رمز `Bearer` المهيأ في `api.config.token` للطلبات على نفس الأصل (لحماية ملفات `.kreft` المحمية بالمصادقة).
- **تقسيم الكود (`defineChunks` `L6866–L6870`, `loadScript` `L6873–L6891`, `loadKreft` `L6893–L6910`):**
  - يدعم `chunkFiles` التي يملؤها `kreft build` لتحميل أجزاء JS مسبقة البناء عبر `<script async>` (أو `window.__kreftLoadScript` في SSR)، ويتراجع للتحميل المباشر والترجمة في المتصفح عبر `fetchComponent` → `compileKreft`.
- **`hashString(input)` (`L6912–L6918`):** تجزئة حتمية خفيفة (`hash * 31 + charCode`, أساس 36) لتوليد معرّفات `data-s-*` و`kreft-style-*`.

### 15.2 الماسح النحوي (`L6920–L7045`)

- **`scanScript` (`L6922`) و`REGEX_BEFORE` (`L6923`):** علم يفعّل التعرف على تعبيرات Regex الحرفية (`/["']/g`) أثناء مسح كود `.kreft`، ويُعطَّل أثناء مسح القوالب كي لا يُعامل `{/for}` كـ Regex.
- **`skipLiteral(source, index)` (`L6925–L6975`):** يتخطى التعليقات (`//`, `/* */`), تعبيرات Regex (مع تتبع أصناف المحارف `[...]`), السلاسل النصية (`"`, `'`), والقوالب النصية (`` ` `` مع استدعاء تكراري لـ `matchBrace` داخل `${...}`).
- **`matchBrace(source, index)` (`L6978–L6996`):** يجد موضع ما بعد القوس المطابق لـ `{`, `(`, `[` مع تجاهل الحرفيات، ويرمي `SyntaxError` عند غياب الإغلاق.
- **`readExpr(source, index)` (`L6999–L7017`):** يقرأ حتى نهاية الجملة (`\n` أو `;` أو `//`) خارج الأقواس والسلاسل.
- **`findBlock(source, index)` (`L7020–L7041`):** يجد `{` الذي يفتح الكتلة بعد تخطي مجموعات `(...)` و`[...]`.
- **`lineOf` (`L7043`) و`IDENT` (`L7044`).**

### 15.3 مُجرّد TypeScript بدون تبعيات — المراحل الـ 13 (`L7046–L7445`)

يتيح كتابة TypeScript مباشرةً داخل ملفات `.kreft` والتعبيرات في المتصفح بدون أي مترجم خارجي (لا `tsc` ولا `esbuild`) مع الحفاظ على أرقام الأسطر (باستبدال المحذوف بمسافات مع إبقاء `\n`).

- **`findTopLevelEq(text)` (`L7048–L7077`):** يجد علامة الإسناد `=` على المستوى الأعلى مع تتبّع عمق الأقواس `depth` وعمق الأنواع العامة `angle` (بعد `:`) وتجنّب `==`, `!=`, `<=`, `>=`, `=>`.
- **`stripTsParams(paramsInner)` (`L7080–L7146`):** يفصل المعاملات على المستوى الأعلى، يزيل معدّلات الوصول (`public`/`private`/`protected`/`readonly`/`override`)، يحذف معامل `this: Type` الوهمي، يجرّد `: Type` و`?` الاختيارية، ويعيد استدعاء `stripTypeScript` على القيم الافتراضية.
- **`stripTypeScript(source)` (`L7149–L7444`):**
  - خروج سريع (`L7152`) إذا لم يحتوِ النص على أي محارف أو كلمات مفتاحية محتملة لـ TypeScript.
  - **الخطوة التمهيدية — قناع الحرفيات `maskLiterals` (`L7162–L7212`):** تستبدل التعليقات بمسافات وتستبدل السلاسل وتعبيرات Regex والقوالب النصية (مع تجريد `${...}` بداخلها تكراريًا!) برموز مؤقتة `__KREFT_LIT_N__` حتى لا تمسّ أي مرحلة محتوى السلاسل أبدًا.
  - **المراحل الـ 13 بالترتيب:**
    1. **(`L7214–L7223`)** إزالة `import type ...`، وتنظيف `type X` داخل `import { type X, Y }`، وإزالة `export type { ... }`.
    2. **(`L7225–L7226`)** إزالة جمل `declare const/let/var/function/class/...`.
    3. **(`L7228–L7246`)** إزالة تعريفات `interface Name<...> { ... }` باستخدام `matchBrace`.
    4. **(`L7248–L7276`)** إزالة تعريفات `type Name<...> = ...` مع دعم الاتحادات متعددة الأسطر التي تبدأ بـ `|`, `&`, `?`, `:`.
    5. **(`L7278–L7298`)** تحويل `enum` / `const enum` إلى كائن وقت تشغيل IIFE مع الربط العكسي للأعضاء الرقمية (`$e[$e["A"] = 0] = "A"`).
    6. **(`L7300–L7303`)** تجريد المعاملات العامة من `class` و`extends` وإزالة `implements ...`.
    7. **(`L7305–L7307`)** تجريد المعاملات العامة من `function name<T>(` و`async <T>(`.
    8. **(`L7309–L7323`)** تجريد وسائط النوع في الاستدعاءات مثل `fn<Type>(` و`new Map<K, V>(` مع فحص توازن `<`/`>` وتجنّب عوامل المقارنة والمنطق (`&&`, `||`, `===`).
    9. **(`L7325–L7397`)** تجريد أنواع معاملات الدوال والأساليب والدوال السهمية وأنواع الإرجاع `: ReturnType` قبل `=>` أو `{` (مع استخدام `NON_FN_KW` لتفادي `if (...)` و`for (...)`).
    10. **(`L7399–L7426`)** تجريد تعليقات أنواع المتغيرات `const/let/var x!: Type = ...` (بما فيها التفكيك `{a}: Type` وحلقات `for..of`/`for..in`).
    11. **(`L7428–L7430`)** تجريد معدّلات الوصول وأنواع حقول الأصناف (`private count: number = 0`).
    12. **(`L7432–L7435`)** تجريد تأكيدات `as Type` و`satisfies Type` على دورتين (`pass < 2`) لدعم التأكيدات المتسلسلة مثل `x as unknown as User`.
    13. **(`L7437–L7438`)** تجريد عامل التأكيد غير الفارغ `expr!.prop` / `expr![i]` مع الحفاظ التام على `!=` و`!==`.
  - أخيرًا (`L7440`) يعيد استبدال `__KREFT_LIT_N__` بمحتواها الأصلي.

### 15.4 مترجم نص `.kreft` وحلّ الاستيرادات (`L7446–L7887`)

- **`parseKreftScript` (`L7447–L7454`) و`parseKreftScriptInner(source, url)` (`L7456–L7824`):**
  - يمسح السكربت باستخدام `keywordRe` اللزج (`/y`) للكلمات المفتاحية: `prop`, `state`, `derive`/`derived`, `action`, `when`, `watch`, `on`, `use`, `shared`, `share`, `receive`, `event`, `import`, `saved`, `load`, `every`, `after`, `layout`, `title`, `middleware`, `interface`, `type`.
  - **تمييز ذكي ضد التصادم مع JS العادي (`L7482–L7488`, `L7534–L7550`):** `saved`, `load`, `shared` لا تُعامل ككلمات مفتاحية إلا إذا تبعها `name =` أو `name: Type =`؛ و`watch(...)`/`when(...)` و`every(...)`/`after(...)` تبقى استدعاءات JS عادية.
  - يلتقط أنواع الـ props عبر `notePropType` (`L7467–L7476`) لتحذيرات وقت التشغيل.
  - يحوّل كل تصريح إلى استدعاءات على الكائن `$h` (مثل `$h.state`, `$h.derive`, `$h.action`, `$h.saved`, `$h.load`, `$h.every`, `$h.after`, `$h.watch` مع دعم `after 300ms` و`at most 5 seconds`, `$h.when`, `$h.on`).
  - يكتشف تلقائيًا وجود `await` داخل جسم `action`/`every`/`after`/`when`/`watch`/`on` ويضيف `async` تلقائيًا!
  - أي جملة JS عادية تُجرّد من TypeScript وتُمرَّر كما هي.
- **`addStylesheet(href)` (`L7827–L7838`):** يحقن ملفات CSS المستوردة مرة واحدة قبل أنماط المكوّنات (`style[data-kreft]`) كي تغلب أنماط المكوّن عليها.
- **`resolveImports(importList, url)` (`L7841–L7886`):**
  - يتجاهل استيرادات `kreftjs`/`kreft` لأن واجهاتها في النطاق أصلًا.
  - استيرادات `.kreft` تُسجَّل كمكوّنات محلية عبر `kreftComponent`.
  - استيرادات `.css` تُحقن عبر `addStylesheet` (مع استخدام `Kreftjs.__npmBase` للحزم المجردة).
  - بقية الوحدات تُحمَّل عبر `Kreftjs.__import(resolvedUrl)` مع دعم `default`, `* as ns`, و`{ a, b as c }`.

### 15.5 متحكم السمة التفاعلي `Kreftjs.theme` (`L7888–L7972`)

- **`createTheme()` (`L7895–L7969`) و`theme` (`L7971`):**
  - يدير الأوضاع `'auto' | 'dark' | 'light'` مع حفظ الاختيار في `localStorage['kreft-theme']` والاستماع لـ `prefers-color-scheme: dark`.
  - يحدّث على `<html>` كلًا من: `data-theme`, `data-bs-theme`, الأصناف `dark`/`light`, و`style.colorScheme`.
  - يكشف واجهة تفاعلية: `theme.current`, `theme.dark`, `theme.isDark`, `theme.set(mode)`, `theme.toggle()`.

### 15.6 تنفيذ مكوّن `.kreft` والإجراءات والمؤقتات (`L7973–L8254`)

- **`wrapKreftAction(fn)` (`L7973–L8026`):** يغلّف كل `action` بدالة تحمل خصائص تفاعلية مدمجة: `.loading` / `.pending`, `.error`, `.errors` (لأخطاء 422), و`.reset()`.
- **`runKreft(runFn, imports, props, send)` (`L8029–L8230`):**
  - ينشئ `scope` Proxy يوجّه القراءة/الكتابة إلى `stateObj` و`props` و`imports` و`send` و`theme` و`publicGetters` و`globals` و`Kreftjs` (ويحذّر عند محاولة تعديل `prop` أو متغير غير مُعلَن بـ `state`).
  - **`timerWait` (`L8073–L8084`) و`registerTimer` (`L8086–L8135`):**
    - لا تعمل المؤقتات في SSR/Prerender (`window.__KREFT_SSR__ || window.__KREFT_PRERENDER__`).
    - تُقيّد المهلة بحد 32-بت للمتصفح (`2147483647` مللي ثانية ≈ 24.8 يوم) وبحد أدنى `10ms` لـ `every` لمنع تجميد المتصفح.
    - تمنع تداخل تنفيذ `every` غير المتزامن عبر علم `busy` (`L8102–L8107`).
    - توقف مؤقتات `every` تلقائيًا عند `on hide` (في `keep`) وتستأنفها عند `on show`، وتنظّفها عند `on destroy`.
  - **`helpers` (`L8137–L8225`):**
    - `shared`: تشارك المتغير كـ `computed` قابل للقراءة والكتابة كي يرى الأبناء حتى إعادة الإسناد الكاملة (`settings = newObj`).
    - `watch`: يلفّ الكائنات المراقبة في `{ value: traverse(val) }` كي تُعتبر التعديلات الداخلية تغييرات، ويدعم debounce (`after`) وmaxWait (`at most`) مع **تفريغ تلقائي عند `destroy`** (مثل حفظ مسودة قبل مغادرة الصفحة، مع تعطيله في SSR `L8195–L8205`).
  - يشغّل `startHooks` بعد `runFn` ويمرّرها إلى `waitFor` (`L8228`).
- **محلّل المدد الزمنية (`DURATION_UNITS`, `DURATION_RE`, `durationMs`, `isDurationHead`) (`L8233–L8253`):** يحوّل عبارات مثل `30 seconds`, `500ms`, `delay ms`, أو `minute` إلى تعبير JS بالمللي ثانية.

### 15.7 التقسيم، البناء، وعزل CSS (`L8255–L8440`)

- **`splitKreft(source, url)` (`L8256–L8292`):**
  - **حماية ضد Regex Backtracking (`L8260–L8270`):** يستخرج `<view>...</view>` خطيًا بـ `search` و`lastIndexOf` بدل Regex متمدّد على الملفات الضخمة.
  - يستبدل كتل `<view>` و`<style>` ووسوم `<script>` بمسافات مع الإبقاء على الأسطر الجديدة `\n` للحفاظ على دقة أرقام الأسطر في رسائل الخطأ، ثم يمرّر النص إلى `parseKreftScript`.
- **`propType` (`L8294–L8299`), `makeKreftDef` (`L8302–L8314`), `compileKreft` (`L8316–L8375`), `defineCompiled` (`L8378–L8384`):**
  - `compileKreft` تبني دالة التشغيل `new Function('$scope', '$h', 'with ($scope) {\n' + parts.code + '\n}')`، وتستنتج أنواع الـ props من القيم الافتراضية، وتحقن `<style>` (مع عزل `scopeCss` عند وجود `scoped`).
  - `defineCompiled` تسجّل المخرجات المبنية مسبقًا من `kreft build` في `kreftCache`.
- **عزل CSS (`markScope` `L8386–L8391`, `scopeSelector` `L8393–L8402`, `scopeCss` `L8404–L8437`):**
  - تضع `data-s-<hash>` على كل عناصر القالب (بما فيها محتوى `<template>` المتداخل).
  - تحقن `[data-s-<hash>]` قبل الفئات/العناصر الزائفة (`:hover`, `::before`), وتدعم `:deep(...)` لاستهداف المكوّنات الأبناء، وتدخل تكراريًا في `@media`/`@supports`/`@container`/`@layer` بينما تترك `@keyframes` و`@font-face` دون مساس.
- **`load = (url) => kreftComponent(url)` (`L8439`).**

---

## 16. محرّك القوالب النصي (`Kreftjs.render`) — `L8441–L8463`

- **`render(template, data = {}, options = {})` (`L8446–L8462`):**
  - ينشئ عنصر `<div>` منفصل وتطبيقًا مؤقتًا عبر `createApp({ template, init: () => data })` مع تسجيل `options.components` و`options.directives`.
  - يفعّل `renderingString = true` (لتجاوز فحص `targetCheck()`), يركّب التطبيق، يقرأ `container.innerHTML`، ثم يستدعي `app.unmount()` لتنظيف كل التأثيرات فورًا.

---

## 17. الموجّه (Router) — `L8464–L9181`

### 17.1 تجميع المسارات ومعالجة الاستعلامات وصفحات الأخطاء (`L8474–L8555`)

- **`ROUTER_KEY = Symbol('router')` (`L8474`).**
- **`compileRoute(record)` (`L8476–L8506`):** يحوّل المسار إلى `RegExp` (يدعم `:id`, `:id?` الاختياري, `/*`, و`*` الشامل)، ويحوّل سلاسل `.kreft` بـ `kreftComponent` والدوال الكسولة بـ `lazy`، ويضع `markRaw` على السجل.
- **`parseQuery` (`L8508–L8516`):** يحلّل `URLSearchParams` مع **حماية `BAD_PATH_KEYS`** ودعم القيم المتعددة لنفس المفتاح كمصفوفة.
- **`stringifyQuery` (`L8518–L8527`), `detectBase` (`L8530–L8534` من `<base href>`), `ERROR_PAGES` (`401..503`), `ERROR_TITLES`, `activeRouter` (`L8536–L8554`).**

### 17.2 ملفات المسارات والتوجيه القائم على الملفات (`L8556–L8766`)

- **`defineRoutes` (`L8567–L8569`), `omitDirs` / `isOmitted` (`L8572–L8580`):** تسجيل ملفات مسارات مسبقة البناء واستبعاد مجلدات محذوفة من البناء (مثل `docs/`).
- **`makeRouteBuilder()` (`L8582–L8723`):** يوفر الواجهة السلسة على غرار Laravel: `Route.view`, `Route.get`, `Route.redirect`, `Route.fallback`, `Route.apiResource`/`resource`, `Route.group`, `Route.prefix`, `Route.middleware`, `Route.name`, `Route.layout`, `Route.title`, `Route.description`, `Route.seo`, `.children()`, `.withoutMiddleware()`, و`Route.dev(fn)` (التي تُنشَّط فقط عندما لا يكون `BUILD_TARGET` مضبوطًا). كل مسار يحتوي على `:param` يحصل تلقائيًا على `props: true` (`L8601`).
- **`loadRouteFile(filePath)` (`L8725–L8736`):** يحمّل ملف المسارات من `routeFiles` المسبق أو يجلبه وينفّذه بـ `new Function('Route', ...)`.
- **`definePages` (`L8740–L8743`) و`loadPageDir(dir)` (`L8745–L8765`):** التوجيه القائم على مجلد الصفحات عبر `pageLists` (في البناء) أو `/__kreft/pages.json?dir=...` (في `kreft dev`).

### 17.3 إنشاء الموجّه والتنقل (`createRouter` و`KreftLink`) (`L8767–L9181`)

- **`createRouter(options)` (`L8767–L9169`):**
  - `flatten(list, parentRecord)` (`L8778–L8790`): يسطّح المسارات المتداخلة مع حفظ سلسلة الآباء `record.chain`، ويدفع الأب **بعد الأبناء** حتى تطابق الصفحة الفهرسية الفرعية (`path: ''`) أولًا.
  - التحميل الموحّد للمسارات (`loaded` `L8795–L8828`): يمنع إضافة مسار تلقائي من مجلد الصفحات إذا كان مكوّنه مستخدمًا بالفعل في مسار صريح (`explicitlyUsed`)، ويحرّك كل مسارات `*` إلى نهاية المصفوفة دائمًا.
  - **`resolve(to)` (`L8848–L8944`):** يقرأ `routesVersion.value` (ليعيد تقييم `<kreft-link>` عند تحميل المسارات)، يدعم السلاسل والكائنات، البحث بالاسم أو المكوّن، دمج `meta` و`middleware` عبر `chain`.
  - **`navigate(to, replace, fromBrowser, depth)` (`L8969–L9066`):**
    - حماية ضد حلقات التحويل اللانهائية (`if (depth > 10) return warn('Too many redirects.')` `L8971`).
    - ينفّذ حراس `beforeGuards` ثم حراس السلسلة `rec.guard` ثم الـ `middleware` المسماة (مع دعم المعاملات مثل `role:admin,editor` `L8989–L8996`).
    - إذا أعاد حارس `false` أثناء تنقل المتصفح يعيد عنوان URL السابق؛ وإذا أعاد نصًا أو كائنًا يعيد التوجيه.
    - عند غياب المطابقة مع تفعيل `errorsDir` يعرض صفحة `404` عبر `showError(404, '')` بدون تغيير URL.
    - يضبط `levels.value` (مع اختيار أعمق `layout` في السلسلة)، يطبّق `applySEO(...)`، يمرّر للأعلى عند `scrollToTop`، يشغّل `afterHooks`، ويحلّ وعد `ready`.
  - **`showError(status, message)` (`L9069–L9081`):** يعرض `errors/<status>.kreft` أو `errors/error.kreft` ويضيف `robots: 'noindex'` تلقائيًا.
  - **`install(app)` (`L9118–L9165`):** يشارك `ROUTER_KEY`، يضيف `$router` و`$route`، يسجّل مكوّن `KreftLink` (يحترم `Ctrl`/`Cmd`/`Shift`/`Alt` والزر الأوسط لفتح التبويب الجديد طبيعيًا `L9147`)، يرقّي روابط `#/` القديمة في وضع `history`، ويربط `popstate`/`hashchange`.
- **`abortPage` (`L9171–L9174`), `currentRouter` (`L9176`), `currentRoute` (`L9177–L9180`).**

---

## 18. التحقق والنماذج، الجداول، والتحديد المتعدد — `L9182–L9647`

### 18.1 التحقق (`validate`) والنماذج التفاعلية (`form`) (`L9182–L9568`)

- **`validationMessages` (`L9189–L9236`):** رسائل افتراضية لأكثر من 40 قاعدة، مع تفريق تلقائي حسب النوع (`numeric` / `string` / `array`) لقواعد الحجم (`min`, `max`, `between`, `size`, `gt`, `gte`, `lt`, `lte`).
- **فحص كلمات المرور الضعيفة (`COMMON_PASSWORDS`, `isSequentialRun`, `isCommonPassword`) (`L9248–L9269`):** ترفض الكلمات الشائعة، الحرف المكرر (`aaaaaaaa`)، التتابعات المتسلسلة (≥ 6 أحرف مثل `123456` أو `abcdef`), وتطابق كلمة المرور مع بريد المستخدم `data.email`.
- **`parseRules` (`L9281–L9290`) و`PRESENCE_RULES` (`L9292–L9294`):** تدعم السلاسل المفصولة بـ `|` أو المصفوفات أو دوال التحقق المخصصة.
- **`validate(data, rules, options)` (`L9296–L9479`):**
  - تدعم المسارات المتداخلة عبر `getPath`، والترجمة التلقائية للرسائل وأسماء الحقول (`validation.attributes.<field>`, `validation.<field>.<rule>`, `validation.<rule>`).
  - تتخطى الحقول الفارغة تلقائيًا ما لم توجد قاعدة حضور في `PRESENCE_RULES`، وتتوقف عن بقية القواعد بعد فشل `required`/`required_if`.
  - تدعم قواعد: `required`, `required_if`, `required_with`, `required_without`, `accepted`, `nullable`, `sometimes`, `bail`, `string`, `numeric`, `integer`, `boolean`, `array`, `json`, `email`, `url` (تقبل `http:`/`https:` فقط), `alpha`/`alpha_num`/`alpha_dash` (بدعم Unicode الكامل `\p{L}\p{M}\p{N}`), `date`, `after`, `before`, `in`, `not_in`, `same`, `different`, `confirmed`, `not_common_password`, `regex`, `digits`, `min`, `max`, `between`, `size`, `uuid`, `ip`, `ipv4`, `starts_with`, `ends_with`, `lowercase`, `uppercase`, `gt`/`gte`/`lt`/`lte`, `prohibited`, `filled`, `present`, `decimal`.
- **`form(initial, rules, options)` (`L9484–L9567`):**
  - يعيد كائنًا تفاعليًا لبيانات النموذج مع خصائص مساعدة غير قابلة للتعداد: `$errors`, `$busy`, `$submitted`, `$valid`, `$error(key)`, `$values()`, `$check(key?)`, `$setErrors(err)`, `$reset(nextInitial?)`, و`$submit(sendFn)`.
  - **`$submit` (`L9536–L9552`):** يتحقق محليًا أولًا، يضبط `$busy = true`، وإذا رمى الخادم `ApiError` يحمل `error.errors` (مثل `422`) يملأ `$errors` تلقائيًا ويعيد `false` بدل كسر التدفق.
  - يراقب كل حقل على حدة (`L9555–L9564`) لإعادة التحقق الفوري بعد أول إرسال أو عند وجود خطأ سابق أو تفعيل `options.live`.

### 18.2 عميل الجداول (`table`) والتحديد المتعدد (`selection`) (`L9569–L9647`)

- **`table(name, { api, base })` (`L9575–L9592`):** عميل CRUD جاهز (`all`, `find`, `count` عبر ترويسة `X-Total-Count`, `create`, `update`, `patch`, `remove`) مع ترميز `encodeURIComponent` لاسم الجدول والمعرّف.
- **`selection(itemsSource, key = 'id')` (`L9599–L9646`):** حالة تفاعلية للتحديد المتعدد في الجداول والإجراءات الجماعية (`ids`, `count`, `all`, `has`, `toggle`, `toggleAll`, `select`, `deselect`, `clear`).

---

## 19. أدوات التطوير، التحديث الساخن (HMR)، والواجهة العامة `Kreftjs` — `L9648–L10001`

### 19.1 التحديث الساخن (HMR) وDevTools (`L9651–L9805`)

- **`isInside(instance, ancestor)` (`L9651–L9656`), `keepable` (`L9658`), `stateOf(instance)` (`L9660–L9669`):** تلتقط لقطة للقيم الأولية/العادية من `setupState` و`data` دون الدوال أو الـ refs أو الكائنات المشتركة.
- **`remount(instance)` (`L9672–L9694`):** يحفظ الحالة الحالية عبر `cloneState(stateOf(instance))`، يوقف النطاق القديم ويزيل عقد DOM القديمة، يعيد تركيب المكوّن بالتعريف المحدَّث في نفس الموضع، ثم يعيد حقن قيم الحالة المحفوظة في النسخة الجديدة.
- **`hotUpdate(url, source)` (`L9697–L9727`):**
  - يُستدعى من `kreft dev` عند تعديل ملف `.kreft`.
  - يضع لاحقة `-old` على وسوم `<style>` القديمة قبل إعادة الترجمة (كي تعود كما كانت إذا فشلت الترجمة بسبب خطأ نحوي `L9712–L9715`).
  - يحدّث خصائص `oldDef` في مكانها (in-place) ويعيد تركيب **أعلى النسخ المتأثرة فقط** (مستبعدًا الأبناء بـ `isInside` لأنهم يُعاد تركيبهم مع آبائهم).
- **`registerDef` (`L9730–L9741`) و`hotDef` (`L9744–L9771`):** التكامل المقابل لإضافة Vite ومُجمّعات الحزم (Bundlers).
- **`busLog` (`L9773`) و`devtools` (`L9774–L9804`):** يكشف `instances()`, `describe(instance)` (مع حماية `try/catch` للقيم المشتقة), `set(instance, key, value)`, `element(instance)`, `stores`, `storeLog`, `busLog`.

### 19.2 الواجهة العامة `Kreftjs` و`Kreftjs.__internal` والتصدير (`L9806–L10001`)

- **`VERSION = '0.1.20'` (`L9806`).**
- **الكائن العام `Kreftjs` (`L9807–L9966`):** يجمّع الواجهة العامة والداخلية في فئات واضحة:
  - **البيئة والمنصة (`L9811–L9839`):** `env` (مجمَّد بـ `Object.freeze`), `isVite`, `isTauri`, `isElectron`, `desktop`, `target`, `shell`, `abort`.
  - **التطبيق والمكوّنات (`L9842–L9846`):** `app`, `lazy`, `load`, `compile`, `render`.
  - **خطافات البناء الداخلية (`L9849–L9863`):** `__makeDef`, `__registerDef`, `__hotDef`, `__define`, `__routes`, `__pages`, `__chunks`, `__omit`, `__fileHeaders`, `__npmBase`, `__import`, `__precompiled`, `__hot`, `__devtools`, `__presetCss`.
  - **التفاعلية (`L9866–L9874`):** `signal`, `state`, `derived`, `readonly`, `isSignal`, `isState`, `read`, `unwrap`, `raw`.
  - **التخزين، HTTP، إجراءات الخادم، والبث اللحظي (`L9877–L9891`):** `saved`, `storage`, `api`, `ApiError`, `resource`, `action`, `actions`, `echo`, `realtime`, `channel`, `private`, `presence` (**ملاحظة تصميم `L9885`:** سُمّيت `presence` بدل `join` لأن `join` مستخدم كاسم أنبوب قالب!), `leaveChannel`.
  - **البيانات، النماذج، SEO، والأمان (`L9894–L9907`):** `table`, `validate`, `form`, `selection`, `theme`, `slug`, `seo`, `useSeo`, `cleanHtml`/`sanitizeHtml`, `escapeHtml`/`e`, `stripTags`, `stripTypeScript`.
  - **التدويل والأنابيب والمراقبون والمشاركة ودورة الحياة والموجّه (`L9910–L9965`):** كامل دوال `i18n`, `pipe`/`pipes`/`__pipe`/`__typeCheck`/`search`, `watch`/`effect`/`tick`/`onCleanup`, `store`/`bus`/`createBus`/`share`/`receive`, خطافات دورة الحياة والمؤقتات، و`router`/`currentRoute`/`currentRouter`.
- **`Kreftjs.__internal` (`L9969–L9996`):**
  - مُعرَّف عبر `Object.defineProperty` كخاصية غير قابلة للتعداد (`enumerable: false`) وغير قابلة للكتابة.
  - **لماذا يوجد؟** يصدّر 24 دالة وثابتًا نصيًا بحتًا (`expandBlocks`, `prepareTemplate`, `splitKreft`, `splitInterp`, `exactBrace`, `stripBrace`, `interpToExpr`, `quoteBraceAttrs`, `expandSelfClosing`, `scopeCss`, `hashString`, `propType`, `typeCheck`, `caseCond`, `simplePathRE`, `fnExpRE`, `forAliasRE`, `makeKreftDef`, `compileFn`, `evaluate`, `stripTypeScript`, `stripTsParams`, `bindEvent`, `makeRouteBuilder`) يعيد `kreft build` استخدامها في Node.js لضمان تطابق ناتج البناء المسبق 100% مع سلوك وقت التشغيل في المتصفح دون تكرار الكود.
- **التصدير النهائي (`L9998–L10001`):**
  - يصدّر عبر `module.exports = Kreftjs` في بيئات CommonJS/Node.js.
  - يربط `global.Kreftjs = Kreftjs` والاسم المختصر `global.Kreft = Kreftjs`.
