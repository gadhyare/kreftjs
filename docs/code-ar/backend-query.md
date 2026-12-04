# توثيق ملف `bin/backend/query.js` (باني الاستعلامات وواجهة `DB`)

- **المسار:** `/Users/gadhyare/Projects/kreftjs/bin/backend/query.js`
- **عدد الأسطر:** 778 سطراً (`L1–L778`)
- **الدور المعماري:** يوفّر هذا الملف طبقة الوصول المتكاملة لقواعد البيانات في Kreft عبر محركات SQLite و PostgreSQL و MySQL. يضمّ باني استعلامات انسيابي (`Builder`)، وتغليفاً شفافاً لقياس الأداء والتسجيل (`instrumentConnection`)، وإدارة الاتصالات المتعددة ونسخ القراءة (Read Replicas) باستخدام `AsyncLocalStorage`، وواجهة `DB` العامة مع إعادة محاولة المعاملات عند حالات التعارض/الجمود (Deadlock Retry).

---

## الشجرة الهيكلية للملف

```text
bin/backend/query.js (L1–L778)
├── التوثيق التمهيدي والاستيرادات والثوابت (L1–L17)
│   └── AsyncLocalStorage, crypto, Collection, isRetryableDbError, OPS
├── حالة الاتصالات والتتبع والذاكرة المؤقتة على مستوى الوحدة (L19–L31)
│   ├── connection, namedConnections, readReplicas, replicaCursor (L19–L22)
│   ├── tx (AsyncLocalStorage) و connScope (AsyncLocalStorage) (L23–L24)
│   └── queryListeners, slowQueryHooks, queryLogEnabled, queryLog, queryCache (L27–L31)
├── إدارة وتغليف الاتصالات (L33–L92)
│   ├── instrumentConnection(db, name) (L33–L66)
│   ├── setConnection(db, name) (L68–L74)
│   └── getConnection(name, { read }) (L76–L92)
├── تعبيرات SQL الخام: Raw و raw() (L93–L95)
├── فئة باني الاستعلامات: class Builder (L97–L689)
│   ├── البناء والنسخ والاتصال وتغليف المعرّفات q() (L98–L146)
│   ├── CTEs (withExpression, withRecursive) (L148–L155)
│   ├── الاتحادات والأقفال والتخزين المؤقت (union, lockForUpdate, sharedLock, remember) (L157–L170)
│   ├── تحديد الأعمدة (select, addSelect, selectRaw, distinct) (L172–L176)
│   ├── الربط بين الجداول (_join, join, leftJoin, rightJoin, crossJoin) (L178–L188)
│   ├── شروط التصفية WHERE (L190–L334)
│   │   ├── where, orWhere, whereNot, whereColumn (L191–L217)
│   │   ├── whereIn/NotIn, whereNull/NotNull, whereBetween, whereLike (L218–L235)
│   │   ├── whereAny, whereAll, search (L236–L256)
│   │   ├── استعلامات JSON عبر المحركات (_jsonExpr, whereJson, whereJsonContains, whereJsonLength) (L257–L311)
│   │   ├── شروط التاريخ (_datePart, whereDate, whereYear, whereMonth) (L312–L323)
│   │   └── whereExists, whereRaw, when, unless, tap (L324–L334)
│   ├── التجميع والترتيب والتحديد (groupBy, having, orderBy, latest, oldest, inRandomOrder, limit, offset, forPage) (L336–L361)
│   ├── تجميع جملة SQL النهائية (_whereSql, _from, _tail, _select, toSql) (L363–L414)
│   ├── عمليات القراءة والتجميع والترقيم والتدفق (L416–L551)
│   │   ├── get() (التخزين المؤقت + تحذير MAX_QUERY_ROWS وحد HARD_QUERY_LIMIT) (L417–L438)
│   │   ├── explain, first, firstOrFail, sole, find, value, pluck, exists, doesntExist (L439–L456)
│   │   ├── _aggregate, count, max, min, sum, avg, average (L457–L471)
│   │   ├── paginate, simplePaginate, cursorPaginate (L472–L512)
│   │   └── lazy, lazyById, chunk, each (L513–L551)
│   └── عمليات الكتابة (L553–L688)
│       ├── insert, insertGetId (الدفعات الذكية بحد 900 معامل) (L554–L598)
│       ├── insertOrIgnore (L599–L622)
│       ├── upsert (L623–L657)
│       ├── update, updateOrInsert, increment, decrement (L658–L679)
│       └── delete, truncate (L680–L688)
├── واجهة DB العامة (L691–L776)
│   ├── table, query, on(connName), raw, select/selectOne/insert/update/delete/statement (L695–L716)
│   ├── transaction(fn, { retries, delayMs, connection }) (L718–L736)
│   ├── الاتصالات المتعددة ونسخ القراءة: addConnection, getConnection, connections, disconnect, using, configureReadWrite, clearReadReplicas (L738–L765)
│   └── التتبع والذاكرة المؤقتة: listen, onSlowQuery, *QueryLog, clearQueryCache, ping, connection (L767–L775)
└── الصادرات module.exports (L778)
```

