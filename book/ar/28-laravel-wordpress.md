# الفصل الثامن والعشرون: التكامل مع Laravel وWordPress

يفصل Kreft بوضوح بين حالتين مختلفتين تمامًا:

- **إنشاء مشروع Kreft كامل جديد** (واجهة أمامية + خادم Node.js): `kreft new my-app`.
- **إضافة Kreft إلى مشروع قائم** مثل **Laravel** أو **WordPress**: `kreft init`.

عند تشغيل `kreft init` داخل مجلد مشروعك الحالي، يكتشف الإطار تلقائيًا نوع المشروع (`artisan` لـ Laravel، أو `laravel-rust` في `Cargo.toml` لـ Laravel for Rust، أو `go.laravel.com` في `go.mod` لـ Laravel for Go، أو `wp-config.php` / `wp-content` لـ WordPress) ويثبّت ملفات التكامل المناسبة فقط، دون إنشاء خادم Node.js إضافي أو تغيير بنية مشروعك.

```bash
kreft init                  # اكتشاف تلقائي لـ Laravel (PHP أو Rust أو Go) أو WordPress
kreft init laravel          # تثبيت Kreft داخل مشروع Laravel أو Laravel for Rust أو Laravel for Go
kreft init wordpress        # تثبيت إضافة Kreft داخل WordPress
```

## التكامل مع Laravel: صفحات `.kreft` كاملة (SPA) بدون بناء

عند تشغيل `kreft init laravel` داخل مشروع Laravel، تُنشأ الملفات التالية:

| الملف | الوظيفة |
|---|---|
| `app/Support/Kreft.php` | مساعد الخادم (`Kreft::render` و`share` و`defer` و`lazy` و`merge` و`can` و`routes` و`location`). |
| `public/js/kreftjs.js` | محرك Kreft التفاعلي في المتصفح (ملف واحد بلا خطوة بناء). |
| `public/js/kreft-bridge.js` | الجسر التفاعلي `window.kreft` (التنقل، النماذج، الفلاتر، الترقيم، التنبيهات، النوافذ). |
| `resources/views/kreft.blade.php` | صفحة الاستضافة (تحمّل `@vite(['resources/css/app.css'])` وتغلف تلقائيًا بـ `<x-layouts.app>` أو `<x-app-layout>`). |
| `resources/views/components/kreft.blade.php` | مكوّن `<x-kreft>` لدمج جُزر تفاعلية داخل Blade وLivewire. |
| `public/kreft/Counter.kreft` | مكوّن بداية جاهز للتجربة. |
| `public/kreft/AGENTS.md` | دليل مختصر لوكلاء الذكاء الاصطناعي داخل مشروع Laravel. |

لإنشاء صفحة `.kreft` جديدة داخل Laravel في أي وقت:

```bash
kreft laravel:page Users/Index
kreft laravel:help
```

### إرجاع صفحات `.kreft` من المتحكمات (`Kreft::render`)

تمامًا مثل Inertia، لكن بملفات `.kreft` مباشرة دون الحاجة لبناء JavaScript عبر Vite:

```php
use App\Support\Kreft;
use App\Models\User;
use Illuminate\Http\Request;

class UserController extends Controller
{
    public function index(Request $request)
    {
        $users = User::query()
            ->when($request->search, fn ($q, $s) => $q->where('name', 'like', "%{$s}%"))
            ->paginate(15)
            ->withQueryString();

        return Kreft::render('Users/Index', [
            'users' => $users,
            'stats' => Kreft::defer(fn () => ['total' => User::count()]),
            'can'   => Kreft::can(['create' => User::class]),
        ]);
    }
}
```

- `Kreft::share([...])`: مشاركة بيانات عامة مع كل الصفحات (مثل المستخدم الحالي ورسائل الجلسة `flash`).
- `Kreft::defer(fn)` و`Kreft::lazy(fn)`: تحميل البيانات الثقيلة بعد عرض الصفحة أو عند الطلب الجزئي فقط.
- `Kreft::merge($items)`: دمج العناصر الجديدة مع القائمة الحالية (للتمرير اللانهائي).
- `Kreft::routes()`: تصدير المسارات المسماة إلى المتصفح لاستعمالها عبر `kreft.route(...)`.
- `Kreft::location($url)`: إعادة توجيه كاملة وآمنة (تمنع الروابط غير الآمنة مثل `javascript:`).

