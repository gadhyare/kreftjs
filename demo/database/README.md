# The demo's content and administrator area

The site's content is in SQLite: `demo/database/demo.db`. `npm run dev` migrates and serves it.

`demo/downloads/` (the installers the download links point to) is not in git: it is hundreds of
megabytes. Put the files there, or upload them with the site; without them a download link answers 404.

| Table | What it holds |
| --- | --- |
| `products` | one row per product: name, slug, version, image, description, tags, **`built_with`**, `download_count` |
| `product_downloads` | one row per installer: product, operating system, file, size, `download_count` |
| `news` | release notes and product news: title, slug, tag, body, `published_at` |
| `users` | administrator accounts. There is no register route |
| `personal_access_tokens` | one row per signed-in browser (only a hash of the token) |
| `admin_otp_codes` | the 6-digit codes emailed at sign-in and password reset (only a slow hash of the code) |

`built_with` is a JSON array such as `["Kreft 0.0.82-beta", "DeepSeek"]`. The Products page shows it
as the **Built with** chips, and the administrator form accepts a comma-separated list.

## First start

`npm run dev` runs the migrations. It seeds a brand-new database with the sample content and the
first administrator. For an existing database, run them yourself:

```sh
node bin/kreftjs.js migrate --db sqlite:demo/database/demo.db --migrations demo/database/migrations --backend demo
node bin/kreftjs.js db:seed --db sqlite:demo/database/demo.db --backend demo --class AdminSeeder
node bin/kreftjs.js db:seed --db sqlite:demo/database/demo.db --backend demo --class ContentSeeder
```

`AdminSeeder` and `ContentSeeder` can run again: they match accounts by email, products and news by slug.

`npm run site:seed` runs the last line from the repository folder, after you add news or products to `ContentSeeder.js`. On the
server, where `.env` sets `DATABASE_URL`, the command is `npx kreft db:seed --class ContentSeeder --force`.

## The administrator area

The pages are **not linked from the public site** and have no register page:

| Address | Page |
| --- | --- |
| `/kreft/administrator` | dashboard: counts, products, download links and news |
| `/kreft/administrator/login` | email and password, then the 6-digit code sent by email |
| `/kreft/administrator/forgot-password` | asks for a reset code by email |
| `/kreft/administrator/reset-password` | the code and a new password |

`admin-login`, `admin-forgetpassword` and `admin-resetpassword` under the same folder redirect to those
pages, so an old bookmark still works. `/register` is not a route: it shows the site's 404 page.

The development account is `admin@kreftjs.com` with the password `admin12345`. Change both with
`ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` before the site is public.

Without `MAIL_URL`, the sign-in and reset codes are printed in the terminal. To send real email, set
`MAIL_URL` in `.env` and install the mailer with `kreft add nodemailer`.

The secret address is not the security: every `/api/admin/...` address checks the signed-in cookie on the
server, and changes need the XSRF header that `api.post` sends by itself. A password reset deletes every
signed-in browser.

## The API

Public:

| Method | Address | What it does |
| --- | --- | --- |
| `GET` | `/api/products` | published products, their installers and download counts |
| `GET` | `/api/products/{slug}` | one published product |
| `GET` | `/api/news` | published news, newest first |
| `GET` | `/api/news/{slug}` | one published news item |
| `POST` | `/api/downloads/{id}/count` | adds one to the installer and to its product |

Signed-in administrators (the dashboard uses these):

| Method | Address |
| --- | --- |
| `GET` | `/api/admin/me`, `/api/admin/stats` |
| `GET` | `/api/admin/products`, `/api/admin/news` (also drafts) |
| `POST`, `PUT`, `PATCH`, `DELETE` | `/api/admin/products`, `/api/admin/products/{id}` |
| `POST` | `/api/admin/products/{id}/downloads` |
| `PATCH`, `DELETE` | `/api/admin/downloads/{id}` |
| `POST`, `PUT`, `PATCH`, `DELETE` | `/api/admin/news`, `/api/admin/news/{id}` |
| `POST` | `/api/admin/logout` |

A product can be added with its installers in one request:

```json
{
  "name": "Kudo",
  "version": "0.1.4",
  "built_with": ["Kreft 0.0.82-beta", "Claude"],
  "tags": ["Vim engine", "Tauri"],
  "downloads": [
    { "os": "macOS", "file": "downloads/kudo-0.1.4-macos-arm64.dmg", "size": "3.9 MB" }
  ]
}
```

`file` accepts a path in `downloads/` or an `https://` link. The public page still downloads the file when
the count request fails; the number is a statistic, not a gate.
