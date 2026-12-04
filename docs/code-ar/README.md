# الفهرس الشجري لتوثيق الأكواد الرئيسية لـ KreftJS (بالعربية)

مرجع هندسي تفصيلي باللغة العربية يشرح **كل ملف من الملفات النواة في KreftJS بالتسلسل الدقيق وبأرقام الأسطر (`L1–L...`)** — دالةً بدالة وكتلةً بكتلة — مع توضيح قرارات التصميم وحواجز الأمان لتسهيل القراءة والمراجعة والمساهمة.

---

## الشجرة الهرمية للملفات الموثّقة

```text
docs/code-ar/
├── README.md                    ← هذا الفهرس الرئيسي
├── 1. محرك المتصفح (Browser Runtime)
│   └── kreftjs.md               ← شرح kreftjs.js (L1–L10001 | 19 قسماً)
├── 2. أداة سطر الأوامر ونظام البناء (CLI & AOT Build)
│   ├── bin-kreftjs.md           ← شرح bin/kreftjs.js (L1–L1508 | CLI و devServer)
│   └── bin-build.md             ← شرح bin/build.js (L1–L938 | البناء المسبق AOT و CSP)
└── 3. الخادم الخلفي ومحرك قاعدة البيانات والـ ORM (Backend & ORM)
    ├── server.md                ← شرح server.js (L1–L8 | نقطة الدخول)
    ├── backend-index.md         ← شرح bin/backend/index.js (L1–L509 | دورة حياة الطلب)
    ├── backend-query.md         ← شرح bin/backend/query.js (L1–L778 | باني الاستعلامات و DB)
    ├── backend-model.md         ← شرح bin/backend/model.js (L1–L1150 | Active Record ORM)
    └── backend-model-extras.md  ← شرح bin/backend/model-extras.js (L1–L218 | القفل التفاؤلي، ULID، التدقيق، N+1)
```

---

## جدول الملفات والروابط المباشرة

| الملف المصدري | عدد الأسطر | ملف التوثيق العربي | أبرز ما يغطيه الشرح |
| :--- | :---: | :--- | :--- |
| `kreftjs.js` | `10,001` | [kreftjs.md](kreftjs.md) | التفاعلية (`Proxy`/`ReactiveEffect`/`targetMap`)، `EffectScope`، المجدول، `walkPath`/`precompiled`، مترجم الـ DOM و `k-each` (LIS)، مزيل TypeScript بـ 13 مرحلة، مترجم `.kreft`، الموجه، المتاجر، API، i18n، و `Kreftjs.__internal`. |
| `bin/kreftjs.js` | `1,508` | [bin-kreftjs.md](bin-kreftjs.md) | موزع الأوامر الكسول `commands`، `--gc`، `runMakeJson`، `createProject`، وخادم `devServer` (HTTPS، CSRF، SSE Hot Reload، عزل الأسرار، SSR، WebSockets). |
| `bin/build.js` | `938` | [bin-build.md](bin-build.md) | الترجمة المسبقة AOT، توليد دوال CSP بدون `eval`، تقسيم الصفحات `__chunks`، ختم `BUILD_TARGET`، استبعاد `SERVER_DIRS`/`SKIP`، و Tree-Shaking لمكونات Edge. |
| `server.js` | `8` | [server.md](server.md) | نقطة دخول `require('kreftjs/server')` وعلاقتها بـ `installAlias` والـ Singleton cache. |
| `bin/backend/index.js` | `509` | [backend-index.md](backend-index.md) | `installAlias`، حماية `MissingController`، إعادة التحميل الساخن `fresh()`، `resolveMiddleware`/`isInsideDir`، `readBody` + `safe-json`، `SECURITY_HEADERS`، و `errorResponse`. |
| `bin/backend/query.js` | `778` | [backend-query.md](backend-query.md) | عزل المعاملات والاتصالات بـ `AsyncLocalStorage`، `readReplicas`، `instrumentConnection`، `Builder` (CTEs، JSON، `upsert`، `cursorPaginate`، `lazyById`، `remember`)، و `DB.transaction` مع إعادة المحاولة. |
| `bin/backend/model.js` | `1,150` | [backend-model.md](backend-model.md) | `ModelBuilder`، `globalScopes`، `defaultWith`/`loadMissing`، `withCount`/`withSum`..`withExists`، `withWhereHas`/`whereRelation`، `sole`/`prune`، `save()`، العلاقات متعددة الأشكال (`morphOne`/`morphMany`/`morphTo`)، والتحويلات المشفرة والمخصصة. |
| `bin/backend/model-extras.js` | `218` | [backend-model-extras.md](backend-model-extras.md) | `OptimisticLockError` (409)، `MultipleRecordsFoundError`، `LazyLoadingViolationError`، `generateUuid`/`generateUlid` الرتيب، `morphMap`، حارس N+1، والتدقيق الحقلي `recordAudit`. |

---

## أدلة مكملة

- **النسخة الكاملة المجمّعة كملف Word (`.docx`):** [kreftjs-code-walkthrough-ar.docx](kreftjs-code-walkthrough-ar.docx)
- **الدليل المعماري والاستثماري الشامل:** [ARCHITECTURE_AR.md](../ARCHITECTURE_AR.md) · [Word](../kreftjs-architecture-ar.docx) · [Slides HTML](../kreftjs-slides-ar.html) · [Slides PDF](../kreftjs-slides-ar.pdf)
- **النسخة الإنجليزية:** [ARCHITECTURE_EN.md](../ARCHITECTURE_EN.md) · [Word](../kreftjs-architecture-en.docx) · [Slides HTML](../kreftjs-slides-en.html) · [Slides PDF](../kreftjs-slides-en.pdf)
- **معايير الكود والمساهمة:** [CODE_STANDARDS.md](../../CODE_STANDARDS.md) · [CONTRIBUTING.md](../../CONTRIBUTING.md)