## جسر `window.kreft` داخل صفحات Laravel

داخل أي ملف `.kreft` في Laravel، يتوفر الكائن `kreft` مباشرة مع أدوات جاهزة للتنقل والبحث والترقيم والنماذج والتنبيهات:

```html
<!-- public/kreft/Users/Index.kreft -->
prop users = {}
state f = kreft.filters({ search: '', sort: '' }, { only: ['users'], debounce: 300 })
derive pg = kreft.paginate(users, { only: ['users'] })

action editUser(u) {
  const res = await kreft.prompt('تعديل المستخدم', [u.name, u.email], { labels: ['الاسم', 'البريد'] })
  if (!res) return
  const [name, email] = res
  if ((await kreft.put(`/users/${u.id}`, { name, email }, { toast: 'تم التحديث' })).ok) {
    kreft.reload({ only: ['users'] })
  }
}

action deleteUser(id) {
  if ((await kreft.delete(`/users/${id}`, { confirm: 'هل تريد حذف هذا المستخدم؟', toast: 'تم الحذف' })).ok) {
    kreft.reload({ only: ['users'] })
  }
}

<view>
  <input k-model="f.search" placeholder="ابحث عن مستخدم..." />
  <ul>
    {for u, i of pg.items key u.id}
      <li>
        {u.name} — {u.email}
        <button @click={editUser(u)}>تعديل</button>
        <button @click={deleteUser(u.id)}>حذف</button>
      </li>
    {/for}
  </ul>
  <div k-html="pg.render()"></div>
</view>
```

### أهم دوال `window.kreft`

| الدالة | الوظيفة |
|---|---|
| `kreft.visit(url, opts)` / `kreft.prefetch(url)` | تنقل SPA سريع يحفظ موضع التمرير والتركيز، مع تحميل مسبق عند تمرير المؤشر. |
| `kreft.route(name, params)` | بناء رابط لمسار مسمّى في Laravel. |
| `kreft.call` / `submit` / `put` / `patch` / `delete` | طلبات تحميها ترويسة CSRF مع خيارات `{ confirm, toast, only }`. |
| `kreft.form(initial)` | نموذج تفاعلي يعرض أخطاء التحقق `errors` وحالة الإرسال `processing` ويدعم رفع الملفات بـ `FormData` تلقائيًا. |
| `kreft.filters(initial, opts)` | فلاتر تفاعلية مرتبطة بمعاملات الرابط (`query string`) مع تأخير `debounce` وإعادة تحميل جزئية `only`. |
| `kreft.paginate(paginator, opts)` | ترقيم صفحات بأسلوب Livewire (`pg.items` و`pg.links` و`pg.next()` و`pg.prev()` و`pg.render()` لوضعه في أي مكان بالصفحة). |
| `kreft.toast` / `confirm` / `prompt` | تنبيهات (6 مواضع و4 أنواع) ونوافذ تأكيد وإدخال متعدد الحقول. |
| `kreft.config({ toast, confirm, prompt, pagination })` | تخصيص مظهر التنبيهات والنوافذ والترقيم بأصناف Tailwind أو CSS خاص بك. |
| `kreft.modal` / `optimistic` / `exportCsv` / `exportExcel` / `exportJson` / `exportPdf` / `dnd` / `poll` / `shortcut` / `copy` | أدوات واجهة وتصدير واختصارات لوحة مفاتيح تُنظَّف تلقائيًا عند مغادرة الصفحة. |

## جُزر Blade وLivewire (`<x-kreft>`)

إذا كان لديك صفحات Blade أو Livewire قائمة وتريد إضافة مكوّن `.kreft` تفاعلي داخلها فقط:

```blade
<x-kreft is="Counter" :start="5" />
<x-kreft is="Posts/Index" :posts="$posts" class="mt-6" />
```

تسمّي `is` الملفَّ داخل `public/kreft/`: فـ`is="Counter"` يحمّل `public/kreft/Counter.kreft`. وكل خاصية أخرى تصير prop
للمكوّن (يُعلَن عنها بـ`prop start = 0`)، وضع `:` قبلها لتمرير قيمة من PHP. أما `class` و`id` و`style` فتوضع على الغلاف.
وإن تركت `is` فاكتب المكوّن نفسه بين الوسمين:

