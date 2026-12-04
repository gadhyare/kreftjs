# الفصل الثامن والعشرون (مثال): تطبيق هاتف بسيط بالخرائط

نبني في هذا الفصل تطبيق هاتف صغيرًا وكاملًا: **«أماكني»**. يفتح على خريطة، وزر الدبوس يقرأ موقعك من الهاتف (GPS)، وتحفظ المكان باسمه في قاعدة بيانات الهاتف نفسها فيبقى بعد إغلاق التطبيق، وقائمة أماكنك مع زر «الاتجاهات» إلى أي منها، والحذف.

**كل ما في الصفحة من Kreft وحده**: مكوّن `<edge-map>` (من قالب الهاتف) يعرض الخريطة، و`Kreftjs.native.db` يخزّن الأماكن على الجهاز، و`Kreftjs.native.map` يفتح تطبيق الخرائط ويعطي الاتجاهات — بلا حزمة npm، وبلا مفتاح API، وبلا حساب. الشيء الوحيد من خارج Kreft هو **بلاطات الخريطة نفسها** (من [OpenStreetMap](https://www.openstreetmap.org))، وهي ضرورة أي خريطة.

**ما جُرِّب فعلًا:** أُنشئ المشروع بـ `kreft new places --mobile --no-auth`، ومرّ `kreft check` بلا مشاكل، ونُفِّذ `kreft build`. ثم حُمِّلت الصفحة في متصفح محاكى (jsdom) ونُفِّذ المسار كاملًا: كُتب اسم وحُفظ فظهر في القائمة، ونُقر عليه فانتقلت الخريطة إلى إحداثياته، ثم حُذف فاختفت القائمة. ما لم نجرّبه: فتح التطبيق على هاتف حقيقي، وبلاطات الخريطة نفسها (تحتاج إنترنتًا في متصفحك).

![تطبيق «أماكني»: الخريطة على موقعك، وقائمة الأماكن المحفوظة على الهاتف](../../docs/images/places-app.png)

## 1) أنشئ المشروع

```bash
kreft new places --mobile --no-auth
cd places
npm run dev
```

`--mobile` يعطيك قالب الهاتف: `layouts/mobile.kreft` (شريطان لا يتحركان)، و`components/edge/` (مكوّنات لوحة الهاتف الجاهزة)، و`kreftjs-native.js` (جسر `Kreftjs.native` إلى أدوات الهاتف). و`--no-auth` لأن هذا التطبيق شخصي بلا تسجيل دخول؛ احذفه إن أردت صفحات الحساب.

## 2) الصفحة كاملة

صفحة `pages/Places.kreft` كاملة:

```html
<!-- A small map app, Kreft only: <edge-map> draws the map, Kreftjs.native.db keeps the places, Kreftjs.native.map
     opens the directions. No packages, no API key; only the map tiles come from OpenStreetMap, which every map needs. -->

state lat = 2.0469
state lng = 45.3182
state label = 'Mogadishu'
state placeName = ''
state problem = ''
state places = []

const db = Kreftjs.native && Kreftjs.native.db     // SQLite on the phone; localStorage in the browser preview
const TABLE = 'CREATE TABLE IF NOT EXISTS places (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL, created_at TEXT)'

on ready { start() }

async function start() {
  try {
    await db.migrate([{ id: '001_create_places', up: TABLE }])   // runs once, on the first launch
    await reload()
  } catch (e) { problem = e.message }
}

async function reload() {
  places = await db.query('SELECT id, name, lat, lng FROM places ORDER BY id DESC')
}

action moved(at) {
  lat = Number(at.lat)
  lng = Number(at.lng)
  label = 'My location'
}

action save() {
  problem = ''
  if (!placeName.trim()) { problem = 'Give the place a name first.'; return }
  try {
    await db.execute('INSERT INTO places (name, lat, lng, created_at) VALUES (?, ?, ?, ?)',
      [placeName.trim(), lat, lng, new Date().toISOString()])
    placeName = ''
    await reload()
    if (Kreftjs.native) Kreftjs.native.dialog.toast('Saved on this phone')
  } catch (e) { problem = e.message }
}

action pick(place) {
  lat = Number(place.lat)
  lng = Number(place.lng)
  label = place.name
}

action directions(place) {
  Kreftjs.native.map.directions({ toLat: Number(place.lat), toLng: Number(place.lng) })
}

action remove(place) {
  db.execute('DELETE FROM places WHERE id = ?', [place.id]).then(reload).catch((e) => { problem = e.message })
}

<view>
  <section class="places">
    <edge-map lat={lat} lng={lng} zoom={16} height={300} label={label} @locate={moved}></edge-map>

    <form class="save" @submit.prevent={save}>
      <input data-edge k-model="placeName" placeholder="Name this place" maxlength="80" aria-label="Place name">
      <button data-edge type="submit" :disabled="!placeName.trim()">Save</button>
    </form>
    <p k-if="problem" class="problem" role="alert">{problem}</p>
    <p class="hint">The pin on the map reads where you are. Name it, then save.</p>

    <ul class="list" k-if="places.length">
      {for place in places key place.id}
        <li>
          <button data-edge type="button" class="row" @click="pick(place)">
            <strong>{place.name}</strong>
            <span>{place.lat}, {place.lng}</span>
          </button>
          <button data-edge type="button" class="icon" @click="directions(place)" aria-label="Directions"><edge-icon name="navigation" size={16}></edge-icon></button>
          <button data-edge type="button" class="icon" @click="remove(place)" aria-label="Delete"><edge-icon name="trash" size={16}></edge-icon></button>
        </li>
      {/for}
    </ul>
    <p k-else class="hint">No places yet.</p>
  </section>
</view>

<style scoped>
.places { display: grid; gap: 12px; padding: 12px 0 28px; }
.save { display: flex; gap: 8px; }
.save input { flex: 1; min-width: 0; min-height: 44px; padding: 0 14px; font-size: 16px; color: var(--edge-fg); background: var(--edge-card); border: 1px solid var(--edge-border); border-radius: 12px; }
.save button { flex: none; min-height: 44px; padding: 0 18px; font-size: 15px; font-weight: 700; color: #fff; background: var(--edge-brand, #fb5f02); border: 0; border-radius: 12px; }
.save button:disabled { opacity: .45; }
.problem { margin: 0; font-size: 13px; color: #dc2626; }
.hint { margin: 0; font-size: 13px; color: var(--edge-muted); }
.list { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.list li { display: flex; align-items: center; gap: 8px; padding: 6px 6px 6px 14px; background: var(--edge-card); border: 1px solid var(--edge-border); border-radius: 14px; }
.row { flex: 1; min-width: 0; display: grid; gap: 2px; padding: 8px 0; text-align: start; background: none; border: 0; color: var(--edge-fg); }
.row strong { font-size: 15px; }
.row span { font-size: 12px; color: var(--edge-muted); font-variant-numeric: tabular-nums; }
.icon { flex: none; width: 40px; height: 40px; display: inline-flex; align-items: center; justify-content: center; color: var(--edge-fg); background: var(--edge-surface); border: 1px solid var(--edge-border); border-radius: 12px; }
</style>
```

## 3) المسار والتبويب

```js
// frontend/routes/web.kreft — سطر واحد لصفحة جديدة
Route.view('/places', 'pages/Places.kreft').name('places').title('Places').layout('mobile')
```

```js
// frontend/layouts/mobile.kreft — في base.bottom.items، بجوار Tasks
{ label: 'Places', icon: 'pin', to: '/places' },
```

بعد الحفظ يعرض `kreft dev` صفحتك على `http://localhost:8000/places`، ويظهر التبويب في الشريط السفلي داخل التطبيق.

## 4) كيف تعمل

### الخريطة في سطر واحد

```html
<edge-map lat={lat} lng={lng} zoom={16} height={300} label={label} @locate={moved}></edge-map>
```

| الخاصية | المعنى |
|---|---|
| `lat` و`lng` | مركز الخريطة؛ تغييرهما يحرّكها |
| `zoom` | من 3 إلى 19 (الافتراضي 14) |
| `height` | ارتفاع الخريطة بالبكسل (الافتراضي 260) |
| `label` | اسم يظهر أسفل الخريطة |
| `provider` | `'osm'` (بلا مفتاح، الافتراضي) أو `'google'` |
| `showControls` | أزرار التقريب وزر الدبوس داخل الخريطة |

وزر الدبوس داخل الخريطة يقرأ موقعك بـ `Kreftjs.native.position.get()` ثم يرسل الحدث `locate` ومعطياته الإحداثيات، فيلتقطها الآب:

```js
action moved(at) {
  lat = Number(at.lat)
  lng = Number(at.lng)
  label = 'My location'
}
```

إن رفض المستخدم إذن الموقع يقول المكوّن ذلك في رسالة، ويبقى النقر على الخريطة وتحريكها يعملان.

### التخزين على الهاتف: SQLite

`Kreftjs.native.db` واجهة واحدة للتخزين: في المتصفح على `localStorage`، وعلى الهاتف في تخزين التطبيق (وSQLite أصلية إن أضفت `kreft mobile:plugin sqlite`، وهي اختيارية). لذلك تشتغل صفحتك في `kreft dev` قبل أن تلمس الهاتف أصلًا.

```js
const db = Kreftjs.native && Kreftjs.native.db
```

و`migrate` ينشئ الجدول **مرة واحدة فقط** في أول تشغيل، ويسجّل ما نفّذه في `_kreft_migrations` فلا يعيده في التشغيل التالي:

```js
await db.migrate([{ id: '001_create_places', up: TABLE }])
```

الاستعلامات عادية ومعاملاتها `?` دائمًا (لا تُلصق قيم المستخدم في النص):

```js
places = await db.query('SELECT id, name, lat, lng FROM places ORDER BY id DESC')
await db.execute('INSERT INTO places (name, lat, lng, created_at) VALUES (?, ?, ?, ?)',
  [placeName.trim(), lat, lng, new Date().toISOString()])
await db.execute('DELETE FROM places WHERE id = ?', [place.id])
```

والقائمة تتبع الحالة: `places` مصفوفة، و`reload()` يجلبها من جديد بعد كل حفظ أو حذف، فتتحدث الواجهة وحدها.

### الاتجاهات

```js
Kreftjs.native.map.directions({ toLat: Number(place.lat), toLng: Number(place.lng) })
```

يفتح تطبيق الخرائط في الهاتف (Google Maps على Android، وApple Maps على iOS) بالاتجاهات إلى المكان. وفي المتصفح يفتح رابط الاتجاهات نفسه.

## 5) شغّله على الهاتف

```bash
kreft mobile:run --android     # يبني ويثبّت ويشغّل على المحاكي أو الهاتف
```

يحتاج [Android Studio](https://developer.android.com/studio) ومحاكيًا. وعلى macOS: `kreft mobile:run --ios` يحتاج Xcode كاملًا. تفاصيل التهيئة والنشر على المتاجر في [الفصل التاسع عشر](19-mobile.md).

## 6) تنبيهات

- **الإنترنت للخريطة فقط.** الصفحة والتطبيق محليان، لكن بلاطات OpenStreetMap تُحمَّل من الشبكة. أماكنك محفوظة على الهاتف وتظهر بلا إنترنت، أما الخريطة فتحتاج اتصالًا.
- **إسناد OpenStreetMap.** المكوّن يضع الإسناد على الخريطة؛ لا تخفِه. ولموقع بحركة كبيرة استخدم مزوّد بلاطات مدفوعًا أو بلاطاتك.
- **لا مفتاح ولا حزمة.** لا يوجد مفتاح API في هذا المثال، ولا حزمة تُثبَّت: `<edge-map>` و`Kreftjs.native.db` و`Kreftjs.native.map` كلها في Kreft. وإن أضفت لاحقًا مزوّد خرائط بمفتاح، فضع المفتاح في إعدادات التطبيق الأصلية لا في الصفحة.
- **لا `--api-url` هنا.** هذا التطبيق يخزّن على الهاتف، فلا خادم له. وإن أردت مزامنة الأماكن بين الأجهزة فأضف مسارات API كما في [الفصل السادس](06-backend.md).
- **الحقول والتحقق.** الحفظ هنا يتحقق من الاسم قبل الكتابة؛ وإن أضفت حقولًا جديدة فتحقق منها في الصفحة قبل `INSERT`، أو استخدم `form()` كما في [الفصل الرابع](04-router-data-forms.md).

## تمارين

1. أضف حقل «التصنيف» (مقهى، عمل، منظر) وفلترًا فوق القائمة.
2. أظهر المسافة من موقعك إلى كل مكان محفوظ: `Kreftjs.native.map.distance(here, place)` يعيد `{ km, meters, miles }`.
3. أضف زر مشاركة يرسل اسم المكان ورابط خريطته: `Kreftjs.native.system.share({ title: place.name, url: Kreftjs.native.map.embedUrl({ lat, lng }) })`.
4. افتح المكان في المتصفح الداخلي بدل التطبيق الخارجي: `Kreftjs.native.map.open({ lat, lng, label, embed: true })`.
5. أضف زر «امسح الكل»: `await db.execute('DELETE FROM places')` ثم `reload()`، وسؤال تأكيد قبله.