---

## الشرح التسلسلي التفصيلي

### 1. الاستيرادات والثوابت وحالة الوحدة (`L1–L31`)

- **`L1–L11`:** تعليق توثيقي يرسّخ القاعدة الأمنية الجوهرية: **القيم تنتقل دائماً كمعاملات `?` مرتبطة (Bound Parameters)، ولا تُدمج أبداً داخل نص SQL**.
- **`L12–L15`:** استيراد `AsyncLocalStorage` من `async_hooks`، `crypto` (لتوليد مفاتيح SHA-1 للتخزين المؤقت)، `Collection`، و `isRetryableDbError` من `../db.js`.
- **`OPS` (`L17`):** قائمة بيضاء (Allowlist) حصرية لمعاملات المقارنة المسموح بها: `['=', '!=', '<>', '<', '>', '<=', '>=', 'like', 'not like', 'ilike']`. أي معامل خارج هذه القائمة يُرفض فوراً لمنع حقن SQL عبر المعاملات.
- **حالة الاتصالات والسياق غير المتزامن (`L19–L24`):**
  - `connection`: الاتصال الافتراضي للكتابة/القراءة.
  - `namedConnections`: خريطة `Map` للاتصالات المسمّاة (مثل `'analytics'`).
  - `readReplicas` و `replicaCursor`: مصفوفة نسخ القراءة ومؤشر التوزيع الدوري (Round-Robin).
  - **`tx = new AsyncLocalStorage()` (`L23`):** يحمل اتصال المعاملة النشطة داخل `DB.transaction(...)` تلقائياً عبر جميع الدوال غير المتزامنة دون الحاجة لتمرير `trx` يدوياً في كل استعلام.
  - **`connScope = new AsyncLocalStorage()` (`L24`):** يحمل اسم الاتصال النشط داخل `DB.using('analytics', fn)` ليعزل نطاق الاتصال لكل تدفق تنفيذ متزامن على حدة.
- **حالة التتبع والذاكرة المؤقتة (`L27–L31`):** `queryListeners`, `slowQueryHooks`, `queryLogEnabled`, `queryLog` (سجل محصور بـ 5000 قيد)، و `queryCache` (خريطة `{ expiresAt, value }`).

---

### 2. تغليف الاتصالات واختيار الاتصال المناسب (`L33–L92`)

#### `instrumentConnection(db, name = 'default')` (`L33–L66`)
- تتحقق من خاصية `__kreftInstrumented` غير القابلة للتعديل لضمان عدم تغليف نفس الاتصال مرتين (`L34`, `L64`).
- تغلّف الدالتين `query` و `run` (`L62–L63`):
  - **أداء مثالي عند عدم التتبع (`L39–L41`):** إذا لم يكن التسجيل أو المستمعون أو خطافات الاستعلامات البطيئة مفعّلة (`track === false`)، لا تحسب الوقت ولا تنشئ كائن `entry`.
  - عند التفعيل (`L42–L58`): تقيس المدة بـ `performance.now()`، تبني كائن `entry` (`sql`, `params`, `durationMs`, `connection`, `method`, `rows`)، تضيفه إلى `queryLog` مع إزالة الأقدم عند تجاوز `5000` قيد (`L54`) لمنع تسرب الذاكرة، وتستدعي `queryListeners` و `slowQueryHooks` داخل `try/catch` حتى لا يُسقط مستمعٌ معطوبٌ الاستعلامَ الفعلي (`L56–L57`).

#### `setConnection(db, name = 'default')` (`L68–L74`)
- تغلّف الاتصال بـ `instrumentConnection`، تحدّث `connection` إذا كان الاسم `'default'`، وتحدّث `namedConnections`.

