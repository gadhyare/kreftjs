# دليل KreftJS مع Laravel (PHP وRust وGo)

> **الإصدار:** `kreftjs 0.1.20` · الدليل الكامل لتكامل KreftJS مع **Laravel (PHP)** و**Laravel for Rust** (`laravel-rust`) و**Laravel for Go** (`go.laravel.com`).

### الفهرس

1. [نظرة عامة: صفحة `.kreft` واحدة، وثلاثة أنظمة Laravel](#1-نظرة-عامة-صفحة-kreft-واحدة-وثلاثة-أنظمة-laravel)
2. [البداية السريعة](#2-البداية-السريعة)
3. [أوامر Kreft (تُنفَّذ داخل مجلد مشروع Laravel)](#3-أوامر-kreft-تُنفَّذ-داخل-مجلد-مشروع-laravel)
4. [أمر الإدارة في التطبيق وأوامر Laravel بعد `--auth`](#4-أمر-الإدارة-في-التطبيق-وأوامر-laravel-بعد---auth)
5. [الصفحات التي يضيفها `--auth` (Rust وGo)](#5-الصفحات-التي-يضيفها---auth-rust-وgo)
6. [الأوامر القائمة مسبقًا (دون تغيير)](#6-الأوامر-القائمة-مسبقًا-دون-تغيير)
7. [Laravel بلغة PHP](#7-laravel-بلغة-php)
8. [Laravel for Rust](#8-laravel-for-rust)
9. [Laravel for Go](#9-laravel-for-go)
10. [مقارنة مباشرة: PHP مقابل Rust مقابل Go](#10-مقارنة-مباشرة-php-مقابل-rust-مقابل-go)
11. [جسر المتصفح (`window.kreft`) وبروتوكول الصفحات](#11-جسر-المتصفح-windowkreft-وبروتوكول-الصفحات)
12. [الأمان والإنتاج وحل المشكلات](#12-الأمان-والإنتاج-وحل-المشكلات)

---

## 1. نظرة عامة: صفحة `.kreft` واحدة، وثلاثة أنظمة Laravel

يعمل KreftJS بالطريقة نفسها مع أنظمة Laravel الثلاثة: **Laravel (PHP)** و**Laravel for Rust** (`laravel-rust`) و**Laravel for Go** (`go.laravel.com`).

تكتب الصفحة مرة واحدة كملف `.kreft` داخل `public/kreft/`، فتعمل على أي من اللغات الثلاث دون خطوة بناء JavaScript ودون تشغيل Node.js في الإنتاج:

- **يبقى الخادم لـ Laravel:** المسارات والمتحكمات/المعالجات والوسطاء والسياسات والتحقق من المدخلات والجلسات والترحيلات والطوابير والبريد والاختبارات.
- **ويتولى KreftJS صفحة المتصفح:** التفاعلية وقوالب `.kreft` والتنقل SPA والنماذج وأخطاء التحقق `422` والفلاتر والترقيم والنوافذ والتنبيهات.
- **والجسر واحد لا يتغير:** يتحدث `kreftjs.js` و`kreft-bridge.js` بالبروتوكول نفسه سواء جاء الرد من PHP أو Rust أو Go.

![يحتفظ Laravel بالخادم ويتولى Kreft صفحة المتصفح بملف .kreft](images-ar/diagrams/laravel-flow.png)

---

## 2. البداية السريعة

ثبّت أداة `kreft` عالميًا مرة واحدة (يُستخدم Node.js 22.5 أو أحدث في التطوير فقط؛ الإنتاج لا يحتاج إلى Node.js):

```bash
npm install -g kreftjs@latest
kreft --version     # 0.1.20
```

داخل مجلد مشروع Laravel (PHP أو Rust أو Go) نفّذ:

```bash
kreft init                  # يكتشف تلقائيًا Laravel PHP أو Laravel for Rust أو Laravel for Go
kreft init laravel          # تثبيت صريح لتكامل Laravel (--force لاستبدال ملفات Kreft)
```

قواعد الاكتشاف التلقائي:

- **PHP Laravel:** وجود `artisan` (أو `laravel/framework` في `composer.json`).
- **Laravel for Rust:** اعتماد `Cargo.toml` على `laravel-rust`.
- **Laravel for Go:** اعتماد `go.mod` على `go.laravel.com`.

---

## 3. أوامر Kreft (تُنفَّذ داخل مجلد مشروع Laravel)

| الأمر | يعمل في | ما يفعله |
|---|---|---|
| `kreft init laravel --vendor` | PHP وRust وGo | يضع `kreftjs.js` و`kreft-bridge.js` في `public/vendor/kreft/` بدلًا من `public/js/`. وإذا كانا موجودين في `public/js/` ينقلهما، وتحافظ التشغيلات اللاحقة على المجلد نفسه. |
| `kreft init laravel --js` | PHP وRust وGo | يعيد الملفين إلى `public/js/`. |
| `kreft init laravel --auth` | Rust وGo | يضيف صفحات تسجيل الدخول والتسجيل والخروج ونسيان كلمة المرور وإعادة تعيينها وتأكيد البريد ولوحة التحكم والملف الشخصي. وإذا لم توجد لوحة إدارة يسألك إن كنت تريد إضافتها. |
| `kreft init laravel --auth --admin` | Rust وGo | يضيف لوحة الإدارة أيضًا دون سؤال. |
| `kreft init laravel --auth --no-admin` | Rust وGo | يضيف صفحات الحساب فقط دون سؤال. |
| `kreft init laravel --auth` | PHP | لا يضيف ملفات، ويشير إلى حزم البداية الرسمية في Laravel (Breeze / Jetstream) التي توفر هذه الصفحات بالفعل. |

يمكن دمج الأعلام معًا، مثل `kreft init laravel --auth --admin --vendor`. كما يقبل `kreft add laravel` الأعلام نفسها: `--vendor` و`--js` و`--auth` و`--admin` و`--no-admin`.

> [!NOTE]
> عند تفعيل `--vendor` يحدّث Kreft صفحة الاستضافة (`resources/views/kreft.blade.php` أو `resources/views/kreft.html`)، ومكوّن `<x-kreft>` (في PHP)، ودالة `assetVersion` / `asset_version` (في Go وRust)، وملف `.prettierignore` لتشير كلها إلى `public/vendor/kreft/`. وتبقى أي ملفات JavaScript أخرى لديك داخل `public/js/` كما هي.

---

## 4. أمر الإدارة في التطبيق وأوامر Laravel بعد `--auth`

### أوامر التطبيق (تُضاف مع `--auth` عند تفعيل لوحة الإدارة في Rust وGo)

| الأمر | ما يفعله |
|---|---|
| `laravel db:seed kreft_admin` | ينشئ أول مدير من `ADMIN_EMAIL` و`ADMIN_PASSWORD` في `.env`: حسابًا مؤكَّد البريد بكلمة مرور مشفّرة. يُحفَظ البريد بأحرف صغيرة كما تحفظه صفحة التسجيل، ويجب أن تجتاز `ADMIN_PASSWORD` قواعد صفحة التسجيل (8 أحرف أو أكثر، ولا تزيد على 72 بايت). وإذا كان الحساب موجودًا صار مديرًا مؤكَّد البريد، ويبقى اسمه وكلمة مروره كما هما. وبدون المفتاحين يكتب Go تحذيرًا في السجل ولا ينشئ أحدًا (لذلك ينشئ `laravel db:seed` و`migrate:fresh --seed` في Go المدير أيضًا متى كان المفتاحان في `.env`)؛ أما Rust فلا يشغّله إلا إذا سُمّي، ويتوقف بخطأ. |
| `laravel kreft:admin you@example.com` | يمنح هذا المستخدم صلاحية فتح `/admin`. |
| `laravel kreft:admin you@example.com --remove` | يسحب صلاحية الإدارة من المستخدم. |

ضع بريد أول مدير وكلمة مروره في `.env` (يذكر `.env.example` المفتاحين) قبل `db:seed kreft_admin`:

```
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=choose-a-strong-password
```

### أوامر Laravel القائمة التي تُنفَّذ بعد `--auth`

هذه أوامر Laravel نفسها، وليست أوامر جديدة. يعرضها `kreft init laravel --auth` عند انتهائه:

```bash
laravel migrate
```

```bash
laravel queue:work
```

```bash
laravel db:seed kreft_admin
```

```bash
laravel kreft:admin you@example.com
```

- `laravel migrate` يضيف عمود `users.is_admin` عند إضافة لوحة الإدارة.
- `laravel queue:work` يرسل رسائل إعادة تعيين كلمة المرور وتأكيد البريد الإلكتروني (ومع `MAIL_MAILER=log` تُكتب في سجل التطبيق).

---

## 5. الصفحات التي يضيفها `--auth` (Rust وGo)

| المسار | الصفحة |
|---|---|
| `/login`, `/register` | تسجيل الدخول، وإنشاء حساب جديد |
| `/forgot-password`, `/reset-password/{token}` | نسيت كلمة المرور، واختيار كلمة مرور جديدة |
| `/email/verify` | يطلب من المستخدم تأكيد بريده، ويرسل رابطًا جديدًا |
| `/dashboard`, `/profile` | لوحة التحكم؛ الاسم والبريد وكلمة المرور وحذف الحساب |
| `/admin`, `/admin/users` | ملخص الإدارة وقائمة المستخدمين (فقط عند إضافة لوحة الإدارة) |

### الملفات التي ينشئها `--auth`

- **صفحات المتصفح (`public/kreft/auth/` و`public/kreft/admin/`):**
  - `auth/Login.kreft` و`auth/Register.kreft` و`auth/ForgotPassword.kreft` و`auth/ResetPassword.kreft` و`auth/VerifyEmail.kreft` و`auth/Dashboard.kreft` و`auth/Profile.kreft`.
  - `admin/Overview.kreft` و`admin/Users.kreft` (عند تفعيل لوحة الإدارة).
  - القوالب المشتركة والتنسيق: `auth/AuthShell.kreft` (شاشة الضيف المقسومة)، و`auth/AppShell.kreft` (الشريط الجانبي والعلوي)، و`auth/AppLogo.kreft` (شعار Kreft وشارة Go أو Rust)، و`auth/kreft-auth.css` (وضع فاتح وداكن تلقائي بحسب إعداد النظام).
- **معالجات الخادم والربط:**
  - **Go:** الملفان `kreft/accounts/accounts.go` و`kreft/admin/admin.go`، والمسارات في `routes/web.go`، وحقول `User`، وترحيل `is_admin` وبذرة `kreft_admin` (`database/seeders/kreft_admin.go`) وأمر `kreft:admin` عند إضافة الإدارة.
  - **Rust:** الملفان `src/kreft_accounts.rs` و`src/kreft_admin.rs`، والمسارات في `src/routes/web.rs`، وحقول `User`، وترحيل `is_admin` وبذرة `kreft_admin` (`database/seeders/kreft_admin.rs`) وأمر `kreft:admin` عند إضافة الإدارة.
- **العلامات التي يعتمد عليها Laravel:**
  - **Go:** أسماء المسارات `login` و`dashboard` و`password.reset` و`verification.notice` و`verification.verify`.
  - **Rust:** سمات `#[laravel::auth::page(...)]` (`login` و`home` و`reset_password` و`verification_notice` و`verify_email`).
  - حافظ على هذه العلامات حتى تصل روابط التحقق وإعادة التعيين والضيوف إلى الصفحات الصحيحة.

بعد تسجيل الدخول أو التسجيل أو الخروج أو إعادة تعيين كلمة المرور، تُحمَّل الصفحة التالية تحميلًا كاملًا لتحديث رمز CSRF في الجلسة. ولا يدخل `/admin` و`admin/users` إلا من يملك `is_admin = true`، ولا يستطيع المدير سحب صلاحيته أو حذف حسابه من هناك.

---

## 6. الأوامر القائمة مسبقًا (دون تغيير)

تعمل الأوامر `kreft init laravel` و`kreft laravel:page <Name>` و`kreft laravel:help` كما كانت دائمًا. وأصبح `kreft help` و`kreft laravel:help` يعرضان أيضًا `--vendor` و`--auth`.

```bash
kreft laravel:page Users        # ينشئ public/kreft/Users.kreft مع بحث وترقيم صفحات
kreft laravel:page Posts/Index  # ينشئ public/kreft/Posts/Index.kreft
kreft laravel:help              # يعرض مرجعًا سريعًا لـ PHP وRust وGo
```

---

## 7. Laravel بلغة PHP

يثبّت `kreft init laravel` الملفات التالية:

| الملف | الوظيفة |
|---|---|
| `app/Support/Kreft.php` | مساعد الخادم (`Kreft::render` و`share` و`defer` و`lazy` و`merge` و`can` و`routes` و`location`) |
| `resources/views/kreft.blade.php` | صفحة الاستضافة (تحمّل `@vite(['resources/css/app.css'])` وتغلف `<x-layouts.app>` / `<x-app-layout>`) |
| `resources/views/components/kreft.blade.php` | مكوّن `<x-kreft>` لدمج جُزر تفاعلية داخل Blade وLivewire |
| `public/js/kreftjs.js` (أو `public/vendor/kreft/kreftjs.js`) | محرك Kreft للمتصفح |
| `public/js/kreft-bridge.js` (أو `public/vendor/kreft/kreft-bridge.js`) | جسر `window.kreft` |
| `public/kreft/Counter.kreft` و`public/kreft/AGENTS.md` | مكوّن بداية ودليل مختصر لوكلاء الذكاء الاصطناعي |

### إرجاع صفحة `.kreft` كاملة من المتحكم

```php
use App\Models\User;
use App\Support\Kreft;
use Illuminate\Http\Request;

class UserController extends Controller
{
    public function index(Request $request)
    {
        $users = User::select('id', 'name', 'email', 'created_at')
            ->when($request->search, fn ($q, $s) => $q->where('name', 'like', "%{$s}%"))
            ->latest()
            ->paginate(15)
            ->withQueryString();

        return Kreft::render('Users', [
            'users' => $users,
            'stats' => Kreft::defer(fn () => ['total' => User::count()]),
            'logs'  => Kreft::lazy(fn () => AuditLog::latest()->take(20)->get()),
            'can'   => Kreft::can(['create' => User::class]),
        ], 'Users');
    }
}
```

### جُزر Blade وLivewire (`<x-kreft>`)

مكوّن Kreft داخل قالب Blade أو Livewire موجود:

```blade
<x-kreft is="Counter" :start="5" />
<x-kreft is="Posts/Index" :posts="$posts" class="mt-6" />
```

تسمّي `is` الملفَّ داخل `public/kreft/`: فـ`is="Counter"` يحمّل `public/kreft/Counter.kreft`، و`is="Posts/Index"` يحمّل
`public/kreft/Posts/Index.kreft`. وكل خاصية أخرى تصير prop للمكوّن (يُعلَن عنها بـ`prop start = 0`)، وضع `:` قبلها لتمرير
قيمة من PHP. أما `class` و`id` و`style` فتوضع على الغلاف المحيط بالجزيرة.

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

يعمل Blade أولًا على الخادم، فيملأ `{{ }}` و`@if` قبل إرسال الصفحة، ويترك لـKreft في المتصفح الأقواس المفردة `{ }`
و`{if}` و`k-if`. وتحمل الجزيرة `wire:ignore`، فلا يمسّها Livewire حين يحدّث ما حولها.

### إعداد Tailwind CSS v4

أضف `@source "../../public/kreft";` داخل `resources/css/app.css` ليجمع Tailwind الأصناف المستخدمة في ملفات `.kreft`.

---

## 8. Laravel for Rust

عند وجود `laravel-rust` في `Cargo.toml`، يثبّت `kreft init` (أو `kreft init laravel`):

- `src/kreft.rs` ويضيف `pub mod kreft;` إلى `src/lib.rs` في الترتيب الأبجدي الذي يتطلبه `cargo fmt --check`.
- `resources/views/kreft.html` و`public/kreft/Counter.kreft` و`public/kreft/AGENTS.md` وملفي المحرك في `public/js/` (أو `public/vendor/kreft/` مع `--vendor`) مع إضافتهما إلى `.prettierignore` حتى ينجح `npm run check`.

```rust
use laravel::http::Response;
use laravel::prelude::*;

use crate::kreft;

pub async fn index(request: Request) -> laravel::Result<Response> {
    kreft::page("Users")
        .title("Users")
        .prop("users", User::query().get().await?)
        .defer("stats", async || Ok(stats::summary().await?))
        .lazy("logs", async || Ok(logs::recent().await?))
        .render(&request)
        .await
}
```

### المسارات المسماة (`ROUTES` في `src/kreft.rs`)

لأن `laravel-rust` لا يسرد مساراته تلقائيًا وقت التشغيل، اكتب المسارات التي تستدعيها صفحاتك في `ROUTES` داخل `src/kreft.rs`:

```rust
const ROUTES: &[KreftRoute] = &[
    KreftRoute {
        name: "posts::update",
        uri: "/posts/{post}",
        methods: &["PUT", "PATCH"],
    },
];
```

- توضع الخصائص المشتركة في الدالة `shared()` بأعلى `src/kreft.rs`.
- `Redirect::back().with("success", "Saved.")` يحدّث الصفحة ويعرض رسالة تنبيه.
- `kreft::location(&request, url)` يفتح الرابط بتحميل كامل خارج SPA.
- تبقى فحوص `cargo fmt --check` و`cargo clippy -- -D warnings` و`cargo test` و`npm run check` ناجحة.

---

## 9. Laravel for Go

عند وجود `go.laravel.com` في `go.mod`، يثبّت `kreft init` (أو `kreft init laravel`):

- الحزمة `kreft/kreft.go` واختباراتها `kreft/kreft_test.go`، ويسجّل `kreft.Register(app)` في `services.New` بتنسيق `gofmt`.
- `resources/views/kreft.html` و`public/kreft/Counter.kreft` و`public/kreft/AGENTS.md` وملفي المحرك في `public/js/` (أو `public/vendor/kreft/` مع `--vendor`) مع إضافتهما إلى `.prettierignore`.

```go
package handlers

import (
	"app/kreft"
	"go.laravel.com/web"
)

func Index(r *web.Request) *web.Response {
	return kreft.Page("Users").
		Title("Users").
		Prop("users", users).
		Defer("stats", func() (any, error) { return stats.Summary(r) }).
		Lazy("logs", func() (any, error) { return logs.Recent(r) }).
		Render(r)
}
```

- توضع الخصائص المشتركة في `shared` بأعلى `kreft/kreft.go`.
- كل مسار له `.Name("posts.update")` يُصدَّر تلقائيًا عبر `kreft.Register(app)` للاستخدام مع `kreft.call('posts.update', ...)`.
- `web.Back().With("success", "Saved.")` يحدّث الصفحة ويعرض رسالة تنبيه.
- `kreft.Location(r, url)` يفتح الرابط بتحميل كامل.
- تبقى فحوص `gofmt` و`go vet` و`go test ./...` و`npm run check` ناجحة.

---

## 10. مقارنة مباشرة: PHP مقابل Rust مقابل Go

| الميزة | Laravel (PHP) | Laravel for Rust | Laravel for Go |
|---|---|---|---|
| **مساعد الخادم** | `app/Support/Kreft.php` | `src/kreft.rs` | `kreft/kreft.go` |
| **إرجاع صفحة** | `Kreft::render('Users', $props)` | `kreft::page("Users").prop(...).render(&request).await` | `kreft.Page("Users").Prop(...).Render(r)` |
| **الخصائص المشتركة** | `Kreft::share(...)` | `shared()` في `src/kreft.rs` | `shared` في `kreft/kreft.go` |
| **التحميل المؤجل والدمج** | `Kreft::defer` / `lazy` / `merge` | `.defer(...)` / `.lazy(...)` / `.merge(...)` | `.Defer(...)` / `.Lazy(...)` / `.Merge(...)` |
| **رسالة تنبيه بعد الحفظ** | `back()->with('success', '...')` | `Redirect::back().with("success", "...")` | `web.Back().With("success", "...")` |
| **تحويل كامل** | `Kreft::location($url)` | `kreft::location(&request, url)` | `kreft.Location(r, url)` |
| **المسارات المسماة** | تلقائيًا عبر `Kreft::routes()` | تُكتب في `ROUTES` داخل `src/kreft.rs` | تلقائيًا لكل `.Name(...)` عبر `kreft.Register(app)` |
| **صفحات الحسابات (`--auth`)** | يستخدم Breeze أو Jetstream | يثبّت `.kreft` + `src/kreft_accounts.rs` (+ `kreft_admin.rs`) | يثبّت `.kreft` + `kreft/accounts/` (+ `kreft/admin/`) |
| **الجُزر داخل القوالب** | `<x-kreft is="..." />` | `<div data-kreft="/kreft/...">` | `<div data-kreft="/kreft/...">` |
| **مجلد المحرك (`--vendor` / `--js`)** | `public/vendor/kreft/` أو `public/js/` | `public/vendor/kreft/` أو `public/js/` | `public/vendor/kreft/` أو `public/js/` |

---

## 11. جسر المتصفح (`window.kreft`) وبروتوكول الصفحات

تستخدم كل صفحة `.kreft` في PHP وRust وGo واجهة `window.kreft` نفسها من `kreft-bridge.js`:

- **التنقل وإعادة التحميل:** `<a href="/posts" kreft-link kreft-prefetch>`، و`kreft.visit(url, { only })`، و`kreft.reload({ only })`، و`kreft.modal(url)`.
- **المسارات المسماة:** `kreft.route(name, params)` و`kreft.call(name, params, data, opts)`.
- **النماذج وCRUD:** `kreft.form(initial)` (يعرض أخطاء `422` تلقائيًا تحت الحقول ويدعم رفع الملفات بـ `FormData`) و`kreft.crud(baseUrl, items, opts)`.
- **الفلاتر والترقيم:** `kreft.filters(initial, { only, debounce })` و`kreft.paginate(paginator, { only })` (`<div k-html="pg.render()"></div>`).
- **التنبيهات والنوافذ:** `kreft.toast(...)`، و`await kreft.confirm(...)`، و`await kreft.prompt(...)`، و`kreft.config(...)`.
- **تجاوز الأسلوب وانتهاء الجلسة:** تُرسل طلبات `PUT` و`PATCH` و`DELETE` إلى الموقع نفسه كـ `POST` مع ترويسة `X-HTTP-Method-Override` حتى تتبع التحويلات `302` بـ `GET`؛ وعند رد `401` لانتهاء الجلسة تُحمَّل الصفحة كاملةً لتوجيه الزائر إلى `/login` ثم العودة.

للتفاصيل الكاملة حول الترويسات وحقول كائن الصفحة، راجع [PAGE_PROTOCOL.md](PAGE_PROTOCOL.md).

---

## 12. الأمان والإنتاج وحل المشكلات

- **ملفات `public/kreft/` والخصائص مكشوفة للمتصفح:** لا تضع أسرارًا أو مفاتيح خاصة أو كلمات مرور مشفرة في ملفات `.kreft` أو في الخصائص المُرسلة؛ تحقّق دائمًا من الصلاحيات والمدخلات في الخادم.
- **أعد تشغيل أو بناء التطبيق بعد `kreft init` (في Rust وGo):** يترجم Rust ملف `src/kreft.rs` داخل البرنامج ويضمّن Go مجلد `resources/views/`؛ أعد التشغيل قبل فتح الصفحة.
- **نقطة دخول Vite للـ CSS:** أضف `resources/css/app.css` إلى `input` في `vite.config.ts` (و`@source "../../public/kreft";` بداخله) لتضمين أصناف Tailwind في الإنتاج.
- **كلمة مرور `DATABASE_URL` إذا احتوت `#`:** اكتبها `%23` داخل `.env` حتى لا يُقرأ ما بعدها تعليقًا.
- **نفّذ `laravel migrate` و`laravel queue:work`:** ضروريان بعد `--auth --admin` لإضافة عمود `users.is_admin` وإرسال رسائل التحقق وإعادة تعيين كلمة المرور.
