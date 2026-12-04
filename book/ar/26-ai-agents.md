# الفصل السادس والعشرون: Kreft والذكاء الاصطناعي

صُمّم Kreft ليكتبه وكيل الذكاء الاصطناعي (AI agent) مثل Claude Code وCursor وCopilot صحيحًا من أول مرة، وليجد أخطاءه بنفسه دون أن يفتح متصفحًا. والسبب بسيط: لغة `.kreft` صغيرة، وكل كلمة فيها (`state` و`derive` و`load` و`every`) تقول شيئًا واحدًا واضحًا، فيخطئ الوكيل أقل ويستهلك رموزًا (tokens) أقل.

في هذا الفصل ثلاث أدوات، ثم ملف يحمي سياق الوكيل، ثم ما قسناه فعلًا.

## kreft ai: حزمة الذكاء الاصطناعي المتكاملة

يضم KreftJS حزمة أوامر مخصصة لوكلاء الذكاء الاصطناعي (Claude Code وCursor وCopilot وWindsurf وAntigravity وCodex):

```bash
kreft ai context --json          # لقطة واحدة كاملة للمشروع (المنصات، الخريطة، الصحة، وملخص لغة .kreft)
kreft ai setup                   # ينشئ قواعد كل المحرّرات معًا: AGENTS.md وCLAUDE.md و.cursor/rules/kreft.mdc وcopilot-instructions.md و.windsurfrules و.mcp.json
kreft ai doctor --fix --json     # فحص وإصلاح ذاتي لأخطاء React/Vue الشائعة والمسارات المفقودة وتعبيرات القوالب
kreft ai mcp                     # خادم MCP محلي (JSON-RPC 2.0 عبر stdio) يوفّر أدوات kreft_context وkreft_doctor وkreft_docs
```

## AGENTS.md: دليل الوكيل في كل تطبيق جديد

يكتب `kreft new` في أعلى المشروع ملف `AGENTS.md`: صفحة واحدة فيها الأوامر، ومكان كل نوع من الملفات، ولغة `.kreft` كاملة مع مثال، والقواعد التي تحمي بيانات المستخدم:

- لا تعدّل `frontend/kreftjs.js`، فهو إطار العمل نفسه.
- لا تطبع `.env` ولا ترفعه، ففيه الأسرار.
- لا تحذف قاعدة البيانات ولا `backend/storage/`، ففيهما بيانات العملاء.
- `L12` هو رقم السطر في ملف المسارات، ولطلب جزء واحد: `npx kreft map --json api` (أو `pages` أو `components` أو `models` أو `tables`).
- `frontend/kreftjs.js` وملفات `.d.ts` هي Kreft نفسه: `.ignore` يستثنيها من البحث، ولا تُفتح إلا لمعرفة طريقة عمل Kreft.

أغلب الوكلاء يقرؤون `AGENTS.md` بأنفسهم. وبجانبه ملف `CLAUDE.md` فيه سطر واحد، `@AGENTS.md`، فيقرؤه Claude Code أيضًا. وفي مشروع TypeScript يقول الدليل إن الخادم بلغة TypeScript، ويطلب تشغيل `npm run typecheck`.

## kreft check: أخطاء يفهمها الوكيل ويصلحها وحده

```bash
npx kreft check           # لك: كل مشكلة مع الملف:السطر وطريقة الإصلاح
npx kreft check --json    # للوكيل والمحرّرات، ورمز الخروج 1 عند وجود مشكلة
```

يفحص كل ملف `.kreft` كما يترجمه البناء، وكل تعبير داخل القوالب، وملفات المسارات، وكود JavaScript في الخادم، في أقل من ثانية ودون بناء. كما يتحقق من استدعاءات الواجهة لـ `Kreftjs.actions.*` و`Kreftjs.api.*` مقابل أفعال ومسارات الخادم، وينبّه على التمرير المباشر غير المفحوص لـ `req.all()` أو `req.body` في المتحكمات كمشكلة أمان (`security`).

## kreft types: أنواع TypeScript شاملة بين الواجهة والخادم

يولّد الأمر `kreft types` ملف `frontend/kreft-api.d.ts` تلقائيًا من أفعال الخادم (مع استنتاج الأنواع من قواعد التحقق `rules`) ومسارات API والنماذج والترحيلات (`--check` لفحص CI و`--json` لوكلاء الذكاء الاصطناعي، ويتحدث تلقائيًا مع `kreft build`). وفي مشاريع Laravel، يثبّت `kreft init laravel` أيضًا `public/kreft/AGENTS.md` والأمر `kreft laravel:help`.

