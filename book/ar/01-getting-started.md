# الفصل الأول: البداية

## ما هو Kreft؟

Kreft (يُكتب `kreftjs`) إطار عمل صغير، تفاعلي (reactive)، له لغة مكوّنات خاصة به: ملفات `.kreft`. تكتب في الملف الواحد حالتك وقيمك المشتقة وأفعالك بكلمات بسيطة، ثم تصف الصفحة في `<view>`. ويأتي مع واجهة خلفية كاملة على Node.js (مسارات، ومتحكمات، ونماذج، وترحيلات، وطوابير، وبريد)، فيغطي المشروع الواحد التطبيق بأكمله.

![كيف تجتمع أجزاء Kreft: تطبيقك ومحرك Kreft وأدواته وكل الشاشات التي يبني لها](../../docs/images-ar/diagrams/architecture.png)

> **ملاحظة:** الإصدار الحالي هو **0.1.19**. كل ما في هذا الكتاب جُرِّب على الإصدار الذي صدر معه. راجع `kreft --version` وموقع **https://kreftjs.com/docs** عند الشك.

لماذا قد تختاره؟

- **لغة واحدة للمكوّن:** HTML ومنطق وتنسيق في ملف واحد، بلا ديكورات ولا وحدات (modules) تتعلمها.
- **بدون إعداد:** `kreft new` ثم `kreft dev`. لا ملف إعداد لأداة تجميع.
- **واجهة خلفية جاهزة:** تسجيل دخول، وتحقق من البريد، واستعادة كلمة المرور، ولوحة إدارة، ومصادقة ثنائية (ويمكن إضافتها لاحقًا بأمر `kreft make:auth`).
- **تطبيقات سطح المكتب:** `kreft new --desktop` يختار **Tauri** افتراضيًا لمثبّتات صغيرة، و`--electron` لـ Electron على Windows وmacOS وLinux.
- **تكامل مع Laravel وWordPress:** داخل مشروع قائم نفّذ `kreft init` لإضافة صفحات `.kreft` وجُزر Blade/Livewire أو إضافات WordPress بلا خطوة بناء.
- **دعم RTL من الأساس:** تبديل اللغة واتجاه الصفحة من دالة واحدة (مهم لنا نحن العرب، وله فصل كامل).

## التثبيت

المتطلبات: Node.js (يُفضَّل 22.5 أو أحدث) وnpm.

```bash
npm install -g kreftjs
kreft --version        # مثال: 0.1.19
```

### التشغيل باستخدام Bun

يدعم Kreft تشغيله مباشرة عبر **Bun (`>= 1.1`)** مع محرك `bun:sqlite` المدمج وفحص صيغة آمن عبر `Bun.Transpiler`:

```bash
bunx kreftjs@latest new my-app --bun
cd my-app
bun install
bun run dev
```

خيار `--bun` يضبط `package.json` على `"start": "bun server.js"`، وتعمل معه أوامر `bun run dev` و`bun run build` و`bun run migrate` و`bunx kreft check` مباشرة، مع حماية `bun.lock` و`bun.lockb` من النشر.

للتحقق من أن كل شيء سليم:

```bash
kreft about
```

وللحصول على تلوين الملفات وملفات المقتطفات (snippets) في VS Code أو Cursor:

```bash
kreft vscode
```

يعمل الأمر نفسه مع Antigravity و Windsurf، ويفعّل اختصارات Emmet داخل ملفات `.kreft`. وللمحررات الأخرى إضافة خاصة بكل واحد:

```bash
kreft editor sublime      # Sublime Text
kreft editor zed          # Zed
kreft editor jetbrains    # WebStorm و PhpStorm و IntelliJ IDEA
kreft editor vim          # Vim و Neovim
```

ولتنزيل الإضافة كملف واحد بدل تثبيتها (لمشاركتها مع فريقك أو تثبيتها يدويًا) أضف `--download`:

```bash
kreft editor vscode --download        # kreft-vscode-<version>.vsix
kreft editor jetbrains --download     # kreft-jetbrains-<version>.jar
kreft editor all --download plugins   # الملفات الخمسة في مجلد plugins
```

يطبع الأمر مكان الملف وطريقة تثبيته في المحرر.

## أول تطبيق

```bash
kreft new my-app            # يسألك: JavaScript أم TypeScript؟
cd my-app
npm run dev
```

افتح العنوان الذي يطبعه الطرفية (عادة `http://localhost:8000`؛ وإن كان المنفذ مشغولًا يُستخدم التالي).

خيارات مفيدة عند الإنشاء:

```bash
kreft new shop --db mysql --ts          # TypeScript وقاعدة MySQL
kreft new site --ui tailwind --no-auth  # Tailwind بدون صفحات تسجيل الدخول
kreft new site --ui daisyui             # DaisyUI 5 + Tailwind 4 لأصناف CSS قصيرة (btn، card، badge، input) — أو في مشروع قائم: kreft add daisyui
kreft new desk --electron               # مع دعم تطبيقات سطح المكتب
kreft new app-name --ui bootstrap --no-auth
```

> **تنبيه:** اكتب قيم الخيارات كما هي بالضبط: `bootstrap` و`tailwind` و`bulma` و`pico`. أي قيمة أخرى توقف الأمر مع رسالة تعرض القيم المسموحة.

يأتي المشروع الجديد (إن لم تستعمل `--no-auth`) بصفحات الدخول والتسجيل واستعادة كلمة المرور وتأكيد البريد والملف الشخصي ولوحة الإدارة. وعند تشغيل `npm run dev` تُنشأ الجداول ومستخدم تجريبي:

- البريد: `test@example.com`
- كلمة المرور: `password`