#### `getConnection(name = null, { read = false } = {})` (`L76–L92`)
تحدد أولوية اختيار الاتصال بدقة:
1. **المعاملة النشطة أولاً (`L77–L78`):** إذا كان التنفيذ داخل `tx` وكان الاتصال المطلوب فارغاً أو مطابقاً لـ `inTx.__connName`، تعيد اتصال المعاملة `inTx` فوراً (لضمان الاتساق وعدم توجيه استعلامات داخل معاملة إلى نسخة قراءة!).
2. **نطاق الاتصال المسمّى (`L79`):** `name || connScope.getStore() || 'default'`.
3. **نسخ القراءة للاتصال الافتراضي (`L80–L85`):** إذا كان `targetName === 'default'` و `read === true` و `readReplicas.length > 0`، تختار نسخة القراءة التالية بطريقة Round-Robin وتحدّث `replicaCursor`.
4. **الاتصال الافتراضي أو المسمّى (`L86–L91`):** إن لم يوجد اتصال، ترمي خطأً بحالة `500` ورسالة إرشادية واضحة (`DATABASE_URL` أو `DB.addConnection`).

---

### 3. تعبيرات SQL الخام (`L93–L95`)

- **`class Raw` و `raw(sql, params)` (`L94–L95`):** تغلّف شظية SQL خام مع معاملاتها المرتبطة لتمريرها كما هي في `select` أو `where` أو `update`.
- **تحذير أمني:** لا يجوز مطلقاً تمرير مدخلات المستخدم داخل نص `sql` في `DB.raw()`؛ يجب تمرير القيم دائماً عبر مصفوفة `params`.

---

### 4. فئة باني الاستعلامات `class Builder` (`L97–L689`)

#### أ. البناء، الاتصال، النسخ، وتغليف المعرّفات (`L98–L146`)
- **`constructor(table, db)` (`L98–L116`):** يهيّئ جميع الحالات الداخلية (`_ctes`, `_wheres`, `_joins`, `_orders`, `_groups`, `_havings`, `_unions`, `_columns`, `_distinct`, `_limit`, `_offset`, `_unlimited`, `_lock`, `_cache`). يدعم تمرير `db` ككائن اتصال مباشر أو كاسم اتصال نصي (`_connName`).
- **`from(table)` (`L117`)**, **`withoutLimit()` (`L118`)**, **`connection(name)` (`L119`)**.
- **`get db()` (`L120`)** و **`get readDb()` (`L121`):**
  - لاحظ التصميم الذكي في `readDb`: يمرّر `{ read: !this._lock }`؛ أي إذا كان الاستعلام يستخدم `lockForUpdate()` أو `sharedLock()` يتم إرساله تلقائياً إلى الاتصال الأساسي (Primary) وليس نسخة القراءة.