```blade
<x-kreft :start="5">
  prop start = 0
  state count = Number(start) || 0

  <view>
    <button type="button" @click="count++">Count: {count}</button>
  </view>
</x-kreft>
```

يملأ Blade على الخادم `{{ }}` و`@if` أولًا، ويترك لـKreft في المتصفح الأقواس المفردة `{ }` و`{if}` و`k-if`.

## Laravel for Rust وLaravel for Go

يأتي Laravel الآن بلغتين أخريين: **Laravel for Rust** (حزمة `laravel-rust`) و**Laravel for Go** (الوحدة `go.laravel.com`). وكلاهما يحتفظ بشكل Laravel نفسه: المسارات والمعالجات والوسطاء والجلسات والتحقق من المدخلات والترحيلات والطوابير.

يعمل Kreft معهما كما يعمل مع Laravel بلغة PHP. نصف المتصفح لا يتغير أبدًا: الملف `public/js/kreft-bridge.js` نفسه، وصفحات `.kreft` نفسها في `public/kreft/`، والدوال `kreft.visit` و`kreft.call` و`kreft.form` و`kreft.filters` و`kreft.paginate` نفسها. الذي يتغير هو مساعد الخادم الصغير وحده، فيُكتب بلغة المشروع.

شغّل الأمر نفسه داخل المشروع:

```bash
kreft init
```

| المشروع يحتوي على | يثبّت Kreft | ويسجّله بـ |
|---|---|---|
| `laravel-rust` في `Cargo.toml` | `src/kreft.rs` و`resources/views/kreft.html` | إضافة `pub mod kreft;` إلى `src/lib.rs` |
| `go.laravel.com` في `go.mod` | الحزمة `kreft/kreft.go` واختباراتها و`resources/views/kreft.html` | إضافة `kreft.Register(app)` إلى `services.New` |

ويثبّت أيضًا `public/js/kreftjs.js` و`public/js/kreft-bridge.js` و`public/kreft/Counter.kreft` و`public/kreft/AGENTS.md`، ويضيف ملفي المحرك إلى `.prettierignore` كي لا يعيد `npm run check` تنسيقهما. ويضع سطر الوحدة حيث يتوقعه `cargo fmt` و`gofmt`، فتبقى فحوص CI في التطبيق ناجحة.

### صفحة من معالج Rust

```rust
use laravel::http::Response;
use laravel::prelude::*;

use crate::kreft;

pub async fn index(request: Request) -> laravel::Result<Response> {
    kreft::page("Users")                                   // public/kreft/Users.kreft
        .title("المستخدمون")
        .prop("users", User::query().get().await?)
        .defer("stats", async || Ok(stats::summary().await?)) // تُحمَّل بعد ظهور الصفحة
        .render(&request)
        .await
}
```

### الصفحة نفسها من معالج Go

```go
import "app/kreft"

func Index(r *web.Request) *web.Response {
	return kreft.Page("Users").
		Title("المستخدمون").
		Prop("users", users).
		Defer("stats", func() (any, error) { return stats.Summary(r) }).
		Render(r)
}
```

### ما الذي يختلف بين اللغات الثلاث

| الحاجة | PHP | Rust | Go |
|---|---|---|---|
| خصائص لكل الصفحات | `Kreft::share(...)` | الدالة `shared()` في أعلى `src/kreft.rs` | الدالة `shared` في أعلى `kreft/kreft.go` |
| رسالة تنبيه بعد الحفظ | `back()->with('success', ...)` | `Redirect::back().with("success", ...)` | `web.Back().With("success", ...)` |
| مغادرة التطبيق إلى صفحة كاملة | `Kreft::location($url)` | `kreft::location(&request, url)` | `kreft.Location(r, url)` |
| المسارات المسمّاة لـ `kreft.call` | كل مسار مسمّى لمتحكم | القائمة `ROUTES` في `src/kreft.rs` | كل مسار له `.Name("...")` |
| الجُزر داخل صفحات الخادم | `<x-kreft>` | تُكتب `<div data-kreft="...">` يدويًا | تُكتب `<div data-kreft="...">` يدويًا |

