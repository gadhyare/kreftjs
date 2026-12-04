# توثيق ملف `server.js` (نقطة الدخول لخادم Kreft)

- **المسار:** `/Users/gadhyare/Projects/kreftjs/server.js`
- **عدد الأسطر:** 8 أسطر (`L1–L8`)
- **الدور المعماري:** يمثّل هذا الملف الواجهة العامة (Public Entrypoint) التي يستورد منها مطوّرو التطبيقات أدوات الخادم في Kreft عبر `require('kreftjs/server')`. يعمل كجسر إعادة تصدير (Re-export Facade) يربط اسم الحزمة العام بالتنفيذ الفعلي في [`bin/backend/index.js`](../../bin/backend/index.js).

---

## الشجرة الهيكلية للملف

```text
server.js (L1–L8)
├── التوثيق التمهيدي ونمط الاستخدام (L1–L7)
│   ├── وصف نطاق الخادم: routes, controllers, models, migrations, seeders, middleware, namespaces (L2)
│   ├── مثال الاستيراد العام عبر require('kreftjs/server') (L4)
│   └── توضيح كيفية تحميل routes/api.js بواسطة kreftjs dev و kreftjs serve (L6)
└── إعادة التصدير الرئيسية (L8)
    └── module.exports = require('./bin/backend/index.js')
```

---

## الشرح التفصيلي سطراً بسطر

### 1. الكتلة التوثيقية التمهيدية (`L1–L7`)

- **`L1`:** فتح تعليق متعدد الأسطر (`/*`).
- **`L2`:** يوضح نطاق واجهة الخادم في Kreft: المسارات (`routes`)، وحدات التحكم (`controllers`)، النماذج (`models`)، الترحيلات (`migrations`)، البذور (`seeders`)، الوسائط (`middleware`)، ومساحات الأسماء (`namespaces`).
- **`L3`:** سطر فارغ للفصل البصري داخل التعليق.
- **`L4`:** يعرض مثال الاستيراد القياسي في ملفات المشروع:
  ```js
  const { Route, Model, DB, Seeder, abort, response, use, namespace } = require('kreftjs/server')
  ```
- **`L5`:** سطر فارغ للفصل.
- **`L6`:** يبيّن دور أوامر التشغيل (`kreftjs dev` و `kreftjs serve`) في تحميل ملف `routes/api.js` وتمرير طلبات `/api/...` إليه.
- **`L7`:** إغلاق التعليق (`*/`).

### 2. إعادة التصدير الفعلية (`L8`)

```js
module.exports = require('./bin/backend/index.js');
```

- **`L8`:** يعيد تصدير كامل كائن الصادرات من `./bin/backend/index.js` دون تغليف أو تعديل.

#### المبررات التصميمية (Design Rationale)
1. **ثبات الواجهة العامة (Stable Public Contract):** فصل المسار العام `kreftjs/server` عن الهيكل الداخلي `bin/backend/index.js` يتيح إعادة هيكلة المجلد الداخلي `bin/backend/` مستقبلاً دون كسر استيرادات التطبيقات المبنية على Kreft.
2. **توافق الاستيراد العالمي (Global Install Compatibility):** في `bin/backend/index.js` (`L26` و `L49–L53`)، تقوم الدالة `installAlias()` باعتراض `Module._resolveFilename` وتوجيه الاستيرادات (`kreftjs/server`, `@kreft/server`, `kreft/server`, `@kreft/server`) مباشرةً إلى `SERVER_ENTRY` أي هذا الملف (`server.js`). وبالتالي يعمل الاستيراد حتى لو كانت أداة `kreftjs` مثبّتة عالمياً فقط (Globally) ولم تكن موجودة في `node_modules` داخل المشروع.
3. **حفظ حالة الـ Singleton:** لأن Node.js يخزّن الوحدات مؤقتاً (Module Cache) حسب المسار الحقيقي (`realpath`)، فإن توجيه جميع الأسماء المستعارة إلى `server.js` — والذي بدوره يستدعي `./bin/backend/index.js` — يضمن وجود نسخة واحدة فقط من `Route` واتصال قاعدة البيانات (`DB`) في الذاكرة عبر كامل العملية.

#### ملاحظات أمنية
- لا ينفّذ الملف أي شيفرة ديناميكية أو قراءة لمدخلات المستخدم؛ يقتصر على مسار ثابت نسبي (`./bin/backend/index.js`)، مما يمنع أي حقن مسار (Path Injection) عند نقطة الدخول.