```json
{
  "ok": false,
  "checked": { "kreft": 27, "backend": 13 },
  "problems": [
    {
      "file": "frontend/pages/Cart.kreft",
      "line": 4,
      "kind": "template-expression",
      "code": "count +",
      "message": "`count +` is not a complete JavaScript expression",
      "fix": "Write a complete JavaScript expression inside { } or the attribute …"
    }
  ]
}
```

ولا يحتاج الوكيل أمرًا منفصلًا في كل مرة: `npm run build` يطبع هو أيضًا سطر `⚠ الملف:السطر` لكل تعبير معطوب.

```text
  ⚠ frontend/pages/Cart.kreft:4  `count +` is not a complete JavaScript expression: it would fail in the browser
  ✔ Built 21 templates in 136ms → dist/ (10 files, 243 kB)
```

وحين لا توجد شاشة طرفية (وكيل، أو CI، أو أنبوب)، يكتب البناء سطر نتيجة واحدًا بدل شريط التقدّم وجدول الملفات، لأن كل سطر يكلّف الوكيل رموزًا في كل دور بعده. وفي الطرفية يرى الإنسان العرض الكامل، و`kreft build --verbose` يعيده في أي مكان.

## kreft map: المشروع كله في جواب واحد

```bash
npx kreft map           # ملخّص للإنسان
npx kreft map --json    # JSON مضغوط: سطر واحد لكل عنصر، للوكيل
```

منذ **0.0.82-beta** صار `kreft map --json` مضغوطًا: كل عنصر سطر نص واحد بدل كائن JSON.

| الجزء | الشكل المضغوط |
|---|---|
| pages | `"/login pages/auth/Login.kreft name=login layout=guest mw=guest"` |
| api | مجمّعة حسب ملف المسارات: `{"routes/api.js": ["GET /api/posts PostController@index mw=auth L12"]}` |
| components | `"components/Field.kreft props=label,error events=save"` |
| layouts / errors | `"layouts/app.kreft"` |
| models | `"Todo todos fill=title,done"`، ويُضاف `file=` فقط إذا لم يكن الملف في مكانه المعتاد `app/Models/<Name>.js` |
| tables | `{"todos": "id,title:string,done:boolean,created_at"}` |
| settings | `"APP_NAME,APP_KEY,DATABASE_URL"` |

- مسارات الملفات تبدأ من داخل `frontend/` أو `backend/`، واسم المجلدين يُذكر مرة واحدة في أول الخريطة.
- `L12` رقم السطر في ملف المسارات، و`mw=` الـ middleware، و`only=` أفعال `apiResource` مثل `index` و`store`.
- **حُذف من الشكل المضغوط:** عناوين الصفحات (`title`) وأسماء مسارات الـ API (`name`). ما زالت في الملفات وفي `--json=full`.
- في تطبيق فيه 58 صفحة و148 مسار API نزل الحجم من 14,500 token إلى 8,500، أي أقل بـ 41%.

> **تحذير — تغيير يكسر التوافق:** أي سكربت كان يقرأ `kreft map --json` ككائنات JSON عليه التحول إلى `kreft map --json=full`. الشكل القديم يعطي كائنًا لكل عنصر ومسارات كاملة.

```bash
kreft map --json api            # الـ API فقط (2,800 token بدل 8,500)
kreft map --json api tables     # عدة أجزاء معًا
kreft map --json=full pages     # الشكل القديم، للصفحات فقط
kreft map models                # يعمل في الخريطة النصية أيضًا
```

الأجزاء المتاحة: `pages` و`components` و`layouts` و`errors` و`api` و`actions` و`models` و`tables` و`settings` و`commands`.
`kreft` و`frontend` و`backend` تظهر دائمًا. ومجلد اسمه مثل اسم جزء يُكتب `./api`. وعند طلب أجزاء محددة، تعرض الخريطة النصية أيضًا `Errors` و`Settings` و`Commands`.

`kreft help` يصف الأمر:

```text
kreft map [folder]  … --json: compact, for AI agents
                    (--json=full: an object per entry). kreft map api tables: only those parts
```

