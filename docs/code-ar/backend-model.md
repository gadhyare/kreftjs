# توثيق ملف `bin/backend/model.js` — طبقة النماذج و الـ ORM في KreftJS

> **المسار المصدري:** [`bin/backend/model.js`](file:///Users/gadhyare/Projects/kreftjs/bin/backend/model.js) (`L1–L1150`)
> **الدور المعماري:** يشكّل هذا الملف قلب طبقة الـ ORM (Active Record) في KreftJS؛ حيث يوفّر الصنف الأساسي `Model`، وباني الاستعلامات المرتبط بالنماذج `ModelBuilder`، ونظام الأحداث والمراقبين (Hooks & Observers)، وكافة أنواع العلاقات (بما فيها العلاقات متعددة الأشكال Polymorphic و الجداول الوسيطة Pivot)، والتحميل المسبق `eagerLoad`، وحماية التعيين الجماعي (Mass-Assignment Protection)، وتحويل الأنواع `castIn` / `castOut` (بما يشمل التشفير عبر AES-256-GCM والمحوّلات المخصّصة).

---

## النظرة الشجرية الهرمية للملف (`L1–L1150`)

```text
bin/backend/model.js (L1–L1150)
├── الترويسة التعريفية والاستيرادات (L1–L52)
├── دوال مساعدة نصية، زمنية، وحلّ الأصناف (L54–L73)
│   ├── snake, studly, singular, now (L54–L57)
│   ├── isSeedingActive() (L58–L64)
│   └── cls(M) (L65–L73)
├── ModelNotFoundError (L75–L80)
├── إدارة المسار الأساسي للمشروع baseDir (L82–L85)
├── ذاكرة تخبئة بيانات الأعمدة والجداول tableInfo (L87–L110)
│   ├── columnsOf(table) (L89–L98)
│   ├── tableExists(table) (L99–L109)
│   └── forgetTables() (L110)
├── نظام أحداث النماذج والمراقبين fire() (L112–L124)
├── استخراج تعريف العلاقات وبناء الاستعلامات الفرعية (L126–L148)
│   ├── relationInfo(C, name) (L127–L133)
│   └── relatedSubquery(C, name, constrain, select) (L135–L148)
├── class ModelBuilder extends Builder (L150–L378)
│   ├── constructor & newQuery & clone (L152–L184)
│   ├── التحميل المسبق والنطاقات العالمية: with, without, withoutGlobalScope(s), _activeGlobalScopes, _addWith (L186–L225)
│   ├── تجميعات العلاقات: withCount, _withAggregate, withSum, withAvg, withMin, withMax, withExists (L226–L246)
│   ├── الاستعلام عبر وجود العلاقات: has, orHas, whereHas, orWhereHas, withWhereHas, whereRelation, orWhereRelation, doesntHave, whereDoesntHave (L247–L269)
│   ├── عزل المستأجرين Multi-Tenant: withoutTenant, forTenant (L271–L276)
│   ├── الحذف الناعم Soft Deletes: withTrashed, onlyTrashed, withoutTrashed (L278–L281)
│   ├── توليد SQL: _whereSql(), toSql() (L282–L335)
│   ├── عمليات القراءة: get, find, findMany, findOrFail, firstOrFail, firstWhere, sole (L337–L363)
│   └── عمليات الكتابة الجماعية: update, delete, forceDelete, restore (L365–L378)
├── حارس التحذير من تعيين حقول الصلاحيات warnPrivilegeFill (L380–L389)
├── class Model (L391–L990)
│   ├── الإعدادات الساكنة Static Properties (L393–L417)
│   ├── الواجهات الساكنة للاستعلام والنطاقات والتكوين (L419–L526)
│   │   ├── query, on, withoutTenant, forTenant, without, withoutGlobalScope(s), addGlobalScope (L420–L430)
│   │   ├── morphMap, clearMorphMap, preventLazyLoading, handleLazyLoadingViolationUsing, onAudit, clearAuditListeners (L431–L436)
│   │   ├── all, find, findMany, findOrFail, first, firstOrFail, firstWhere, sole (L437–L444)
│   │   ├── prune(chunkSize = 200) (L445–L463)
│   │   └── التجميع، الترقيم، الكسل، الإدراج الجماعي، الفلترة، النطاقات والمراقبون (L464–L526)
│   ├── إنشاء السجلات وحذفها والمصانع: create, forceCreate, createMany, firstOrNew, firstOrCreate, updateOrCreate, destroy, factory (L528–L561)
│   ├── تحويل صفوف القاعدة إلى نماذج: hydrate(row) (L563–L583)
│   ├── الباني والخصائص والوصول للسمات: constructor, exists, trashed, fill, forceFill, setAttribute, getAttribute, attributes (L585–L646)
│   ├── تتبّع التغييرات Dirty/Changes Tracking (L647–L658)
│   ├── دورة الحفظ والتعديل والحذف والاستعادة: save, update, touch, increment, decrement, delete, forceDelete, restore (L660–L767)
│   ├── التحديث والنسخ والمقارنة والتحميل الكسول الصريح: refresh, fresh, replicate, is, isNot, load, loadMissing, loadCount (L768–L795)
│   ├── التسلسل إلى JSON وإخفاء الحقول: makeHidden, makeVisible, toJSON (L797–L813)
│   ├── الإشعارات: notify, notifyNow, notifications, unreadNotifications (L815–L825)
│   ├── تعريف العلاقات على الكائن: hasMany, hasOne, belongsTo, belongsToMany, hasManyThrough, hasOneThrough, morphMany, morphOne, morphTo (L827–L911)
│   └── التحميل المسبق الدفعي: static eagerLoad(models, list) (L913–L989)
├── دوال مساعدة للعلاقات والربط (L991–L1063)
│   ├── keyEq, pivotSelects (L991–L992)
│   ├── relation(builder, rel) — حارس التحميل الكسول N+1 وطرق الكتابة العلائقية (L994–L1021)
│   ├── pivotRelation(b) — عمليات الجدول الوسيط (L1022–L1058)
│   └── setRelation(model, name, value) (L1059–L1063)
├── محوّلات الأنواع Casting Engine (L1065–L1135)
│   ├── castOut(C, key, v, cols) (L1066–L1099)
│   ├── castIn(C, key, v) (L1100–L1126)
│   ├── toIso(v) (L1127–L1133)
│   └── safeJson(s) (L1134–L1135)
├── تحديد مسار ملف المصنع factoryFile(name) (L1137–L1145)
└── التصديرات module.exports (L1147–L1150)
```

---

## الشرح التسلسلي التفصيلي للملف

### 1. الترويسة والاستيرادات (`L1–L52`)
* **`L1–L28`**: تعليق توضيحي يعرض مثالاً كاملاً لبنية نموذج `Post` (الخصائص الساكنة، العلاقات، النطاقات، الـ Accessors/Mutators، والأحداث).
* **`L29–L35`**: استيراد وحدات Node الأساسية (`path`, `fs`) وأجزاء النواة الخلفية:
  * `Builder, getConnection, Raw` من `./query.js` لبناء وتنفيذ SQL.
  * `Tenant, TenantContextError` من `./tenant.js` لعزل بيانات المستأجرين (Multi-Tenancy).
  * `Collection` من `./collection.js` لتغليف قوائم النماذج.
  * `plural` من `./schema.js` لتوليد اسم الجدول الافتراضي بصيغة الجمع.
  * `BAD: BAD_KEYS` من `../safe-json.js` — مجموعة المفاتيح الخطرة (`__proto__`, `constructor`, `prototype`) للحماية من تلوّث النموذج الأولي (Prototype Pollution).
* **`L36–L52`**: استيراد امتدادات المؤسسات (Enterprise ORM extensions) من `./model-extras.js` (مفصّلة في [`backend-model-extras.md`](file:///Users/gadhyare/Projects/kreftjs/docs/code-ar/backend-model-extras.md)).

---

### 2. الدوال المساعدة النصية، الزمنية، وحلّ الأصناف (`L54–L73`)
* **`snake(s)` (`L54`)**: تحوّل `CamelCase` إلى `snake_case` (مثل `BlogPost` ← `blog_post`).
* **`studly(s)` (`L55`)**: تحوّل `snake_case` أو `kebab-case` إلى `StudlyCase` (تُستخدم للبحث عن دوال `getXAttribute` و `setXAttribute` ورسائل خطأ النطاقات).
* **`singular(s)` (`L56`)**: تحويل مبسّط من الجمع إلى المفرد.
* **`now()` (`L57`)**: تُرجع الوقت الحالي بصيغة UTC متوافقة مع SQL (`YYYY-MM-DD HH:MM:SS`).
* **`isSeedingActive()` (`L58–L64`)**: تتحقق بشكل كسول (Lazy `require('./migrator.js')` لتجنّب الاعتماد الدائري) مما إذا كان `Seeder.isSeeding` مفعّلاً حالياً. يُستخدم هذا لتشديد فحص `fillable`/`guarded` أثناء البذر (Seeding) حتى لا تتسلل حقول غير مسموح بها بصمت في ملفات البذر.
* **`cls(M)` (`L65–L73`)**: تسمح بتمرير النموذج المرتبط في العلاقات إما كصنف مباشرة، أو كـ ES Module default export (`M.default`)، أو كسلسلة نصية مثل `'User'` تُحلّ عبر `app.find(M, 'model')` لتفادي مشاكل الاستيراد الدائري (`require` cycles) بين النماذج.

---

### 3. الخطأ `ModelNotFoundError` وإدارة `baseDir` وذاكرة الجداول (`L75–L110`)
* **`ModelNotFoundError` (`L75–L80`)**: خطأ مخصّص يحمل `this.status = 404`، يُرمى من `findOrFail()`, `firstOrFail()`, و `sole()` عند عدم العثور على سجل، ما يسمح لطبقة HTTP بإرجاع استجابة `404` تلقائياً.
* **`setBaseDir` / `getBaseDir` (`L82–L85`)**: تخزّن مسار المجلد الخلفي للمشروع ليتمكّن `factoryFile()` من العثور على ملفات `database/factories/*Factory.js`.
* **`tableInfo`, `columnsOf(table)`, `tableExists(table)`, `forgetTables()` (`L87–L110`)**:
  * تُخبّئ قائمة أعمدة كل جدول في `Map` بمفتاح مركّب `(db.file || db.kind) + '|' + table` حتى لا تتصادم الجداول بين اتصالات أو قواعد بيانات مختلفة.
  * تُستخدم لمعرفة الأعمدة البوليانية تلقائياً (تحويل `0/1` إلى `true/false`) والتحقق من وجود أعمدة مثل `created_at` و `updated_at` و `version` قبل إدراجها في SQL.
  * **`forgetTables()` (`L110`)**: تمسح الذاكرة المخبأة (ضرورية بعد تنفيذ الـ Migrations أو في الاختبارات).

---

### 4. نظام أحداث النماذج والمراقبين `fire()` (`L112–L124`)
* **`fire(C, event, model)` (`L115–L124`)**:
  * تجمع المعالجات بالترتيب: أولاً الدالة الساكنة على النموذج نفسه (`static creating(m)` إلخ)، ثم كل المراقبين المسجّلين عبر `static observers = [...]` أو `Model.observe(...)` (`C.__observers`).
  * يدعم المراقب كصنف (يُنشأ منه كائن `new o()`) أو ككائن جاهز.
  * **منطق الإلغاء (Short-Circuit):** إذا أرجع أي معالج القيمة `false` صراحةً (`=== false`)، تتوقف السلسلة وتُرجع `false`، مما يُلغي العملية (مثل `saving`, `creating`, `updating`, `deleting`, `restoring`).

---

### 5. استخراج تعريف العلاقات وبناء الاستعلام الفرعي (`L126–L148`)
* **`relationInfo(C, name)` (`L127–L133`)**: تنشئ نسخة فارغة `new C()` دون استعلام قاعدة البيانات، وتستدعي دالة العلاقة `blank[name]()` للحصول على بياناتها الوصفية `rel.__rel`، مع رمي خطأ واضح إن لم تكن العلاقة معرّفة أو لم تُرجع كائن علاقة.
* **`relatedSubquery(C, name, constrain, select = 'COUNT(*)')` (`L135–L148`)**:
  * تبني استعلام SQL فرعي مترابط (Correlated Subquery) يربط الجدول المرتبط `R.table` بجدول النموذج الأب `C.table`.
  * تدعم جميع أنواع العلاقات باستثناء `morphTo`:
    * `hasMany` / `hasOne` (`L141`): `R.foreignKey = parent.localKey`.
    * `morphMany` / `morphOne` (`L142`): شرط نوع الـ morph (`morphType = morphClass`) وربط `morphId = parent.localKey`.
    * `belongsTo` (`L143`): `R.ownerKey = parent.foreignKey`.
    * `belongsToMany` (`L144`): ربط `JOIN` مع الجدول الوسيط `r.pivot` ومطابقة `foreignPivotKey = parent.parentKey`.
    * `hasManyThrough` / `hasOneThrough` (`L145`): ربط `JOIN` مع الجدول الوسيط `Through.table` ومطابقة `firstKey = parent.localKey`.
  * تمرّر `sub` إلى `constrain(sub)` إن وُجد، وتُرجع `{ sql, params }` جاهزة للاستخدام في `has()`, `whereHas()`, `withCount()`, و `withSum/Avg/Min/Max/Exists`.

---

### 6. باني استعلامات النماذج `class ModelBuilder extends Builder` (`L150–L378`)

#### 6.1 الباني والنسخ والاستعلامات الفرعية (`L152–L184`)
* **`constructor(model, connName = null)` (`L152–L172`)**:
  * يستدعي `super(model.table, connName || model.connection || null)`.
  * يهيّئ الحالات الداخلية: `_with`, `_withCounts`, `_withAggregates`, `_trashed = 'without'`, `_tenantOverride = undefined`, `_removedGlobalScopes = new Set()`, `_allGlobalScopesRemoved = false`.
  * **`defaultWith` (`L162`)**: إذا كان النموذج يعرّف `static defaultWith = [...]`، يتم تحميل تلك العلاقات مسبقاً تلقائياً في كل استعلام (ويمكن إلغاؤها لاحقاً عبر `.without(...)`).
  * **النطاقات المحلية (Local Scopes) (`L164–L171`)**: يمرّ على سلسلة الوراثة من `model` حتى `Model` بحثاً عن أي دالة ساكنة تطابق `/^scope[A-Z]/` (مثل `scopePublished`)، ويضيفها كدالة سلسلة (Chainable) على `ModelBuilder` باسم `published(...)`.
* **`newQuery(table)` (`L173`)**: تُرجع `Builder` خاماً للاستعلامات الداخلية.
* **`clone()` (`L174–L184`)**: تنسخ الباني بعمق كافٍ للمصفوفات والمجموعات (`_with`, `_withCounts`, `_withAggregates`, `_removedGlobalScopes`) لضمان عدم تلوّث الاستعلام الأصلي عند استخدام دوال مثل `find()` و `toSql()` و `sole()`.

#### 6.2 التحميل المسبق والنطاقات العالمية (`L186–L225`)
* **`with(...relations)` (`L187–L193`)** و **`_addWith(parts, constrain, list)` (`L219–L225`)**:
  * تقبل سلاسل متداخلة مثل `'comments.author'` أو كائنات مقيدة `{ tags: (q) => q.orderBy('name') }`.
  * تبني شجرة هرمية من `{ name, constrain, nested: [] }` وتدمج الفروع المشتركة دون تكرار.
* **`without(...relations)` (`L194–L198`)**: تزيل علاقات محددة من `_with` (مفيدة لتجاوز `static defaultWith`).
* **`withoutGlobalScope(...names)` (`L199–L202`)** و **`withoutGlobalScopes()` (`L203–L206`)**: تعطّلان نطاقات عالمية محددة أو جميع النطاقات العالمية لهذا الاستعلام.
* **`_activeGlobalScopes()` (`L207–L218`)**: تجمع النطاقات من `static globalScopes` عبر سلسلة الوراثة (مع أولوية الصنف الابن عند تشابه الأسماء) وتستبعد ما أُزيل عبر `withoutGlobalScope`.

#### 6.3 تجميعات العلاقات (`L226–L246`)
* **`withCount(...relations)` (`L227–L233`)**: تضيف عدّادات للعلاقات، مع دعم التسمية البديلة `'comments as approved_count'` وقيود مخصّصة.
* **`_withAggregate(fn, relation, column = '*', constrain = null)` (`L234–L241`)**:
  * تتحقق من صيغة اسم العلاقة والتسمية البديلة عبر التعبير المنتظم `/^(\w+)(?:\s+as\s+(\w+))?$/i` (ملاحظة أمنية: يمنع حقن SQL في اسم العمود المستعار Alias).
  * تولّد اسماً افتراضياً مثل `${snake(rel)}_exists` لـ `EXISTS` أو `${snake(rel)}_${fn.toLowerCase()}_${snake(column)}` لباقي الدوال.
* **`withSum`, `withAvg`, `withMin`, `withMax`, `withExists` (`L242–L246`)**: واجهات مختصرة فوق `_withAggregate`.

#### 6.4 الاستعلام بوجود العلاقات (`L247–L269`)
* **`has(name, op = '>=', count = 1, bool = 'and', constrain = null)` (`L248–L252`)**:
  * **ملاحظة أمنية (`L249`)**: تقصر المعامل `op` على القائمة البيضاء الصارمة `['=', '!=', '<>', '<', '>', '<=', '>=']` لمنع حقن SQL.
  * تبني الاستعلام الفرعي عبر `relatedSubquery` وتدفع الشرط مع المعاملات المرتبطة (Parameterized `?`).
* **`orHas` (`L253`)**, **`whereHas` (`L254`)**, **`orWhereHas` (`L255`)**: تفويضات فوق `has`.
* **`withWhereHas(name, constrain, op, count)` (`L256–L259`)**: تجمع بين الفلترة بـ `whereHas` والتحميل المسبق بـ `with` باستخدام نفس القيد `constrain` لمنع تكرار الكود.
* **`whereRelation` (`L260–L263`)** و **`orWhereRelation` (`L264–L267`)**: اختصار لفلترة عمود واحد في العلاقة (`whereRelation('comments', 'approved', true)` أو مع معامل مقارنة عند تمرير 4 وسائط).
* **`doesntHave` (`L268`)** و **`whereDoesntHave` (`L269`)**: تستدعيان `has(..., '<', 1)`.

#### 6.5 عزل المستأجرين والحذف الناعم وبناء جملة `WHERE` و `SELECT` (`L271–L335`)
* **`withoutTenant()` (`L272`)** و **`forTenant(tenantOrId)` (`L273–L276`)**: تتحكمان في `_tenantOverride` لتعطيل عزل المستأجر أو تحديده يدوياً (يقبل كائناً يحتوي `id` أو `tenant_id` أو `team_id`، أو معرّفاً مباشراً).
* **`withTrashed()`, `onlyTrashed()`, `withoutTrashed()` (`L279–L281`)**: تضبط حالة `_trashed`.
* **`_whereSql()` (`L282–L309`)** — **نقطة حاسمة في الأمان والعزل**:
  1. تستدعي `super._whereSql()` لشرط الاستعلام الأساسي.
  2. **تطبيق `globalScopes` (`L285–L294`)**: تُنشئ `Builder` معزولاً وتنفّذ كل نطاق عالمي نشط عليه، ثم تدمج شروطه بين أقواس `(...) AND (...)` حتى لا يكسر أي `OR` داخل النطاق أو داخل الاستعلام شروط الآخر.
  3. **عزل المستأجر `tenantScoped` (`L295–L304`)**: إذا كان النموذج معزولاً بالمستأجر ولم يُتجاوز، تفرض `table.tenant_id = ?`. وإذا غاب سياق المستأجر في الوضع الصارم (`Tenant.isStrict()`) ترمي `TenantContextError` لمنع تسرب بيانات بين المستأجرين (Cross-Tenant Data Leak).
  4. **الحذف الناعم `softDeletes` (`L305–L308`)**: تضيف `deleted_at IS NULL` أو `IS NOT NULL` حسب `_trashed`.
* **`toSql()` (`L310–L335`)**:
  * إذا لم توجد `withCount` أو `withAggregates` تفوّض مباشرة لـ `super.toSql()`.
  * وإلا تستنسخ الباني، وتحوّل `*` إلى `table.*` لتجنّب تضارب الأعمدة، ثم تضيف استعلامات `withCount` و `withAggregates` (`EXISTS (...)` أو `SUM/AVG/MIN/MAX(...)`) كأعمدة `Raw` مع معرّفات مقتبسة `this.db.q(alias)` ووسائط مقيّدة `params`.

#### 6.6 القراءة والكتابة الجماعية (`L337–L378`)
* **`get()` (`L338–L343`)**: تنفّذ الاستعلام، وتحوّل كل صف عبر `this._model.hydrate(r)` بالتوازي وتضعه في `Collection`، ثم تستدعي `eagerLoad` إذا وُجدت علاقات في `_with`.
* **`find(id)` (`L344`)** و **`findMany(ids)` (`L345`)**: البحث بالمفتاح الأساسي (تقبل معرّفاً واحداً أو مصفوفة).
* **`findOrFail(id)` (`L346–L350`)** و **`firstOrFail()` (`L351–L355`)**: ترمي `ModelNotFoundError` (404) عند عدم وجود نتيجة.
* **`firstWhere(...args)` (`L356`)**: اختصار لـ `.clone().where(...args).first()`.
* **`sole()` (`L357–L362`)**: تجلب بحد أقصى صفّين (`limit(2)`): إن كان العدد 0 ترمي `ModelNotFoundError` (404)، وإن كان أكثر من 1 ترمي `MultipleRecordsFoundError` (409)، وإلا تُرجع السجل الوحيد. تصميم `limit(2)` يمنع تحميل جدول كامل فقط للتحقق من التفرد.
* **`update(values)` (`L366–L370`)**: تحديث SQL مباشر (لا يشغّل Model Hooks)، لكنه يضيف `updated_at` تلقائياً إذا كانت `timestamps` مفعّلة والعمود موجوداً.
* **`delete()` (`L371–L375`)**, **`forceDelete()` (`L376`)**, **`restore()` (`L377`)**: تحترم `softDeletes` في التحديث/الحذف الجماعي؛ حيث يحوّل `delete()` العملية إلى تحديث `deleted_at`، بينما ينفّذ `forceDelete()` حذفاً فعلياً، ويحصر `restore()` التحديث في السجلات المحذوفة ناعماً (`_trashed = 'only'`).

---

### 7. حارس التحذير من تعيين حقول الصلاحيات (`L380–L389`)
* **`PRIVILEGE_KEY_RE` (`L382`)**: تعبير منتظم يرصد أسماء الحقول الحساسة أمنياً: `is_admin`, `is_superuser`, `is_staff`, `is_owner`, `role`, `roles`, `role_id`, `permission(s)`, `remember_token`, `api_token`, `email_verified_at`.
* **`warnPrivilegeFill(C, key)` (`L384–L389`)**: تطبع تحذيراً أمنياً مرة واحدة لكل زوج `(Model, key)` عبر `warnedFill` Set عند محاولة تعيين حقل حساس في نموذج لا يعرّف `static fillable`.

---

### 8. الصنف الأساسي `class Model` (`L391–L990`)

#### 8.1 الإعدادات الساكنة (`L393–L417`)
* `table` (مشتق تلقائياً عبر `plural(snake(this.name))`), `primaryKey = 'id'`, `fillable = null`, `guarded = ['id']`, `hidden = []`, `visible = null`, `appends = []`, `casts = {}`, `timestamps = true`, `softDeletes = false`, `deletedAtColumn = 'deleted_at'`, `tenantScoped = false`, `tenantColumn = 'tenant_id'`, `perPage = 15`, `defaultWith = []`, `globalScopes = null`, `versionColumn = null`, `optimisticLock = false`, `keyType = 'int'`, `usesUuids = false`, `usesUlids = false`, `auditable = false`, `auditExclude = []`, `auditTable = 'audit_logs'`.

#### 8.2 الواجهات الساكنة و `Model.prune()` (`L419–L526`)
* **`L420–L444`**: تفويضات ساكنة لباني الاستعلام (`query`, `on`, `withoutTenant`, `forTenant`, `without`, `withoutGlobalScope(s)`, `addGlobalScope`, `all`, `find`, `findMany`, `findOrFail`, `first`, `firstOrFail`, `firstWhere`, `sole`)، بالإضافة إلى واجهات `model-extras.js` (`morphMap`, `clearMorphMap`, `preventLazyLoading`, `handleLazyLoadingViolationUsing`, `onAudit`, `clearAuditListeners`).
  * ملاحظة في `addGlobalScope(name, fn)` (`L427–L430`): تتحقق من `hasOwnProperty` قبل إنشاء `this.globalScopes = {}` حتى لا تتسرب النطاقات العالمية لصنف ابن إلى الصنف الأب `Model`.
* **`Model.prune(chunkSize = 200)` (`L445–L463`)**:
  * تتطلب تعريف دالة ساكنة `static prunable(query)` على النموذج، وإلا ترمي خطأً صريحاً.
  * تعمل بحلقة دفعية (Chunked loop) بحجم `chunkSize` (افتراضياً 200) لتجنّب استهلاك الذاكرة؛ وتضمّن المحذوفات ناعماً (`withTrashed()`) إذا كان `softDeletes` مفعّلاً.
  * تحذف كل سجل فردياً عبر `forceDelete()` (مع `softDeletes`) أو `delete()` لضمان تشغيل أحداث الحذف (`deleting`/`deleted`) وسجل التدقيق (`recordAudit`) لكل سجل مُزال.
  * تتوقف الحلقة عندما تصبح الدفعة فارغة أو أقل من `chunkSize`، وتُرجع العدد الإجمالي للسجلات المحذوفة.
* **`L464–L526`**: تفويضات ساكنة كاملة لـ `ModelBuilder` (التجميع، الترقيم بأنواعه، `lazy`/`lazyById`، `upsert`/`insertOrIgnore`، `with*`، `whereJson*`، `has`/`whereHas`/`withWhereHas`/`whereRelation`، شروط `where*`، استدعاء النطاق `scope(name, ...args)`، وتسجيل المراقبين `observe(...observers)` مع عزل `__observers` لكل صنف عبر `hasOwnProperty`).

#### 8.3 إنشاء السجلات وحذفها والمصانع (`L528–L561`)
* `create(attributes)` (`L529–L534`): تستخدم `fill()` (خاضعة لحماية التعيين الجماعي) ثم `save()`.
* `forceCreate(attributes)` (`L535–L540`): تستخدم `forceFill()` (تتجاوز `fillable`/`guarded` ولكنها لا تزال محمية ضد `BAD_KEYS`).
* `createMany(list)` (`L541`), `firstOrNew` (`L542`), `firstOrCreate` (`L543–L545`), `updateOrCreate` (`L546–L550`).
* `destroy(...ids)` (`L551–L555`): تجلب النماذج أولاً ثم تستدعي `m.delete()` لكل منها لتشغيل الأحداث والتدقيق، وتُرجع عدد السجلات المحذوفة.
* `factory(count)` (`L557–L561`): تحميل كسول لـ `./factory.js`.

#### 8.4 تحويل الصفوف `hydrate(row)` (`L563–L583`)
* تنشئ نسخة فارغة من النموذج وتقرأ أعمدة الجدول عبر `columnsOf`.
* **الأمان (`L569`, `L572`)**: تتجاهل مفاتيح `BAD_KEYS` سواء على المستوى الرئيسي أو داخل أعمدة `pivot_*`.
* تفصل الأعمدة التي تبدأ بـ `pivot_` في خاصية غير قابلة للعدّ `pivot` (`enumerable: false`)، وتحفظ `__kreft_parent` (المستخدم في `hasManyThrough`/`hasOneThrough`) كخاصية غير قابلة للعدّ أيضاً.
* تمرّر كل قيمة عمود عبر `castOut(this, k, v, cols)`، ثم تضبط `m.__exists = true` وتستدعي `m.syncOriginal()`.

#### 8.5 الباني، التعيين الجماعي `fill()`، والوصول للسمات (`L585–L646`)
* **`constructor(attributes)` (`L585–L593`)**: تعرّف الخصائص الداخلية غير القابلة للعدّ (`__exists`, `__relations`, `__original`, `__changes`, `__extraHidden`, `wasRecentlyCreated`) حتى لا تظهر في `Object.keys(model)` أو `toJSON()`، ثم تستدعي `this.fill(attributes)` إذا مُرّرت سمات.
* **`get exists()` (`L594`)** و **`get trashed()` (`L595`)**.
* **`fill(attributes = {})` (`L598–L628`) — حماية التعيين الجماعي (Mass-Assignment Protection)**:
  * **الوضع الصارم (`L601–L618`)**: عند تفعيل البذر `isSeedingActive()` أو `C.strictFillable` أو `Model.strictFillable`، أي حقل خارج `fillable` أو داخل `guarded` (أو `guarded` يحتوي `'*'`) يرمي خطأ `[MassAssignmentException]` فوراً بدلاً من تجاهله بصمت.
  * **الوضع العادي (`L619–L626`)**:
    * يمنع تلوّث النموذج الأولي بتجاهل `BAD_KEYS`.
    * يسمح بالحقل إذا كان ضمن `C.fillable` (إن وُجدت)، وإلا إذا لم يكن ضمن `C.guarded` ولم يكن `'*'` محمياً.
    * إذا لم تُعرّف `C.fillable` وكان المفتاح يطابق `PRIVILEGE_KEY_RE`، يُطلق تحذير `warnPrivilegeFill`.
    * يمرّر القيمة عبر `this.setAttribute(k, v)` لتشغيل الـ Mutators (`setXAttribute`).
* **`forceFill(attributes)` (`L629`)**: تتجاوز `fillable`/`guarded` لكنها تبقى محمية من `BAD_KEYS`.
* **`setAttribute(key, value)` (`L630–L635`)** و **`getAttribute(key)` (`L636–L640`)**: تحميان ضد `BAD_KEYS` وتشغّلان `set<StudlyKey>Attribute` و `get<StudlyKey>Attribute`.
* **`attributes()` (`L642–L646`)**: تُرجع الخصائص الذاتية للعمود فقط مستثنية العلاقات المحمّلة في `__relations`.

#### 8.6 تتبّع التغييرات (`L647–L658`)
* `syncOriginal()` (`L648`): تأخذ لقطة عميقة عبر `JSON.parse(JSON.stringify(this.attributes()))`.
* `getOriginal(key)` (`L649`): تُرجع القيمة الأصلية لحقل أو نسخة من كامل اللقطة الأصلية.
* `getDirty()` (`L650–L654`): تقارن كل سمة حالية بنظيرتها في `__original` عبر `JSON.stringify` وتُرجع الحقول المتغيرة فقط.
* `isDirty(...keys)` (`L655`), `isClean(...keys)` (`L656`).
* **`getChanges()` (`L657`)** و **`wasChanged(...keys)` (`L658`)**: تكشفان عن الحقول التي تغيّرت فعلياً في آخر عملية `save()` ناجحة (بعد أن تكون `syncOriginal()` قد صفّرت `getDirty()`).

#### 8.7 دورة الحفظ `Model.save()` وبقية عمليات الكتابة (`L660–L767`)
* **`save()` (`L660–L726`)**:
  1. **الأحداث التمهيدية (`L662–L664`)**: تطلق `saving` ثم `creating` أو `updating`. إذا أرجع أي منها `false` تتوقف فوراً وتُرجع `false`.
  2. **التحقق من الجدول والأعمدة (`L665–L669`)**: تتأكد من وجود الجدول عبر `tableExists` (مع رسالة واضحة لتشغيل `kreft migrate`).
  3. **تجهيز القيم المتغيرة (`L670–L676`)**: تلتقط `dirtyBefore` و `prevSnapshot` (لأغراض التدقيق `auditable`)، وتُحوّل كل قيمة عبر `castIn(C, k, v)` للأعمدة الموجودة في الجدول فقط. وتحدد عمود الإصدار `versionCol = C.versionColumn || (C.optimisticLock ? 'version' : null)`.
  4. **مسار التحديث `!creating` (`L678–L692`)**:
     * تحذف المفتاح الأساسي من `values`. إذا لم يتغيّر شيء، تُصفّر `__changes` وتطلق `saved` وتُرجع `this` دون تنفيذ SQL.
     * تحدّث `updated_at` تلقائياً، وتقيّد الاستعلام بالمفتاح الأساسي وبـ `tenant_id` إن كان `tenantScoped` مفعّلاً (حماية إضافية ضد تعديل سجل مستأجر آخر).
     * **القفل التفاؤلي (Optimistic Locking) (`L684–L689`)**: تقرأ `expectedVersion = this.__original[versionCol] ?? this[versionCol] ?? 1`، وتضيف `WHERE version = expectedVersion` مع رفع `values[versionCol] = Number(expectedVersion) + 1`. إذا كان عدد الصفوف المتأثرة `0`، ترمي `OptimisticLockError` (حالة HTTP `409`).
  5. **مسار الإنشاء `creating` (`L693–L719`)**:
     * **توليد UUID / ULID (`L694–L704`)**: إذا كان المفتاح الأساسي فارغاً، تولّد `generateUuid()` عند `usesUuids || keyType === 'uuid'`، أو `generateUlid()` عند `usesUlids || keyType === 'ulid'`.
     * تهيّئ عمود الإصدار `versionCol` بقيمة `1` إن لم يُمرّر (`L705`).
     * **ختم المستأجر (`L706–L712`)**: تملأ `tenant_id` تلقائياً من `Tenant.id()`، وترمي `TenantContextError` في الوضع الصارم إذا غاب سياق المستأجر.
     * تملأ `created_at` و `updated_at`، ثم تنفّذ `q.insert(values)` وتضبط المفتاح الأساسي المُعاد، و `__exists = true` و `wasRecentlyCreated = true`.
  6. **ما بعد الحفظ (`L720–L725`)**:
     * تستدعي `await this.refresh()` لجلب القيم الافتراضية من القاعدة بأنواعها الصحيحة (بعد `castOut`).
     * تحفظ `this.__changes = creating ? {} : { ...dirtyBefore }`.
     * تسجّل التدقيق عبر `recordAudit(...)` (`L722`) عند تفعيل `static auditable = true`.
     * تطلق أحداث `created`/`updated` ثم `saved`.
* **`update(attributes)` (`L727`)**: تستدعي `fill` ثم `save`.
* **`touch()` (`L728`)**, **`increment(col, by)` (`L729`)**, **`decrement(col, by)` (`L730`)**: عمليات ذرية مباشرة على SQL متبوعة بـ `refresh()`.
* **`delete()` (`L731–L746`)**: تتحقق من `__exists` وتطلق `deleting`، وتدعم `softDeletes` أو الحذف الفعلي، ثم تسجّل `recordAudit(..., 'deleted', ...)` وتطلق `deleted`.
* **`forceDelete()` (`L747–L757`)**: حذف فعلي حتى مع `softDeletes`، تسجّل `forceDeleted` في التدقيق وتطلق `forceDeleted` ثم `deleted`.
* **`restore()` (`L758–L767`)**: تعيد `deleted_at` إلى `null` عند تفعيل `softDeletes`، مع أحداث `restoring`/`restored` وتسجيل `restored` في التدقيق.

#### 8.8 التحديث والنسخ والمقارنة والتحميل والتسلسل والإشعارات (`L768–L825`)
* `refresh()` (`L768–L778`): تعيد قراءة الصف من القاعدة وتحافظ على العلاقات المحمّلة في `__relations` بينما تحدّث الأعمدة و `__original`.
* `fresh(...relations)` (`L779`): تُرجع نسخة جديدة تماماً من القاعدة (مع `withTrashed()` وعلاقات اختيارية).
* `replicate(...except)` (`L780`): تنشئ نسخة غير محفوظة دون `primaryKey`, `created_at`, `updated_at` أو الحقول المستثناة.
* `is(other)` (`L781`) و `isNot(other)` (`L782`): مقارنة بالصنف والمفتاح الأساسي.
* `load(...relations)` (`L783`), `loadMissing(...relations)` (`L784–L789`), `loadCount(...relations)` (`L790–L795`): تحميل صريح للعلاقات أو عدّاداتها على كائن محمّل مسبقاً.
* **`makeHidden`, `makeVisible`, `toJSON()` (`L798–L813`)**:
  * تطبق `static hidden` + `__extraHidden.hide` مستثنية `__extraHidden.show`.
  * إذا كانت `static visible` محددة، تقتصر المخرجات عليها وعلى العلاقات المحمّلة.
  * تضيف السمات المحسوبة من `static appends` عبر `this.getAttribute(k)`، وتضمّن `this.pivot` إن وُجد.
* **`notify`, `notifyNow`, `notifications`, `unreadNotifications` (`L816–L825`)**: تكامل مع نظام الإشعارات (`./notifications.js`) واستعلام جدول `notifications` مع فك JSON آمن لحقل `data`.

#### 8.9 تعريف العلاقات على الكائن (`L827–L911`)
جميع دوال العلاقات تحوّل النموذج المرتبط عبر `cls(...)` وتُرجع باني استعلام مغلّفاً بدالة `relation(...)`:
* `hasMany` (`L828–L834`) و `hasOne` (`L835–L839`): المفتاح الأجنبي الافتراضي `snake(C.name) + '_id'`.
* `belongsTo` (`L840–L845`): المفتاح الأجنبي الافتراضي `snake(Related.name) + '_id'`.
* `belongsToMany` (`L847–L861`): اسم الجدول الوسيط الافتراضي هو اسما النموذجين بصيغة `snake` مرتّبين أبجدياً ومفصولين بـ `_` (مثل `post_tag`)، وتُغلّف العلاقة بـ `pivotRelation(...)`.
* `hasManyThrough` (`L863–L876`) و **`hasOneThrough`** (`L877–L881`): ربط عبر جدول وسيط `Through` (`Country → User → Post`)؛ `hasOneThrough` تعيد استخدام `hasManyThrough` وتضبط `type = 'hasOneThrough'`.
* **العلاقات متعددة الأشكال (Polymorphic Relations)**:
  * **`morphMany`** (`L883–L894`) و **`morphOne`** (`L895–L899`): تستخدمان `resolveMorphAlias(C)` لتحديد قيمة عمود النوع `${name}_type` (سواء من `morphMap` أو `static morphClass` أو اسم الصنف)، وتقيّدان الاستعلام بـ `morphType` و `morphId`.
  * **`morphTo`** (`L901–L911`): تقرأ نوع ومعرّف الهدف من الكائن الحالي وتحلّ الصنف عبر `resolveMorphClass(targetType)`. إذا لم يُعثر على صنف مطابق (مثل سجل يتيم أو قيمة `null`)، تُرجع استعلاماً آمناً فارغاً (`whereRaw('1 = 0')`) دون رمي خطأ.

#### 8.10 التحميل المسبق الدفعي `static eagerLoad(models, list)` (`L913–L989`)
تحل مشكلة N+1 بتنفيذ استعلام واحد لكل علاقة (أو استعلام واحد لكل نوع هدف في `morphTo`):
1. **`morphTo` (`L918–L944`)**: تجمّع النماذج في `Map` حسب `morphType`؛ لكل نوع تحلّ الصنف الهدف `Target` وتجلب جميع المعرّفات بـ `whereIn`، ثم تربطها بالآباء عبر `setRelation` وتستدعي `Target.eagerLoad` بشكل تكراري للعلاقات المتداخلة `w.nested`.
2. **`belongsTo` (`L949–L952`)**: تجمع `foreignKey` وتنفّذ `whereIn` على `ownerKey`.
3. **`belongsToMany` (`L953–L959`)**: تجري `JOIN` مع الجدول الوسيط وتضيف أعمدة `pivot_*` (بما فيها `pivotColumns` و `pivotTimestamps` عبر `pivotSelects`) ثم توزّع النتائج بمطابقة `f.pivot[foreignPivotKey]`.
4. **`hasManyThrough` / `hasOneThrough` (`L960–L969`)**: تجري `JOIN` مع `Through.table` وتختار عمود الربط كـ `__kreft_parent` لمطابقة كل سجل بأبيه؛ تُرجع العنصر الأول (أو `null`) في `hasOneThrough` ومصفوفة في `hasManyThrough`.
5. **`morphMany` / `morphOne` (`L970–L978`)**: تفلتر بـ `morphType = r.morphClass` و `whereIn(morphId, ids)` وتُرجع عنصراً واحداً لـ `morphOne` أو قائمة لـ `morphMany`.
6. **`hasMany` / `hasOne` (`L979–L986`)**: تجمع `localKey` وتنفّذ `whereIn` على `foreignKey`.
7. **التحميل المتداخل (`L987`)**: إذا وُجدت `w.nested` ونتائج في `found`، تستدعي `R.eagerLoad(found, w.nested)`.

---

### 9. دوال العلاقات، حارس N+1، وعمليات الجدول الوسيط (`L991–L1063`)
* **`keyEq(a, b)` (`L991`)**: مقارنة آمنة للمفاتيح بتحويلها إلى سلاسل نصية (تتعامل بسلاسة مع اختلاف `number` و `string` و `BigInt` بين محركات قواعد البيانات).
* **`pivotSelects(r)` (`L992`)**: تبني قائمة `pivot.col as pivot_col` للأعمدة المضافة والطوابع الزمنية.
* **`relation(builder, rel)` (`L995–L1021`)**:
  * **حارس التحميل الكسول N+1 (`L997–L1001`)**: تغلّف `builder.get` و `builder.first` لاستدعاء `checkLazyLoad(rel.parent, relLabel)` قبل تنفيذ الاستعلام؛ فإذا كان `Model.preventLazyLoading(true)` مفعّلاً ولم تكن العلاقة محمّلة مسبقاً في `__relations`، يُرمى `LazyLoadingViolationError` أو يُستدعى المعالج المخصّص.
  * **طرق الكتابة العلائقية**:
    * لـ `hasMany`/`hasOne` (`L1002–L1007`): تضيف `create`, `createMany`, `make`, `save` مع حقن المفتاح الأجنبي تلقائياً.
    * لـ `morphMany`/`morphOne` (`L1008–L1014`): تضيف نفس الطرق مع ختم `morphType` و `morphId` تلقائياً عبر `stamp()`.
    * لـ `belongsTo` (`L1015–L1019`): تضيف `associate(model)` و `dissociate()` لتعديل المفتاح الأجنبي على الكائن الأب في الذاكرة.
* **`pivotRelation(b)` (`L1023–L1058`)**: تضيف لـ `belongsToMany` دوال:
  * `withPivot(...columns)`, `withTimestamps()`, `wherePivot(column, op, value)`
  * `attach(value, extra)` (تقبل معرّفاً، مصفوفة، نموذجاً، أو قاموساً `{ id: { role: 'x' } }`)
  * `detach(value)` (تحذف معرّفات محددة أو الكل إن لم يُمرّر `value`)
  * `sync(value, detaching = true)` و `syncWithoutDetaching(value)` (تُرجع `{ attached, detached }`)
  * `toggle(value)` (تضيف الغائب وتحذف الموجود)
  * `updateExistingPivot(id, values)`
* **`setRelation(model, name, value)` (`L1059–L1063`)**: تسجّل العلاقة في `model.__relations[name] = true` وتعرّف خاصية قابلة للعدّ بنفس الاسم على الكائن فتُظلّل (Shadow) دالة العلاقة لتصبح `post.comments` هي البيانات المحمّلة مباشرة.

---

### 10. محرّك تحويل الأنواع `castOut` و `castIn` (`L1065–L1135`)
* **`castOut(C, key, v, cols)` (`L1066–L1099`)** — التحويل من قاعدة البيانات إلى JavaScript:
  * تتحقق من `C.casts[key]` أولاً، وإذا لم يوجد فتستنتج `'boolean'` تلقائياً من بيانات الجدول (`col.bool`).
  * **المحوّلات المخصّصة (`L1069`)**: إذا كان `cast` كائناً يملك دالة `get(v, C, key)`، تستدعيها مباشرة.
  * تدعم التحويلات المدمجة: `boolean`/`bool`, `integer`/`int`, `float`/`double`/`real`, `decimal[:precision]`, `json`/`array`/`object`/`collection` (مع `safeJson` المحمي ضد Prototype Pollution), `lowercase`, `uppercase`, `trim`, `slug`, `date`, `datetime`/`timestamp` (عبر `toIso` بصيغة UTC), `string`, `safe_html`/`html` (`SafeHtml.raw`), `escape_html`/`escape`, `strip_html`/`strip_tags`.
  * **التشفير `encrypted` و `encrypted:json|array|object|collection` (`L1077–L1085`)**: تفك تشفير القيمة باستخدام `Crypt.decryptString(v)` من `./support.js` (تشفير مصادَق **AES-256-GCM** بمفتاح مشتق عبر SHA-256 من `APP_KEY`، و IV عشوائي 12 بايت، و AuthTag بطول 16 بايت، مرمّز بـ `base64url`). وإذا كان النوع الفرعي `json`/`array`/`object`/`collection` تفك JSON بأمان وتُرجع `Collection` عند الحاجة.
* **`castIn(C, key, v)` (`L1100–L1126`)** — التحويل من JavaScript إلى قاعدة البيانات:
  * **المحوّلات المخصّصة (`L1103`)**: تستدعي `rawCast.set(v, C, key)` إن وُجدت.
  * **التشفير `encrypted` (`L1105–L1109`)**: تُحوّل القيمة إلى JSON إذا كان النوع الفرعي مركّباً أو لم تكن سلسلة نصية، ثم تشفّرها بـ `Crypt.encryptString(...)` (AES-256-GCM) قبل كتابتها في القاعدة.
  * **تطهير HTML (`L1114–L1116`)**: `safe_html`/`html` تمرّ عبر `cleanHtml` (Sanitization عند الإدخال لمنع XSS المخزّن)، بينما `escape_html` و `strip_html` تهرب أو تزيل الوسوم.
  * تحوّل `Date` وسلاسل ISO-8601 لـ `datetime`/`timestamp` إلى صيغة SQL UTC (`YYYY-MM-DD HH:MM:SS`)، وتمرّر `Raw` و `Buffer` كما هي، وتحوّل الكائنات المتبقية إلى JSON.
* **`toIso(v)` (`L1127–L1133`)** و **`safeJson(s)` (`L1134–L1135`)**: توحيد التواريخ إلى UTC ISO-8601 وتحليل JSON الآمن (يُرجع النص الأصلي إذا فشل التحليل).

---

### 11. تحديد ملف المصنع والتصديرات (`L1137–L1150`)
* **`factoryFile(name)` (`L1138–L1145`)**: تبحث عن `database/factories/${name}Factory.{js,cjs,ts}` داخل `baseDir`.
* **`module.exports` (`L1147–L1150`)**: تصدّر `Model`, `ModelBuilder`, `ModelNotFoundError`, والأخطاء والدوال المعاد تصديرها من `model-extras.js` (`OptimisticLockError`, `MultipleRecordsFoundError`, `LazyLoadingViolationError`, `generateUuid`, `generateUlid`)، بالإضافة إلى الأدوات المساعدة (`forgetTables`, `snake`, `studly`, `singular`, `setBaseDir`, `getBaseDir`, `factoryFile`, `castIn`, `castOut`).

---

## ملخص الاعتبارات الأمنية والتصميمية في `model.js`

| المحور | الآلية في الكود | الفائدة الأمنية / التصميمية |
| :--- | :--- | :--- |
| **حماية التعيين الجماعي** | `fill()`, `strictFillable`, `isSeedingActive()`, `PRIVILEGE_KEY_RE` (`L382–L389`, `L598–L628`) | منع المستخدمين من حقن حقول صلاحيات مثل `is_admin` أو `role`، وتنبيه المطورين مبكراً أو رمي استثناء في الوضع الصارم. |
| **منع Prototype Pollution** | `BAD_KEYS` في `hydrate`, `fill`, `forceFill`, `setAttribute`, `getAttribute` (`L569`, `L604`, `L620`, `L629`, `L631`, `L637`) | حظر مفاتيح `__proto__` و `constructor` و `prototype` عند القراءة أو الكتابة. |
| **منع حقن SQL** | القائمة البيضاء للمعاملات في `has()` (`L249`)، والتحقق بالتعبير المنتظم في `withCount`/`_withAggregate` (`L235`, `L318`)، والاقتباس والوسائط المقيّدة | ضمان عدم تسرب أي مدخلات غير آمنة إلى عبارات SQL المولّدة. |
| **عزل المستأجرين** | `_whereSql()` (`L295–L304`) و `save()` (`L683`, `L706–L712`) | عزل تلقائي للاستعلامات والتعديلات ومنع تسرب البيانات عند غياب سياق المستأجر في الوضع الصارم. |
| **التشفير عند السكون** | `castIn`/`castOut` مع `encrypted` (`L1077–L1085`, `L1105–L1109`) | تشفير مصادَق AES-256-GCM شفاف للحقول الحساسة وبيانات JSON. |
| **منع XSS المخزّن** | `safe_html`, `escape_html`, `strip_html` في `castIn`/`castOut` (`L1094–L1096`, `L1114–L1116`) | تطهير HTML تلقائياً قبل التخزين وتغليفه بـ `SafeHtml.raw` عند القراءة. |
| **التزامن والأداء** | القفل التفاؤلي (`L684–L689`)، حارس N+1 (`L998–L1001`)، و `prune()` الدفعي (`L445–L463`) | منع الكتابة الفوقية الصامتة (Lost Updates)، اكتشاف استعلامات N+1، ومنع استنفاد الذاكرة عند تنظيف الجداول الكبيرة. |
