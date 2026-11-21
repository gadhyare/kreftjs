# الفصل الرابع والعشرون: إضافات المحرّرات (Editor plugins)

لكل محرر شائع إضافة رسمية لـ Kreft. جميعها تعطي ملفات `.kreft` **ألوانًا** و**مقتطفات (snippets)** و**Emmet**: اكتب `ul>li.item*3` داخل `<view>`، أو `m10` و`df` و`bgc` داخل `<style>`، ثم وسّعها بمفتاح Tab.

## جدول المحررات

| المحرر | التثبيت | التنزيل كملف | المصدر |
|---|---|---|---|
| VS Code، Antigravity، Cursor، Windsurf، VSCodium | `kreft editor vscode` | `kreft-vscode-2.4.0.vsix` | `editors/vscode` |
| Sublime Text | `kreft editor sublime` | `Kreft.sublime-package` | `editors/sublime` |
| Zed | `kreft editor zed` | `kreft-zed-0.2.0.zip` | `editors/zed` |
| WebStorm، PhpStorm، IntelliJ IDEA، PyCharm، Android Studio | `kreft editor jetbrains` | `kreft-jetbrains-0.1.0.jar` | `editors/jetbrains` |
| Vim، Neovim | `kreft editor vim` | `kreft-vim.zip` | `editors/vim` |

`kreft editor all` يثبّت الخمسة، و`kreft editor` وحده يعرض القائمة.

## تنزيل الإضافة كملف

أضف `--download` فلا تُثبَّت الإضافة، بل تُكتب **ملفًا واحدًا** بالصيغة التي يثبّتها المحرر بنفسه. استعملها لمشاركة الإضافة مع فريقك، أو للاحتفاظ بها، أو لتجهيز حاسوب لا يوجد عليه Kreft:

```bash
kreft editor vscode --download            # kreft-vscode-2.4.0.vsix في هذا المجلد
kreft editor jetbrains --download ~/Downloads
kreft editor all --download plugins       # الملفات الخمسة في ./plugins
```

ودون مشروع Kreft يعمل `npx` الشيء نفسه:

```bash
npx kreftjs@beta editor sublime --download
```

يطبع الأمر اسم الملف وطريقة تثبيته، وهي نفسها أدناه.

## VS Code وAntigravity وCursor وWindsurf

```bash
kreft editor vscode
```

يثبّت الإضافة في كل محرر من هذه يجدده، ويضبط `.vscode/settings.json` في مشروعك. أعد تشغيل المحرر. (`kreft vscode` الأمر نفسه.)

**من ملف:** `kreft editor vscode --download`، ثم في المحرر: *Extensions ← قائمة `...` ← Install from VSIX...* واختر `kreft-vscode-2.4.0.vsix`. أو من الطرفية:

```bash
code --install-extension kreft-vscode-2.4.0.vsix
```

**ماذا تحصل عليه:** ألوان `<view>` و`<style>` و`<script>`، و*Format Document*، ومقتطفات (`kreftjs` و`state` و`action` و`for` و`kreft-wait`…)، وطيّ الأكواد، وEmmet. إن كانت لديك إعدادات `emmet.includeLanguages` خاصة فإن الإضافة تسألك مرة واحدة وتضيف `"kreftjs": "html"` إليها. وللتوسيع بمفتاح Tab اضبط `"emmet.triggerExpansionOnTab": true`.

## Sublime Text

```bash
kreft editor sublime
```

ينسخ الحزمة إلى `Packages/Kreft`. أعد فتح ملفات `.kreft`.

**من ملف:** `kreft editor sublime --download`، ثم *Preferences ← Browse Packages...*، واصعد مجلدًا واحدًا، وضع `Kreft.sublime-package` في `Installed Packages`. لا تغيّر اسم الملف: فاسمه هو اسم الحزمة.

**لـ Emmet:** ثبّت حزمة **Emmet**: *Command Palette ← Package Control: Install Package ← Emmet*. ولا تحتاج ضبطًا.

## Zed

```bash
kreft editor zed
```

يضع الإضافة في `~/.kreft/editors/zed`. في Zed افتح لوحة الأوامر، ونفّذ **zed: install dev extension**، واختر ذلك المجلد. يترجم Zed الإضافة، فيلزم تثبيت [Rust](https://rustup.rs).

**من ملف:** `kreft editor zed --download`، فكّ ضغطه، واختر مجلد `kreft-zed` بالأمر نفسه.

**لـ Emmet:** لا تحتاج إضافة أخرى ولا ضبطًا؛ فإضافة Kreft تشغّل خادم لغة Emmet بنفسها (ينزّله Zed أول مرة). ولإيقافه:

```json
"languages": { "Kreft": { "language_servers": ["!kreft-emmet"] } }
```

## JetBrains IDEs

لـ WebStorm وPhpStorm وIntelliJ IDEA وPyCharm وRubyMine وGoLand وRider وAndroid Studio، الإصدار 2022.3 أو أحدث.

```bash
kreft editor jetbrains
```

يبني الإضافة ويضعها في كل IDE من JetBrains يجده. أعد تشغيل الـ IDE.

**من ملف:** `kreft editor jetbrains --download`، ثم *Settings ← Plugins ← الترس ← Install Plugin from Disk...* واختر `kreft-jetbrains-0.1.0.jar`.

يُفتح ملف `.kreft` كـ HTML، فتُلوَّن وتُكمَّل وسوم HTML وCSS داخل `<style>` وJavaScript داخل `<script>`، ويتوسّع Emmet بـ Tab. والمقتطفات قوالب حيّة (live templates): *Settings ← Editor ← Live Templates ← Kreft*. أما Emmet لـ CSS فيحتاج IDE بدعم الويب (WebStorm أو PhpStorm أو IDEA Ultimate أو PyCharm Professional)، وصيغة Kreft الخاصة مثل `state x = 0` تظهر نصًّا عاديًا.

## Vim وNeovim

```bash
kreft editor vim
```

ينسخ الإضافة إلى `pack/kreft/start/kreft` في مجلدات Vim وNeovim.

**من ملف:** `kreft editor vim --download`، ثم فكّ ضغط `kreft-vim.zip` في `~/.vim/pack/kreft/start/` (وفي Neovim: `~/.config/nvim/pack/kreft/start/`).

**لـ Emmet:** ثبّت [emmet-vim](https://github.com/mattn/emmet-vim) واضغط `Ctrl+y` ثم `,` بعد الاختصار. وفي Neovim (0.11 أو أحدث) يمكنك استعمال خادم لغة Emmet بدلًا منه (`npm i -g @olrtg/emmet-language-server`):

```lua
vim.lsp.config('emmet_language_server', {
  cmd = { 'emmet-language-server', '--stdio' },
  filetypes = { 'html', 'css', 'kreft' },
  init_options = { includeLanguages = { kreft = 'html' } },
})
vim.lsp.enable('emmet_language_server')
```

## محرر آخر

أي محرر يقبل قواعد TextMate يمكنه استعمال `editors/vscode/syntaxes/kreftjs.tmLanguage.json`. ولـ Emmet، قل للمحرر أن يعامل ملفات `.kreft` كـ HTML — وهذا كل ما تفعله الإضافات أعلاه.

## تمارين

1. ثبّت الإضافة لمحررك بـ `kreft editor <name>` وأعد تشغيل المحرر، ثم اكتب `ul>li.item*3` داخل `<view>` ووسّعها.
2. نزّل إضافة محرر آخر كملف بـ `--download` وثبّتها يدويًا.
3. جرّب `kreft editor all --download plugins` وتأكد من الملفات الخمسة وأسمائها.