## .ignore: ملفات الإطار خارج البحث

ينشئ `kreft new` ملف `.ignore` في أعلى كل مشروع:

```text
# Kreft's own files: left out of searches (ripgrep and AI agents read this file). Never edit them.
/frontend/kreftjs.js
/frontend/kreftjs.d.ts
/backend/server.d.ts
```

- **الغرض:** ripgrep، والوكلاء الذين يبحثون به مثل Claude Code وCursor وCodex، يتخطون هذه الملفات (نحو 115,000 token). فيرجع البحث بكود التطبيق، لا بأسطر من الإطار.
- في تطبيق حقيقي، البحث عن `route` أعطى 32,800 حرف، وصار بعد التغيير 9,000، أي أقل بـ 73%.
- **ما لا يتأثر:** المتصفح والبناء وgit. والملفات ما زالت تُفتح بالاسم.
- **في المشاريع القديمة:** `kreft update` يضيف السطور الناقصة، ويُبقي سطور المستخدم، ولا يكرر سطرًا موجودًا.
- الكود: `bin/agent-ignore.js`.

**أمان الأداتين:** `kreft check` و`kreft map` تقرآن المشروع كنص، ولا تشغّلان أي كود منه، فهما آمنتان على مستودع كتبه غيرك. و`kreft map` لا يقرأ `.env` أبدًا. وصار `kreft build` كذلك لا يشغّل القيمة الافتراضية لأي `prop`، بل يقرأ نوعها من النص.

## ما قسناه فعلًا

### الكود وحده

التطبيقات الخمسة نفسها (عدّاد، وقائمة مهام، وبحث مع تحميل وإعادة محاولة، ولوحة تتحدث كل 30 ثانية، وسمة مشتركة) مكتوبة بكل إطار كما يكتبها توثيقه، ودون مكتبات إضافية:

| | Kreft | Vue | Svelte | React |
|---|---:|---:|---:|---:|
| رموز الكود | **561** | 848 | 851 | 1,077 |

التطبيقات وسكربت العدّ في المستودع: `node bench/tokens/count.js`.

### وكيل حقيقي يبني تطبيقًا

أعطينا Claude Code المهمة نفسها (قائمة مهام بإضافة وإنجاز وحذف وفلاتر وحفظ في المتصفح) في مشروع جديد من كل إطار، وسجّلنا ما استهلكه من تقريره هو. هذا متوسط ثلاثة تشغيلات:

| | الرموز | التكلفة | الأدوار | الكود الذي كتبه |
|---|---:|---:|---:|---:|
| Kreft (بعد التحسينات) | 188,961 | 0.18$ | 7 | **598** |
| React | 179,520 | 0.17$ | 7.3 | 925 |
| Vue | 126,903 | 0.12$ | 5 | 764 |

ماذا تعلّمنا؟

- **الكود الذي يكتبه الوكيل بـ Kreft هو الأقصر بين الثلاثة.**
- **التكلفة الكبرى عدد الأدوار، لا حجم الملفات:** في كل دور يعيد الوكيل قراءة المحادثة كلها، فالدور الإضافي يكلّف نحو 30,000 رمز. كان Kreft في البداية يحتاج 9 أدوار، لأن الوكيل كان يبحث في الدليل ثم يفحص بأمر منفصل. صار يحتاج 7 بعد إضافة مثال إلى `AGENTS.md` وجعل البناء يفحص بنفسه، فانخفضت التكلفة بنحو 35%.
- **ما زال Vue أرخص هنا،** لأن الوكيل يعرفه من تدريبه، بينما يتعلّم Kreft أثناء العمل. وهذا هو الهدف التالي.

الأداة في المستودع: `node bench/agent/run.js --dry-run` لترى الأمر دون إنفاق، و`--runs 3` لتشغيل حقيقي.

## تمارين

1. أنشئ تطبيقًا بـ `kreft new` واقرأ `AGENTS.md`. ما القواعد الثلاث التي تحمي بيانات المستخدم؟
2. اكتب في صفحة `{ count + }`، ثم شغّل `npx kreft check` و`npm run build`. ماذا يقول كل منهما؟
3. شغّل `npx kreft map --json` واحسب عدد الصفحات والمسارات في تطبيقك.
4. لماذا يكلّف الدور الإضافي الوكيلَ أكثر من ملف أطول بألف رمز؟
