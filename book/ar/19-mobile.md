# الفصل التاسع عشر: تطبيقات الموبايل (iOS وAndroid)

يحوّل **Kreft** تطبيقك المكتوب بملفات `.kreft` إلى تطبيق أصلي يعمل على **Android وiOS والأجهزة اللوحية (iPad وأجهزة أندرويد اللوحية) والهواتف القابلة للطي (Apple Duo وGalaxy Z Fold/Flip وPixel Fold)**. تستخدم الشاشات ملفات `.kreft` نفسها، ويغلّفها [Capacitor](https://capacitorjs.com) داخل عارض ويب أصلي (WebView) مع **44 مكوّن واجهة موبايل (`<edge-*>`)** و**زجاج Apple (Liquid Glass)** يلبسه أي عنصر، وجسر موحّد للميزات الأصلية (`Kreftjs.native.*`)، وشريط تنقل جانبي تلقائي للشاشات العريضة، ودعم كامل للغة العربية (RTL) والوضع الداكن، وقاعدة SQLite محلية، وخرائط، ومعاينة فورية عبر Wi-Fi دون Android Studio أو Xcode. وبهذا تخرج الشيفرة الواحدة كموقع ويب، وتطبيق هاتف، وتطبيق سطح مكتب (الفصل الحادي والعشرون والثاني والعشرون).

> **تنبيه معماري مهم:** في الوضع الافتراضي (مع خادم) **لا تعمل الواجهة الخلفية (Node/Bun) داخل الهاتف**؛ بل تعمل على حاسوبك أو على خادم خارجي، ويتصل بها التطبيق عبر عنوان تحدّده أنت (`--api-url`). أما إذا أردت تطبيقًا يعمل **100% دون إنترنت** وبلا خادم أصلًا فاستعمل الخيار `--offline` مع قاعدة **SQLite** المحلية على الجهاز.

![صفحة واحدة من .kreft إلى الهاتف: عناصر Edge وبناء الهاتف وواجهاته الأصلية](../../docs/images-ar/diagrams/mobile-flow.png)

### الفهرس

- [1. قبل أن تبدأ](#1-قبل-أن-تبدأ)
- [2. البداية السريعة](#2-البداية-السريعة)
- [3. بنية ملفات الموبايل في المشروع](#3-بنية-ملفات-الموبايل-في-المشروع)
- [4. مرجع أوامر الموبايل (CLI)](#4-مرجع-أوامر-الموبايل-cli)
- [5. الخادم وتهيئة أول تشغيل (`mobile:setup` و`mobile:dev`)](#5-الخادم-وتهيئة-أول-تشغيل-mobilesetup-وmobiledev)
- [6. الصفحة الرئيسية والشريطان الثابتان والقائمة الجانبية](#6-الصفحة-الرئيسية-والشريطان-الثابتان-والقائمة-الجانبية)
- [7. المناطق الآمنة والوضع الداكن والاتجاه العربي (RTL/LTR)](#7-المناطق-الآمنة-والوضع-الداكن-والاتجاه-العربي-rtlltr)
- [8. الأجهزة اللوحية والهواتف القابلة للطي (iPad وApple Duo وFoldables)](#8-الأجهزة-اللوحية-والهواتف-القابلة-للطي-ipad-وapple-duo-وfoldables)
- [9. مكتبة Edge: كل مكوّن وطريقة استعماله](#9-مكتبة-edge-كل-مكوّن-وطريقة-استعماله)
- [10. الأيقونة وشاشة البداية المتحركة](#10-الأيقونة-وشاشة-البداية-المتحركة)
- [11. الميزات الأصلية والإضافات (`Kreftjs.native`)](#11-الميزات-الأصلية-والإضافات-kreftjsnative)
- [12. أمثلة عملية كاملة](#12-أمثلة-عملية-كاملة)
- [13. النشر على Google Play وApp Store](#13-النشر-على-google-play-وapp-store)
- [14. الأمان في تطبيقات الموبايل](#14-الأمان-في-تطبيقات-الموبايل)
- [15. استكشاف الأخطاء](#15-استكشاف-الأخطاء)
- [16. ما الذي جُرّب فعلًا؟](#16-ما-الذي-جُرّب-فعلًا)
- [17. Kreft Mobile مقارنة بـ NativePHP Mobile](#17-kreft-mobile-مقارنة-بـ-nativephp-mobile)
- [18. تمارين](#18-تمارين)

---

## 1. قبل أن تبدأ

| المنصة / المتطلّب | ما تحتاجه |
|---|---|
| **معاينة سريعة بلا تثبيت** | هاتفك فقط مع `kreft mobile:preview` عبر Wi-Fi برمز QR — لا تحتاج Android Studio ولا Xcode. |
| **Android** | [Android Studio](https://developer.android.com/studio) ومحاكيًا (من **Device Manager** اختر **Create Device**) أو هاتفًا متصلًا بكابل USB. يعمل على macOS وWindows وLinux. |
| **iOS (iPhone وiPad)** | حاسوب Mac وبرنامج **Xcode** كاملًا من App Store (ليس أدوات سطر الأوامر وحدها). ثم نفّذ مرة واحدة: `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer`. |
| **Java (لبناء Android)** | **Java 21 أو 22 أو 23** (لأن Gradle 8.11 لا يعمل مع نسخة أقدم أو أحدث). تجد أوامر `kreft mobile:*` نسخة Java المناسبة وحدها وتكتب `org.gradle.java.home` في `android/gradle.properties` تلقائيًا. وإن لم تجدها تقترح عليك تثبيتها: `brew install --cask temurin@21`. |

---

## 2. البداية السريعة

اختر القالب الذي يناسب نوع تطبيقك:

```bash
# 1. القالب الجاهز مع خادم Node/Bun (الافتراضي — يضم المعرض /edge وصفحة المهام)
kreft new my-app --mobile        # أو داخل تطبيق قائم: kreft mobile:init

# 2. قالب فارغ ونظيف (شريط علوي وسفلي فقط بلا درج جانبي أو معرض تجريبي)
kreft new my-app --mobile --empty

# 3. تطبيق شخصي لمستخدم واحد: حساب واحد، ولوحة تحكم وملف شخصي مدمجان في زر Account
kreft new my-app --mobile --empty --auth

# 4. تطبيق يعمل 100% دون إنترنت على SQLite محلية (بلا مجلد backend/ ولا server.js)
kreft new my-app --mobile --offline

# 5. تطبيق شخصي دون إنترنت مع تسجيل دخول وحساب واحد محفوظ على الجهاز في SQLite
kreft new my-app --mobile --offline --empty --auth

# 6. تطبيق موبايل مع DaisyUI 5 + Tailwind 4 لأصناف CSS قصيرة (أو في مشروع قائم: kreft add daisyui)
kreft new my-app --mobile --ui daisyui

cd my-app
npm install
```

### المعاينة والتشغيل الفوري

```bash
# معاينة فورية على هاتفك عبر Wi-Fi برمز QR مع إعادة تحميل حية (دون Android Studio أو Xcode)
kreft mobile:preview

# تشغيل مع إعادة تحميل حية على محاكي أو هاتف Android
kreft mobile:dev --android

# بناء الحزمة وتثبيتها وتشغيلها على Android
kreft mobile:run --android

# على macOS لنظام iOS
kreft mobile:run --ios
kreft mobile:open --ios
```

أمر `kreft mobile:run` هو الأمر الأساسي لرؤية التطبيق المبني على الجهاز: يبني الواجهة، وينسخها إلى `android/` أو `ios/`، ويشغّل Gradle أو Xcode، ويثبّت التطبيق ويفتحه. إذا كان جهاز واحد يعمل اختاره تلقائيًا؛ وإذا وُجدت عدة أجهزة مرّر `--target emulator-5554`.

افتح المسار **`/edge`** داخل التطبيق لمعاينة جميع **مكوّنات Edge الـ 44** وواجهات الجهاز الأصلية بشكل حيّ.

> **ملاحظة:** شغّل أوامر الموبايل **داخل مجلد تطبيقك** لا داخل مجلد إطار Kreft نفسه؛ وإلا سترفض العمل وتعرض `This folder is not a Kreft app`. ويمكنك تشغيل أي أمر من أي مسار بإضافة `--app /مسار/تطبيقك`، مثل: `kreft mobile:dev --android --app ~/projects/my-app`.

---

## 3. بنية ملفات الموبايل في المشروع

| الملف / المجلد | الوظيفة |
|---|---|
| `frontend/layouts/mobile.kreft` | هيكل التطبيق: الشريط العلوي، الشريط السفلي، القائمة الجانبية، الشريط الجانبي التلقائي للتابلت والأجهزة القابلة للطي، الوضع الداكن، والاتجاه RTL/LTR. |
| `frontend/edge.css` | متغيّرات التصميم (الوضع الفاتح والداكن، المناطق الآمنة، تخطيطات التابلت والطي، الحوارات، شاشة البداية). |
| `frontend/theme.css` | تخصيصات ألوان تطبيقك الخاصة (تُحمَّل بعد `ui.css` و`edge.css`؛ أنشئها بأمر `kreft publish theme`). |
| `frontend/kreftjs-native.js` | الجسر الموحّد للميزات الأصلية (`Kreftjs.native.*`) مع بدائل تلقائية للويب. |
| `frontend/offline-auth.js` | معالج المصادقة المحلية على SQLite (يُضاف تلقائيًا مع `--offline --auth`). |
| `frontend/components/edge/*.kreft` | 44 مكوّن واجهة موبايل جاهزًا (`<edge-*>`) ملك لمشروعك. |
| `frontend/pages/Home.kreft` | الشاشة الرئيسية المصممة للهاتف. |
| `frontend/pages/Dashboard.kreft` | لوحة التحكم الشخصية (في `--empty --auth` تدمج النظرة العامة + الملف الشخصي + كلمة المرور + تسجيل الخروج). |
| `frontend/pages/Todos.kreft` | مثال تفاعلي لإدارة المهام. |
| `frontend/pages/EdgeGallery.kreft` | معرض حيّ للمكوّنات والإضافات الأصلية (`/edge`). |
| `frontend/web-demo.html` | صفحة ثابتة تجريبية لعنصر `<edge-web-view>`. |

> **نصيحة:** لتعديل ألوان التطبيق بأمان دون المساس بـ `edge.css` شغّل `kreft publish theme` وعدّل `frontend/theme.css`.

---

## 4. مرجع أوامر الموبايل (CLI)

| الأمر | ماذا يفعل |
|---|---|
| `kreft mobile:init` (أو `make:mobile`) | يضيف `capacitor.config.json` وحزم Capacitor والإضافات والسكربتات وعدّة واجهة Edge إلى تطبيق قائم. |
| `kreft mobile:plugin [name\|list]` | يعرض أو يثبّت إضافة أصلية اختيارية (`camera`، `biometrics`، `scanner`، `notifications`، `push`، `secure`، `sqlite`، `maps`) ويحدّث الأذونات تلقائيًا. |
| `kreft mobile:preview` (أو `mobile:jump`) | يفتح معاينة فورية على هاتفك عبر Wi-Fi برمز QR مع إعادة تحميل حية دون Android Studio أو Xcode. |
| `kreft mobile:dev [--android] [--ios] [--target id] [--lan] [--no-setup]` | ينفّذ تهيئة أول تشغيل، ويشغّل خادم التطوير، ويفتح التطبيق مع **إعادة تحميل حية**. |
| `kreft mobile:run [--android] [--ios] [--target id]` | يبني التطبيق ويثبّته ويشغّله على المحاكي أو الهاتف. |
| `kreft mobile:build [--android] [--ios] [--api-url …] [--obfuscate]` | يبني الحزمة ويضيف المنصة أول مرة ويزامن المشروع الأصلي دون فتح المحرر. |
| `kreft mobile:release [--android\|--ios\|--harmony] [--api-url …] [--bump] [--create-keystore] [--obfuscate] [--dry-run]` | يبني الحزم الموقّعة الجاهزة لـ Google Play وApp Store وHarmonyOS. |
| `kreft mobile:setup` | ينفّذ تهيئة أول تشغيل وحدها (`key:generate`، `storage:link`، `migrate`). |
| `kreft mobile:open [--android] [--ios]` | يفتح المشروع الأصلي في Android Studio أو Xcode. |
| `kreft mobile:ui [--layout] [--gallery]` | يضيف عدّة Edge (`<edge-*>` و`Kreftjs.native` و`edge.css`). |
| `kreft mobile:components [word] [--json]` | يسرد عدّة Edge بالإنجليزية البسيطة: كل مكوّن ووظيفته وخصائصه الافتراضية وأحداثه ومواضعه؛ و`--json` ملفّ يقرأه وكيل ذكاء اصطناعي. |
| `kreft mobile:icons ملف.png` | يولّد أيقونة التطبيق بكل مقاسات Android وiOS من صورة PNG مقاس `1024×1024`. |
| `kreft mobile:splash ملف.png\|ملف.gif` | يولّد شاشة البداية الثابتة (PNG) أو المتحركة بملء الشاشة (GIF). |
| `kreft make:home --mobile` أو `--desktop` | ينشئ صفحة رئيسية مصممة لتطبيق الهاتف أو مساحة عمل سطح المكتب. |
| `kreft mobile:help` | يعرض ملخص أوامر الموبايل في الطرفية. |
| `kreft build --pwa` | يبني نسخة ويب قابلة للتثبيت تعمل دون اتصال (للويب، لا لـ Capacitor). |

---

## 5. الخادم وتهيئة أول تشغيل (`mobile:setup` و`mobile:dev`)

### أين يوجد الخادم؟

يحتاج التطبيق على الهاتف إلى عنوان يستطيع الوصول إليه فعليًا:

| مكان تشغيل التطبيق | عنوان الخادم |
|---|---|
| محاكي Android | `http://10.0.2.2:8000` |
| محاكي iOS | `http://localhost:8000` |
| هاتف حقيقي على شبكة Wi-Fi نفسها | `http://192.168.x.x:8000` (عنوان حاسوبك؛ شغّل الخادم بـ `kreft dev --host 0.0.0.0`) |
| الإنتاج (بعد النشر) | `https://api.your-site.com` |

> **القالب مربوط مسبقًا:** يستدعي `frontend/index.html` تلقائيًا `Kreftjs.api.setup({ base: Kreftjs.env.PUBLIC_API_URL || '' })`، لذلك يكفي تمرير `--api-url` عند البناء. وإذا لم يُحدَّد عنوان خادم في تطبيق متصل، تُعيد طلبات `/api` رسالة واضحة فورًا بدل التعليق بلا نهاية؛ أما في تطبيقات `--offline` فيتولى `offline-auth.js` وSQLite المحلية الأمر على الهاتف مباشرة.

```bash
kreft mobile:build --android --api-url http://10.0.2.2:8000
```

يكتب `--api-url` القيمة في `.env` تحت `PUBLIC_API_URL`، ويمكنك استخدامها مباشرة:

```js
Kreftjs.api.setup({
  base: Kreftjs.env.PUBLIC_API_URL,
  token: () => Kreftjs.storage.get('token'),
})
```

استعمل رموز API (Bearer Tokens) في تطبيقات الهاتف بدل جلسات الكوكيز، واستعمل `https://` دائمًا في الإصدارات المنشورة.

### تهيئة أول تشغيل (`mobile:setup`)

عند سحب مشروع جديد من git لا يكون فيه `.env` ولا قاعدة بيانات. يشغّل `kreft mobile:dev` تلقائيًا `kreft mobile:setup` قبل بدء الخادم (يمكنك تخطيها بـ `--no-setup`):

1. **`key:generate`**: ينشئ `.env` ومفتاح `APP_KEY` فقط إن كانا مفقودين (لا يستبدل مفتاحًا سليمًا أبدًا، ولا يطبعه في الطرفية).
2. **`storage:link`**: يربط مجلد الملفات العامة.
3. **`migrate`**: ينفّذ ترحيلات قاعدة البيانات، ويملأ القاعدة الجديدة بالبيانات التجريبية.

كل خطوة آمنة للتكرار، وإذا كان المنفذ `8000` مشغولًا يختار `mobile:dev` المنفذ الحر التالي تلقائيًا.

### كيف يصل الهاتف إلى خادم التطوير؟

- **عبر كابل USB (الافتراضي لـ Android):** إذا كان الهاتف أو المحاكي متصلًا عبر `adb` مع تفعيل *USB debugging*، ينفّذ `mobile:dev` الأمر `adb reverse` لربط `localhost:8000` على الهاتف بحاسوبك مباشرة — **بلا حاجة إلى Wi-Fi** ودون فتح الخادم على الشبكة، ويُزال النفق تلقائيًا عند الإيقاف.
- **عبر Wi-Fi (`--lan` أو iOS):** يستعمل التطبيق عنوان حاسوبك على الشبكة المحلية (أو `10.0.2.2` للمحاكي). يجب أن يكون الهاتف على شبكة Wi-Fi نفسها؛ استعمل هذا الوضع على شبكة تثق بها فقط.

---

## 6. الصفحة الرئيسية والشريطان الثابتان والقائمة الجانبية

تُصمّم `pages/Home.kreft` في مشاريع `--mobile` كشاشة تطبيق حقيقية لا كصفحة ويب تقليدية (وإذا جمعت `--mobile` و`--electron` تعرض الواجهة المناسبة تلقائيًا؛ يمكنك تجربتها في المتصفح بإضافة `?platform=mobile` أو `?platform=desktop`).

### الشريط العلوي والسفلي (`layouts/mobile.kreft`)

ترث كل صفحة موبايل التخطيط `frontend/layouts/mobile.kreft`، حيث **يتمرّر المحتوى الأوسط فقط** بينما يثبت الشريطان العلوي والسفلي في مكانهما مع احترام المناطق الآمنة (النوتش وشريط الإيماءات).

في قالب التطبيق الشخصي (`--empty --auth`):
- يظهر الشريط السفلي عائمًا بشكل كبسولة (`floating: true`) ويضم **Home وAccount وBack** بعد الدخول (و**Home وSign in وBack** قبل الدخول).
- يدمج زر **Account** (`/dashboard`) لوحة التحكم وتعديل الملف الشخصي وتغيير كلمة المرور وتسجيل الخروج في شاشة واحدة بلا قائمة مستخدمين، مع حصر التسجيل في حساب واحد.

### تخصيص الأشرطة من أي صفحة (`edge.setup` و`edge.setTop` و`edge.setBottom`)

يمكن لأي صفحة تعديل الأشرطة أو الخلفية أو السمة بأمر واحد، وتعود الإعدادات تلقائيًا عند الانتقال لصفحة أخرى:

```html
use edge

on ready {
  edge.setup({
    bg: '#f4f7f5',
    top: {
      title: 'الطلبات',
      subtitle: '12 قيد الانتظار',
      menu: true,
      logo: 'logo-mark.svg',
      bg: '#0f172a',
      color: '#ffffff',
      right: [
        { icon: 'search', id: 'search', onTap: () => openSearch() },
        { icon: 'bell', badge: 3 },
      ],
    },
    bottom: {
      variant: 'center-action', // minimal | glass | floating | center-action | pill | dark | gradient | line
      labels: 'always',         // always | active | never
      indicator: 'pill',        // pill | line | none
      activeColor: '#38bdf8',
    },
  })
}
```

كما يمكنك استدعاء الدوال المنفصلة مباشرة: `edge.setTop(...)`، `edge.setBottom(...)`، `edge.setBg(...)`، `edge.setTheme(...)`، `edge.title(...)`، و`edge.reset()`. ولإخفاء الشريطين في شاشات ملء الشاشة (مثل الكاميرا أو الترحيب) استعمل `edge.hideBars()` ثم `edge.showBars()`.

| خصائص `edge.setTop` | خصائص `edge.setBottom` |
|---|---|
| `title` و`subtitle` و`back` | `items`: `[{ label, icon, to, badge, primary, auth, guest, onTap }]` |
| `menu` و`logo` و`center` | `variant`: `minimal` \| `glass` \| `floating` \| `center-action` \| `pill` \| `dark` \| `gradient` \| `line` |
| `bg` و`color` و`height` | `bg` و`color` و`activeColor` و`height` |
| `border` و`elevated` و`blur` | `labels`: `always` \| `active` \| `never` |
| `left` و`right`: أزرار `{ icon, id, badge, onTap }` | `indicator`: `pill` \| `line` \| `none` |
| `large` (عنوان ينطوي عند التمرير) و`loading` | `floating` و`blur` و`border` و`haptics` |
| `show: false` لإخفاء الشريط | `badge: true` (نقطة) و`primary: true` (زر بارز) |

كما تتوفر الدالتان العامتان `toast('تم الحفظ', 'success')` و`buzz('light')` في أي صفحة مباشرة دون استيراد. ولتعديل روابط القائمة الجانبية (`<edge-side-nav>`) حرّر `buildMenuItems()` داخل `frontend/layouts/mobile.kreft`.

---

## 7. المناطق الآمنة والوضع الداكن والاتجاه العربي (RTL/LTR)

### المناطق الآمنة والوضع الداكن (Edge-to-Edge)

يعمل Kreft Mobile بوضع **Edge-to-Edge** الحقيقي على Android 15/16+ وiOS:
- تُضبط متغيّرات CSS `--edge-safe-top` و`--edge-safe-right` و`--edge-safe-bottom` و`--edge-safe-left` تلقائيًا عند الإقلاع وتدوير الشاشة.
- يتكيّف تباين أيقونات شريط الحالة تلقائيًا مع لون الشريط العلوي (`Kreftjs.native.system.statusBar({ color, style: 'auto' })`).
- يتبع الوضع الفاتح/الداكن ألوان `ui.css` و`edge.css`، ويمكن للمستخدم تبديله حيًّا (يُحفظ في `localStorage` تحت المفتاح `kreft-theme`).

### دعم RTL وLTR الكامل

يعمل الاتجاه من اليمين إلى اليسار (العربية وغيرها) ومن اليسار إلى اليمين تلقائيًا، ويمكن تبديله أثناء التشغيل:

```js
// تغيير الاتجاه وحفظه في localStorage
Kreftjs.native.setDir('rtl')
Kreftjs.native.setDir('ltr')
Kreftjs.native.setDir('auto') // يتبع لغة الجهاز أو وسم <html>

// قراءة الاتجاه الحالي
Kreftjs.native.dir()    // 'rtl' | 'ltr'
Kreftjs.native.isRtl()  // true | false

// الاستماع لتغير الاتجاه
const off = Kreftjs.native.on('dirchange', (dir) => {
  console.log('الاتجاه الحالي:', dir)
})
```

عند التبديل إلى `rtl` تنعكس الأشرطة، وجهة الدرج الجانبي (`side="start"`)، ومؤشّر التبويبات، وإيماءات السحب، والأيقونات الاتجاهية (`back`، `chevron-left`، `chevron-right`، `send`، `logout`) تلقائيًا. القيمتان `start` و`end` تتبعان اتجاه القراءة، أما `left` و`right` فتبقيان ثابتتين.

---

## 8. الأجهزة اللوحية والهواتف القابلة للطي (iPad وApple Duo وFoldables)

يتكيّف Kreft Mobile تلقائيًا مع **الأجهزة اللوحية** (iPad وأجهزة أندرويد اللوحية) و**الهواتف القابلة للطي** (iPhone Fold / Apple Duo وGalaxy Z Fold/Flip وPixel Fold وSurface Duo) **دون إعادة تحميل التطبيق أو فقدان الحالة** عند الطي أو الفتح أو التدوير أو تقسيم الشاشة:

- **شريط تنقل جانبي تلقائي:** على الشاشات بعرض `>= 840px` يحوّل `layouts/mobile.kreft` الشريط السفلي تلقائيًا إلى شريط تنقل جانبي (`.edge-rail`) ويوسّط `.edge-page`. كما يمكنك قراءة الخصائص التفاعلية `edge.isPhone` و`edge.isTablet` و`edge.isFolded` و`edge.isUnfolded` و`edge.isDualScreen` و`edge.formFactor` و`edge.sizeClass` داخل أي صفحة `.kreft`. ويُبقي الشريط العلوي أيقونة واحدة على اليسار: القائمة في الصفحة الرئيسية، والرجوع في الصفحة الفرعية، ولا قائمة عندما يظهر الشريط الجانبي؛ و`kreft mobile:ui` يضيف هذه القاعدة إلى تطبيق بُني قبلها (يُحفظ التخطيط القديم في `.kreft/backup/`).
- **واجهة الشاشة والطي (`Kreftjs.native.display`):**

```js
const d = Kreftjs.native.display.info()
// { width, height, orientation, formFactor: 'phone'|'tablet', sizeClass: 'compact'|'medium'|'expanded',
//   posture: 'continuous'|'folded', folded, dualScreen, segments, hinge }

Kreftjs.native.display.isTablet()     // true على التابلت والشاشات المفتوحة
Kreftjs.native.display.isFolded()     // true في وضع الطي أو الطاولة
Kreftjs.native.display.isUnfolded()   // true عند فتح Apple Duo أو Galaxy Z Fold أو Pixel Fold
Kreftjs.native.display.hinge()        // أبعاد المفصل الرأسي أو الأفقي أو null

const off = Kreftjs.native.display.onChange((next) => {
  console.log('تغيّر وضع الشاشة:', next.formFactor, next.posture)
})
```

- **أصناف CSS متكيّفة وواعية بالمفصل (`edge.css`):**
  - `.edge-container`: يوسّط المحتوى العريض (`max-width: var(--edge-content-max, 960px)`).
  - `.edge-split`: عمود واحد على الهاتف، ولوحان متجاوران (Master-Detail) على التابلت (`>= 768px`)، مع تجنّب المفصل تلقائيًا (`horizontal-viewport-segments: 2` و`vertical-viewport-segments: 2`).
  - `.edge-grid-adaptive`: عمود على الهاتف، عمودان على الشاشات المتوسطة/المفتوحة، و3 أعمدة على التابلت العريض.
  - يدعم `<edge-shell>` موضع `<template k-slot:rail>` لشريط التنقل الجانبي على الشاشات العريضة.
- **تهيئة Android وiOS تلقائيًا:** يضيف `kreft mobile:build` و`mobile:run` تلقائيًا `android:resizeableActivity="true"` وقيم `android:configChanges` الكاملة في `AndroidManifest.xml`، ويفعّل تقسيم الشاشة والاتجاهات الأربعة في `Info.plist`.

---

## 9. مكتبة Edge: كل مكوّن وطريقة استعماله

مكتبة الهاتف **44 مكوّنًا**، كلها بأسماء `<edge-*>`، وكلها ملفات `.kreft` عادية داخل `frontend/components/edge/` ملك لمشروعك. سطر واحد في `frontend/index.html` يسجّلها جميعًا، ويحذف `kreft build` ما لا تكتبه شاشتك، فلا تدفع صفحة إلا ثمن ما تستعمله.

هذا القسم هو المرجع الكامل: كل مكوّن، ووظيفته، ومثال يعمل، وكل خاصية بقيمتها الافتراضية، وأحداثه ومواضعه، وأين استعملته شاشات هذا الفصل نفسها: `frontend/layouts/mobile.kreft` (هيكل كل صفحة)، وتطبيق الملاحظات (القسم 12)، وصفحة المهام، وتطبيق الأماكن (الفصل الثامن والعشرون)، والمعرض الحيّ على المسار **`/edge`** الذي يعرض الأربعة والأربعين على شاشة واحدة.

## 9.1 القاعدة الواحدة

اكتب الوسم، واربط القيمة بـ `k-model`، واستمع بالحدث `@`:

```html
use edge

state query = ''
state open = false

<view>
  <edge-text-input k-model="query" placeholder="ابحث…" icon="search" clearable></edge-text-input>
  <edge-button label="عوامل التصفية" icon="sliders" full @click="open = true"></edge-button>
  <edge-bottom-sheet k-model="open" title="عوامل التصفية">
    <edge-toggle k-model="notify" label="غير المقروء فقط"></edge-toggle>
  </edge-bottom-sheet>
</view>
```

- **بلا `import`.** المسجّل يجد أي وسم `<edge-*>` ويحمّله عند الحاجة فقط.
- **`k-model`** ربط ثنائي الاتجاه في عناصر الإدخال: `edge-text-input` و`edge-select` و`edge-checkbox` و`edge-radio-group` و`edge-toggle` و`edge-slider` و`edge-button-group` و`edge-tab-row` و`edge-accordion` و`edge-pager`، والنوافذ الثلاث `edge-modal` و`edge-bottom-sheet` و`edge-side-nav`.
- **الأحداث** تُرسَل باسمها بعد `@`، وقيمة الحدث هي الوسيط الأخير (`$event`)، مثل `@select="pick($event)"`.
- **المواضع** تُملأ بـ `<template k-slot:name>`، والموضع الافتراضي هو كل ما تكتبه بين الوسمين.
- **`class` و`:class` و`style`** تمرّ إلى جذر المكوّن وتُدمج مع أصنافه الداخلية ولا تحذفها؛ فـ `class="order-card"` ينسّق البطاقة نفسها، و`:deep(.ec-title)` ينسّق نصًّا بداخلها.
- **HTML العادي يبقى عاديًا.** اكتب `<button data-edge>` أو `<input data-edge>` بنفسك فيأخذ تهيئة الثيم نفسها (هذا ما فعله تطبيق الأماكن، والقسم 9.12 يشرح لماذا).
- **كل مكوّن يقرأ متغيّرات `--edge-*`** من `edge.css`، ويتبع `dir` والمناطق الآمنة و`prefers-reduced-motion`. مساحة اللمس 44px على الأقل، وتُغلق النوافذ بمفتاح `Esc` وزر الرجوع في أندرويد، وينتقل تركيز لوحة المفاتيح إلى النافذة ثم يعود.

## 9.2 المكوّنات الـ 44 في جدول واحد
| المكوّن | وظيفته | أين استعملناه |
|---|---|---|
| `edge-shell` | الإطار الذي يثبّت الشريطين ويحرّك المحتوى | `layouts/mobile.kreft` في كل صفحة |
| `edge-top-bar` | العنوان والعنوان الفرعي وزر الرجوع وأزرار الإجراء | الهيكل، ويُخصَّص بـ `edge.setTop` |
| `edge-bottom-nav` | شريط التبويبات بالشارات و8 أنماط | تبويبات الهيكل (Home وAccount وBack) |
| `edge-side-nav` | الدرج الجانبي | قائمة الهيكل (المكوّنات والثيم والمشاركة والخروج) |
| `edge-tab-row` | تبويبات تتحرّك أفقيًا | شاشة الحساب؛ المعرض |
| `edge-pager` | صفحات كاملة تُسحب بالإصبع | الترحيب؛ المعرض |
| `edge-row` | عناصر متجاورة أفقيًا | صف «ملاحظة سريعة» في الرئيسية |
| `edge-column` | عناصر فوق بعضها | نموذج تفاصيل الملاحظة |
| `edge-stack` | عناصر متراكبة | عنوان فوق صورة |
| `edge-spacer` | يدفع المتجاورين بعيدًا | دفع زر الحفظ إلى الطرف |
| `edge-divider` | خط رفيع بعنوان اختياري | بين صفوف الإعدادات |
| `edge-card` | صف عنصر أو لوحة بعنوان أو لافتة | بطاقة الملاحظة السريعة والمنتجات |
| `edge-accordion` | أقسام تُفتح وتُغلق | الشحن والإرجاع، والأسئلة الشائعة |
| `edge-scroll-view` | صندوق يتحرّك بنفسه | صف عوامل تصفية أفقي |
| `edge-list` | صفوف كشاشة إعدادات | قائمة الملاحظات وقائمة الحساب |
| `edge-lazy-grid` | شبكة تضيف عناصر مع التمرير | شبكة الصور |
| `edge-virtual-list` | قائمة طويلة جدًا تبقى سريعة | عرض 5000 صف |
| `edge-carousel` | بطاقات تُسحب أفقيًا | عروض الصفحة الرئيسية |
| `edge-image` | صورة كسولة بنسبة ولون بديل | صورة منتج وصورة رمزية |
| `edge-map` | خريطة تفاعلية بلا مفتاح | تطبيق الأماكن |
| `edge-web-view` | صفحة ويب داخل التطبيق | `web-demo.html` وصفحة الشروط |
| `edge-canvas` | سطح رسم | لوحة توقيع ورسم بياني |
| `edge-button` | زر مصمّم للإبهام | أضف واحفظ واحذف في كل شاشة |
| `edge-button-group` | مفتاح مقسّم | تبديل يوم/أسبوع |
| `edge-text-input` | الحقل الذي لا يكبّر iOS | عنوان الملاحظة والبحث والبريد |
| `edge-select` | منتقي النظام | البلد واللغة |
| `edge-checkbox` | مربّع اختيار | الموافقة على الشروط |
| `edge-radio-group` | اختيار واحد من عدة | الخطة وطريقة التوصيل |
| `edge-toggle` | مفتاح تشغيل | الإشعارات |
| `edge-slider` | قيمة على خط | الصوت ونطاق السعر |
| `edge-modal` | حوار فوق الصفحة | «حذف هذه الملاحظة؟» |
| `edge-bottom-sheet` | لوحة تصعد من الأسفل | الخيارات السريعة والمشاركة |
| `edge-menu` | قائمة صغيرة من زر | خيارات الصف: تعديل وحذف |
| `edge-fab` | الزر العائم فوق الصفحة | كتابة ملاحظة جديدة |
| `edge-activity-indicator` | مؤشّر انتظار دوّار | أثناء حفظ ملاحظة |
| `edge-progress-bar` | شريط أو حلقة تقدّم | تقدّم الرفع والهدف اليومي |
| `edge-text` | نص بالخيارات المعتادة | العناوين والتلميحات والحالات الفارغة |
| `edge-icon` | 68 أيقونة جاهزة أو SVG أو رمز | التبويبات والأسهم وسلة الحذف |
| `edge-badge` | رقم أو نقطة | عدد غير المقروء و«جديد» |
| `edge-chip` | فلتر أو وسم أو اختيار | الكل / مفتوح / منتهٍ |
| `edge-shape` | دائرة أو نجمة أو سداسي… | أحرف الصورة الرمزية ونجمة التقييم |
| `edge-pressable` | أي شيء قابل للضغط باستجابة تختارها | بطاقة كاملة تفتح ملاحظة |
| `edge-gesture-area` | يخبرك ما فعل الإصبع | سحب صف لحذفه |
| `edge-refreshable` | اسحب لأسفل للتحديث | تحديث قائمة الملاحظات |


## 9.3 الهيكل والتنقل

![عناصر الهيكل والتنقل الستة، حيّة وموسومة.](../../docs/images/edge-group-1.png)

`layouts/mobile.kreft` مبنيّ من المكوّنات الأربعة الأولى أدناه، وتغييرها في مكان واحد يغيّر كل صفحة.

### `<edge-shell>`
إطار شاشة التطبيق: يثبّت الشريط العلوي والسفلي في مكانهما، ولا يتحرّك إلا المحتوى الأوسط (بلا ارتداد الصفحة وبلا أشرطة متحركة).

```html
<edge-shell bg="#f6f7f9">
  <template k-slot:top><edge-top-bar title="الرئيسية"></edge-top-bar></template>
  <div class="edge-page">…الصفحة…</div>
  <template k-slot:bottom><edge-bottom-nav items={tabs}></edge-bottom-nav></template>
</edge-shell>
```

- **الخصائص:** `scroll=true`، `bg=''`.
- **المواضع:** `top`، و`rail` (شريط التنقل الجانبي على التابلت عند `>= 840px`)، والافتراضي، و`bottom`، و`overlay` (فوق كل شيء: زر عائم أو لافتة).
- **كيف استعملناه:** يغلّف كل صفحة في الهيكل، بالشريط العلوي في `top` وشريط التبويبات في `bottom` وشريط التابلت في `rail`؛ الصندوق الأوسط (`.edge-page`) يحمل `data-edge-scroll`، والشريط العلوي ذو `large` يراقبه لينطوي العنوان.

### `<edge-top-bar>`
الشريط العلوي: عنوان وعنوان فرعي وسهم رجوع وأزرار إجراء وضباب خلفي، وعنوان كبير ينطوي داخل الشريط عند التمرير.

```html
<edge-top-bar title="الطلبات" subtitle="12 قيد الانتظار" back large
              right={[{ icon: 'search', id: 'search' }, { icon: 'bell', id: 'alerts', badge: 3 }]}
              @action="onAction($event)" @back="goBack()"></edge-top-bar>
```

- **الخصائص:** `title`، `subtitle`، `back=false`، `autoBack=true`، `bg`، `color`، `border=true`، `borderColor`، `height`، `center=false`، `elevated=false`، `blur=false`، `large=false`، `collapse=true`، `loading=false`، `scrollTarget`، `left=[]`، `right=[]`، `glass=false`.
- **الأحداث:** `@back` (ومع `autoBack={false}` تتولّى الرجوع بنفسك)، و`@action` (يرسل الزر الملموس).
- **المواضع:** `left` و`title` و`right` تستبدل تلك الأجزاء، و`below` يضيف صفًّا تحت الشريط (حقل بحث أو تبويبات).
- **كيف استعملناه:** الهيكل يمرّر `edge.top` إليه، فأي صفحة تغيّره بـ `edge.setTop({ title, subtitle, back, right })`؛ وتطبيق الملاحظات يستدعي `edge.setTop({ title: 'ملاحظاتي' })`، وتطبيق الأماكن يأخذ «Places» من `title` في المسار.

### `<edge-bottom-nav>`
شريط الأزرار السفلي، بثمانية أنماط جاهزة وشارات ومؤشّر منزلق واهتزاز خفيف.

```html
<edge-bottom-nav floating blur labels="always" indicator="pill"
  items={[{ label: 'Home', icon: 'home', to: '/' },
          { label: 'Chat', icon: 'mail', to: '/chat', badge: 3 },
          { id: 'scan', icon: 'plus', primary: true, onTap: scan },
          { label: 'Account', icon: 'user', to: '/dashboard' }]}></edge-bottom-nav>
```

- **الخصائص:** `items=[]`، `active=''`، `labels='always'`، `indicator='pill'`، `variant=''`، `bg`، `color`، `activeColor`، `indicatorColor`، `borderColor`، `height=0`، `border=true`، `floating=false`، `blur=false`، `haptics=true`، `glass=false`.
- **عنصر الشريط:** `{ label, icon, text, src, activeIcon, to, id, badge, disabled, primary, onTap }`؛ العنصر ذو `to` يفتح صفحته ويضيء عليها، و`badge: true` يرسم نقطة، و`primary: true` يصنع الزر الدائري البارز في الوسط.
- **الأحداث:** `@select`.
- **كيف استعملناه:** `layouts/mobile.kreft` يعرض عناصر `edge.bottom` بعد استبعاد `auth: true` قبل الدخول و`guest: true` بعده؛ و`--empty --auth` يجعله كبسولة عائمة فيها Home وAccount وBack.

### `<edge-side-nav>`
درج ينزلق من الجانب؛ أعده بالسحب أو المس خارجًا أو اضغط `Esc` ليُغلق.

```html
<edge-side-nav k-model="menuOpen" title="تطبيقي" subtitle="you@example.com" avatar="م"
  items={[{ label: 'الرئيسية', icon: 'home', to: '/' },
          { label: 'المكوّنات', icon: 'grid', to: '/edge', badge: 44 },
          { section: 'أدوات سريعة' },
          { label: 'الوضع الداكن', icon: 'moon', onTap: toggleTheme }]}></edge-side-nav>
```

- **الخصائص:** `modelValue=false`، `side='start'`، `width=308`، `title`، `subtitle`، `avatar`، `items=[]`، `active=''`، `swipe=true`، `dismissible=true`، `bg`، `color`، `activeColor`، `indicatorColor`، `borderColor`، `glass=false`.
- **عنصر القائمة:** `{ label, subtitle, icon, text, src, to, badge, id, disabled, danger, onTap }`، وأيضًا `{ section: 'عنوان' }` و`{ divider: true }`.
- **الأحداث:** `@update:modelValue`، `@select`، `@close`.
- **المواضع:** `header`، والافتراضي (محتوى إضافي بعد العناصر)، و`footer`.
- **كيف استعملناه:** الهيكل يبني عناصره في `buildMenuItems()` (الصفحات أولًا، ثم أدوات سريعة: الثيم والاتجاه والمتصفح الداخلي وتصفّح الملفات والمشاركة ومعلومات الجهاز والخروج)، ويستعمل موضع `footer` لشارتَي المنصة والاتجاه؛ ويُضاء عنصر الصفحة الحالية تلقائيًا.

### `<edge-tab-row>`
تبويبات في صف؛ تتحرّك أفقيًا إذا كثُرت، ويُجرّ التبويب النشط إلى مجال الرؤية، وتتنقّل الأسهم بينها.

```html
<edge-tab-row k-model="tab" fill border={false} tabs={[
  { label: 'الكل', value: 'all' },
  { label: 'غير مقروء', value: 'unread', badge: 4 },
  { label: 'مؤرشف', value: 'archived' }]}></edge-tab-row>
```

- **الخصائص:** `modelValue=''`، `tabs=[]`، `fill=false`، `color`، `variant='line'` (`line` أو `pills`)، `border=true`، `glass=false`.
- **الأحداث:** `@update:modelValue`.
- **كيف استعملناه:** شاشة الحساب تتنقّل به بين Overview وProfile وSecurity، والمعرض يستعمله لأقسامه.

### `<edge-pager>`
صفحات كاملة تُسحب بينها بالإصبع، مع نقاط تدلّ على الموضع؛ ويتبع اتجاه القراءة، ففي العربية الصفحة الأولى على اليمين.

```html
<edge-pager k-model="page" height={260}>
  <div class="onb"><edge-icon name="zap" size={40}></edge-icon><edge-text size="xl">سريع</edge-text></div>
  <div class="onb">…الصفحة الثانية…</div>
</edge-pager>
```

- **الخصائص:** `modelValue=0`، `count=0`، `dots=true`، `height=0`.
- **الأحداث:** `@update:modelValue`.
- **كيف استعملناه:** شاشة الترحيب (صفحة لكل فكرة) والمعرض؛ و`count` لا يلزم إلا إذا لم تكن الصفحات أبناءً مباشرين.

## 9.4 التخطيط

![عناصر التخطيط: الصف والعمود والتراكب والمساحة والخط والبطاقة والأقسام وصندوق التمرير.](../../docs/images/edge-group-2.png)

هذه الثمانية بلا سلوك؛ وُجدت لتستغني الصفحة عن ملف CSS خاص بها.

### `<edge-row>`
عناصر متجاورة أفقيًا.

```html
<edge-row gap={8}>
  <edge-text-input k-model="title" placeholder="اكتب ملاحظة سريعة…" @enter="addNote()"></edge-text-input>
  <edge-button label="أضف" icon="plus" @click="addNote()"></edge-button>
</edge-row>
```

- **الخصائص:** `gap=8`، `align='center'`، `justify='start'`، `wrap=false`، `pad=0`، `grow=false`.
- **كيف استعملناه:** صف الملاحظة السريعة في الرئيسية، وتذييل الدرج.

### `<edge-column>`
عناصر فوق بعضها.

```html
<edge-column gap={12} align="stretch">
  <edge-text-input k-model="title" label="العنوان"></edge-text-input>
  <edge-button label="حفظ" full @click="save()"></edge-button>
</edge-column>
```

- **الخصائص:** `gap=8`، `align='stretch'`، `justify='start'`، `pad=0`، `grow=false`.
- **كيف استعملناه:** نموذج تفاصيل الملاحظة، وأقسام المعرض.

### `<edge-stack>`
عناصر متراكبة، وآخرها في الأعلى.

```html
<edge-stack align="end" height={180}>
  <edge-image src="cover.jpg" ratio="16/9"></edge-image>
  <span class="cap">مقديشو · 2026</span>
</edge-stack>
```

- **الخصائص:** `align='center'`، `height=0`.
- **كيف استعملناه:** عنوان فوق صورة غلاف، وشارة على بطاقة.

### `<edge-spacer>`
مساحة تدفع المتجاورين بعيدًا داخل صف أو عمود.

```html
<edge-row><edge-text weight={600}>الإصدار</edge-text><edge-spacer></edge-spacer><edge-text muted>0.1.19</edge-text></edge-row>
```

- **الخصائص:** `size=0` (بلا حجم يتمدّد، وبالحجم يكون بهذا العدد من البكسلات).
- **كيف استعملناه:** دفع القيمة إلى الطرف الآخر من صف الإعدادات.

### `<edge-divider>`
خط رفيع، بعنوان اختياري وإزاحة من البداية.

```html
<edge-divider label="أو"></edge-divider>
<edge-divider inset={16} space={8}></edge-divider>
```

- **الخصائص:** `vertical=false`، `inset=0`، `color`، `label=''`، `space=0`.
- **كيف استعملناه:** بين مجموعات الإعدادات، وبين «تسجيل الدخول» و«إنشاء حساب».

### `<edge-card>`
بطاقة جاهزة: صف عنصر، أو لوحة بعنوان، أو لافتة كبيرة، بلا CSS.

```html
<edge-card title="طماطم" subtitle="1 كجم · 1.50 ر.س" badge="طازج" icon="shopping-bag">
  <template k-slot:trailing><edge-button label="أضف" size="sm" @click="add()"></edge-button></template>
</edge-card>

<edge-card hero kicker="سوق الخضار" title="خضروات" subtitle="موسم كل يوم"
           logo="logo-mark.svg" bg="#183B2F" color="#fff"></edge-card>
```

- **الخصائص:** `title`، `subtitle`، `kicker`، `badge`، `badgeTone='success'`، `icon`، `logo`، `bg`، `color`، `hero=false`، `pad=16`، `radius=0`، `bordered=true`، `clickable=false`، `glass=false`.
- **الأحداث:** `@click` (يُرسل فقط عند `clickable`، ويعطي استجابة الضغط واهتزازًا خفيفًا).
- **المواضع:** الافتراضي (جسم البطاقة)، و`trailing` (تحكّم في الطرف)، و`footer`.
- **كيف استعملناه:** بطاقة الملاحظة السريعة في الرئيسية، واللافتة العلوية في المعرض، وكل حالة فارغة.

### `<edge-accordion>`
أقسام تُفتح وتُغلق.

```html
<edge-accordion k-model="open" title="الشحن">مجاني فوق 50 ر.س.</edge-accordion>

<edge-accordion single inset items={[
  { title: 'الشحن', body: 'مجاني فوق 50 ر.س' },
  { title: 'الإرجاع', body: 'خلال 30 يومًا' }]}></edge-accordion>
```

- **الخصائص:** `title`، `icon`، `modelValue=false`، `items=[]`، `single=false`، `inset=false`، `glass=false`.
- **عنصر القسم:** `{ title, body, icon, id, disabled }`.
- **الأحداث:** `@update:modelValue`، `@toggle`.
- **المواضع:** الافتراضي (جسم قسم واحد)، و`item` (لرسم كل قسم بنفسك).
- **كيف استعملناه:** تفاصيل الطلب (الشحن والإرجاع) وشاشة الأسئلة الشائعة.

### `<edge-scroll-view>`
صندوق يتحرّك بنفسه.

```html
<edge-scroll-view horizontal snap hideBar height={44}>
  <edge-chip label="الكل"></edge-chip>
  <edge-chip label="مفتوح"></edge-chip>
  <edge-chip label="منتهٍ"></edge-chip>
</edge-scroll-view>
```

- **الخصائص:** `horizontal=false`، `snap=false`، `hideBar=false`، `height=0`.
- **الأحداث:** `@scroll` يرسل `{ top, left }`.
- **كيف استعملناه:** صف أفقي لعوامل التصفية في الرئيسية، وأمثلة المعرض الأفقية.

## 9.5 القوائم والوسائط

![القوائم والشبكات والخريطة وعارض الويب واللوحة.](../../docs/images/edge-group-3.png)

### `<edge-list>`
صفوف كشاشة إعدادات، أو أي صف ترسمه بنفسك.

```html
<edge-list inset margin={0}
  items={notes.map((n) => ({ id: n.id, title: n.title, subtitle: n.body || 'اضغط للتعديل', icon: 'file-text' }))}
  @select="openNote($event)"></edge-list>
```

- **الخصائص:** `items=[]`، `inset=false`، `margin=12`، `divider=true`، `dense=false`، `header=''`، `footer=''`، `glass=false`.
- **عنصر الصف:** `{ title, subtitle, icon, text, src, color, right, to, id, badge, chevron, checked, danger, disabled, onTap }`؛ و`color` مربّع ملوّن خلف الأيقونة، و`to` ينقل إلى صفحة، و`badge: true` نقطة.
- **الأحداث:** `@select`.
- **المواضع:** `item` (مع `{ item }`) لرسم كل صف.
- **كيف استعملناه:** قائمة الملاحظات، وأدوات الدرج السريعة، وقائمة الحساب؛ وكل صف يأتي بارتفاعه الصحيح واقتطاع النص ولون الضغط.

### `<edge-lazy-grid>`
شبكة ترسم مزيدًا من العناصر كلما اقتربت من نهايتها.

```html
<edge-lazy-grid items={photos} columns={3} gap={8}>
  <template k-slot:item="{ item }"><edge-image src={item.url} ratio="1"></edge-image></template>
</edge-lazy-grid>
```

- **الخصائص:** `items=[]`، `columns=2`، `min=0` (أعمدة بحسب المساحة)، `gap=8`، `step=24`.
- **الأحداث:** `@more`.
- **المواضع:** `item` (مع `{ item }`).
- **كيف استعملناه:** شبكة صور؛ ويجب أن تكون داخل أب يتحرّك (الصفحة أو `edge-scroll-view`).

### `<edge-virtual-list>`
قائمة طويلة جدًا تبقى سريعة: لا يوجد إلا الصفوف الظاهرة، لذا يجب أن تكون كلها بالارتفاع نفسه.

```html
<edge-virtual-list items={rows} itemHeight={56} height={460}>
  <template k-slot:item="{ item, index }"><div class="row">{index}. {item.name}</div></template>
</edge-virtual-list>
```

- **الخصائص:** `items=[]`، `itemHeight=56`، `height=0`، `overscan=6`.
- **الأحداث:** `@end` عند ظهور آخر الصفوف (لتحميل مزيد).
- **المواضع:** `item` (مع `{ item, index }`).
- **كيف استعملناه:** عرض 5000 صف في المعرض؛ ودفتر حساب أو سجل محادثة.

### `<edge-carousel>`
بطاقات في صف تُسحب أفقيًا، وتبدو البطاقة التالية من الطرف.

```html
<edge-carousel items={deals} peek={32} gap={12} autoplay={4000}>
  <template k-slot:item="{ item }"><edge-card title={item.name} subtitle={item.price}></edge-card></template>
</edge-carousel>
```

- **الخصائص:** `items=[]`، `peek=28`، `gap=12`، `dots=true`، `autoplay=0` (بالمللي ثانية؛ يتوقّف عند اللمس، ولا يعمل لمن طلب تقليل الحركة).
- **الأحداث:** `@change` يرسل رقم البطاقة.
- **المواضع:** `item` (مع `{ item }`).
- **كيف استعملناه:** عروض الرئيسية وبطاقات مميّزة في المعرض؛ وفي العربية البطاقة الأولى على اليمين.

### `<edge-image>`
صورة تُحمَّل عند اقترابها من الشاشة، وتحفظ شكلها، ولها بديل.

```html
<edge-image src="cover.jpg" alt="قطة" ratio="16/9" radius={12} fit="cover"></edge-image>
<edge-image src="avatar.jpg" round width={48} height={48} placeholder="#e2e8f0"></edge-image>
```

- **الخصائص:** `src`، `alt`، `ratio`، `radius=0`، `round=false`، `fit='cover'`، `placeholder=''` (لون أو نص أثناء التحميل أو عند الفشل)، `width=0`، `height=0`.
- **الأحداث:** `@load`، `@error`.
- **كيف استعملناه:** صور المنتجات والصور الرمزية؛ يومض الصندوق أثناء التحميل ثم تظهر الصورة متدرّجة.

### `<edge-map>`
خريطة تفاعلية يرسمها Kreft نفسه من بلاطات OpenStreetMap — بلا مفتاح ولا مكتبة ولا iframe.

```html
<edge-map lat={lat} lng={lng} zoom={16} height={300} label={label} @locate="moved($event)"></edge-map>
```

- **الخصائص:** `lat=2.0469`، `lng=45.3182`، `zoom=14` (من 3 إلى 19)، `height=260`، `label=''`، `provider='osm'` (أو `google`)، `showControls=true`.
- **الأحداث:** `@locate` يرسل `{ lat, lng }` من نظام تحديد المواقع، و`@directions`.
- **كيف استعملناه:** هو قلب تطبيق الأماكن في الفصل الثامن والعشرين: تحريك بالإصبع، وتكبير بالأزرار، وتحديد الموقع بالدبوس، وتسمية المكان وحفظه، وفتح الاتجاهات في تطبيق الخرائط.

### `<edge-web-view>`
صفحة ويب داخل التطبيق، في صندوق رمل معزول.

```html
<edge-web-view src="web-demo.html" title="صفحة في التطبيق" height={240} @load="ready()"></edge-web-view>
```

- **الخصائص:** `src` (http أو https أو مسار داخل تطبيقك)، `height=0`، `sandbox='allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox'`، `title='Web page'`، `showBar=true`.
- **الأحداث:** `@load`، `@error`.
- **كيف استعملناه:** المعرض يعرض `frontend/web-demo.html` بداخله، وصفحة شروط أو خصوصية تعمل بالطريقة نفسها. تُفتح عناوين `http(s)` والمسارات النسبية فقط — ويُرفض `javascript:` و`data:` — وكثير من المواقع يمنع عرضه داخل إطار.

### `<edge-canvas>`
سطح رسم بسياق ثنائي الأبعاد مُقاس لشاشات عالية الدقة.

```html
<edge-canvas height={200} redraw={points.length} @draw="paint($event)" @pointer="touch($event)"></edge-canvas>
```

- **الخصائص:** `width=0`، `height=200`، `redraw=0` (غيّره لطلب إعادة الرسم).
- **الأحداث:** `@draw` يرسل `{ ctx, width, height }`، و`@pointer` يرسل `{ type: 'down'|'move'|'up', x, y }` ببكسلات اللوحة.
- **كيف استعملناه:** لوحة توقيع، والرسم البياني المتحرّك في المعرض.

## 9.6 الإدخال

![الأزرار والحقول والاختيارات وشريط التمرير.](../../docs/images/edge-group-4.png)

### `<edge-button>`
زر مصمّم للإبهام.

```html
<edge-button label="حفظ التعديلات" icon="check" full @click="save()"></edge-button>
<edge-button label="حذف الملاحظة" icon="trash" variant="danger" full @click="remove()"></edge-button>
<edge-button icon="plus" square variant="tonal" @click="add()"></edge-button>
```

- **الخصائص:** `label`، `icon`، `iconEnd`، `variant='filled'` (`filled`، `tonal`، `soft`، `outline`، `text`، `danger`، `success`، `glass`)، `size='md'` (`sm`، `md`، `lg`)، `full=false`، `round=false`، `square=false`، `loading=false`، `disabled=false`، `badge`، `type='button'`، `bg`، `color`، `haptics=true`.
- **الأحداث:** `@click` (لا يُرسل وهو `disabled` أو `loading`).
- **المواضع:** الافتراضي (يستبدل النص).
- **كيف استعملناه:** «أضف» في الرئيسية، و«حفظ» و«حذف» في شاشة التفاصيل، وكل دعوة إلى إجراء؛ وللحذف استعملنا `variant="danger"` لا `tone` (فـ `tone` ليست خاصية في الزر).

### `<edge-button-group>`
مفتاح مقسّم: صف اختيارات يُختار منها واحد.

```html
<edge-button-group k-model="view" options={[{ label: 'يوم', value: 'day' }, { label: 'أسبوع', value: 'week' }]}></edge-button-group>
```

- **الخصائص:** `modelValue=''`، `options=[]` (كائنات أو نصوص)، `full=true`، `size='md'`، `disabled=false`، `bg`، `activeColor`.
- **الأحداث:** `@update:modelValue`.
- **كيف استعملناه:** تبديل يوم/أسبوع في لوحة المعلومات، وتبديل اللغة في الإعدادات.

### `<edge-text-input>`
حقل النص الذي لا يكبّر iOS (نص 16px)، مع عنوان وتلميح وخطأ وأيقونة وزر مسح وعدّاد.

```html
<edge-text-input k-model="email" label="البريد" type="email" placeholder="you@example.com"
  icon="mail" clearable error={errors.email} autocomplete="email"></edge-text-input>

<edge-text-input k-model="body" multiline rows={6} label="التفاصيل" maxlength={400} counter></edge-text-input>
```

- **الخصائص:** `modelValue=''`، `label`، `placeholder`، `type='text'` (`text`، `email`، `password`، `number`، `search`، `tel`، `url`)، `icon`، `hint`، `error`، `clearable=false`، `multiline=false`، `rows=3`، `maxlength=0`، `disabled=false`، `readonly=false`، `required=false`، `loading=false`، `counter=false`، `prefix`، `suffix`، `variant='outline'` (`outline` أو `filled`)، `size='md'` (`md` أو `lg`)، `autocomplete`، `name`.
- **الأحداث:** `@update:modelValue`، `@enter` (مفتاح الإرسال)، `@focus`، `@blur`.
- **كيف استعملناه:** عنوان الملاحظة مع `@enter`، وحقول البحث، ونموذج الدخول؛ و`prefix`/`suffix` للعملة والوحدة، و`counter` يعرض «12/80» عند تحديد `maxlength`.

### `<edge-select>`
قائمة منسدلة تفتح منتقي النظام (عنصر `select` أصلي).

```html
<edge-select k-model="country" label="البلد" icon="globe" placeholder="اختر…"
  options={['الصومال', 'كينيا']}></edge-select>
```

- **الخصائص:** `modelValue=''`، `options=[]` (كائنات أو نصوص)، `label`، `placeholder`، `hint`، `error`، `icon`، `variant='outline'` (`outline` أو `filled`)، `disabled=false`، `required=false`.
- **الأحداث:** `@update:modelValue`.
- **كيف استعملناه:** البلد واللغة والفئة في نموذج؛ ومنتقي النظام هو ما يعرفه المستخدم أصلًا.

### `<edge-checkbox>`
مربّع اختيار.

```html
<edge-checkbox k-model="agree" label="أوافق على الشروط" subtitle="يمكنك تغييرها لاحقًا"></edge-checkbox>
<edge-checkbox k-model="all" label="تحديد الكل" indeterminate></edge-checkbox>
```

- **الخصائص:** `modelValue=false`، `label`، `subtitle`، `color`، `disabled=false`، `indeterminate=false`.
- **الأحداث:** `@update:modelValue`.
- **كيف استعملناه:** الموافقة على الشروط عند التسجيل، و«تحديد الكل» فوق قائمة.

### `<edge-radio-group>`
اختيار واحد من عدة.

```html
<edge-radio-group k-model="plan" cards options={[
  { label: 'مجاني', value: 'free', subtitle: '0 شهريًا' },
  { label: 'محترف', value: 'pro', subtitle: '9 شهريًا' }]}></edge-radio-group>
```

- **الخصائص:** `modelValue=''`، `options=[]` (`{ label, value, subtitle, icon, right, disabled }` أو نصوص)، `horizontal=false`، `cards=false`، `color`.
- **الأحداث:** `@update:modelValue`.
- **كيف استعملناه:** اختيار الخطة، وطريقة التوصيل عند الدفع.

### `<edge-toggle>`
مفتاح تشغيل.

```html
<edge-toggle k-model="notify" label="الإشعارات" subtitle="صوت ولافتة" icon="bell"></edge-toggle>
<edge-toggle k-model="dark" label="الوضع الداكن" loading={savingTheme}></edge-toggle>
```

- **الخصائص:** `modelValue=false`، `label`، `subtitle`، `icon`، `color`، `disabled=false`، `loading=false` (مؤشّر دوّار داخل المفتاح أثناء الحفظ).
- **الأحداث:** `@update:modelValue`.
- **كيف استعملناه:** الإشعارات في الإعدادات، ومفتاح الفاتح/الداكن في الدرج.

### `<edge-slider>`
قيمة على خط.

```html
<edge-slider k-model="volume" label="الصوت" showValue unit="%" iconStart="minus" iconEnd="plus"></edge-slider>
<edge-slider k-model="range" min={10} max={500} step={10} label="أقصى سعر" showValue unit=" ر.س"></edge-slider>
```

- **الخصائص:** `modelValue=0`، `min=0`، `max=100`، `step=1`، `label`، `showValue=false`، `unit=''`، `iconStart`، `iconEnd`، `color`، `disabled=false`.
- **الأحداث:** `@update:modelValue` (أثناء السحب)، و`@change` (عند رفع الإصبع).
- **كيف استعملناه:** الصوت، ومرشّح السعر، والتحكّم في حجم الخط.

## 9.7 النوافذ والتنبيهات

![أزرار الحوار واللوحة، والقائمة، والزر العائم، والمؤشّر وشريط التقدّم.](../../docs/images/edge-group-5.png)

### `<edge-modal>`
حوار فوق الصفحة، ينتقل إليه تركيز لوحة المفاتيح ويبقى داخله.

```html
<edge-modal k-model="ask" title="حذف هذه الملاحظة؟" icon="trash" tone="danger" position="bottom">
  <p>ستُحذف نهائيًا.</p>
  <template k-slot:footer>
    <edge-row gap={8}>
      <edge-button label="إبقاء" variant="tonal" full @click="ask = false"></edge-button>
      <edge-button label="حذف" variant="danger" full @click="deleteNote()"></edge-button>
    </edge-row>
  </template>
</edge-modal>
```

- **الخصائص:** `modelValue=false`، `title`، `icon`، `tone='accent'` (`accent`، `danger`، `success`، `warning`)، `position='center'` (أو `bottom`)، `fullscreen=false`، `dismissible=true`، `closeButton=true`، `glass=false`.
- **الأحداث:** `@update:modelValue`، `@close`.
- **المواضع:** الافتراضي، و`footer`.
- **كيف استعملناه:** «حذف هذه الملاحظة؟»؛ و`position="bottom"` يقرّب أزرار الجواب من الإبهام، و`fullscreen` لنموذج يحتاج الشاشة كلها.

### `<edge-bottom-sheet>`
لوحة تصعد من الأسفل؛ اسحبها لأسفل لتُغلق.

```html
<edge-bottom-sheet k-model="sheetOpen" title="مشاركة" subtitle="اسحب المقبض لأسفل للإغلاق" closeButton>
  <edge-list items={shareItems} @select="share($event)"></edge-list>
  <template k-slot:footer><edge-button label="إلغاء" variant="tonal" full @click="sheetOpen = false"></edge-button></template>
</edge-bottom-sheet>
```

- **الخصائص:** `modelValue=false`، `title`، `subtitle`، `size='auto'` (`auto`، `half`، `full`)، `handle=true`، `closeButton=false`، `dismissible=true`، `glass=false`.
- **الأحداث:** `@update:modelValue`، `@close`.
- **المواضع:** الافتراضي، و`footer` (يبقى في الأسفل بينما يتحرّك الوسط).
- **كيف استعملناه:** لوحة الخيارات السريعة في مثال أول القسم، ولوحة مشاركة؛ والسحب البطيء يغلقها بعد ثلث ارتفاعها، والرمية السريعة تغلقها من أي مكان.

### `<edge-menu>`
قائمة صغيرة تُفتح من زر تضعه بداخلها.

```html
<edge-menu items={[{ label: 'تعديل', icon: 'edit', value: 'edit' }, { divider: true },
                   { label: 'حذف', icon: 'trash', value: 'delete', danger: true }]}
           @select="onPick($event)">
  <edge-button icon="more" square variant="text"></edge-button>
</edge-menu>
```

- **الخصائص:** `items=[]` (`{ label, subtitle, icon, value, right, checked, danger, disabled }`، و`{ section: 'عنوان' }`، و`{ divider: true }`)، `align='end'` (أو `start`)، `sheet=false` (تفتح كلوحة إجراءات من الأسفل)، `glass=false`.
- **الأحداث:** `@select`، `@open`، `@close`.
- **المواضع:** الافتراضي (الزر الذي يفتحها).
- **كيف استعملناه:** زر «المزيد» في صف الملاحظة: تعديل ونسخ وحذف؛ وتفتح نفسها للأعلى إذا ضاق المكان تحتها.

### `<edge-fab>`
الزر الدائري العائم فوق الصفحة، وفوق الشريط السفلي.

```html
<edge-fab icon="plus" label="ملاحظة جديدة" extended @click="compose()"></edge-fab>
<edge-fab icon="plus" position="end" actions={[{ icon: 'camera', label: 'صورة', id: 'photo' },
                                               { icon: 'file', label: 'ملف', id: 'file' }]}
          @action="attach($event)"></edge-fab>
```

- **الخصائص:** `icon='plus'`، `label`، `extended=false`، `position='end'` (`start`، `end`، `center`، `left`، `right`؛ و`end` هي اليمين في الإنجليزية واليسار في العربية)، `bg`، `color`، `size='md'` (`sm`، `md`، `lg`)، `variant='filled'` (`filled`، `tonal`، `surface`)، `hidden=false`، `loading=false`، `disabled=false`، `actions=[]`، `glass=false`.
- **الأحداث:** `@click`، و`@action` (الزر الفرعي الملموس).
- **كيف استعملناه:** «ملاحظة جديدة» عائمًا فوق قائمة الملاحظات؛ و`actions` تتفتّح كطلب سريع لصورة أو ملف.

### `<edge-activity-indicator>`
مؤشّر انتظار دوّار.

```html
<edge-activity-indicator size={32}></edge-activity-indicator>
<edge-activity-indicator label="جارٍ حفظ ملاحظتك…" thickness={4}></edge-activity-indicator>
```

- **الخصائص:** `size=28`، `color=''` (`currentColor` يتبع لون النص)، `label='Loading'` (لقارئ الشاشة)، `thickness=3`.
- **كيف استعملناه:** أثناء حفظ ملاحظة أو تحميل قائمة؛ و`label` هو ما ينطقه قارئ الشاشة.

### `<edge-progress-bar>`
شريط أو حلقة تُظهر مقدار التقدّم.

```html
<edge-progress-bar value={40} label="جارٍ رفع الصورة"></edge-progress-bar>
<edge-progress-bar indeterminate></edge-progress-bar>
<edge-progress-bar circle value={72} showValue size={72} tone="success"></edge-progress-bar>
```

- **الخصائص:** `value=0`، `max=100`، `height=6`، `color`، `tone='accent'` (`accent`، `success`، `warning`، `danger`)، `label`، `showValue=false`، `indeterminate=false`، `circle=false`، `size=64`.
- **كيف استعملناه:** تقدّم الرفع، وحلقة الهدف اليومي في لوحة المعلومات.

## 9.8 العرض واللمس

![النص والأيقونات والشارات والشرائح والأشكال والضغط والإيماءات والسحب للتحديث.](../../docs/images/edge-group-6.png)

### `<edge-text>`
نص بالخيارات المعتادة، فتستغني الصفحة عن CSS للخطوط.

```html
<edge-text size="xl" weight={700}>ملاحظاتي</edge-text>
<edge-text muted size="sm">محفوظة على هذا الهاتف.</edge-text>
<edge-text k-if="tasks.length === 0" muted>لا مهام بعد.</edge-text>
```

- **الخصائص:** `value`، `size='md'` (`xs`، `sm`، `md`، `lg`، `xl`، `2xl`، أو رقم بالبكسل)، `weight=400`، `color`، `muted=false`، `tone=''` (`accent`، `danger`، `success`، `warning`)، `align=''`، `lines=0` (اقتطاع بعد n سطر بـ …)، `mono=false`، `upper=false`.
- **المواضع:** الافتراضي (أو استعمل `value`).
- **كيف استعملناه:** العناوين والتلميحات والحالة الفارغة «لا توجد ملاحظات بعد» في الرئيسية.

### `<edge-icon>`
أيقونة: واحدة من **68 اسمًا جاهزًا**، أو صورتك (`src`)، أو رمز/إيموجي (`text`).

```html
<edge-icon name="home" size={24}></edge-icon>
<edge-icon name="trash" size={16} color="#e11d48"></edge-icon>
<edge-icon name="back" size={22}></edge-icon>
<edge-icon text="م" size={20}></edge-icon>
```

- **الخصائص:** `name`، `size=24`، `color`، `src`، `text`، `stroke=2`، `filled=false`، `mirror='auto'`.
- **الأسماء:** `home`، `search`، `user`، `users`، `settings`، `menu`، `back`، `close`، `plus`، `minus`، `check`، `chevron-right`، `chevron-left`، `chevron-down`، `chevron-up`، `bell`، `heart`، `star`، `grid`، `list`، `info`، `warning`، `trash`، `edit`، `share`، `camera`، `mail`، `lock`، `eye`، `download`، `upload`، `refresh`، `more`، `bookmark`، `calendar`، `clock`، `pin`، `image`، `file`، `folder`، `wifi`، `battery`، `sun`، `moon`، `logout`، `navigation`، `copy`، `link`، `play`، `pause`، `cart`، `shopping-bag`، `bag`، `chart`، `book`، `phone`، `code`، `eye-off`، `filter`، `send`، `message`، `globe`، `shield`، `zap`، `tag`، `help`، `card`، `check-circle`.
- **أضف أيقونتك:** `Kreftjs.edgeIcons.add('logo', 'M2 2h20v20H2z')`.
- **كيف استعملناه:** أيقونات التبويبات، وأزرار الحذف والاتجاه في تطبيق الأماكن، وأسهم صفوف القوائم؛ و`mirror: 'auto'` يعكس الأسهم الاتجاهية في العربية.

### `<edge-badge>`
رقم صغير أو نقطة، للأيقونات.

```html
<edge-badge value={3}></edge-badge>
<edge-badge dot pulse></edge-badge>
<edge-badge value="جديد" tone="accent" soft></edge-badge>
```

- **الخصائص:** `value=''`، `dot=false`، `max=99` (يزيد فيظهر «99+»)، `tone='danger'` (`danger`، `accent`، `success`، `warning`، `muted`)، `soft=false`، `ring=false`، `pulse=false`.
- **كيف استعملناه:** عدد غير المقروء على تبويب المحادثة، و«جديد» على منتج، وشارة الاتجاه في تذييل الدرج.

### `<edge-chip>`
كبسولة صغيرة: فلتر أو وسم أو اختيار.

```html
<edge-chip label="الكل" selected @click="filter = 'all'"></edge-chip>
<edge-chip label="swift" closable @close="remove('swift')"></edge-chip>
```

- **الخصائص:** `label`، `icon`، `selected=false`، `check=false` (علامة صح أثناء الاختيار)، `closable=false` (يظهر ×)، `disabled=false`، `size='md'` (`sm` أو `md`)، `tone='neutral'` (`neutral`، `accent`، `success`، `warning`، `danger`)، `glass=false`.
- **الأحداث:** `@click`، `@close`.
- **كيف استعملناه:** مرشّحات الكل / مفتوح / منتهٍ فوق قائمة الملاحظات، ووسوم قابلة للإزالة.

### `<edge-shape>`
شكل ملوّن، وما تضعه بداخله يتوسّط.

```html
<edge-shape shape="circle" size={48} color="#2563eb">أح</edge-shape>
<edge-shape shape="star" size={32} color="gold"></edge-shape>
```

- **الخصائص:** `shape='circle'` (`circle`، `rect`، `rounded`، `triangle`، `diamond`، `hexagon`، `star`، `pill`)، `size=40`، `width=0`، `height=0`، `color`، `border`، `radius=12`.
- **كيف استعملناه:** أحرف الصورة الرمزية، ونجمة التقييم، والمربّعات الملوّنة في المعرض.

### `<edge-pressable>`
أي شيء قابل للضغط، باستجابة ضغط تختارها.

```html
<edge-pressable feedback="scale" radius={16} haptics @press="openNote(note)" @longpress="menu(note)">
  <div class="edge-card">{note.title}</div>
</edge-pressable>
```

- **الخصائص:** `feedback='opacity'` (`opacity`، `scale`، `highlight`، `none`)، `radius=0`، `disabled=false`، `haptics=false`.
- **الأحداث:** `@press`، `@longpress`، `@pressin`، `@pressout`.
- **كيف استعملناه:** بطاقة كاملة تفتح ملاحظة، مع تصغير طفيف واهتزاز خفيف؛ والضغط المطوّل يفتح قائمة الصف.

### `<edge-gesture-area>`
منطقة تخبرك بما فعل الإصبع، دون أن تسرق تمرير الصفحة.

```html
<edge-gesture-area @swipeleft="remove(note)" @swiperight="pin(note)" @doubletap="like(note)" @longpress="menu(note)">
  <div class="edge-card">{note.title}</div>
</edge-gesture-area>
```

- **الخصائص:** لا خصائص.
- **الأحداث:** `@tap`، `@doubletap`، `@longpress`، `@swipe`، `@swipeleft`، `@swiperight`، `@swipeup`، `@swipedown` — كل واحد يرسل `{ type, dx, dy, direction, duration }`.
- **كيف استعملناه:** سحب الصف يسارًا لحذفه ويمينًا لتثبيته؛ والصفحة تبقى قادرة على التمرير في الاتجاه الآخر.

### `<edge-refreshable>`
اسحب لأسفل للتحديث.

```html
<edge-refreshable refreshing={busy} height={420} @refresh="reload()">
  <edge-list inset items={notes} @select="openNote($event)"></edge-list>
</edge-refreshable>
```

- **الخصائص:** `refreshing=false`، `threshold=70`، `height=0`.
- **الأحداث:** `@refresh`.
- **كيف استعملناه:** يغلّف قائمة الملاحظات، فالسحب يعيد قراءة SQLite؛ واجعل `refreshing` صحيحة أثناء العمل ليبقى المؤشّر حتى تصل البيانات.

## 9.9 تنسيق عنصر واحد: `class` و`:class` و`style`

يمرّر Kreft سمات `class` و`:class` و`style` إلى جذر المكوّن **ويدمجها مع أصنافه الداخلية**، فلا تفقد شكل المكوّن:

```html
<edge-card class="order-card mb-4" :class="{ selected: activeId === order.id }"
           style="--edge-radius: 22px;" title="طلب #104" subtitle="تم التسليم" badge="جديد">
  <p>تفاصيل الطلب هنا…</p>
</edge-card>
```

- **العنصر نفسه:** اكتب القاعدة في `<style scoped>` داخل صفحتك أو في `frontend/theme.css`: `.order-card { border-width: 2px; border-color: #10b981; }`.
- **ما بداخله** (مثل عنوان البطاقة `.ec-title`): استعمل `:deep(...)` داخل تنسيق مقيد، أو `<style>` غير مقيد أو `theme.css`: `.order-card :deep(.ec-title) { font-size: 18px; }`.
- **خصائص جاهزة تغني عن CSS:** `bg` و`color` و`pad` و`radius` و`bordered` و`hero` في `<edge-card>`، و`tone` و`variant` و`size` في `<edge-button>` وغيره، وأي متغيّر `--edge-*` داخل `style`.

**صنف utility يفوز دائمًا.** شكل كل عنصر يعيش في طبقة `components`، وكل صفحة تُعلن `@layer theme, base, components, utilities;` في `<head>` قبل تحميل أي ملف أنماط. لذلك صنف Tailwind أو DaisyUI — `bg-indigo-500` و`border` و`p-4` و`rounded-2xl` — يغلب شكل العنصر بلا `!important`، حتى لو جاء ملف الأنماط من CDN.

```html
<edge-button class="bg-indigo-500 border" label="add" icon="plus" @click={addToCart}></edge-button>
```

وتشحن المكتبة أيضًا مجموعة صغيرة مدمجة بالأسماء نفسها — `bg-red-900` و`text-sm` و`p-4` و`gap-2` و`rounded-lg` و`flex` و`items-center` و`w-full` والألوان الشائعة — فيعمل الصنف حتى بلا Tailwind وبلا CDN وبلا شبكة. وإذا وُجد Tailwind أو DaisyUI أضاف بقية لوحته.

الاستثناء `.edge-glass` لأنه يحدد السطح عن قصد: غيّر لونه بـ `--edge-glass-*`.

## 9.10 الثيم والألوان والمتغيّرات

ترتيب التحميل في `frontend/index.html` (فيفوز ملفك دائمًا):

```html
<link rel="stylesheet" href="ui.css">
<link rel="stylesheet" href="edge.css">
<link rel="stylesheet" href="theme.css">
```

عدّل `frontend/theme.css` (أنشئه بـ `kreft publish theme`)، ولا تعدّل `edge.css` مباشرة:

```css
:root, :root[data-theme="light"] {
  --background: #f4f6f8;
  --foreground: #0f172a;
  --edge-bg: var(--background);
  --edge-fg: var(--foreground);
  --edge-card: #ffffff;
  --edge-surface: #e2e8f0;
  --edge-border: rgba(15, 23, 42, 0.09);
  --edge-accent: #2563eb;
  --edge-brand: #2563eb;
  --edge-top-bg: #0f172a;
  --edge-top-fg: #ffffff;
  --edge-bottom-bg: #0f172a;
  --edge-bottom-fg: #94a3b8;
  --edge-bottom-active: #60a5fa;
  --edge-radius: 16px;
}

:root[data-theme="dark"], html.dark {
  --background: #09090b;
  --foreground: #f8fafc;
  --edge-bg: var(--background);
  --edge-fg: var(--foreground);
  --edge-card: #121216;
  --edge-surface: #18181f;
  --edge-border: rgba(255, 255, 255, 0.09);
  --edge-top-bg: #09090b;
  --edge-top-fg: #f8fafc;
  --edge-bottom-bg: #09090b;
  --edge-bottom-active: #60a5fa;
}
```

| المتغيّر | القيمة الافتراضية (فاتح) | ماذا يضبط |
|---|---|---|
| `--edge-bg` / `--edge-fg` | `--background` / `--foreground` | خلفية الشاشة ولون النص |
| `--edge-muted` | `#64748b` | النصوص الثانوية |
| `--edge-card` / `--edge-raised` | `#ffffff` | البطاقات والحقول والقوائم والنوافذ والدرج |
| `--edge-surface` / `--edge-border` | `#f1f5f9` / `rgba(15,23,42,.09)` | الأزرار الناعمة والشرائح والحدود والفواصل |
| `--edge-accent` / `--edge-brand` | `#2563eb` / `#fb5f02` | الأزرار الأساسية والمؤشّرات النشطة |
| `--edge-accent-soft` | `rgba(37,99,235,.12)` | خلفية العنصر النشط |
| `--edge-danger` / `--edge-success` / `--edge-warning` | `#e11d48` / `#10b981` / `#f59e0b` | الحالات والتنبيهات |
| `--edge-top-bg` / `--edge-top-fg` / `--edge-top-border` | تتبع `--edge-bg` / `-fg` / `-border` | `<edge-top-bar>` |
| `--edge-top-height` / `--edge-top-large` | `56px` / `52px` | الشريط العلوي وعنوانه الكبير |
| `--edge-bottom-bg` / `--edge-bottom-fg` | تتبع `--edge-bg` / `--edge-muted` | `<edge-bottom-nav>` |
| `--edge-bottom-active` / `--edge-bottom-indicator` | `--edge-accent` / `--edge-accent-soft` | التبويب النشط وكبسولته أو خطه |
| `--edge-bottom-border` / `--edge-bottom-height` | `--edge-border` / `64px` | حدّ الشريط السفلي وارتفاعه |
| `--edge-radius-sm` / `--edge-radius` / `--edge-radius-lg` / `--edge-radius-xl` | `10px` / `16px` / `22px` / `28px` | استدارة الزوايا في كل العناصر |
| `--edge-safe-top/bottom/left/right` | `env(safe-area-inset-*)` | مناطق النوتش وشريط الإيماءات |

غيّر الثيم كله أثناء التشغيل ثم عُد إلى الملف:

```js
use edge

edge.setTheme({ bg: '#f4f1ea', fg: '#1c1f1d', accent: '#fb5f02', card: '#ffffff',
  topBg: '#131c16', topFg: '#fffaf0', bottomBg: '#131c16', bottomActive: '#f5b935' })

edge.clearTheme()   // العودة إلى theme.css / edge.css
```

## 9.11 نسخ عنصر أو كتابة عنصرك

```bash
kreft publish theme                 # إنشاء frontend/theme.css وربطه
kreft publish colors                # إنشاء frontend/colors.css
kreft publish edge EdgeCard         # نسخ مكوّن واحد لتعديله بحرية
kreft publish edge                  # نسخ الأربعة والأربعين إلى frontend/components/edge/
kreft publish layout mobile         # نسخ frontend/layouts/mobile.kreft
```

- **مكوّنك الخاص:** أنشئ `frontend/components/OrderCard.kreft` واستورده، أو ضعه في `frontend/components/edge/EdgeOrderCard.kreft` واستعمله كـ `<edge-order-card>` بلا استيراد:

```html
import OrderCard from '../components/OrderCard.kreft'

<view>
  <OrderCard title="طلب #104" total="24.00 ر.س" @tap="openOrder(104)"></OrderCard>
</view>
```

- **النسخ ملكك:** `kreft publish` يكتب الملفات، و`kreft mobile:ui` لا يستبدل تعديلًا أجريته أبدًا.
- **إمكانية الوصول:** أبقِ مساحة اللمس 44px على الأقل، وحلقات التركيز واضحة، وأغلق النوافذ بـ `Esc`، واحترم `prefers-reduced-motion` (المكتبة تفعل ذلك أصلًا).

## 9.12 أحداث اللمس في HTML العادي

المكتبة اختيارية: العناصر العادية تأخذ `@tap` و`@longpress` والسحب في الاتجاهات الأربعة، وتعمل بالإصبع والقلم والفأرة، ومع `.once` و`.prevent` و`.stop`:

```html
<div @tap={open}>افتح</div>
<li @swipeleft={remove($event)} @longpress={select}>صف</li>
```

المدعوم: `@tap` و`@longpress` و`@swipe` و`@swipeleft` و`@swiperight` و`@swipeup` و`@swipedown`؛ و`edge-gesture-area` يعطيك الأمر نفسه مع الاتجاه والمسافة.

## 9.13 زجاج Apple (Liquid Glass) و`class` على كل عنصر

كل عنصر `<edge-*>` يقبل `class` و`:class` و`style` و`id` و`data-*` و`aria-*`، ويدمجها Kreft مع أصناف العنصر الأصلية على جذره، فتنسّق مكوّنًا دون نسخه. أما النوافذ الثلاث (`edge-modal` و`edge-bottom-sheet` و`edge-side-nav`) فتُرسم في بوابة (portal) خارج الصفحة، لذلك يقع `class` و`style` و`id` منها على اللوحة نفسها.

```html
<edge-card class="order-card mb-4" style="--edge-radius: 22px" title="طلب #104"></edge-card>
<edge-modal class="confirm" style="--edge-radius: 28px" k-model="ask" title="حذف؟">…</edge-modal>
```

**الزجاج.** يشحن `edge.css` مادة واحدة على طراز **Liquid Glass** من Apple: لوحة تأخذ لونها من الذي خلفها، وحافة مضيئة، ولمعة خفيفة أعلاها، وظلّ يرفعها عن الصفحة. الصورة أدناه صفحة واحدة بأشرطتها وثلاثة عناصر على الزجاج. التطبيق الجديد يلبسه أصلًا على الشريطين والدرج؛ وغيّره للهيكل كله بسطر واحد:

![صفحة واحدة تلبس زجاج Apple: شريط علوي زجاجي وبطاقات وشرائح وزر فوق تدرّج لوني](../../docs/images/apple-glass.png)

```js
use edge

on ready { edge.setGlass(true) }     // الشريط العلوي والسفلي والدرج: true | 'thin' | 'thick'
```

أو لكل شاشة، داخل `edge.setTop` و`edge.setBottom` و`edge.setup` نفسها:

```js
edge.setup({
  glass: 'thin',
  top: { title: 'الطلبات', glass: 'thin' },
  bottom: { glass: true },
})
edge.setMenu({ glass: 'thick' })
```

وكل عنصر له سطح يأخذ المادة كخاصية — `glass`، أو `glass="thin"` (للأشرطة والشرائح وصف التبويبات)، أو `glass="thick"` (للنوافذ واللوحات):

| العنصر | كيف يلبسها |
|---|---|
| `edge-top-bar` | `glass` |
| `edge-bottom-nav` | `glass` (أو `variant="glass"`، الشريط الضبابي الجاهز) |
| `edge-side-nav` | `glass` |
| `edge-tab-row` | `glass` |
| `edge-card` | `glass`، `glass="thick"` |
| `edge-list` | `glass` (يرسم اللوحة على بطاقته الداخلية) |
| `edge-accordion` | `glass` (مع `inset`) |
| `edge-chip` | `glass`، `glass="thin"` |
| `edge-menu` | `glass` (القائمة المنبثقة، لا الزر الذي يفتحها) |
| `edge-fab` | `glass` |
| `edge-modal` | `glass`، `glass="thick"` |
| `edge-bottom-sheet` | `glass`، `glass="thick"` |
| `edge-button` | `variant="glass"` |

```html
<edge-card glass title="بطاقة زجاجية" subtitle="تأخذ لونها من الصفحة خلفها"></edge-card>
<edge-card glass="thick" title="ثقل النوافذ"></edge-card>
<edge-row gap={8}>
  <edge-chip glass label="شريحة زجاج"></edge-chip>
  <edge-chip glass="thin" tone="accent" label="رقيقة"></edge-chip>
  <edge-button variant="glass" label="زر زجاجي" icon="heart"></edge-button>
</edge-row>
```

وأي عنصر عادي يلبسها بالصنف بدل الخاصية:

```html
<div class="edge-glass edge-glass-pane">لوحة فوق ما يتحرّك خلفها.</div>
<section class="edge-glass edge-glass-thin">لوحة أخفّ، لشريط.</section>
```

غيّر الزجاج في كل التطبيق بالمتغيّرات (أو في عنصر واحد بـ `style`):

| المتغيّر | الافتراضي (فاتح) | ماذا يفعل |
|---|---|---|
| `--edge-glass-blur` | `24px` | مقدار تنعيم الخلفية |
| `--edge-glass-saturate` | `180%` | زيادة التشبّع التي تجعله يبدو كاسرًا للضوء |
| `--edge-glass-bg` / `-thin` / `-thick` | أبيض 42% / 28% / 62% | لوحة كل ثقل |
| `--edge-glass-border` | أبيض 62% | الحافة المضيئة |
| `--edge-glass-highlight` / `--edge-glass-shade` | أبيض 90% / حبر 8% | الحافة العليا والسفلى |
| `--edge-glass-sheen` | أبيض 26% | الضوء المنسدل أعلى اللوحة |
| `--edge-glass-tint` | `transparent` | لون علامتك داخل الزجاج: `rgba(37, 99, 235, .3)` |
| `--edge-glass-shadow` | ظلّان ناعمان | ما يرفعها عن الصفحة |
| `--edge-glass-fallback` | `--edge-card` | اللون الصلب حين لا يتوفّر الضباب |
| `--edge-glass-radius` | `--edge-radius` | زوايا `.edge-glass-pane` |

```css
/* theme.css: زجاج أدفأ للتطبيق كله */
:root { --edge-glass-bg: rgba(255, 250, 240, .6); --edge-glass-tint: rgba(251, 95, 2, .12); }
```

ولعنصر واحد، اضبط المتغيّرات داخله — شريط داكن يحتفظ بلوحة داكنة:

```html
<edge-top-bar glass style="--edge-glass-bg: rgba(15, 23, 42, .55); --edge-glass-border: rgba(255,255,255,.18)"></edge-top-bar>
```

خاصية `glass` هي التي تحدد السطح، فلا تصبغ خاصية `bg` اللوحة بعدها (ضباب خلف لون معتم لا يُظهر شيئًا). أعطِ الزجاج لونه بـ `--edge-glass-bg` ولمسة علامتك بـ `--edge-glass-tint` كما فوق.

تتبع المادة الثيم: زجاج أبيض في الفاتح ودخاني في الداكن. وتبقى صادقة حيث لا تعمل: الجهاز الذي لا يستطيع الضباب (متصفح Android WebView الأقدم)، والقارئ الذي طلب تقليل الشفافية، كلاهما يحصل على لوحة صلبة بلون `--edge-glass-fallback`، و`prefers-contrast: more` يغمّق الحافة. وضباب الخلفية يكلّف معالج الرسوم، فأبقِه على الأشرطة والبطاقات والنوافذ، لا على كل صف في قائمة من 5000 صف. وأثناء حركة الإصبع أو العجلة يرفع Kreft الضباب عن الزجاج ويعيده بعد 160 مللي ثانية من توقّف التمرير: تبقى الصبغة، ويذهب رصيد الإطار إلى التمرير. و`edge.setGlass(false)` يبقى المفتاح لهاتف قديم جدًا.

## 9.14 كلمات بسيطة وكود أقل

تتبع عدّة الهاتف أربع قواعد: **كلمات واضحة**، و**قيم افتراضية معقولة**، و**سطر واحد حيث تحتاج غيرها عشرة**، و**مرجعًا يقرأه الإنسان ووكيل الذكاء الاصطناعي معًا**. هذه ليست شعارات؛ هذا ما يفعله الكود.

### الخاصية نفسها، بالكلمة التي تقولها

| اكتب | معناها | تعمل في |
|---|---|---|
| `value` | `modelValue` | كل حقل ومفتاح وشريط تمرير وصف تبويبات وpager وaccordion وحوار |
| `open` | `modelValue` | الحوارات واللوحات والدرج وقسم من accordion |
| `look` | `variant` | الأزرار والأشرطة والتبويبات والقوائم المنسدلة وحقول النص والزر العائم |
| `mixed` | `indeterminate` | مربّع اختيار يعني «بعضها» |

```html
<edge-text-input value="أمينة" label="اسمك"></edge-text-input>
<edge-toggle :value="on" @update:value="on = $event" label="الإشعارات"></edge-toggle>
<edge-button look="glass" label="متابعة"></edge-button>
<edge-checkbox mixed label="تحديد الكل"></edge-checkbox>
<edge-modal open title="تم الحفظ">ملاحظتك على هذا الهاتف.</edge-modal>
```

الأسماء الطويلة تبقى تعمل، و`k-model` يبقى أقصر طريق للربط في الاتجاهين. والحدث يتبع الكلمة أيضًا: `@update:value` و`@update:open` يسمعان `update:modelValue`.

### مساعدات يومية على `edge`

| قل | يفعل |
|---|---|
| `edge.say('تم الحفظ')` | إشعار عابر، مع كلمة ثانية اختيارية: `'success'` أو `'danger'` |
| `edge.ask('حذف هذه الملاحظة؟')` | سؤال الهاتف بنعم/لا، على شكل Promise: `if (await edge.ask(…))` |
| `edge.go('/notes/4')` | ينتقل إلى صفحة |
| `edge.back()` | رجوع الهاتف، كما يتوقّعه النظام تمامًا |
| `edge.setGlass(true)` | زجاج Apple على الشريطين والدرج |

```js
async function removeNote() {
  if (!(await edge.ask('حذف هذه الملاحظة؟'))) return
  await Kreftjs.native.db.execute('DELETE FROM notes WHERE id = ?', [id])
  edge.say('تم الحذف')
  edge.back()
}
```

### اسأل المكتبة عمّا لديها: `kreft mobile:components`

```bash
kreft mobile:components              # كل عنصر في سطر
kreft mobile:components card         # التي تخصّ البطاقات فقط
kreft mobile:components --json       # الملف الكامل: الخصائص والافتراضيات والأحداث والمواضع
```

```text
  44 edge components · frontend/components/edge

  edge-card              A ready-made mobile card (standard item row, titled panel…    glass
  edge-list              A list of rows, like a settings screen.
  edge-top-bar           The bar at the top of the screen. Everything about it can be changed.   glass
```

ملف JSON هو ما يجعل المكتبة صديقة لوكيل الذكاء الاصطناعي: يسمّي كل عنصر، ووظيفته، وكل خاصية بقيمتها الافتراضية، وكل حدث، وكل موضع، وهل يلبس الزجاج، وأي كلمات بسيطة يقبلها. بلا تخمين، وبلا ذاكرة قديمة من إصدار آخر.

```json
{
  "tag": "edge-chip",
  "summary": "A small pill: a filter, a tag, a choice",
  "props": [{ "name": "label", "default": "''" }, { "name": "glass", "default": "false" }],
  "events": ["click", "close"],
  "slots": ["default"],
  "glass": true,
  "plain": ["value", "open"]
}
```

### ماذا يعني ذلك حين تكتب شاشة

- البطاقة والقائمة والشريحة والزر **وسم واحد بخصائص واضحة**؛ بلا ملف CSS وبلا استيراد.
- الأعمال الكبيرة **سطر واحد**: `edge.setGlass(true)` و`edge.setTop({ title })` و`edge.say('تم الحفظ')`.
- المكتبة تسمّي الأشياء كما تقولها، والأسماء التي قد تخمّنها تعمل أيضًا.
- المرجع يقرأه محرّرك وزميلك ووكيلك من الأمر نفسه.

## 9.15 مثال كامل: سوق خضار

صفحة واحدة مبنية كما تُستعمل المكتبة فعلًا: قائمة افتراضية سريعة، وبحث، وعدّاد كمية، ومخزون يقول الحقيقة، وسلة زجاجية تبقى بعد إعادة التحميل.

![صفحة السوق: البحث ونقاط المخزون والعدّاد والسلة الزجاجية](../../docs/images/market-app.png)

البيانات ملف JSON عادي بجوار الصفحة (`frontend/pages/vegetables.json`). ويُقرأ استيراد `.json` مرة واحدة عند البناء ويُدمَج كقيمة، فيعمل بلا إنترنت ولا يعتمد على دعم المتصفح لوحدات JSON:

```json
[{ "id": 1, "name": "Tomatoes", "icon": "🍅", "price": 1.5, "available": 24 }]
```

`frontend/pages/Market.kreft` كاملة:

```html
<!-- A produce market: search, stock, a quantity stepper, and a glass basket that survives a reload. -->
import vegetables from './vegetables.json'

use edge

saved cart = {}                      // id → how many; kept on the phone after a reload
state query = ''
state basket = false

derive found = query.trim() ? vegetables.filter((v) => v.name.toLowerCase().includes(query.trim().toLowerCase())) : vegetables
derive count = Object.values(cart).reduce((n, q) => n + q, 0)
derive total = vegetables.reduce((sum, v) => sum + (cart[v.id] || 0) * v.price, 0)
derive lines = vegetables.filter((v) => cart[v.id]).map((v) => ({ ...v, qty: cart[v.id] }))

action money(n) { return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(Number(n) || 0) }
action qty(v) { return cart[v.id] || 0 }

action add(v) {
  if (!v.available) return edge.say(v.name + ' is sold out', 'danger')
  cart = { ...cart, [v.id]: qty(v) + 1 }
  edge.buzz('light')
}

action take(v) {
  const next = qty(v) - 1
  const copy = { ...cart }
  if (next) copy[v.id] = next
  else delete copy[v.id]
  cart = copy
  edge.buzz('light')
}

action checkout() {
  if (!count) return
  edge.buzz('success')
  edge.say('Order placed · ' + money(total), 'success')
  cart = {}
  basket = false
}

on ready { edge.setTop({ title: 'Market', subtitle: vegetables.length + ' fresh today' }) }

<view>
  <div class="edge-page market p-3" :class="{ carted: count }">
    <edge-row gap={8}>
      <edge-text-input k-model="query" placeholder="Search the market" icon="search" clearable class="grow"></edge-text-input>
      <edge-chip label={found.length + ' items'}></edge-chip>
    </edge-row>

    <div class="list-wrap">
    <edge-virtual-list k-if="found.length" items={found} itemHeight={64}>
      <template k-slot:item="{ item }">
        <div class="veg-row" :class="{ out: !item.available }">
          <span class="veg-icon" aria-hidden="true">{item.icon}</span>
          <div class="veg-info">
            <div class="veg-name">{item.name}</div>
            <div class="veg-stock"><i class="dot" :class="{ low: item.available < 10 }"></i>{item.available ? item.available + ' in stock' : 'Sold out'}</div>
          </div>
          <div k-if="qty(item)" class="veg-stepper">
            <button data-edge type="button" class="step" aria-label={'One less ' + item.name} @click="take(item)">−</button>
            <b class="qty">{qty(item)}</b>
            <button data-edge type="button" class="step" aria-label={'One more ' + item.name} @click="add(item)">+</button>
          </div>
          <edge-button k-else look="soft" icon="plus" square disabled={!item.available} aria-label={'Add ' + item.name} @click="add(item)"></edge-button>
          <strong class="veg-price">{money(item.price)}</strong>
        </div>
      </template>
    </edge-virtual-list>

    <div k-else class="empty">
      <span class="veg-icon big" aria-hidden="true">🧺</span>
      <edge-text weight={600}>Nothing matches “{query}”</edge-text>
      <edge-button k-if="query" look="soft" label="Show everything" @click="query = ''"></edge-button>
    </div>
    </div>
  </div>

  <div k-if="count" class="cart-bar edge-glass" role="status">
    <edge-badge value={count} soft tone="accent"></edge-badge>
    <div class="cart-copy"><b>{count} in your basket</b><span>{money(total)}</span></div>
    <edge-button look="soft" label="View" icon="chevron-up" @click="basket = true"></edge-button>
  </div>

  <edge-bottom-sheet k-model="basket" glass="thick" title="Your basket" subtitle={count + ' items · ' + money(total)}>
    <div class="lines">
      <div k-each="line in lines" k-key="line.id" class="veg-row">
        <span class="veg-icon" aria-hidden="true">{line.icon}</span>
        <div class="veg-info"><div class="veg-name">{line.name}</div><div class="veg-stock">{money(line.price)} each</div></div>
        <div class="veg-stepper">
          <button data-edge type="button" class="step" aria-label={'One less ' + line.name} @click="take(line)">−</button>
          <b class="qty">{line.qty}</b>
          <button data-edge type="button" class="step" aria-label={'One more ' + line.name} @click="add(line)">+</button>
        </div>
        <strong class="veg-price">{money(line.price * line.qty)}</strong>
      </div>
    </div>
    <template k-slot:footer>
      <edge-row gap={8}>
        <edge-button look="tonal" label="Clear" @click="cart = {}"></edge-button>
        <edge-button label={'Checkout · ' + money(total)} icon="check" class="grow" @click="checkout()"></edge-button>
      </edge-row>
    </template>
  </edge-bottom-sheet>
</view>

<style scoped>
.market { height: 100%; padding: 12px 12px 14px; gap: 10px; box-sizing: border-box; }
.market.carted { padding-bottom: 100px; }
.list-wrap { flex: 1; min-height: 0; }
.veg-row { display: flex; align-items: center; gap: 12px; width: 100%; height: 100%; padding: 0 4px; box-sizing: border-box; border-bottom: 1px solid var(--edge-border); }
.veg-row.out { opacity: .55; }
.veg-icon { flex: none; width: 34px; font-size: 24px; line-height: 1; text-align: center; }
.veg-icon.big { width: auto; font-size: 40px; }
.veg-info { flex: 1; min-width: 0; }
.veg-name { font-size: 15px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.veg-stock { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--edge-muted); }
.dot { width: 6px; height: 6px; border-radius: 50%; background: var(--edge-success); }
.dot.low { background: var(--edge-warning); }
.veg-row.out .dot { background: var(--edge-danger); }
.veg-price { flex: none; font-size: 15px; font-variant-numeric: tabular-nums; }
.veg-stepper { flex: none; display: inline-flex; align-items: center; gap: 2px; padding: 2px; border-radius: 999px; background: var(--edge-surface); }
.step { width: 32px; height: 32px; border: 0; border-radius: 999px; background: transparent; color: var(--edge-fg); font-size: 18px; font-weight: 700; line-height: 1; }
.step:active { background: var(--edge-press); }
.qty { min-width: 20px; text-align: center; font-size: 14px; font-variant-numeric: tabular-nums; }
.empty { display: grid; justify-items: center; gap: 10px; padding: 48px 0; text-align: center; }
.cart-bar { position: fixed; left: 12px; right: 12px; bottom: calc(var(--edge-bottom-height, 64px) + var(--edge-safe-bottom, 0px) + 12px); z-index: 40; display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 14px; border-radius: 20px; }
.cart-copy { flex: 1; min-width: 0; display: grid; gap: 1px; }
.cart-copy b { font-size: 14px; }
.cart-copy span { font-size: 12px; color: var(--edge-muted); }
.lines { display: grid; gap: 2px; max-height: 46vh; overflow-y: auto; }
.lines .veg-row { height: 58px; }
</style>
```

**ما يستحقّ الملاحظة.**

- `saved cart = {}` يحفظ السلة على الهاتف بعد إعادة التحميل؛ المفتاح معرّف العنصر والقيمة كميته، فـ«3 طماطم وجزرة واحدة» بيانات حقيقية لا عدّادًا.
- `action add` و`action take` يغيّران الكائن ويشغّلان الاهتزاز ويحترمان المخزون؛ و`derive count/total/lines` هي المواضع الوحيدة التي تُلخّص السلة.
- ارتفاع الصف **يساوي تمامًا** `itemHeight` (`height: 100%` داخل خلية القائمة)، وهذا ما يجعل القائمة الافتراضية سلسة؛ والبحث يرشّح `found`، والقائمة تقيس نفسها في المساحة المتبقية بين الشريطين.
- العدّاد يحلّ محل زر الإضافة بمجرد دخول العنصر إلى السلة، فيؤدي الصف الوظيفتين.
- شريط السلة `class="edge-glass"` ويقع فوق الشريط السفلي بـ`--edge-bottom-height` والمنطقة الآمنة، فلا يغطّي شريط الإيماءات في iOS ولا شريط التنقل في Android.
- السلة نفسها `edge-bottom-sheet` بـ`glass="thick"`؛ والدفع يستعمل `edge.say` و`edge.buzz`، والبحث الفارغ يعطي رجوعًا بلمسة واحدة.
- الأسعار تمرّ على `Intl.NumberFormat`، فيصحّ الرمز والفصل حتى على هاتف عربي.

---

## 10. الأيقونة وشاشة البداية المتحركة

### أيقونة التطبيق

يولّد الأمر التالي جميع مقاسات Android (بما فيها Adaptive Icons) وiOS من صورة PNG مقاس `1024×1024`:

```bash
kreft mobile:icons logo.png --bg "#0f172a"
```

### شاشة البداية الثابتة والمتحركة (PNG وGIF)

يعرض النظام أولًا شاشة البداية الأصلية، ثم تتسلّم منها شاشة `#edge-splash` المتحركة داخل `frontend/index.html` دون وميض وتختفي تلقائيًا عند جاهزية التطبيق (بحد أقصى 8 ثوانٍ حتى لا تعلق أبدًا):

```bash
# شاشة بداية ثابتة من صورة PNG مقاس 2732x2732
kreft mobile:splash splash.png --bg "#ffffff" --dark-bg "#09090b"

# شاشة بداية متحركة GIF بملء الشاشة (يُفضّل مقاس 1080x1920 فأعلى؛ و--full يملأ الشاشة لأي GIF)
kreft mobile:splash frontend/splash.gif --full --bg "#04165c" --duration 1600
```

**أين تُحفظ أصول شاشة البداية؟**
- الشعار المتحرك الافتراضي: `frontend/logo-mark.svg` (داخل `<div id="edge-splash" data-anim="pulse" data-web="false">` في `frontend/index.html`).
- ملف GIF المتحرك: `frontend/splash.gif` (يُنسخ إلى `dist/splash.gif` عند البناء).
- صورة PNG الثابتة: `assets/splash.png` و`assets/splash-dark.png` (تُحوَّل تلقائيًا إلى `android/app/src/main/res/drawable*/` و`ios/App/App/Assets.xcassets/Splash.imageset/`).

ويمكنك التحكم بها برمجيًا (اجعل لون الخلفية `--edge-splash-bg` مطابقًا للشاشة الأصلية لمنع الوميض):

```js
Kreftjs.native.splash.set({ minTime: 1500, anim: 'zoom' }) // pulse | zoom | rise | none
Kreftjs.native.splash.hide()
```

---

## 11. الميزات الأصلية والإضافات (`Kreftjs.native`)

يعمل الجسر `Kreftjs.native.*` على Android وiOS (عبر Capacitor) وعلى Electron وعلى المتصفح (ببدائل ويب معقولة)، وكل استدعاء يعيد Promise ولا ينهار برسالة "غير مدعوم"؛ مما يتيح لك بناء واختبار تطبيقك بالكامل في المتصفح أولًا.

| المجال | الدوال والقدرات الرئيسية |
|---|---|
| **المنصة والاتجاه** | `native.platform()` (`android` \| `ios` \| `electron` \| `web`)، `setDir()`، `dir()`، `isRtl()` |
| **الجهاز والشاشة** | `device.info()`، `device.battery()`، `device.language()`، `display.info()`، `safeArea()` |
| **الاهتزاز والحوارات** | `haptics.impact('light')`، `haptics.notification('success')`، `dialog.alert/confirm/prompt/actionSheet/toast` |
| **النظام والأحداث** | `system.share()`، `system.copy()`، `system.network()`، `system.openUrl()` (`http/https/mailto/tel/sms` فقط)، `system.statusBar()`، `on('pause'\|'resume'\|'network'\|'dirchange')`، `pushBack(fn)` |
| **الملفات والأصول** | `file.browse()`، `file.pick()`، `file.read()`، `file.write()`، `file.save()`، `file.list()`، `file.remove()`، `asset('img/logo.png')` |
| **الموقع والخرائط** | `position.get()`، `position.watch(fn)`، `map.open()`، `map.directions()`، `map.distance()` |
| **المتصفح والشبكة** | `browser.open()`، `browser.close()`، `api.configure/setToken/get/post/patch/delete` |
| **البيانات والأمان** | `db.migrate/query/execute` (أو `sqlite`)، `secure.set/get/remove/keys/clear` |
| **الأذونات والإضافات** | `permissions.check/request/ensure`، `camera`، `biometrics`، `scanner`، `notifications`، `plugin(name, method, opts)` |

### المتصفح داخل التطبيق (`Kreftjs.native.browser`)

```js
// Chrome Custom Tabs على Android وSFSafariViewController على iOS
await Kreftjs.native.browser.open('https://kreftjs.com', { toolbarColor: '#0f172a' })

// نافذة مدمجة داخل التطبيق (للصفحات التي لا تمنع iframe بـ X-Frame-Options)
await Kreftjs.native.browser.open('https://example.com', { title: 'مثال', embed: true })
await Kreftjs.native.browser.close()
```

### عميل الشبكة الأصلي وخدمات BaaS (`Kreftjs.native.api`)

يستخدم `CapacitorHttp` الأصلي على الهاتف (لتجاوز قيود CORS) ويتراجع تلقائيًا إلى `fetch` في المتصفح:

```js
Kreftjs.native.api.configure({ baseUrl: 'https://api.example.com', timeout: 15000 })
await Kreftjs.native.api.setToken('your-jwt-token')
const tasks = await Kreftjs.native.api.get('/tasks', { params: { page: 1 } })
await Kreftjs.native.api.post('/tasks', { title: 'إطلاق النسخة الأولى' })
```

ولربط تطبيقك بخدمات **Supabase أو Firebase أو PocketBase أو Appwrite أو Nhost أو Convex أو Directus** بأمر واحد (تستخدم `Kreftjs.native.api` و`Kreftjs.native.secure` تلقائيًا بلا حزم npm إضافية):

```bash
kreft add supabase      # frontend/lib/supabase.js
kreft add firebase      # frontend/lib/firebase.js
kreft add pocketbase    # frontend/lib/pocketbase.js
kreft add appwrite      # frontend/lib/appwrite.js
kreft add nhost         # frontend/lib/nhost.js
kreft add convex        # frontend/lib/convex.js
kreft add directus      # frontend/lib/directus.js
```

### قاعدة SQLite المحلية والترحيل التلقائي (`Kreftjs.native.db`)

تحفظ البيانات على الهاتف وتنفّذ الترحيلات **مرة واحدة فقط** عند أول تشغيل (مسجّلة في `_kreft_migrations`). وإذا لم تستجب الإضافة الأصلية خلال نحو 2.5 ثانية يتراجع الجسر تلقائيًا للتخزين المحلي الدائم مع تحذير حتى لا يتجمّد التطبيق أبدًا:

```js
await Kreftjs.native.db.migrate([
  { id: '001_notes', up: 'CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, created_at TEXT)' },
])
await Kreftjs.native.db.execute('INSERT INTO notes (title, created_at) VALUES (?, ?)', ['مرحبًا!', new Date().toISOString()])
const rows = await Kreftjs.native.db.query('SELECT * FROM notes ORDER BY id DESC')
```

### الخرائط والاتجاهات (`<edge-map>` و`Kreftjs.native.map`)

خريطة تفاعلية بلا مفتاح API (تعتمد على OpenStreetMap افتراضيًا، أو `provider="google"`):

```html
<edge-map lat={2.0469} lng={45.3182} zoom={14} label="مقديشو" height={260}></edge-map>
```

```js
await Kreftjs.native.map.open({ lat: 2.0469, lng: 45.3182, label: 'المكتب' })
await Kreftjs.native.map.directions({ toLat: 2.0469, toLng: 45.3182, mode: 'driving' })
const d = Kreftjs.native.map.distance({ lat: 2.0469, lng: 45.3182 }, { lat: 2.0371, lng: 45.3438 })
```

### تثبيت الإضافات الأصلية وتخصيصها (`mobile:plugin`)

```bash
kreft mobile:plugin list
kreft mobile:plugin camera        # الكاميرا واختيار الصور
kreft mobile:plugin biometrics    # البصمة وFace ID
kreft mobile:plugin scanner       # ماسح QR والباركود
kreft mobile:plugin notifications # الإشعارات المحلية
kreft mobile:plugin push          # إشعارات الدفع Push
kreft mobile:plugin secure        # التخزين الآمن
kreft mobile:plugin sqlite        # قاعدة SQLite الأصلية
kreft mobile:plugin maps          # خرائط Google الأصلية
```

أمثلة عملية لاستخدام الإضافات والأذونات:

```js
// 1. الكاميرا مع فحص الإذن تلقائيًا
if (await Kreftjs.native.permissions.ensure('camera', 'نحتاج الكاميرا لتصوير الفواتير.')) {
  const shot = await Kreftjs.native.camera.takePhoto()
  if (shot && shot.dataUrl) previewSrc = shot.dataUrl
}

// 2. البصمة أو Face ID
const check = await Kreftjs.native.biometrics.verify({ reason: 'تأكيد العملية' })
if (check && check.verified) proceed()

// 3. ماسح QR والباركود
const code = await Kreftjs.native.scanner.scan()
if (code && code.value) toast('الرمز: ' + code.value)

// 4. إشعار محلي بعد 5 ثوانٍ
await Kreftjs.native.notifications.requestPermission()
await Kreftjs.native.notifications.schedule({ title: 'تذكير', body: 'راجع مهامك اليوم', delayMs: 5000 })
```

- **ضبط الإضافات في `capacitor.config.json`:** عدّل قسم `"plugins"` (مثل `SplashScreen` و`Keyboard`).
- **أي إضافة Capacitor خارجية:** ثبّتها (`npm install @capacitor/clipboard && npx cap sync`) ثم استدعِها بأمان عبر `await Kreftjs.native.plugin('Clipboard', 'read')` (تُرجع `null` في المتصفح دون أخطاء).
- **نصوص الأذونات:** يضيف `kreft mobile:plugin` الأذونات تلقائيًا في `AndroidManifest.xml` و`ios/App/App/Info.plist` دون استبدال نصوصك المخصصة. على iOS تحتاج الكاميرا والموقع والصور وصفًا واضحًا في `Info.plist`.

---

## 12. أمثلة عملية كاملة

### مثال سريع: قائمة مهام محفوظة (`pages/Tasks.kreft`)

صفحة `pages/Tasks.kreft` (أضف مسارها في `routes/web.kreft`). تجمع حقل إدخال وزرًا وقائمة وحوار تأكيد واهتزازًا وإشعارًا عابرًا، وتُحفظ تلقائيًا (`saved`):

```html
use edge

saved tasks = []
state text = ''

action add() {
  const title = text.trim()
  if (!title) return
  tasks = [{ id: Date.now(), title }, ...tasks]
  text = ''
  Kreftjs.native.haptics.notification('success')
  Kreftjs.native.dialog.toast('أُضيفت المهمة', { tone: 'success' })
}

action remove(task) {
  Kreftjs.native.dialog
    .confirm('حذف «' + task.title + '»؟', { ok: 'حذف', cancel: 'إلغاء', danger: true })
    .then((yes) => { if (yes) tasks = tasks.filter((t) => t.id !== task.id) })
}

on ready { edge.setTop({ title: 'مهامي', center: true }) }

<view>
  <section class="page">
    <edge-text-input k-model="text" placeholder="مهمة جديدة" icon="plus" @enter="add()"></edge-text-input>
    <edge-button label="أضف" icon="check" full @click="add()"></edge-button>
    <edge-text k-if="tasks.length === 0" muted>لا مهام بعد.</edge-text>
    <edge-list items={tasks} inset @select="remove($event)"></edge-list>
  </section>
</view>

<style scoped>
.page { display: flex; flex-direction: column; gap: 12px; padding: 16px; }
</style>
```

### دليل خطوة بخطوة: تطبيق ملاحظات يعمل 100% دون إنترنت

لنبني تطبيق **ملاحظات شخصي** يعمل بالكامل على الجهاز مع تسجيل دخول لمستخدم واحد، وقاعدة SQLite محلية، وشاشة بداية GIF:

#### الخطوة 1: إنشاء المشروع

```bash
kreft new my-notes --mobile --offline --empty --auth
cd my-notes
npm install
```

تحصل فورًا على تطبيق بلا خادم فيه `frontend/offline-auth.js`، وشريط سفلي عائم (`Home` و`Account` و`Back`)، وشاشة حساب ولوحة تحكم مدمجة في `frontend/pages/Dashboard.kreft`.

#### الخطوة 2: الملفات الخمسة التي يعمل عليها المطور

| الملف | ماذا تعدّل فيه |
|---|---|
| `frontend/routes/web.kreft` | تسجيل الصفحات والمعاملات (`/notes/:id`) وحماية المسارات |
| `frontend/layouts/mobile.kreft` | تخصيص الشريط العلوي وأزرار الشريط السفلي والألوان وRTL |
| `frontend/pages/Home.kreft` | الشاشة الرئيسية (الإضافة والعرض والانتقال للتفاصيل) |
| `frontend/pages/NoteDetail.kreft` | شاشة تعديل وحذف ملاحظة واحدة |
| `frontend/pages/Dashboard.kreft` | شاشة الحساب ولوحة التحكم المدمجة (`Overview` و`Profile` و`Security`) |

**أ. المسارات (`frontend/routes/web.kreft`):**

```js
Route.view('/', 'pages/Home.kreft').name('home').title('ملاحظاتي').layout('mobile')
Route.view('/notes/:id', 'pages/NoteDetail.kreft').name('notes.show').title('تعديل ملاحظة').layout('mobile')

Route.middleware('auth').group(() => {
  Route.view('/dashboard', 'pages/Dashboard.kreft').name('dashboard').title('الحساب').layout('mobile')
})

Route.layout('mobile').group(() => {
  Route.view('/login', 'pages/auth/Login.kreft').name('login').title('تسجيل الدخول')
  Route.view('/register', 'pages/auth/Register.kreft').name('register').title('إنشاء حساب')
})
```

**ب. أزرار الشريط السفلي (`frontend/layouts/mobile.kreft` داخل `base`):**

```js
bottom: {
  items: [
    { label: 'Home', icon: 'home', to: '/' },
    { label: 'Account', icon: 'user', to: '/dashboard', auth: true },
    { label: 'Sign in', icon: 'lock', to: '/login', guest: true },
    { id: 'back', label: 'Back', icon: 'back', onTap: goBackTap },
  ],
  labels: 'always',
  indicator: 'pill',
  activeColor: '#fb5f02',
  glass: true,
  floating: true, blur: true, border: true,
},
```

التطبيق الجديد يلبس زجاج Apple أصلًا على الشريطين والدرج؛ و`glass: false` (أو `edge.setGlass(false)`) يطفئه، و`edge.setGlass('thin' | 'thick')` يغيّر ثقله.

**ج. الشاشة الرئيسية (`frontend/pages/Home.kreft`):**

```html
use edge

state title = ''
state notes = []
state ready = false

const MIGRATIONS = [
  { id: '001_notes', up: 'CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, body TEXT, created_at TEXT)' },
]

async function loadNotes() {
  notes = await Kreftjs.native.db.query('SELECT id, title, body, created_at FROM notes ORDER BY id DESC')
}

action addNote() {
  const text = title.trim()
  if (!text) return
  title = ''
  await Kreftjs.native.db.execute('INSERT INTO notes (title, body, created_at) VALUES (?, ?, ?)', [text, '', new Date().toISOString()])
  await loadNotes()
  if (Kreftjs.native) {
    Kreftjs.native.haptics.notification('success')
    Kreftjs.native.dialog.toast('تم حفظ الملاحظة', { tone: 'success' })
  }
}

action openNote(item) { $router.go('/notes/' + item.id) }

on ready {
  edge.setTop({ title: 'ملاحظاتي' })
  await Kreftjs.native.db.migrate(MIGRATIONS)
  await loadNotes()
  ready = true
}

<view>
  <div class="edge-page">
    <div class="edge-card">
      <edge-row gap={8}>
        <edge-text-input k-model="title" placeholder="اكتب ملاحظة سريعة…" @enter="addNote()"></edge-text-input>
        <edge-button label="إضافة" icon="plus" @click="addNote()"></edge-button>
      </edge-row>
    </div>

    <edge-list k-if="notes.length" inset margin={0}
      items={notes.map((n) => ({ id: n.id, title: n.title, subtitle: n.body || 'اضغط للتعديل', icon: 'file-text' }))}
      @select="openNote($event)"></edge-list>
    <p k-elif="ready" class="empty">لا توجد ملاحظات بعد. أضف أول ملاحظة أعلاه — ستُحفظ في SQLite على هاتفك.</p>
  </div>
</view>

<style scoped>
.empty { text-align: center; font-size: 14px; color: var(--edge-muted); margin: 12px 0; }
</style>
```

**د. شاشة التفاصيل والتعديل (`frontend/pages/NoteDetail.kreft`):**

```html
use edge

prop id = ''
state title = ''
state body = ''

on ready {
  edge.setTop({ title: 'تعديل الملاحظة' })
  const rows = await Kreftjs.native.db.query('SELECT id, title, body FROM notes WHERE id = ?', [Number(id)])
  if (rows[0]) { title = rows[0].title || ''; body = rows[0].body || '' }
}

action saveNote() {
  if (!title.trim()) return
  await Kreftjs.native.db.execute('UPDATE notes SET title = ?, body = ? WHERE id = ?', [title.trim(), body, Number(id)])
  if (Kreftjs.native) Kreftjs.native.dialog.toast('تم حفظ التعديلات', { tone: 'success' })
  $router.back()
}

action deleteNote() {
  const yes = await Kreftjs.native.dialog.confirm('حذف هذه الملاحظة؟', { ok: 'حذف', cancel: 'إلغاء', danger: true })
  if (!yes) return
  await Kreftjs.native.db.execute('DELETE FROM notes WHERE id = ?', [Number(id)])
  $router.replace('/')
}

<view>
  <div class="edge-page">
    <div class="edge-card detail">
      <edge-text-input k-model="title" label="العنوان" placeholder="عنوان الملاحظة"></edge-text-input>
      <textarea class="area" k-model="body" rows="6" placeholder="اكتب التفاصيل…"></textarea>
      <edge-button label="حفظ التعديلات" icon="check" full @click="saveNote()"></edge-button>
      <edge-button label="حذف الملاحظة" icon="trash" tone="danger" variant="soft" full @click="deleteNote()"></edge-button>
    </div>
  </div>
</view>

<style scoped>
.detail { display: flex; flex-direction: column; gap: 12px; }
.area { width: 100%; box-sizing: border-box; padding: 12px; font-size: 16px; border-radius: 12px; border: 1px solid var(--edge-border); background: var(--edge-bg); color: var(--edge-fg); font-family: inherit; }
</style>
```

#### الخطوة 3: الأيقونة وشاشة البداية والتشغيل

```bash
kreft mobile:icons logo.png --bg "#04165c"
kreft mobile:splash frontend/splash.gif --full --bg "#04165c" --duration 1600
kreft mobile:preview          # معاينة بـ QR عبر Wi-Fi
kreft mobile:run --android    # تشغيل على المحاكي أو الهاتف
```

> **مثال كامل بالخرائط:** لبناء تطبيق «أماكني» (خريطة تفتح على موقعك، وحفظ الأماكن في SQLite، والاتجاهات، والحذف) خطوة بخطوة، راجع الفصل الثامن والعشرين (تطبيق هاتف بسيط بالخرائط).

---

## 13. النشر على Google Play وApp Store

### الطريقة المختصرة: أمر `kreft mobile:release`

أمر واحد يبني الحزم الموقّعة والجاهزة للرفع إلى المتاجر (ويفعّل تقليص R8/ProGuard على Android تلقائيًا، ومع `--obfuscate` يشوّش ملفات JS المبنية):

```bash
# أول إصدار Android: ينشئ مفتاح التوقيع ويبني .apk و.aab موقّعين
kreft mobile:release --android --api-url https://api.your-site.com --create-keystore

# كل إصدار لاحق: يرفع رقم البناء تلقائيًا (--bump) دون المساس بالمفتاح
kreft mobile:release --android --api-url https://api.your-site.com --bump --obfuscate

# إصدار iOS على Mac مع Xcode (يتطلب Apple Team ID)
kreft mobile:release --ios --team ABCDE12345 --api-url https://api.your-site.com --obfuscate

# إصدار HarmonyOS مع DevEco Studio
kreft mobile:release --harmony --api-url https://api.your-site.com

# معاينة الخطوات دون تعديل أي ملف (اختياري)
kreft mobile:release --android --api-url https://api.your-site.com --dry-run
```

- **المخرجات:** تُحفظ في `release/android/` (`.apk` و`.aab` مع التحقق من التوقيع عبر `apksigner` وبصمة SHA-256)، و`release/ios/` (`.ipa`)، و`release/harmony/` (`.hap` و`.app`). مجلد `release/` خارج git تلقائيًا.
- **مفتاح التوقيع:** ينشئ `--create-keystore` المفتاح مرة واحدة بكلمة سر عشوائية في `android/keystore.properties` ولا يستبدل مفتاحًا موجودًا أبدًا. **انسخ ملف المفتاح و`keystore.properties` إلى مكان آمن خارج المشروع**؛ ففقدانهما يمنع تحديث التطبيق على Google Play.

### لماذا `--api-url`؟ ومتى لا تحتاجه؟

يرفض أمر الإصدار العناوين غير الصالحة للنشر (`http://` و`localhost` و`10.0.2.2`) حتى لا تُشحن نسخة اختبار بالخطأ. ويمكنك الاستغناء عن كتابة الوسيط في حالتين:
- إذا وضعت `PUBLIC_API_URL=https://api.your-site.com` في `.env` مرة واحدة.
- إذا كان تطبيقك يعمل دون خادم (`--offline` أو صفحات محلية فقط)؛ عندها مرّر `--no-api-url`.
- أما مع `kreft mobile:run` و`kreft mobile:dev` فلا تحتاجه، لأنهما للتطوير ويضبطان العنوان تلقائيًا.

### الخطوات اليدوية (Android Studio وXcode)

1. **معرّف التطبيق قبل أول بناء:** غيّر `com.example.<الاسم>` إلى معرّفك الحقيقي (`com.yourcompany.myapp`) في `capacitor.config.json` **قبل** أول `kreft mobile:build`.
2. **الأيقونة وشاشة البداية:** نفّذ `kreft mobile:icons` و`kreft mobile:splash`.
3. **أرقام الإصدار:** في Android حدّث `versionCode` و`versionName` في `android/app/build.gradle`، وفي iOS حدّث *Version* و*Build* في Xcode.
4. **Android Studio:** نفّذ `kreft mobile:open --android` ثم *Build ← Generate Signed App Bundle / APK* وارفع ملف `.aab` في Google Play Console.
5. **Xcode (iOS):** نفّذ `kreft mobile:open --ios`، اختر فريقك (يتطلب حساب Apple Developer مدفوعًا) ثم *Product ← Archive* ثم *Distribute App*.
6. **قبل الرفع:** جرّب على هاتف حقيقي، وتأكد من السماح لتطبيقك عبر CORS على الخادم، واكتب سياسة الخصوصية، واطلب الأذونات التي تستعملها فقط.

---

## 14. الأمان في تطبيقات الموبايل

- **كل ما داخل حزمة التطبيق قابل للقراءة:** الكود والملفات وكل متغيّر يبدأ بـ `PUBLIC_`. أبقِ مفاتيح الخدمات السرية وكلمات المرور على الخادم دائمًا.
- استخدم رموز API (Bearer Tokens) واحفظها في التخزين الآمن (`Kreftjs.native.secure`)، واستعمل `https://` لكل اتصال.
- يعرض `<edge-web-view>` روابط `http(s)` والروابط النسبية فقط داخل صندوق رمل (sandbox) معزول عن بيانات تطبيقك.
- لا تشغّل `--host 0.0.0.0` أو `--lan` على شبكة Wi-Fi عامة.

---

## 15. استكشاف الأخطاء

| المشكلة | السبب والحل |
|---|---|
| `android/keystore.properties or android/upload-keystore.jks already exists` | مرّرت `--create-keystore` مرة ثانية وهو لا يستبدل مفتاحك أبدًا. للإصدارات اللاحقة احذفه واستعمل `--bump`: `kreft mobile:release --android --api-url https://… --bump`. |
| `invalid source release: 21` أو `Unsupported class file major version 69` | Gradle يعمل على Java أقدم من 21 أو أحدث من 23. استعمل Java 21 (أوامر `kreft mobile:*` تضبط `org.gradle.java.home` تلقائيًا في `android/gradle.properties`). |
| الهاتف يعرض «Webpage not available» (`net::ERR_CONNECTION_…`) | الهاتف لا يصل إلى حاسوبك (بيانات الجوال أو شبكة Wi-Fi مختلفة). وصّل الهاتف بكابل USB وفعّل *USB debugging* ليعمل `kreft mobile:dev` عبر `adb reverse` بلا Wi-Fi، أو ضع الهاتف على شبكة Wi-Fi نفسها. |
| شاشة بيضاء والخطأ `ReferenceError: Kreftjs is not defined` | لم يبدأ `kreftjs.js` لأن متصفح النظام قديم جدًا. حدّث **Android System WebView** و**Chrome** من Play Store. صندوق الأخطاء في التطوير يعرض كل الأخطاء **والأول هو السبب**. وفي تطبيق أُنشئ بنسخة أقدم حدّث النواة بـ `kreft update --core`. |
| `This folder is not a Kreft app` | شغّلت الأمر خارج مجلد تطبيقك. ادخل مجلد التطبيق (`cd my-app`) أو مرّر `--app /مسار/تطبيقك`. |
| `Capacitor is not installed` | شغّل `npm install` داخل مجلد التطبيق. |
| لا يُفتح شيء بعد `mobile:build` | هذا الأمر يبني ويزامن فقط؛ استعمل `kreft mobile:run --android` أو `kreft mobile:dev`. |
| البيانات أو تسجيل الدخول يفشلان على الهاتف | التطبيق يتصل بعنوان لا يصل إليه الهاتف. أعد البناء بـ `--api-url` وراجع جدول عناوين الخادم. |
| المحتوى متداخل مع شريط الحالة | في Android 15+ أضف `android.adjustMarginsForEdgeToEdge: "force"` إلى `capacitor.config.json` (موجود تلقائيًا في المشاريع الجديدة). |
| الهاتف يعرض نسخة قديمة بعد البناء | Service Worker قديم مخزّن على الجهاز؛ امسح بيانات التطبيق مرة واحدة (`adb shell pm clear com.example.yourapp`). |
| `kreft --version` يعرض نسخة قديمة | حدّث الأداة العالمية: `npm install -g kreftjs@latest`. |

---

## 16. ما الذي جُرّب فعلًا؟

نذكر بصراحة ما تحقّقنا منه عمليًا وما لم نتحقق منه بعد:

- **جُرّب على محاكي Android:** بناء نسخة debug وتشغيلها، والإضافات الأصلية (معلومات الجهاز والشبكة)، وشاشة البداية المتحركة، والأشرطة الثابتة وتخصيصها، وأحداث اللمس، و`kreft mobile:run`، والإعادة الحية بـ `kreft mobile:dev` (ظهور التعديل خلال ثانيتين دون إعادة بناء).
- **جُرّب في بناء الإصدار لـ Android:** نُفّذ `kreft mobile:release --android` على macOS في مشروع جديد؛ فأُنشئ المفتاح، وأُضيف التوقيع، ورُفع `versionCode`، وخرج `.apk` و`.aab` موقّعان وتحقّق `apksigner` من التوقيع.
- **لم يُجرَّب:** محاكي iOS وXcode (لا يتوفران في بيئة الاختبار)، وبناء iOS وHarmonyOS في `kreft mobile:release` (أوامرهما تُعرض بـ `--dry-run` وتغطيها اختبارات آلية)، والرفع الفعلي إلى المتاجر.

---

## 17. Kreft Mobile مقارنة بـ NativePHP Mobile

يسأل كثير من مطوّري Laravel عن الفرق بين **Kreft Mobile** (إصدار `0.1.19`) و**NativePHP for Mobile** (v3/v4). كلاهما يبني تطبيقات iOS وAndroid، لكن بفلسفة معمارية مختلفة:

| المعيار | NativePHP Mobile (v3/v4) | Kreft Mobile (`0.1.19`) |
|---|---|---|
| **لغة التطبيق** | PHP / Laravel + Blade (`<native:…>`) | JavaScript / TypeScript + `.kreft` |
| **محرّك الواجهة** | عناصر نظام أصلية (SwiftUI / Compose) عبر EDGE وSuperNative | HTML/CSS داخل Capacitor WebView مع 44 مكوّن `<edge-*>` |
| **الخلفية (Backend)** | تعمل **على الجهاز**: Laravel كامل + PHP 8.4 + SQLite بلا خادم | على خادم Node/Bun عبر API، أو **100% دون إنترنت على SQLite** (`--offline`) |
| **العمل دون إنترنت** | كامل افتراضيًا (التطبيق كله على الهاتف) | الواجهة تعمل + SQLite محلية (`Kreftjs.native.db`) + مصادقة محلية اختيارية (`--offline --auth`) |
| **إعادة استخدام الويب وسطح المكتب** | محدودة (الواجهة تُكتب منفصلة لـ Blade/EDGE) | عالية جدًا: الشيفرة نفسها للويب وسطح المكتب (Tauri/Electron) والهاتف والتلفاز |
| **مكتبة المكوّنات** | عناصر EDGE الأصلية وSuperNative | 44 مكوّن `<edge-*>` مع تسجيل تلقائي وحذف غير المستخدم عند البناء، وتكيّف تلقائي للتابلت والطي |
| **أدوات المعاينة والبناء** | `native:install/run` وتطبيق Jump للمعاينة دون Xcode/Gradle | `kreft new --mobile [--empty\|--offline]` و`mobile:preview` (بـ QR عبر Wi-Fi دون Xcode أو Android Studio) و`mobile:dev/run/build/release/plugin/icons/splash` |
| **الوصول للأجهزة** | جسر Swift/Kotlin إلى PHP | `Kreftjs.native.*` (كاميرا، ماسح QR، بصمة/Face ID، ملفات، GPS، خرائط، إشعارات، SQLite، مشاركة) |
| **الأداء** | أقرب للأصلي خصوصًا مع SuperNative | سلس جدًا عمليًا، مع طبيعة WebView في القوائم والانتقالات الضخمة |
| **المنظومة** | منظومة Laravel الكاملة (Eloquent، الطوابير، الحزم) | منظومة Node/npm وBun وVite وTypeScript وTailwind/DaisyUI |

**متى تختار أيًّا منهما؟**
- **اختر NativePHP Mobile** لفريق PHP/Laravel يريد عناصر النظام الأصلية وتنفيذ Laravel بالكامل على الهاتف دون خادم.
- **اختر Kreft Mobile** لفريق JS/TS/Node/Bun يريد **موقعًا + هاتفًا + سطح مكتب** من شيفرة واحدة، مع خيار الخادم المركزي أو العمل 100% دون إنترنت (`--offline`) وأدوات CLI جاهزة من الإنشاء حتى التوقيع.

---

## 18. تمارين

1. أنشئ تطبيقًا بـ `kreft new notes --mobile` وشغّله بـ `kreft mobile:run --android`، ثم خصّص ألوان الشريط العلوي عبر `edge.setup` أو `kreft publish theme`.
2. أضف زرًا في الشريط العلوي (`edge.setTop({ right: [...] })`) يشارك نص مهمة عبر `Kreftjs.native.system.share`.
3. بدّل اتجاه التطبيق حيًّا بين العربية والإنجليزية عبر `Kreftjs.native.setDir('rtl')` و`setDir('ltr')` وراقب انعكاس الشريطين والأيقونات والدرج.
4. غيّر حركة شاشة البداية إلى `zoom` وزد `minTime`، ثم أعد التشغيل بـ `kreft mobile:run` وراقبها.
5. شغّل `kreft mobile:dev --android`، عدّل نصًا في الصفحة، وراقب ظهوره في المحاكي خلال ثوانٍ دون إعادة بناء.
6. ضع معرّفك الخاص في `capacitor.config.json` وجرّب بناء نسخة موقّعة لـ Android بأمر `kreft mobile:release --android --dry-run`.