> **تحذير:** هذا المستخدم للتطوير المحلي فقط. احذفه أو لا تشغّل `--seed` أبدًا على قاعدة بيانات حقيقية.

الصفحة الأولى في المشروع الجديد هي **Blueprint**: ورقة رسم فيها بطاقة `Hello, world.` حيّة، وشريط علوي فيه Home وDocs وزر الوضع الداكن/الفاتح. وصفحات الدخول تستعمل الغلاف نفسه. لا يوجد tour ترحيبي ولا نسخة من الدليل داخل المشروع؛ رابط Docs يفتح **https://kreftjs.com/docs**.

رسائل البريد (تأكيد، استعادة) تُطبع في الطرفية إلى أن تضبط `MAIL_URL`.

## أصغر تطبيق ممكن

يمكنك استعمال Kreft بلا مشروع كامل. التطبيق صفحة HTML وملفات `.kreft`:

```html
<!-- index.html -->
<div id="app"></div>
<script src="kreftjs.js"></script>
<script>
  Kreftjs.app('App.kreft').mount('#app')
</script>
```

```html
<!-- App.kreft -->
state name = 'العالم'

<view>
  <h1>مرحبًا يا {name}</h1>
  <input k-model="name">
</view>
```

> **تحذير:** ملفات `.kreft` تحتاج خادمًا. المتصفحات ترفض تحميل الملفات من `file://`، فافتح التطبيق دائمًا عبر `npm run dev` أو أي خادم.

## بنية المشروع

ينشئ `kreft new` مجلدين لا يختلطان أبدًا: `frontend/` هو ما يصل المتصفح، و`backend/` هو الخادم ولا يمكن الوصول إليه عبر HTTP.

```text
my-app/
├── frontend/
│   ├── index.html          نقطة الدخول
│   ├── App.kreft           المكوّن الجذر وحاوية الموجِّه
│   ├── routes/web.kreft    مسارات الصفحات
│   ├── layouts/            app.kreft (بعد الدخول)، guest.kreft (صفحات الدخول)
│   ├── pages/              ملف .kreft لكل شاشة
│   ├── components/         مكوّنات قابلة لإعادة الاستخدام
│   ├── ui.css              نظام التصميم
│   └── tests/              اختبارات المكوّنات
├── backend/
│   ├── config/             app.js, auth.js, database.js, redis.js, session.js
│   ├── app/
│   │   ├── Http/           Controllers, Middleware, Requests, Resources
│   │   ├── Models/         User, PersonalAccessToken
│   │   └── Auth/           مساعدات الجلسات
│   ├── database/           migrations, seeders, factories
│   └── routes/             api.js, auth.js, console.js
├── .env                    الأسرار والإعدادات (لا ترفعه إلى Git أبدًا)
├── package.json
└── kreftjs.config.json     خيارات سطر الأوامر
```

لماذا الفصل مهم؟

- `kreft dev` و`kreft build` يقدّمان `frontend/` فقط. أما `backend/` وملفات قاعدة البيانات و`.env` فلا عنوان ويب لها.
- على macOS وLinux يمنح `kreft new` المجلد `backend/` والملف `.env` صلاحيات يقرؤها المالك فقط.
- ملفات مثل `.env` و`*.db` و`*.pem` و`package.json` مرفوضة حتى لو طُلبت بالاسم.

## إضافة مكتبة CSS

أي مكتبة تعمل. أضف `<link>` في `index.html`، أو ثبّتها واستورد ملفها من ملف `.kreft`:

```html
import 'bootstrap/dist/css/bootstrap.min.css'   // npm i bootstrap
import './theme.css'                            // ملفك الخاص بجانب هذا الملف
```

## حزم npm في المتصفح

```bash
kreft add dayjs nanoid lodash
kreft add -D esbuild      # مرة واحدة لكل مشروع: يجهّز الحزم للمتصفح
```

```html
import dayjs from 'dayjs'
import { nanoid } from 'nanoid'

state id = nanoid()

<view>
  <p>{dayjs().format('YYYY-MM-DD')}</p>
</view>
```

يفحص `kreft add` شجرة اعتماديات npm والتنبيهات والرخص والسلامة قبل التثبيت، ثم يعرض **Allow / Disallow** للسماح أو الرفض بعد اجتياز السياسة. السكربتات معطلة، ولا يتجاوز `--yes` أو `--force` الحظر. راجع [أمان حزم npm](23-package-security.md) للإعدادات والتقارير وحدود الدعم.

## أوامر ستستخدمها كل يوم

| الأمر | وظيفته |
|---|---|
| `kreft new my-app` | ينشئ مشروعًا |
| `kreft dev` | خادم التطوير مع إعادة تحميل فورية |
| `kreft build` | يصرّف التطبيق إلى ملفات عادية في `dist/` |
| `kreft serve dist` | يشغّل التطبيق المبني للمستخدمين الحقيقيين |
| `kreft list` | يعرض كل أوامر نسختك |
| `kreft help` | خيارات الأوامر الرئيسية |
| `kreft tinker` | طرفية تفاعلية مع نماذجك (`await User.count()`) |
| `kreft update` | يحدّث الحزم وملف `kreftjs.js` |

`kreft update --core` يحفظ النسخة القديمة في `.kreft/backup/` مثل `.kreft/backup/frontend/kreftjs.js`، لا في `frontend/`. وأي ملف `.bak` تركه تحديث أقدم يُنقل إلى `.kreft/backup/` باللاحقة `.older` ولا يُحذف، وتذكر رسالة التحديث مكان النسخة.

تدريب سريع: أنشئ مشروعًا، وغيّر كلمة في `frontend/pages/` وراقب الصفحة تتبدل في المتصفح دون إعادة تحميل وبدون ضياع الحالة. هذه هي إعادة التحميل الفورية (hot reload).
