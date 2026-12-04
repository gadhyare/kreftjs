# توثيق ملف `bin/backend/model-extras.js` — امتدادات النماذج المؤسسية في KreftJS

> **المسار المصدري:** [`bin/backend/model-extras.js`](file:///Users/gadhyare/Projects/kreftjs/bin/backend/model-extras.js) (`L1–L218`)
> **الدور المعماري:** يفصل هذا الملف المزايا المؤسسية (Enterprise ORM Extensions) عن النواة الأساسية في `bin/backend/model.js` لإبقاء الكود منظماً وسهل الصيانة والاختبار. يشمل: أخطاء التزامن والأداء المتخصصة، مولّدات المعرّفات `UUIDv4` و `ULID` الرتيبة، سجل الخريطة متعددة الأشكال `morphMap`، حارس منع التحميل الكسول (N+1 Guard)، ونظام سجل التدقيق على مستوى الحقول (Field-Level Audit Trail).

---

## النظرة الشجرية الهرمية للملف (`L1–L218`)

```text
bin/backend/model-extras.js (L1–L218)
├── الترويسة والاستيرادات (L1–L9)
├── أصناف الأخطاء المؤسسية (L11–L44)
│   ├── class OptimisticLockError (status: 409) (L11–L22)
│   ├── class MultipleRecordsFoundError (status: 409) (L24–L32)
│   └── class LazyLoadingViolationError (status: 500) (L34–L44)
├── مولّدات المعرّفات UUIDv4 و ULID الرتيبة (L46–L82)
│   ├── الثوابت وحالة الرتابة: ULID_CHARS, lastUlidTime, lastUlidRand (L47–L49)
│   ├── generateUuid() (L51–L53)
│   └── generateUlid(nowMs = Date.now()) (L55–L82)
├── سجل الخريطة متعددة الأشكال Polymorphic Morph Map (L84–L116)
│   ├── الخرائط الثنائية: morphAliasToClass, morphClassToAlias (L85–L86)
│   ├── registerMorphMap(map = {}, merge = true) (L88–L98)
│   ├── clearMorphMap() (L100–L103)
│   ├── resolveMorphAlias(ModelClass) (L105–L109)
│   └── resolveMorphClass(aliasOrName) (L111–L116)
├── حارس التحميل الكسول لمنع مشكلة N+1 (L118–L143)
│   ├── حالة الحارس: lazyLoadingDisabled, lazyViolationHandler (L119–L120)
│   ├── preventLazyLoading(disabled = true) (L122–L124)
│   ├── isLazyLoadingPrevented() (L126–L128)
│   ├── handleLazyLoadingViolationUsing(fn) (L130–L132)
│   └── checkLazyLoad(modelInstance, relationName) (L134–L143)
├── سجل التدقيق على مستوى الحقول Field-Level Audit Trail (L145–L199)
│   ├── auditListeners (Set) (L146)
│   ├── onAudit(fn) (L148–L152)
│   ├── clearAuditListeners() (L154–L156)
│   ├── scrubAuditFields(ModelClass, obj) (L158–L170)
│   └── recordAudit(ModelClass, event, instance, oldValues, newValues, deps) (L172–L199)
└── التصديرات module.exports (L201–L218)
```

---

## الشرح التسلسلي التفصيلي للملف

### 1. الترويسة والاستيرادات (`L1–L9`)
* **`L1–L8`**: تعليق يلخّص المحاور الخمسة للملف مع رموز حالة HTTP الخاصة بكل خطأ.
* **`L9`**: استيراد وحدة `crypto` المدمجة في Node.js لتوليد قيم عشوائية آمنة تشفيرياً (`randomUUID` و `randomBytes`).

---

### 2. أصناف الأخطاء المؤسسية (`L11–L44`)

#### `OptimisticLockError` (`L11–L22`)
* يُرمى من `Model.save()` عند فشل تحديث سجل محمي بالقفل التفاؤلي (`static optimisticLock = true` أو `static versionColumn = '...'`) بسبب تعديل متزامن غيّر رقم الإصدار في القاعدة.
* يحمل الخصائص: `name = 'OptimisticLockError'`, `status = 409` (HTTP Conflict)، و `model`, `id`, `expectedVersion` لتسهيل المعالجة البرمجية أو إعادة المحاولة في طبقة التحكم.

#### `MultipleRecordsFoundError` (`L24–L32`)
* يُرمى من `ModelBuilder.sole()` عندما يعيد الاستعلام أكثر من سجل واحد بينما كان المتوقّع سجلاً فريداً فقط.
* يحمل الخصائص: `name = 'MultipleRecordsFoundError'`, `status = 409`, `model`, `count`.

#### `LazyLoadingViolationError` (`L34–L44`)
* يُرمى من `checkLazyLoad()` عند محاولة تنفيذ استعلام علاقة بشكل كسول بينما `Model.preventLazyLoading(true)` مفعّل.
* يحمل الخصائص: `name = 'LazyLoadingViolationError'`, `status = 500`, `model`, `relation`، ورسالة إرشادية تقترح الحل مباشرة (`Model.with('relation')` أو `model.load('relation')`).

---

### 3. مولّدات المعرّفات `UUIDv4` و `ULID` الرتيبة (`L46–L82`)
* **`ULID_CHARS` (`L47`)**: أبجدية Crockford's Base32 المكونة من 32 حرفاً (`0-9` و `A-Z` باستثناء الحروف الملتبسة `I, L, O, U`).
* **`lastUlidTime` و `lastUlidRand` (`L48–L49`)**: حالة على مستوى الوحدة لحفظ آخر طابع زمني وآخر جزء عشوائي لضمان الترتيب الرتيب (Monotonicity).
* **`generateUuid()` (`L51–L53`)**: تستدعي `crypto.randomUUID()` القياسية لتوليد UUIDv4 آمن تشفيرياً.
* **`generateUlid(nowMs = Date.now())` (`L55–L82`)**:
  * **الجزء الزمني (`L56–L61`)**: ترميز 48 بت من الطابع الزمني `nowMs` إلى 10 أحرف Base32 من اليمين إلى اليسار، مما يجعل الـ ULID قابلاً للترتيب المعجمي الزمني (Lexicographically Sortable) وذا كفاءة عالية في فهارس B-Tree.
  * **الجزء العشوائي والرتابة داخل نفس المللي ثانية (`L64–L77`)**:
    * إذا تكرر الاستدعاء في نفس المللي ثانية (`nowMs === lastUlidTime`)، تنسخ `lastUlidRand` وتزيده بمقدار 1 (مع حمل `carry` في الأساس 32 من اليمين لليسار `i = 15..0`) لضمان عدم تداخل الترتيب حتى تحت الضغط العالي.
    * عند الانتقال لمللي ثانية جديدة، تولّد 16 بايت عشوائية عبر `crypto.randomBytes(16)` وتقنّع كل بايت بـ `& 31` (`0..31`) بما أن 32 من مضاعفات 2 (فلا يوجد تحيّز Modulo Bias).
  * **التجميع (`L79–L81`)**: دمج 10 أحرف زمنية + 16 حرفاً عشوائياً = سلسلة ULID قياسية بطول 26 حرفاً.

---

### 4. سجل الخريطة متعددة الأشكال `Polymorphic Morph Map` (`L84–L116`)
* **الدافع التصميمي والأمني**: بدلاً من تخزين أسماء الأصناف الداخلية مباشرة في أعمدة `*_type` بقاعدة البيانات (مما يربط البيانات بأسماء الكود ويسمح بحل أصناف غير مقصودة عند إعادة التسمية)، يتيح `morphMap` ربط أسماء مستعارة ثابتة مثل `'post'` بالصنف `Post`.
* **`morphAliasToClass` و `morphClassToAlias` (`L85–L86`)**: خريطتان متناظرتان (`Map`) للبحث الثنائي الاتجاه بزمن $O(1)$.
* **`registerMorphMap(map = {}, merge = true)` (`L88–L98`)**:
  * إذا كان `merge === false` تمسح الخريطتين أولاً؛ وإلا تدمج الإدخالات الجديدة وتُرجع كائناً بالخريطة الحالية.
* **`clearMorphMap()` (`L100–L103`)**: تفرّغ الخريطتين (مفيدة لعزل الاختبارات).
* **`resolveMorphAlias(ModelClass)` (`L105–L109`)**:
  * أولوية الحلّ: (1) الاسم المستعار المسجّل في `morphClassToAlias`، ثم (2) الخاصية الساكنة `ModelClass.morphClass` إن كانت سلسلة غير فارغة، ثم (3) `ModelClass.name`.
* **`resolveMorphClass(aliasOrName)` (`L111–L116`)**:
  * أولوية الحلّ: (1) البحث في `morphAliasToClass`، ثم (2) التحميل الكسول لـ `./app.js` والبحث عبر `app.find(aliasOrName, 'model') || app.find(aliasOrName) || null`.

---

### 5. حارس التحميل الكسول لمنع مشكلة N+1 (`L118–L143`)
* **`lazyLoadingDisabled` و `lazyViolationHandler` (`L119–L120`)**: حالتان عامتان للتحكم في التفعيل ومعالج المخالفات.
* **`preventLazyLoading(disabled = true)` (`L122–L124`)**: تفعّل أو تعطّل الحارس (يُنصح بتفعيله في بيئتي التطوير والاختبار لاكتشاف استعلامات N+1 مبكراً).
* **`isLazyLoadingPrevented()` (`L126–L128`)**: دالة استعلام عن حالة الحارس.
* **`handleLazyLoadingViolationUsing(fn)` (`L130–L132`)**: تتيح تسجيل معالج مخصّص (مثل تسجيل تحذير في الـ Logs في الإنتاج بدلاً من رمي استثناء يوقف الطلب).
* **`checkLazyLoad(modelInstance, relationName)` (`L134–L143`)**:
  * تتجاوز الفحص في 3 حالات آمنة (`L135–L136`): إذا كان الحارس معطّلاً، أو لم يكن النموذج موجوداً بعد في القاعدة (`!modelInstance.__exists` — مثل نموذج جديد غير محفوظ)، أو كانت العلاقة محمّلة مسبقاً بالفعل (`modelInstance.__relations[relationName]`).
  * عند المخالفة: تستدعي `lazyViolationHandler(modelInstance, relationName)` إن وُجد، وإلا ترمي `LazyLoadingViolationError`.

---

### 6. سجل التدقيق على مستوى الحقول `Field-Level Audit Trail` (`L145–L199`)
* **`auditListeners` (`L146`)**: مجموعة `Set` لتخزين المستمعين دون تكرار.
* **`onAudit(fn)` (`L148–L152`)**: تتحقق أن `fn` دالة، تضيفها إلى `auditListeners`، وتُرجع دالة إلغاء اشتراك `() => auditListeners.delete(fn)` لتفادي تسرب الذاكرة.
* **`clearAuditListeners()` (`L154–L156`)**: تمسح جميع المستمعين.
* **`scrubAuditFields(ModelClass, obj)` (`L158–L170`) — حماية أمنية حاسمة**:
  * تُنقّي كائنات `old_values` و `new_values` قبل تسليمها للمستمعين أو كتابتها في قاعدة البيانات.
  * تستبعد تلقائياً كل حقل موجود في:
    1. `ModelClass.hidden`
    2. `ModelClass.auditExclude`
    3. قائمة الحماية الافتراضية الثابتة: `'password'`, `'password_hash'`, `'remember_token'`, `'two_factor_secret'`.
  * يضمن هذا عدم تسرب كلمات المرور أو أسرار المصادقة الثنائية إلى سجلات التدقيق حتى لو نسي المطور إضافتها إلى `auditExclude`.
* **`recordAudit(ModelClass, event, instance, oldValues, newValues, { Builder, tableExists, now })` (`L172–L199`)**:
  * تخرج فوراً إذا لم يكن `ModelClass.auditable` مفعّلاً (`L173`).
  * تستقبل `{ Builder, tableExists, now }` كحقن اعتمادات (Dependency Injection) من `model.js` لتفادي الاعتماد الدائري بين الملفين.
  * تبني سجل التدقيق `entry` (`model`, `table`, `record_id` كسلسلة نصية لدعم `int`/`uuid`/`ulid`، `event`, `old_values`, `new_values`, `created_at`).
  * تستدعي جميع المستمعين المسجّلين في `auditListeners` بالتتابع (`await fn(entry, instance)`).
  * **الحفظ الاختياري في جدول قاعدة البيانات (`L188–L198`)**: تحدّد اسم الجدول من `ModelClass.auditTable` (الافتراضي `'audit_logs'`)؛ وإذا كان الجدول موجوداً فعلاً (`await tableExists(auditTable)`)، تُدرج السجل فيه مع تحويل `old_values` و `new_values` إلى JSON. وإذا لم يُنشأ الجدول، تكتفي بالمستمعين دون رمي خطأ.

---

### 7. التصديرات `module.exports` (`L201–L218`)
تصدّر كافة الأخطاء الثلاثة، ومولّدات `UUID`/`ULID`، ووظائف `morphMap`، وحارس التحميل الكسول، ووظائف سجل التدقيق ليتم استهلاكها وإعادة تصدير الواجهات العامة منها عبر `bin/backend/model.js`.