- **`q(name)` (`L122–L131`) — حصن منع حقن SQL في المعرّفات:**
  - يمرّر `Raw` و `*` كما هما (`L123–L124`).
  - يرفض المحارف الخطرة `/[\0\r\n;'"`\\]/` (`L126`).
  - يدعم صيغة الاسم المستعار `users.name as author` (`L127–L128`).
  - يفرض أن يطابق المعرّف التعبير القياسي `/^[a-zA-Z0-9_]+(\.[a-zA-Z0-9_*]+)*$/` (`L129`) قبل تغليف كل جزء عبر `this.db.q(p)` حسب لهجة قاعدة البيانات.
- **`clone()` (`L132–L145`):** ينشئ نسخة سطحية مع نسخ المصفوفات الداخلية كلها، ويحافظ على النموذج الأولي (`Object.getPrototypeOf(this)`) ليعمل بسلاسة مع الفئات الفرعية مثل `ModelBuilder`.
- **`newQuery(table)` (`L146`):** ينشئ بانياً جديداً بنفس الاتصال.

#### ب. التعبيرات الجدولية المشتركة CTEs (`L148–L155`)
- **`withExpression(name, queryOrFn, recursive = false)` (`L149–L154`):** يقبل دالة بانية أو كائن `Builder` أو `Raw` أو نص SQL، ويغلف اسم الـ CTE بـ `this.db.q(name)` ويضيفه إلى `_ctes`.
- **`withRecursive(name, queryOrFn)` (`L155`):** اختصار لـ `withExpression(..., true)`.

#### ج. الاتحادات، الأقفال، والذاكرة المؤقتة (`L157–L170`)
- **`union(other, all = false)` (`L158–L163`)** و **`unionAll(other)` (`L164`)**: تضيف استعلامات `UNION` / `UNION ALL` مع معاملاتها.
- **`lockForUpdate()` (`L165`)** و **`sharedLock()` (`L166`)**: تضبط `_lock` (`'update'` أو `'share'`).
- **`remember(seconds = 60, key = null)` (`L167–L170`)**: تفعّل التخزين المؤقت لنتيجة `get()` بمدة لا تقل عن ثانية واحدة (`Math.max(1, ...)`).

#### د. تحديد الأعمدة والربط (`L172–L188`)
- **`select`, `addSelect`, `selectRaw`, `distinct` (`L173–L176`):** عند استدعاء `addSelect` أو `selectRaw` بينما `_columns` ما زالت `['*']`، تستبدلها بـ `${this._table}.*` أولاً لمنع تعارض الأعمدة عند وجود `JOIN`.
- **`_join`, `join`, `leftJoin`, `rightJoin`, `crossJoin` (`L179–L188`):** تدعم الصيغة المختصرة بـ 3 وسائط (المعامل الافتراضي `'='`)، وتتحقق من المعامل ضد القائمة البيضاء `OPS` (`L181`)، وتغلّف الجدول والعمودين بـ `this.q()`.

#### هـ. شروط التصفية `WHERE` (`L190–L334`)
- **`_push(bool, sql, params)` (`L191`):** الأداة الداخلية لإضافة شرط.
- **`where(column, op, value, bool = 'and')` (`L192–L210`):**
  - **دالة تجميع (`L193–L198`):** `where((q) => ...)` تغلّف الشروط الفرعية داخل أقواس `(...)`.
  - **كائن مفاتيح وقيم (`L199–L202`):** `where({ status: 'live', user_id: 2 })`.
  - **القيم الفارغة `null` (`L206`):** تحوّل `=` إلى `IS NULL` وغيره إلى `IS NOT NULL`.
  - **قيمة `Raw` (`L207`):** تُدمج مع معاملاتها.
  - **دعم `ilike` عبر المحركات (`L208`):** في PostgreSQL يُستخدم `ILIKE` الأصلي؛ أما في SQLite و MySQL فيتحوّل إلى `LOWER(col) LIKE LOWER(?)`.
- **`orWhere`, `whereNot`, `whereColumn` (`L211–L217`):** `whereColumn` تقارن بين عمودين مع التحقق من `OPS` وتغليف كلا العمودين بـ `this.q()`.
- **`whereIn`, `whereNotIn`, `orWhereIn`, `orWhereNotIn` (`L218–L226`):**
  - تدعم استعلاماً فرعياً (`values instanceof Builder`) (`L219`).
  - **معالجة المصفوفة الفارغة (`L221`):** بدلاً من توليد `IN ()` الخاطئ نحوياً، تولّد `1 = 0` لـ `whereIn` و `1 = 1` لـ `whereNotIn`.
- **`whereNull`, `whereNotNull`, `orWhereNull`, `orWhereNotNull` (`L227–L230`)**.
- **`whereBetween`, `whereNotBetween`, `orWhereBetween` (`L231–L233`)**.
- **`whereLike`, `orWhereLike` (`L234–L235`):** بحث غير حساس لحالة الأحرف عبر `ilike`.
- **`whereAny`, `whereAll`, `search` (`L237–L256`):**
  - `whereAny`: يجمع الشروط بـ `OR` داخل أقواس؛ `whereAll`: يجمعها بـ `AND`.
  - `search(columns, term)`: يقسم مصطلح البحث حسب المسافات ويفرض أن يطابق **كل** مصطلح عموداً واحداً على الأقل (`whereAny` لكل كلمة).
- **استعلامات JSON عبر المحركات (`L258–L311`):**
  - **`_jsonExpr(columnPath)` (`L258–L269`):** يفصل المسار عند `->` (مثل `meta->author->name`)، يغلّف العمود بـ `this.q()`, و**يتحقق أمنياً** أن كل جزء في المسار يطابق `/^[A-Za-z0-9_]+$/` (`L262`) لمنع حقن SQL داخل مسار JSON. ثم يولّد:
    - PostgreSQL: `(${col}::jsonb #>> '{a,b}')`
    - MySQL: `JSON_UNQUOTE(JSON_EXTRACT(${col}, '$.a.b'))`
    - SQLite: `json_extract(${col}, '$.a.b')`
  - **`whereJson` (`L270–L278`):** يدعم `OPS`، `null`، و `ilike`.
  - **`whereJsonContains` (`L279–L297`):** يولّد `@> ?::jsonb` في PostgreSQL، و `JSON_CONTAINS` في MySQL، و `EXISTS (SELECT 1 FROM json_each(...) WHERE json_each.value = ?)` في SQLite (مع تحويل القيم المنطقية إلى `1`/`0`).
  - **`whereJsonLength` (`L298–L311`):** يولّد `jsonb_array_length` (Postgres)، `JSON_LENGTH` (MySQL)، أو `json_array_length` (SQLite).
- **شروط التاريخ (`L313–L323`):** `whereDate`, `whereYear`, `whereMonth` عبر `_datePart` الذي يوحّد الفروقات بين `CAST(... AS DATE)` / `EXTRACT(...)` في Postgres و `strftime(...)` في SQLite و `DATE/YEAR/MONTH(...)` في MySQL.
- **`whereExists`, `whereNotExists`, `whereRaw`, `orWhereRaw`, `when`, `unless`, `tap` (`L324–L334`):** أدوات للاستعلامات الفرعية والشروط الشرطية وتعديل الباني أثناء التسلسل.

#### و. التجميع والترتيب والتحديد (`L336–L361`)
- **`groupBy` (`L337`)**, **`having` / `orHaving` / `havingRaw` (`L338–L345`)** (مع فحص `OPS`).
- **`orderBy`, `orderByDesc`, `orderByRaw`, `latest`, `oldest`, `inRandomOrder`, `reorder` (`L346–L356`):** `orderBy` يقيّد الاتجاه حصراً إلى `'DESC'` أو `'ASC'` (`L347`) لمنع حقن SQL في اتجاه الترتيب؛ `inRandomOrder` يستخدم `RAND()` لـ MySQL و `RANDOM()` لغيره.
- **`limit` / `take` / `offset` / `skip` / `forPage` (`L357–L361`):** تضمن قيماً صحيحة غير سالبة (`Math.max(0, parseInt(...) || 0)`).

#### ز. تجميع SQL النهائي (`L363–L414`)
- **`_whereSql()` (`L364–L369`)**, **`_from()` (`L370–L375`)**, **`_tail()` (`L376–L387`)**, **`_select()` (`L388–L392`)**.
  - **ملاحظة لهجات في `_tail()` (`L385`):** عند وجود `OFFSET` بدون `LIMIT`، يضيف تلقائياً `LIMIT 18446744073709551615` في MySQL و `LIMIT -1` في SQLite لأن كليهما يرفض `OFFSET` بلا `LIMIT`.
- **`toSql()` (`L393–L414`):** يركّب `WITH [RECURSIVE] ... SELECT ... FROM ... WHERE ... UNION ... GROUP/HAVING/ORDER/LIMIT/OFFSET ... [FOR UPDATE | FOR SHARE | LOCK IN SHARE MODE]` (مع تجاهل أقفال الصفوف في SQLite لأنه يقفل على مستوى قاعدة البيانات)، ويجمع مصفوفة `params` بنفس الترتيب الدقيق للأجزاء (`cteParams`, `s.params`, `f.params`, `w.params`, `unionParams`, `t.params`).

#### ح. عمليات القراءة، التجميع، الترقيم، والتدفق (`L416–L551`)
- **`get()` (`L417–L438`):**
  1. **التخزين المؤقت (`L419–L426`):** إذا فُعّل `remember()`، يحسب مفتاح SHA-1 من `(connName, sql, params)` إن لم يُمرّر مفتاح مخصص، ويعيد نسخاً سطحية للصفوف (`{ ...r }`) لمنع تعديل الكاش بالمرجع.
  2. **حماية الذاكرة (`L428–L436`):**
     - إذا عاد الاستعلام بعدد صفوف `>= MAX_QUERY_ROWS` (الافتراضي `10000`) دون `limit()` أو `withoutLimit()`، يطبع تحذيراً.
     - في الإنتاج (`NODE_ENV === 'production'`) وخارج أوامر CLI/الترحيل/البذور (`isCliOrMigrate`)، يفرض حداً أقصى صارماً `HARD_QUERY_LIMIT` (الافتراضي `50000` صف) ويرمي خطأ `500` إذا تم تجاوزه لحماية الخادم من نفاد الذاكرة (OOM).
- **`explain()` (`L439–L443`):** يشغّل `EXPLAIN QUERY PLAN` في SQLite و `EXPLAIN` في Postgres/MySQL.
- **`first()`, `firstOrFail()`, `sole()`, `find()`, `value()` (`L444–L448`):**
  - `sole()` تجلب بحد `limit(2)` وتتحقق أن النتيجة صف واحد بالضبط (`404` إذا كانت 0، و `500` إذا كانت أكثر من 1).
- **`pluck(column, key)` (`L450–L454`):**
  - **حماية Prototype Pollution (`L453`):** عند بناء كائن `{ [key]: value }`، تصفّي المفاتيح الخطرة `!/^(?:__proto__|constructor|prototype)$/` قبل تمريرها إلى `Object.fromEntries`.
- **`exists()`, `doesntExist()` (`L455–L456`)**.
- **`_aggregate(fn, column)` و `count`, `max`, `min`, `sum`, `avg`, `average` (`L457–L471`):**
  - عندما يحتوي الاستعلام على `GROUP BY` أو `DISTINCT` (`L459–L460`)، تغلّف الاستعلام الداخلي كاستعلام فرعي `FROM (...) kreft_sub` لحساب التجميع بدقة.
  - لاحظ أنها تستخدم `this.db.query` (اتصال الكتابة/الأساسي).
- **`paginate(perPage, page)` (`L473–L480`)** و **`simplePaginate(perPage, page)` (`L482–L487`):**
  - تقيّد `perPage` بين `1` و `1000` لمنع طلبات ضخمة من العميل.
  - `simplePaginate` تجلب `perPage + 1` صف لتحديد `has_more` دون استعلام `COUNT(*)` إضافي.
- **`cursorPaginate(perPage, cursor, { column, direction })` (`L489–L512`):**
  - ترقيم Keyset بتعقيد $O(1)$ يتجنب بطء `OFFSET` على الجداول الضخمة.
  - تفكّ تشفير `cursor` من `base64url` JSON داخل `try/catch` (وتتجاهل المؤشر التالف بأمان دون خطأ)، ثم تضيف شرط `>` أو `<` حسب اتجاه الترتيب، وتجلب `perPage + 1` لحساب `has_more` و `next_cursor`.
- **`lazy(size)` (`L514–L524`)** و **`lazyById(size, column)` (`L525–L538`):**
  - مولّدات غير متزامنة (`async *`) لبث الصفوف دون تحميل الجدول كاملاً في الذاكرة.
  - `lazyById` تستخدم `WHERE column > lastId` بدلاً من `OFFSET`، مما يجعلها آمنة ضد تخطّي الصفوف عند التعديل أثناء القراءة وأسرع على الجداول الكبيرة.
- **`chunk(size, fn)` (`L540–L550`)** و **`each(fn, size)` (`L551`):** معالجة دفعية تتوقف مبكراً إذا أعادت الدالة `false`.

#### ط. عمليات الكتابة (`L553–L688`)
- **`insert(values)` و `insertGetId(values)` (`L554–L598`):**
  - **الإدراج الدفعي الذكي (`canBatch` في `L559–L580`):** إذا كانت هناك عدة صفوف لها نفس المفاتيح بنفس الترتيب، تجمّعها في جمل `INSERT ... VALUES (...), (...)` مقسّمة إلى دفعات بحد أقصى `Math.floor(900 / firstKeys.length)` صف في كل دفعة (لتجنب تجاوز حد معاملات SQLite البالغ 999 معامل).
  - **PostgreSQL:** تضيف `RETURNING *` لاسترجاع المعرّف الجديد `id`.
  - **الإدراج المفرد والصف الفارغ (`L582–L596`):** يدعم الصفوف ذات المفاتيح المختلفة أو الفارغة (`() VALUES ()` في MySQL و `DEFAULT VALUES` في SQLite/Postgres).
- **`insertOrIgnore(values)` (`L600–L622`):** إدراج ذري يتجاهل التعارضات بـ `INSERT IGNORE` (MySQL)، `ON CONFLICT DO NOTHING` (Postgres)، و `INSERT OR IGNORE` (SQLite)، مع التقسيم إلى دفعات 900 معامل.
- **`upsert(values, uniqueBy, updateColumns)` (`L624–L657`):**
  - يتطلب `uniqueBy` وإلا يرمي خطأً واضحاً (`L631`).
  - إذا لم تُحدد `updateColumns`، يحدّث كل الأعمدة باستثناء أعمدة التعارض (`L632`).
  - يولّد `ON DUPLICATE KEY UPDATE col = VALUES(col)` في MySQL (أو عملية لا-تغيير `col = col` إذا كانت `updates` فارغة)، و `ON CONFLICT (...) DO UPDATE SET col = EXCLUDED.col` (أو `DO NOTHING`) في SQLite و PostgreSQL.
- **`update(values)` (`L658–L666`):** يدعم قيم `Raw` ويعيد عدد الصفوف المتأثرة `changes`.
- **`updateOrInsert(match, values)` (`L667–L672`):** يفحص `exists()` ثم يحدّث (يعيد `false`) أو يدرج (يعيد `true`).
- **`increment` / `decrement` (`L673–L679`):** تحديث ذري `col = col + ?` مع إمكانية تحديث أعمدة إضافية في نفس الاستعلام.
- **`delete()` (`L680–L683`)** و **`truncate()` (`L684–L688`):** `truncate` يستخدم `DELETE FROM` في SQLite و `TRUNCATE TABLE ... RESTART IDENTITY CASCADE` في PostgreSQL.

---

### 5. واجهة `DB` العامة والصادرات (`L691–L778`)

- **الدوال الأساسية و `DB.on(connName)` (`L695–L716`):**
  - `table`, `query`, `raw`, `select`, `selectOne`, `insert`, `update`, `delete`, `statement`.
  - `DB.on(connName)` يعيد كائناً مرتبطاً باتصال مسمّى محدد (ويوجّه `select`/`selectOne` مع `{ read: true }`).
- **`DB.transaction(fn, { retries = 0, delayMs = 25, connection = null })` (`L718–L736`):**
  - يحصل على الاتصال عبر `getConnection(connName)`.
  - إذا لم يدعم الاتصال `.transaction` يستدعي `fn(conn)` مباشرةً (`L723`).
  - يوسم اتصال المعاملة بـ `trx.__connName` ويشغّل `fn(trx)` داخل `tx.run(trx, ...)` (`L724–L727`) حتى تستخدم كل الاستعلامات الداخلية نفس المعاملة تلقائياً.
  - **إعادة المحاولة عند الجمود/التعارض (Deadlock / Serialization Retry) (`L728–L734`):** إذا فشل الاستعلام بخطأ قابل لإعادة المحاولة وفق `isRetryableDbError(err)` ولم تُستنفد `maxAttempts`، ينتظر فترة تراجع خطي (`delayMs * attempt`) ثم يعيد تنفيذ المعاملة بالكامل.
- **إدارة الاتصالات المتعددة ونسخ القراءة (`L738–L765`):**
  - `addConnection(name, dbOrUrl, opts)`: يقبل رابط اتصال (يتصل عبر `../db.js`) أو كائن اتصال جاهز ويسجّله عبر `setConnection`.
  - `getConnection`, `connections()`.
  - `disconnect(name)`: يغلق اتصالاً واحداً أو جميع الاتصالات (بما فيها `readReplicas` باستخدام `Set` لمنع الإغلاق المكرر).
  - `using(connName, fn)`: يشغّل `fn` داخل `connScope.run(connName, fn)`.
  - `configureReadWrite({ write, read })`: يضبط الاتصال الأساسي ويلفّ نسخ القراءة بـ `instrumentConnection(r, 'read:i')`، و `clearReadReplicas()` يزيلها.
- **التتبع والذاكرة المؤقتة والفحص (`L767–L775`):**
  - `listen(fn)` و `onSlowQuery(ms, fn)`: يعيد كل منهما دالة إلغاء اشتراك (Unsubscribe).
  - `enableQueryLog()`, `disableQueryLog()`, `getQueryLog()`, `flushQueryLog()`, `clearQueryCache(key)`.
  - `ping(connName)` وخاصية `get connection()`.
- **الصادرات (`L778`):** `{ Builder, DB, Raw, raw, setConnection, getConnection }`.