أخطاء التحقق تعود بالرمز `422` مع الحقول، فيعرضها `kreft.form()` تحت كل حقل، وطلبات `PUT` و`PATCH` و`DELETE` تصل إلى مساراتها كما هي. ولأن Laravel for Rust لا يستطيع سرد مساراته من الشيفرة، تُكتب المسارات التي تستدعيها الصفحات في `ROUTES` يدويًا؛ أما في Go فيكفي إعطاء المسار اسمًا.

> **تنبيه:** بعد `kreft init` أعد تشغيل التطبيق، لأن Rust يترجم `src/kreft.rs` داخل البرنامج، وGo يضمّن `resources/views` داخله. وإذا احتوت كلمة مرور قاعدة البيانات في `DATABASE_URL` على `#` فاكتبه `%23`، وإلا قُرئ باقي السطر تعليقًا.

### أوامر Kreft داخل مشروع Laravel (PHP وRust وGo)

| الأمر | يعمل في | ما يفعله |
|---|---|---|
| `kreft init laravel --vendor` | PHP وRust وGo | يضع `kreftjs.js` و`kreft-bridge.js` في `public/vendor/kreft/` بدلًا من `public/js/`. وإذا كانا في `public/js/` ينقلهما، وتحافظ التشغيلات اللاحقة على المجلد نفسه. |
| `kreft init laravel --js` | PHP وRust وGo | يعيد الملفين إلى `public/js/`. |
| `kreft init laravel --auth` | Rust وGo | يضيف تسجيل الدخول والتسجيل والخروج ونسيان وإعادة تعيين كلمة المرور وتأكيد البريد ولوحة التحكم والملف الشخصي. وإذا لم توجد لوحة إدارة يسأل هل يضيفها. |
| `kreft init laravel --auth --admin` | Rust وGo | يضيف لوحة الإدارة أيضًا دون سؤال. |
| `kreft init laravel --auth --no-admin` | Rust وGo | يضيف صفحات الحساب فقط دون سؤال. |
| `kreft init laravel --auth` | PHP | لا يضيف ملفات، ويشير إلى حزم البداية الرسمية في Laravel التي تضم هذه الصفحات بالفعل. |

يمكن دمج الأعلام معًا مثل `kreft init laravel --auth --admin --vendor`. كما يقبل `kreft add laravel` الأعلام نفسها: `--vendor` و`--js` و`--auth` و`--admin` و`--no-admin`.

### أوامر الإدارة في التطبيق (`laravel db:seed kreft_admin` و`laravel kreft:admin`)

عند إضافة لوحة الإدارة عبر `--auth` في Rust وGo تُضاف إلى التطبيق بذرة وأمر:

| الأمر | ما يفعله |
|---|---|
| `laravel db:seed kreft_admin` | ينشئ أول مدير من `ADMIN_EMAIL` و`ADMIN_PASSWORD` في `.env`: حسابًا مؤكَّد البريد بكلمة مرور مشفّرة. يُحفَظ البريد بأحرف صغيرة كما تحفظه صفحة التسجيل، ويجب أن تجتاز `ADMIN_PASSWORD` قواعد صفحة التسجيل (8 أحرف أو أكثر، ولا تزيد على 72 بايت). وإذا كان الحساب موجودًا صار مديرًا مؤكَّد البريد، ويبقى اسمه وكلمة مروره كما هما. وبدون المفتاحين يكتب Go تحذيرًا في السجل ولا ينشئ أحدًا (لذلك ينشئ `laravel db:seed` و`migrate:fresh --seed` في Go المدير أيضًا متى كان المفتاحان في `.env`)؛ أما Rust فلا يشغّله إلا إذا سُمّي، ويتوقف بخطأ. |
| `laravel kreft:admin you@example.com` | يتيح لهذا المستخدم فتح `/admin`. |
| `laravel kreft:admin you@example.com --remove` | يسحب صلاحية الإدارة من المستخدم. |

ضع بريد أول مدير وكلمة مروره في `.env` (يذكر `.env.example` المفتاحين) قبل `db:seed kreft_admin`:

```
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=choose-a-strong-password
```

### أوامر Laravel بعد `--auth`

