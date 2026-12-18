# دليل إضافات المتصفح في KreftJS (Chrome وEdge وFirefox)

![](images/browsers/chrome.svg) **Chrome** · ![](images/browsers/edge.svg) **Edge** · ![](images/browsers/firefox.svg) **Firefox**

> **الإصدار:** `kreftjs 0.1.19` · اصنع إضافة متصفح من تطبيق Kreft. النسخة الإنجليزية: [EXTENSION.md](EXTENSION.md). ملف Word: `book/kreft-extension-ar.docx` (`npm run book:extension`).

النافذة المنبثقة (popup) التي تُفتح من شريط الأدوات، وصفحة الخيارات (options)، واللوحة الجانبية (side panel): كلها صفحات
من تطبيقك، تكتبها بملفات `.kreft` مثل أي صفحة أخرى. وبأمر بناء واحد تحصل على إضافة Manifest V3 لـ Chrome وEdge، وأخرى
لـ Firefox، مع ملفات zip جاهزة لرفعها إلى المتاجر.

### الفهرس

1. [البداية السريعة](#1-البداية-السريعة)
2. [ما تحتاج إليه](#2-ما-تحتاج-إليه)
3. [الملفات](#3-الملفات)
4. [كيف تصبح صفحة التطبيق صفحة في الإضافة](#4-كيف-تصبح-صفحة-التطبيق-صفحة-في-الإضافة)
5. [كتابة الصفحات](#5-كتابة-الصفحات)
6. [حفظ البيانات: storage.local وsaved](#6-حفظ-البيانات-storagelocal-وsaved)
7. [الخلفية (background)](#7-الخلفية-background)
8. [التواصل بين النافذة المنبثقة والخلفية](#8-التواصل-بين-النافذة-المنبثقة-والخلفية)
9. [إضافة صفحة: لوحة جانبية](#9-إضافة-صفحة-لوحة-جانبية)
10. [سكربتات المحتوى (content scripts)](#10-سكربتات-المحتوى-content-scripts)
11. [الاتصال بخادمك](#11-الاتصال-بخادمك)
12. [البناء والتحميل وإعادة التحميل](#12-البناء-والتحميل-وإعادة-التحميل)
13. [ما يتحقق منه البناء](#13-ما-يتحقق-منه-البناء)
14. [الفروق بين Chrome وEdge وFirefox](#14-الفروق-بين-chrome-وedge-وfirefox)
15. [النشر في المتاجر](#15-النشر-في-المتاجر)
16. [حل المشكلات](#16-حل-المشكلات)
17. [الأوامر](#17-الأوامر)
18. [ما اختُبر وما لم يُختبر بعد](#18-ما-اختبر-وما-لم-يختبر-بعد)

---

![بناء واحد وثلاثة متصفحات: صفحات .kreft ثم أمر البناء ثم مجلدات Manifest V3 لـ Chrome وEdge وFirefox](images-ar/diagrams/extension-flow.png)

## 1. البداية السريعة

داخل مشروع Kreft:

```bash
kreft add extension          # أو: kreft extension:init
kreft dev                    # اعمل على الصفحتين /popup و/options في المتصفح
kreft extension:build        # ينتج dist-extension/chrome (لـ Chrome وEdge) وdist-extension/firefox
```

ثم حمّل الإضافة في Chrome:

1. افتح `chrome://extensions`.
2. فعّل **Developer mode** (وضع المطوّر) في أعلى اليمين.
3. اضغط **Load unpacked** (تحميل إضافة غير مضغوطة) واختر المجلد `dist-extension/chrome`.
4. اضغط أيقونة قطعة الأحجية في شريط الأدوات وثبّت الإضافة، ثم اضغط عليها: تُفتح النافذة المنبثقة.

افتح **Options** (الخيارات) بالنقر بزر الفأرة الأيمن على أيقونة الإضافة، وغيّر عبارة الترحيب واحفظها، ثم افتح النافذة
المنبثقة من جديد: ستظهر العبارة الجديدة.

## 2. ما تحتاج إليه

- Node.js، ومشروع Kreft (`kreft new my-extension`).
- Chrome أو Edge أو Firefox لتحميل الإضافة.
- حساب في المتجر فقط عند النشر (انظر [النشر في المتاجر](#15-النشر-في-المتاجر)).

لا تحتاج إلى Android Studio ولا Xcode ولا Rust: الإضافة هي التطبيق المبني مع ملف البيان (manifest).

## 3. الملفات

يكتب `kreft add extension` هذه الملفات. ولا يستبدل أي ملف موجود، فيمكنك تشغيله مرة أخرى دون خوف.

| الملف | ما هو |
|---|---|
| `extension/manifest.json` | ملف بيان الإضافة، وأنت من يعدّله: الاسم والوصف والصلاحيات والنافذة المنبثقة وصفحة الخيارات والخلفية. إن تركت `version` فارغًا أخذه البناء من `package.json`. |
| `extension/pages.json` | أي مسار تفتحه كل صفحة من صفحات الإضافة: `{ "popup.html": "/popup", "options.html": "/options" }`. |
| `extension/background.js` | الخلفية. JavaScript عادية تُنسخ كما هي (لا تُبنى). |
| `extension/icon.png` | الأيقونة، منسوخة من `build/icon.png` (أو شعار Kreft إن لم يكن للمشروع أيقونة). |
| `frontend/pages/Popup.kreft` | النافذة المنبثقة: تعرض عبارة الترحيب وعنوان التبويب الذي أنت فيه وعدّادًا. |
| `frontend/pages/Options.kreft` | صفحة الخيارات: تحفظ عبارة الترحيب في `storage.local`. |

ويغيّر أيضًا ثلاثة ملفات:

| الملف | التغيير |
|---|---|
| `frontend/routes/web.kreft` | المساران `/popup` و`/options`، بلا تخطيط (layout). |
| `frontend/index.html` | يحصل الموجّه (router) على `mode: /^https?:$/.test(location.protocol) ? 'history' : 'hash'`: تستخدم الإضافة عناوين `#/…` ويحتفظ الموقع بعناوينه العادية. الموجّه الذي له `mode` من قبل يُترك كما هو. |
| `package.json`، `.gitignore` | السكربت `npm run extension:build`، و`/dist-extension/` في `.gitignore`. |

ملف البيان الأولي:

```json
{
  "manifest_version": 3,
  "name": "My Extension",
  "description": "My Extension, made with Kreft.",
  "icons": { "128": "icon.png" },
  "action": { "default_title": "My Extension", "default_popup": "popup.html", "default_icon": "icon.png" },
  "options_ui": { "page": "options.html", "open_in_tab": true },
  "background": { "service_worker": "background.js" },
  "permissions": ["storage", "activeTab"],
  "browser_specific_settings": { "gecko": { "id": "my-extension@example.com", "strict_min_version": "109.0" } }
}
```

وكل ملف آخر تضعه في `extension/` (أيقونات إضافية، سكربتات محتوى، مجلد `_locales/`) يُنسخ إلى الإضافة كما هو.

## 4. كيف تصبح صفحة التطبيق صفحة في الإضافة

ليس للإضافة خادم ويب. صفحاتها ملفات: `popup.html` و`options.html`. أما تطبيق Kreft فله ملف `index.html` واحد وموجّه.
يربط `extension/pages.json` بين الاثنين:

```json
{ "popup.html": "/popup", "options.html": "/options" }
```

لكل سطر، يكتب `kreft extension:build` نسخة من `index.html` المبني باسم ذلك الملف، تفتح التطبيق على ذلك المسار. فيُفتح
`popup.html` بالعنوان `popup.html#/popup` ويعرض `Popup.kreft`. كل الصفحات هي التطبيق نفسه بالملفات نفسها (`app.js`
و`pages/…`)؛ لا يختلف إلا مسار البداية.

ملف البيان يسمّي الملفات (`"default_popup": "popup.html"`)، و`pages.json` يحدد المسار الذي يعرضه كل ملف. لتعرض صفحة
أخرى في النافذة المنبثقة، غيّر مسارها في `pages.json`؛ ويبقى ملف البيان كما هو.

مسارات صفحات الإضافة تستخدم `.layout('none')`، حتى لا تظهر في النافذة المنبثقة ترويسة الموقع وقائمته:

```js
// frontend/routes/web.kreft
Route.view('/popup', 'pages/Popup.kreft').layout('none').name('extension.popup').title('Popup')
Route.view('/options', 'pages/Options.kreft').layout('none').name('extension.options').title('Options')
```

## 5. كتابة الصفحات

دوال المتصفح الخاصة هي `chrome.*` في Chrome وEdge، و`browser.*` في Firefox. استخدم الموجود منهما:

```js
const browserApi = globalThis.browser || globalThis.chrome
```

في `kreft dev` تكون الصفحة صفحة ويب عادية، فلا يوجد أيٌّ منهما. الصفحتان الأوليان تتحققان من ذلك، فتُفتحان في
`kreft dev` أيضًا، وتعمل عليهما مع إعادة التحميل التلقائي:

```html
<!-- frontend/pages/Popup.kreft -->
const browserApi = globalThis.browser || globalThis.chrome

state greeting = ''
state tab = ''
state inExtension = Boolean(browserApi && browserApi.storage)

on ready {
  if (!inExtension) return
  browserApi.storage.local.get('greeting').then((saved) => { greeting = saved.greeting || 'Hello' })
  // التبويب الذي أنت فيه: تعطيه صلاحية activeTab ما دامت النافذة المنبثقة مفتوحة
  browserApi.tabs.query({ active: true, currentWindow: true }).then((tabs) => { tab = (tabs[0] && tabs[0].title) || '' })
}

action openOptions() { if (inExtension) browserApi.runtime.openOptionsPage() }

<view>
  <main class="popup">
    <h1>{greeting || 'Hello'}</h1>
    <p k-if="tab">You are on: {tab}</p>
    <button @click={openOptions}>Options</button>
  </main>
</view>

<style scoped>
  .popup { width: 320px; padding: 16px; }
</style>
```

ويمكنك أيضًا أن تسأل Kreft أين تعمل الصفحة: قيمة `Kreftjs.shell` هي `'extension'` في صفحة `chrome-extension://` أو
`moz-extension://`، و`null` في متصفح عادي.

نقاط مهمة:

- **النافذة المنبثقة صغيرة.** 800 × 600 بكسل على الأكثر، وحجمها يأتي من محتواها: أعطِ العنصر الجذري عرضًا.
- **النافذة المنبثقة تُغلق عندما تفقد التركيز**، وتذهب حالتها معها. احفظ ما يجب أن يبقى في التخزين.
- **الصلاحيات.** قد تُظهر كل صلاحية تحذيرًا عند تثبيت الإضافة، فاطلب أقل ما يمكن. صلاحية `activeTab` تعطي النافذة
  المنبثقة التبويبَ الذي أنت فيه، بلا تحذير.
- **لا شيفرة من مواقع أخرى.** لا يشغّل Manifest V3 إلا ملفات الإضافة نفسها. ضع المكتبات والخطوط داخل المشروع. وبناء
  Kreft لا يستخدم `eval`، فيعمل التطبيق نفسه كما هو.

## 6. حفظ البيانات: storage.local وsaved

| | `storage.local` | `saved` (`localStorage`) |
|---|---|---|
| النافذة المنبثقة وصفحة الخيارات واللوحة الجانبية | نعم | نعم (كلها موقع واحد) |
| الخلفية | نعم | لا (عامل الخدمة لا يملك `localStorage`) |
| سكربتات المحتوى | نعم | لا (ترى `localStorage` الخاص بالموقع الآخر) |
| القراءة | `await browserApi.storage.local.get('key')` | `saved name = 'default'` |

استخدم `saved` لما تحتاج إليه الصفحات وحدها، مثل التبويب المفتوح في صفحة الإعدادات. واستخدم `storage.local` لكل ما
تقرؤه الخلفية أو سكربت محتوى.

لتحديث صفحة عندما تغيّر صفحة أخرى قيمةً، استمع إلى التغيير:

```js
on ready {
  if (!inExtension) return
  browserApi.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.greeting) greeting = changes.greeting.newValue
  })
}
```

## 7. الخلفية (background)

يعمل `extension/background.js` بلا صفحة. يشغّله Chrome وEdge عاملَ خدمة (service worker)، ويشغّله Firefox سكربتَ
خلفية (البناء يغيّر ملف البيان لـ Firefox). لذلك:

- ليس فيه `window` ولا `document` ولا `localStorage`؛
- يوقفه المتصفح حين لا يكون لديه عمل، ويعيد تشغيله عند الحدث التالي: احفظ الحالة في `storage.local` لا في المتغيرات؛
- أضف مستمعاته في المستوى الأعلى من الملف، لا داخل `setTimeout` ولا بعد `await`.

الملف الأولي يضع عبارة ترحيب عند تثبيت الإضافة أول مرة:

```js
// extension/background.js
const browserApi = globalThis.browser || globalThis.chrome

browserApi.runtime.onInstalled.addListener(async () => {
  const { greeting } = await browserApi.storage.local.get('greeting')
  if (!greeting) await browserApi.storage.local.set({ greeting: 'Hello' })
})
```

وهو JavaScript عادية، لا `.kreft`: صفحات Kreft تحتاج إلى مستند (document) ترسم فيه.

## 8. التواصل بين النافذة المنبثقة والخلفية

أرسل رسالة من صفحة وأجب عنها في الخلفية. طريقة `sendResponse` مع `return true` تعمل بالشكل نفسه في Chrome وEdge
وFirefox:

```js
// extension/background.js
browserApi.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'count-tabs') {
    browserApi.tabs.query({}).then((tabs) => sendResponse({ count: tabs.length }))
    return true // الجواب يأتي لاحقًا
  }
})
```

```html
<!-- frontend/pages/Popup.kreft -->
state tabs = 0

action countTabs() {
  if (!inExtension) return
  browserApi.runtime.sendMessage({ type: 'count-tabs' }).then((answer) => { tabs = answer.count })
}

<view>
  <button @click={countTabs}>Count my tabs</button>
  <p k-if="tabs">{tabs} tabs are open.</p>
</view>
```

## 9. إضافة صفحة: لوحة جانبية

كل صفحة في الإضافة مسارٌ في التطبيق. لإضافة لوحة جانبية:

**1. اكتب الصفحة** في `frontend/pages/Panel.kreft`، وأضف مسارها:

```js
// frontend/routes/web.kreft
Route.view('/panel', 'pages/Panel.kreft').layout('none').name('extension.panel').title('Panel')
```

**2. سمِّ ملفها** في `extension/pages.json`:

```json
{ "popup.html": "/popup", "options.html": "/options", "panel.html": "/panel" }
```

**3. أضفها إلى ملف البيان**، مع صلاحية `sidePanel`:

```json
"side_panel": { "default_path": "panel.html" },
"permissions": ["storage", "activeTab", "sidePanel"]
```

**4. ابنِ الإضافة.** في نسخة Firefox يحوّل البناء `side_panel` إلى `sidebar_action` ويحذف صلاحية `sidePanel` التي
لا يعرفها Firefox.

لفتح اللوحة عند الضغط على أيقونة شريط الأدوات (Chrome وEdge)، احذف `default_popup` من `action` في ملف البيان وأضف هذا
إلى `background.js`:

```js
if (browserApi.sidePanel) browserApi.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })
```

وبالخطوات نفسها تضيف أي صفحة أخرى يستطيع ملف البيان تسميتها: صفحة تبويب جديد (`chrome_url_overrides.newtab`)، أو
صفحة في أدوات المطوّر (`devtools_page`)، أو صفحة خيارات ثانية. وإن سمّى ملف البيان صفحةً ليست في `pages.json` ولا
ملفًا في `extension/`، يتوقف البناء ويخبرك بالسطر الذي تضيفه.

## 10. سكربتات المحتوى (content scripts)

سكربت المحتوى يعمل داخل صفحات المواقع الأخرى. صفحات Kreft لا تعمل هناك بعد: سكربت المحتوى ملف `.js` عادي في
`extension/` يُنسخ كما هو.

```js
// extension/content.js: يُبرز كل رابط إلى موقع آخر في الصفحات التي تفتحها
for (const link of document.querySelectorAll('a[href^="http"]')) {
  if (new URL(link.href).host !== location.host) link.style.outline = '2px dashed orange'
}
```

```json
"content_scripts": [
  { "matches": ["https://*.example.com/*"], "js": ["content.js"] }
]
```

اذكر في `matches` المواقع التي تحتاج إليها فقط: `<all_urls>` يطلب قراءة كل المواقع وتغييرها، والمتاجر تراجع ذلك بدقة.
ويصل سكربت المحتوى إلى النافذة المنبثقة والخلفية عبر `runtime.sendMessage`، كما في
[القسم 8](#8-التواصل-بين-النافذة-المنبثقة-والخلفية).

## 11. الاتصال بخادمك

الخادم الخلفي (backend) لـ Kreft لا يعمل داخل الإضافة. انشره كالعادة، ثم ابنِ الإضافة بعنوانه:

```bash
kreft extension:build --api-url https://api.example.com
```

هذا يفعل أمرين:

1. يكتب `PUBLIC_API_URL=https://api.example.com` في `.env`، فيرسل `Kreftjs.api` طلباته إلى هناك.
2. يضيف `https://api.example.com/*` إلى `host_permissions` في ملفات البيان المبنية، فيُسمح للإضافة بالوصول إليه.

استخدم العنوان الكامل. لا تستطيع الإضافة الوصول إلى `localhost` على حاسوب آخر، فالبناء دون `--api-url` لا يصل إلا
إلى خادم على الجهاز نفسه.

## 12. البناء والتحميل وإعادة التحميل

```bash
kreft extension:build        # أو: npm run extension:build
```

| المتصفح | طريقة التحميل |
|---|---|
| Chrome | `chrome://extensions` > فعّل **Developer mode** > **Load unpacked** > `dist-extension/chrome` |
| Edge | `edge://extensions` > فعّل **Developer mode** > **Load unpacked** > `dist-extension/chrome` |
| Firefox | `about:debugging#/runtime/this-firefox` > **Load Temporary Add-on…** > `dist-extension/firefox/manifest.json` |

بعد كل تغيير:

1. شغّل `kreft extension:build` من جديد.
2. اضغط زر إعادة التحميل في بطاقة الإضافة (في Firefox: **Reload**).
3. أغلق النافذة المنبثقة وافتحها.

الإضافة المؤقتة في Firefox تُزال عند إغلاق Firefox؛ حمّلها مرة أخرى في المرة القادمة.

لرؤية الأخطاء، افتح أدوات المطوّر (DevTools) لكل جزء:

| الجزء | أدوات المطوّر |
|---|---|
| النافذة المنبثقة | انقر بالزر الأيمن داخل النافذة المفتوحة > **Inspect** |
| صفحة الخيارات، اللوحة الجانبية | انقر بالزر الأيمن على الصفحة > **Inspect** |
| الخلفية | `chrome://extensions` > بطاقة الإضافة > **service worker** (في Firefox: **Inspect** في `about:debugging`) |
| سكربت المحتوى | أدوات المطوّر لصفحة الموقع، ثم اختر الإضافة من قائمة السياق في وحدة التحكم (console) |

ومعظم العمل لا يحتاج إلى الإضافة أصلًا: شغّل `kreft dev` وافتح `/popup` أو `/options` في المتصفح. لا ينقصك هناك إلا
دوال المتصفح الخاصة (`chrome.*` و`browser.*`).

## 13. ما يتحقق منه البناء

يقوم `kreft extension:build` بما يلي:

1. يشغّل `kreft build --target extension`. التطبيق المبني لا يبدأ إلا كإضافة: إن فُتح كصفحة ويب، يقول إنه إضافة
   متصفح (بالعربية إن كانت `<html lang>` في الصفحة عربية).
2. يكتب كل صفحة في `extension/pages.json` من `index.html` المبني، ولكل منها مسار البداية الخاص بها.
3. ينسخ كل ملف آخر من `extension/`، ويستبعد ملفات الموقع (`sitemap.xml` و`robots.txt` و`.htaccess` و`404.html`
   و`sw.js`…).
4. يكتب ملف بيان لكل متصفح (انظر [القسم التالي](#14-الفروق-بين-chrome-وedge-وfirefox)).

ويتوقف، مع طريقة الإصلاح، إذا:

- لم يكن `extension/manifest.json` JSON صالحًا، أو لم تكن قيمة `manifest_version` فيه `3`؛
- كان مفتاح في `pages.json` ليس اسم ملف ينتهي بـ `.html`، أو كان مسار لا يبدأ بـ `/`؛
- سمّى ملف البيان صفحةً ليست في `pages.json` ولا ملفًا في `extension/`؛
- حمّل `index.html` سكربتًا من موقع آخر (`<script src="https://…">`). نزّل الملف إلى المشروع. ومع Tailwind، ابنِ ملف
  CSS بدل استخدام سكربت المتصفح الخاص به.

ويستبعد ورقة الأنماط (stylesheet) القادمة من موقع آخر، مثل Google Fonts، ويذكر اسمها: كانت النافذة المنبثقة ستبقى
فارغة حتى تُحمَّل، وبلا اتصال بالشبكة لا تُحمَّل أبدًا. ضع الخطوط داخل المشروع.

## 14. الفروق بين Chrome وEdge وFirefox

تكتب ملف بيان واحدًا، ويكتب البناء ملفًا لكل متصفح:

| | Chrome وEdge (`dist-extension/chrome`) | Firefox (`dist-extension/firefox`) |
|---|---|---|
| الخلفية | `background.service_worker` | `background.scripts` (يشغّلها Firefox سكربتًا) |
| اللوحة الجانبية | `side_panel` | `sidebar_action` |
| صلاحية `sidePanel` | تبقى | تُحذف |
| `browser_specific_settings.gecko` | يُحذف | يبقى (يحتاج Firefox إلى المعرّف) |
| `version` | من `package.json` إن لم يكن في ملف البيان | كذلك |
| `--api-url` | يُضاف إلى `host_permissions` | كذلك |

الإصدار: يقبل المتجر من رقم إلى أربعة أرقام، فيصبح `1.2.3-beta` في `package.json` هو `1.2.3`. لتحدده بنفسك، اكتب
`version` في `extension/manifest.json`.

يأخذ Edge مجلد Chrome كما هو. أما Safari فغير مدعوم بعد (يحتاج إلى أداة التحويل في Xcode).

## 15. النشر في المتاجر

```bash
kreft extension:build --zip --api-url https://api.example.com
```

هذا يكتب أيضًا `dist-extension/<name>-<version>-chrome.zip` و`dist-extension/<name>-<version>-firefox.zip`.

| المتجر | ما ترفعه | ملاحظات |
|---|---|---|
| Chrome Web Store | ملف `-chrome.zip`، في لوحة مطوّري Chrome Web Store | يحتاج إلى حساب مطوّر. |
| Edge Add-ons | ملف `-chrome.zip` نفسه، في Microsoft Partner Center | |
| addons.mozilla.org | ملف `-firefox.zip` | غيّر أولًا المعرّف `<name>@example.com` في `extension/manifest.json` إلى عنوان تملكه. البناء يذكّرك بذلك. |

قبل الرفع:

- [ ] الاسم `name` والوصف `description` والأيقونة في `extension/manifest.json` خاصة بك.
- [ ] الإصدار في `package.json` أعلى من الإصدار الموجود في المتجر.
- [ ] لا تحوي `permissions` و`host_permissions` إلا ما تستخدمه الإضافة. كل متجر يسألك عن سبب كل صلاحية.
- [ ] لا تطابق `content_scripts` إلا المواقع التي تحتاج إليها.
- [ ] Firefox: معرّف `gecko` عنوان تملكه.
- [ ] حمّلت المجلدات المبنية في كل متصفح وجرّبت النافذة المنبثقة وصفحة الخيارات والخلفية.

ويطلب كل متجر أيضًا لقطات شاشة، وسياسة خصوصية إن كانت الإضافة تتعامل مع بيانات شخصية، ونصًا قصيرًا عن سبب كل صلاحية.

## 16. حل المشكلات

| المشكلة | الحل |
|---|---|
| النافذة المنبثقة فارغة | شغّل `kreft extension:build` من جديد، ثم أعد تحميل الإضافة. افتح أدوات المطوّر للنافذة (زر أيمن داخلها > **Inspect**) واقرأ وحدة التحكم. |
| النافذة المنبثقة تعرض صفحة خاطئة، أو "not found" | تحقق من مسار ذلك الملف في `extension/pages.json`، ومن أن `routes/web.kreft` فيه المسار نفسه. |
| النافذة المنبثقة تعرض ترويسة الموقع وقائمته | أعطِ المسار `.layout('none')`. |
| "Refused to load the script" في وحدة التحكم | سكربت من موقع آخر. البناء يتوقف إن كان في `index.html`؛ وما تضيفه صفحةٌ يجب وضعه في المشروع أيضًا. |
| `chrome is not defined` في `kreft dev` | هذا متوقع: صفحة الويب العادية ليس فيها `chrome.*`. تحقق من `inExtension` (أو `Kreftjs.shell === 'extension'`) قبل استخدامه. |
| الخلفية لا تقرأ ما حفظته صفحة | الصفحة استخدمت `saved` (`localStorage`). استخدم `storage.local`. |
| قيمة في الخلفية تضيع بعد مدة | أوقف المتصفح عامل الخدمة. احفظ القيمة في `storage.local`. |
| الإضافة لا تصل إلى الـ API | ابنِ مع `--api-url https://…` (يضيف `host_permissions`). |
| Firefox: "background.service_worker is currently disabled" | حمّل `dist-extension/firefox`، لا `dist-extension/chrome`. |
| Firefox يرفض توقيع الإضافة | غيّر المعرّف `<name>@example.com` في `extension/manifest.json` إلى عنوان تملكه. |
| إعادة تحميل الصفحة لا تعرض شيئًا | الموجّه ليس له `mode` للإضافة. شغّل `kreft add extension` مرة أخرى: يضيف السطر إلى `frontend/index.html` إن لم يكن للموجّه `mode`. |

## 17. الأوامر

| الأمر | ما يفعله |
|---|---|
| `kreft add extension` | مثل `kreft extension:init`. |
| `kreft extension:init` | يضيف `extension/` والصفحتين الأوليين ومساريهما. لا يستبدل شيئًا. |
| `kreft extension:build` | يبني `dist-extension/chrome` (Chrome وEdge) و`dist-extension/firefox`. يشغّل `extension:init` أولًا إن لم يوجد `extension/`. |
| `kreft extension:build --api-url <url>` | يوجّه التطبيق أيضًا إلى خادمك ويضيفه إلى `host_permissions`. |
| `kreft extension:build --zip` | يكتب أيضًا ملفات zip للمتاجر. |
| `kreft extension:help` | الملفات والخيارات وطريقة تحميل الإضافة، في الطرفية. |
| `kreft dev --target extension` | خادم التطوير، مع شريط يقول إن التطبيق المبني إضافة. |
| `kreft build --target extension` | جزء التطبيق فقط من البناء (`extension:build` يشغّله لك). |

## 18. ما اختبر وما لم يختبر بعد

> [!WARNING]
> **اختُبر:** تطبيق جديد حُوِّل إلى إضافة وحُمِّل في Chrome for Testing وEdge 158 (Load unpacked) وFirefox 160 (إضافة
> مؤقتة) على macOS. وضعت الخلفية قيمة، وغيّرتها صفحة الخيارات، وعرضتها النافذة المنبثقة، واحتفظت كل صفحة بعنوانها بعد
> إعادة التحميل، دون أخطاء في وحدة التحكم.
>
> **لم يُختبر بعد:** رفع ملفات zip إلى المتاجر، وSafari، وأمثلة اللوحة الجانبية والرسائل وسكربتات المحتوى في هذا
> الدليل (تستخدم دوال المتصفحات الخاصة، لا دوال Kreft).

> [!NOTE]
> صفحات Kreft لا تعمل داخل صفحات المواقع الأخرى بعد: سكربتات المحتوى ملفات `.js` عادية في `extension/`.