هذه أوامر Laravel نفسها، ويعرضها `kreft init laravel --auth` عند انتهائه:

```bash
laravel migrate
laravel queue:work
laravel db:seed kreft_admin
laravel kreft:admin you@example.com
```

- `laravel migrate` يضيف عمود `users.is_admin` عند إضافة لوحة الإدارة.
- `laravel queue:work` يرسل رسائل إعادة تعيين كلمة المرور وتأكيد البريد الإلكتروني.

### الصفحات التي يضيفها `--auth` (Rust وGo)

| المسار | الصفحة |
|---|---|
| `/login`, `/register` | تسجيل الدخول، وإنشاء حساب |
| `/forgot-password`, `/reset-password/{token}` | نسيت كلمة المرور، واختيار كلمة جديدة |
| `/email/verify` | يطلب من المستخدم تأكيد بريده، ويرسل رابطًا جديدًا |
| `/dashboard`, `/profile` | لوحة التحكم؛ الاسم والبريد وكلمة المرور وحذف الحساب |
| `/admin`, `/admin/users` | ملخص الإدارة، وقائمة المستخدمين (مع لوحة الإدارة فقط) |

### الأوامر القائمة كما هي

تعمل `kreft init laravel` و`kreft laravel:page <Name>` و`kreft laravel:help` كما كانت دائمًا، وأصبح `kreft help` و`kreft laravel:help` يعرضان أيضًا `--vendor` و`--auth`.

## التكامل مع WordPress

ينشئ `kreft init wordpress` إضافة WordPress جاهزة (`kreftjs-widgets.php` و`assets/kreft-wp-mount.js`) مع عميل REST (`wordpress.js`)، لتضمين مكوّنات `.kreft` داخل المقالات والصفحات باستخدام shortcode:

```text
[kreft component="Counter" props='{"start":1}']
```

## التكامل مع Supabase وFirebase وبدائل BaaS (الويب والموبايل وسطح المكتب)

اربط أي تطبيق Kreft على **الويب** أو **الموبايل (Capacitor)** أو **سطح المكتب (Tauri / Electron)** بخدمة خلفية جاهزة دون أي حزم npm إضافية:

```bash
kreft add supabase      # المصادقة، PostgREST، التخزين، Edge Functions ← frontend/lib/supabase.js
kreft add firebase      # المصادقة، Firestore، Realtime DB، التخزين     ← frontend/lib/firebase.js
kreft add appwrite      # الحسابات، قواعد البيانات، التخزين             ← frontend/lib/appwrite.js
kreft add pocketbase    # المصادقة، المجموعات، الملفات                  ← frontend/lib/pocketbase.js
kreft add nhost         # مصادقة Hasura، GraphQL، التخزين               ← frontend/lib/nhost.js
kreft add convex        # استعلامات وتحولات وإجراءات HTTP               ← frontend/lib/convex.js
kreft add directus      # المصادقة، العناصر CRUD، الأصول                ← frontend/lib/directus.js
```

- على **الموبايل** تُمرَّر الطلبات تلقائيًا عبر `Kreftjs.native.api` (بلا قيود CORS) وتُحفظ رموز الجلسة في `Kreftjs.native.secure`.
- على **الويب وسطح المكتب** يُستخدم `fetch` و`localStorage` مع قراءة متغيرات `PUBLIC_*` من `.env` (تُضاف تلقائيًا إلى `.env.example`).

```js
import { supabase } from './lib/supabase.js'
await supabase.auth.signIn('ada@example.com', 'secret')
const rows = await supabase.from('todos').select('*')
```

## تمارين

1. داخل مشروع Laravel، نفّذ `kreft init laravel` ثم أنشئ صفحة جديدة بـ `kreft laravel:page Tasks/Index`.
2. أنشئ مشروع Laravel for Rust أو Laravel for Go، ونفّذ `kreft init` فيه، ثم أعد الصفحة نفسها من معالج بلغته دون تعديل ملف `.kreft`.
3. أضف بحثًا حيًا باستعمال `kreft.filters` وترقيم صفحات في أسفل الجدول باستعمال `pg.render()`.
4. خصّص ألوان التنبيهات ونافذة التأكيد باستخدام `kreft.config({ toast: ..., confirm: ... })`.
