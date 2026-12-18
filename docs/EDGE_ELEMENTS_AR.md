# KreftJS Mobile — دليل عناصر Edge للموبايل

دليل عملي ومبسّط لجميع **عناصر Edge الـ 44** (`<edge-*>`) المصممة خصيصًا لتطبيقات **KreftJS Mobile** على أندرويد و iOS. كل عنصر مكتوب بملف `.kreft`، ومهيأ للمس، ويدعم الوضع الداكن واللغة العربية (RTL) تلقائيًا.

![عناصر Edge الـ 44 مصنفة حسب وظيفتها: الهيكل والتخطيط والأزرار والمدخلات والقوائم والنوافذ والنصوص والإيماءات](images-ar/diagrams/edge-elements.png)

### الفهرس

- [1. البداية السريعة (إضافة CSS، التسجيل، والتنسيق)](#1-البداية-السريعة-إضافة-css-التسجيل-والتنسيق)
- [2. الهيكل والتنقل (5)](#2-الهيكل-والتنقل-5)
- [3. عناصر التخطيط (7)](#3-عناصر-التخطيط-7)
- [4. الأزرار والإجراءات (5)](#4-الأزرار-والإجراءات-5)
- [5. النماذج والمدخلات (6)](#5-النماذج-والمدخلات-6)
- [6. القوائم والشبكات والصفحات (7)](#6-القوائم-والشبكات-والصفحات-7)
- [7. النوافذ المنبثقة والقوائم (3)](#7-النوافذ-المنبثقة-والقوائم-3)
- [8. النصوص والوسائط والتنبيهات (7)](#8-النصوص-والوسائط-والتنبيهات-7)
- [9. الإيماءات والخرائط والرسم والويب (4)](#9-الإيماءات-والخرائط-والرسم-والويب-4)

---

## 1. البداية السريعة (إضافة CSS، التسجيل، والتنسيق)

### إنشاء مشروع موبايل جديد أو إضافة العناصر لمشروعك الحالي
```bash
# مشروع موبايل جديد — يأتي جاهزًا بكل عناصر Edge الـ 44 وملف edge.css
npx kreft new my-app --mobile

# وإذا كان لديك مشروع موبايل بالفعل، أضف الحزمة بهذا الأمر
npx kreft mobile:ui
```

### إضافة `ui.css` و`edge.css` و`theme.css` في `frontend/index.html`
```html
<head>
  <link rel="stylesheet" href="ui.css">
  <link rel="stylesheet" href="edge.css">
  <link rel="stylesheet" href="theme.css">
</head>
```
> لا تعدّل `edge.css` مباشرة حتى لا تضيع تعديلاتك عند التحديث. نفّذ `npx kreft publish theme` لينشئ لك `frontend/theme.css` (مرتبًا بعد `ui.css` و`edge.css`، ويشمل `:root[data-theme="light"]` و`:root[data-theme="dark"]`)، وعدّل فيه متغيرات `--edge-bg` و`--edge-fg` و`--edge-card` و`--edge-accent` و`--edge-brand` و`--edge-top-bg` و`--edge-bottom-bg` و`--edge-bottom-active` و`--edge-radius`. ويمكنك أيضًا تبديل الثيم حيًّا من الكود بـ `edge.setTheme({ bg, fg, accent, card, topBg, topFg, bottomBg, bottomActive })` وإعادته بـ `edge.clearTheme()`.

### استدعاء عناصر Edge في `frontend/index.html`
```html
<script>
  Kreftjs.app()
    // الأسهل والأفضل: تحميل أي عنصر <edge-*> تلقائيًا عند استخدامه
    .components('edge-', 'components/edge/')

    // أو تسجيل عنصر واحد فقط يدويًا:
    // .component('edge-button', 'components/edge/EdgeButton.kreft')
    .mount('#app')
</script>
```
> لا تقلق بشأن الحجم: أي عنصر `<edge-*>` لا تستخدمه في صفحاتك يُحذف تلقائيًا عند البناء بأمر `kreft mobile:build`.

### التحكم بالشريط العلوي والسفلي من أي صفحة
من داخل أي صفحة موبايل يمكنك تغيير عنوان الشريط أو شكله مباشرة عبر `use edge`:
```html
use edge

on ready {
  edge.setup({
    bg: '#f4f7f5',
    top: { title: 'الطلبات', subtitle: '12 قيد الانتظار', menu: true },
    bottom: { variant: 'floating', labels: 'always' },
  })
}
```
وعندما تحتاج شاشة كاملة (مثل الترحيب أو الكاميرا)، استدعِ `edge.hideBars()` ثم أعد إظهارهما بـ `edge.showBars()`.

### كيف تضيف `class` وCSS مخصص لأي عنصر Edge؟
- **إضافة `class` أو `:class` أو `style` مباشرة على العنصر:** يمرّر Kreft تلقائيًا `class` و`:class` و`style` إلى العنصر الجذري داخل `<edge-card>` و`<edge-button>` وبقية عناصر `<edge-*>` مع دمجها دون حذف أصناف العنصر الأصلية (وتعمل مع Tailwind/DaisyUI أيضًا):
  ```html
  <edge-card class="my-card mb-4" :class="{ active: selected }" style="--edge-radius: 22px;" title="عنوان البطاقة">
    <p>محتوى البطاقة</p>
  </edge-card>
  <edge-button class="my-cta mt-3" label="حفظ"></edge-button>
  ```
  - **لتنسيق العنصر الجذري نفسه** اكتب `.my-card { ... }` مباشرة داخل `<style scoped>` أو `theme.css`.
  - **لتنسيق جزء داخلي داخل المكوّن** (مثل `.ec-title` داخل `<edge-card>`) استعمل `:deep(...)` داخل `<style scoped>` مثل `.my-card :deep(.ec-title) { color: #0ea5e9; }`، أو ضع القاعدة في `<style>` غير مقيد أو في `frontend/theme.css`.
- **تعديل سريع بالخصائص والمتغيرات:** مرّر متغيرات `--edge-*` داخل `style` (مثل `style="--edge-accent: #10b981;"`)، أو استخدم خصائص مثل `bg` و`color` و`pad` و`radius` مباشرة.
- **تعديل العنصر بالكامل:** نفّذ `npx kreft publish edge EdgeCard` أو `npx kreft publish edge EdgeButton` وعدّل `<style scoped>` داخل ملف المكوّن كما تشاء.
- **محتاج عنصر غير موجود في Edge؟** أنشئ ملف `frontend/components/edge/EdgeRating.kreft` وسيعمل مباشرة كـ `<edge-rating>` — يمكنك تنسيقه بمتغيرات `--edge-*` (ليعمل بدون إنترنت) أو تغليف مكونات DaisyUI 5 (`npx kreft add daisyui`).

---

## 2. الهيكل والتنقل (5)

![عناصر الهيكل والتنقل كما تظهر.](images/edge-guide-2.png)

### `<edge-shell>`
الإطار الأساسي لشاشة الموبايل؛ يثبّت الشريط العلوي والسفلي في مكانهما ويجعل المحتوى الأوسط فقط قابلاً للتمرير.
- **الخصائص:** `scroll=true`, `bg=''` | **المواضع (Slots):** `top`، الافتراضي، `bottom`
```html
<edge-shell>
  <template k-slot:top><edge-top-bar title="الرئيسية"></edge-top-bar></template>
  <div class="p-4">محتوى الصفحة</div>
  <template k-slot:bottom><edge-bottom-nav items={nav}></edge-bottom-nav></template>
</edge-shell>
```

### `<edge-top-bar>`
الشريط العلوي للشاشة — يعرض العنوان والعنوان الفرعي وزر الرجوع والتأثير الزجاجي (`blur`) وأزرار الإجراءات.
- **الخصائص:** `title=''`, `subtitle=''`, `back=false`, `autoBack=true`, `bg=''`, `color=''`, `border=true`, `center=false`, `elevated=false`, `blur=false`, `large=false`, `loading=false`, `left=[]`, `right=[]`
- **الأحداث:** `@back`, `@action`
```html
<edge-top-bar title="حسابي" subtitle="الإعدادات" back blur @back={goBack}></edge-top-bar>
```

### `<edge-bottom-nav>`
شريط التنقل السفلي للهاتف. يدعم الشكل العائم (`floating`) وشارات الإشعارات والاهتزاز اللمسي وتمييز الصفحة النشطة تلقائيًا.
- **الخصائص:** `items=[]`, `active=''`, `labels='always'` (`always|active|never`), `indicator='pill'` (`pill|line|none`), `floating=false`, `blur=false`, `haptics=true`, `bg=''`, `color=''`, `activeColor=''`
- **الأحداث:** `@select`
```html
<edge-bottom-nav floating blur items={[
  { label: 'الرئيسية', icon: 'home', to: '/' },
  { label: 'الرسائل', icon: 'mail', to: '/chat', badge: 3 }
]} @select={onTab}></edge-bottom-nav>
```

### `<edge-side-nav>`
القائمة الجانبية المنزلقة؛ يمكن إغلاقها بالسحب من الحافة أو بالضغط خارجها، وتنعكس جهتها تلقائيًا في اللغة العربية.
- **الخصائص:** `k-model`, `side='start'`, `width=308`, `title=''`, `subtitle=''`, `avatar=''`, `items=[]`, `active=''`, `swipe=true`, `dismissible=true`
- **الأحداث:** `@update:modelValue`, `@select`, `@close`
```html
<edge-side-nav k-model="drawerOpen" title="تطبيقي" items={menuItems} @select={openItem}></edge-side-nav>
```

### `<edge-tab-row>`
صف تبويبات أفقي يتمرر بسلاسة عندما يزداد عدد التبويبات عن عرض الشاشة.
- **الخصائص:** `k-model`, `tabs=[]`, `fill=false`, `variant='line'`, `color=''`, `border=true`
- **الأحداث:** `@update:modelValue`
```html
<edge-tab-row k-model="tab" tabs={[
  { label: 'الكل', value: 'all' },
  { label: 'غير مقروء', value: 'unread', badge: 4 }
]}></edge-tab-row>
```

---

## 3. عناصر التخطيط (7)

![عناصر التخطيط: الصف والفاصل والخط والتكديس والتمرير الأفقي.](images/edge-guide-3.png)

### `<edge-card>`
بطاقة موبايل جاهزة (صف عنصر عادي مع خانة `trailing`، أو لوحة بعنوان، أو لافتة `hero` غنية) دون أن تكتب سطر CSS واحدًا.
- **الخصائص:** `title=''`, `subtitle=''`, `kicker=''`, `badge=''`, `badgeTone='success'`, `icon=''`, `logo=''`, `bg=''`, `color=''`, `hero=false`, `pad=16`, `radius=0`, `bordered=true`, `clickable=false` | **الأحداث:** `@click` | **الخانات:** الافتراضية، `trailing`، `footer`
```html
<edge-card hero kicker="سوق طازج" title="خضار" subtitle="منتجات اليوم" logo="logo-mark.svg" bg="#183B2F" color="#fff"></edge-card>
```

### `<edge-column>`
يرتّب العناصر عموديًا بمسافات متناسقة دون الحاجة لكتابة أكواد Flexbox في كل مرة.
- **الخصائص:** `gap=8`, `align='stretch'`, `justify='start'`, `pad=0`, `grow=false`
```html
<edge-column gap={12} pad={16}>
  <edge-text weight={700}>مرحبًا</edge-text>
  <edge-button label="متابعة" full></edge-button>
</edge-column>
```

### `<edge-row>`
يضع العناصر جنبًا إلى جنب مع تحكم بسيط بالمحاذاة والالتفاف (`wrap`).
- **الخصائص:** `gap=8`, `align='center'`, `justify='start'`, `wrap=false`, `pad=0`, `grow=false`
```html
<edge-row gap={12} justify="between">
  <edge-text>الإجمالي</edge-text>
  <edge-text weight={700}>$24.00</edge-text>
</edge-row>
```

### `<edge-stack>`
يضع العناصر فوق بعضها البعض (العنصر الأخير يظهر في الأعلى) — مثالي لكتابة نص فوق صورة أو تثبيت شارة على أيقونة.
- **الخصائص:** `align='center'`, `height=0`
```html
<edge-stack height={180}>
  <edge-image src="banner.jpg" radius={16}></edge-image>
  <edge-text color="#fff" weight={700}>مميز</edge-text>
</edge-stack>
```

### `<edge-spacer>`
يمنحك مسافة مرنة تفصل بين عنصرين داخل صف أو عمود، أو مسافة محددة بالبكسل عبر `size={16}`.
- **الخصائص:** `size=0`
```html
<edge-row>
  <edge-text>يمين</edge-text>
  <edge-spacer></edge-spacer>
  <edge-text>يسار</edge-text>
</edge-row>
```

### `<edge-divider>`
خط فاصل خفيف بين الأقسام، ويمكنك وضع كلمة في منتصفه مثل "أو" في شاشات تسجيل الدخول.
- **الخصائص:** `vertical=false`, `inset=0`, `color=''`, `label=''`, `space=0`
```html
<edge-divider label="أو"></edge-divider>
```

### `<edge-scroll-view>`
منطقة تمرير مستقلة — ممتازة لشرائط الفلترة الأفقية أو البطاقات القابلة للتمرير مع الالتقاط (`snap`).
- **الخصائص:** `horizontal=false`, `snap=false`, `hideBar=false`, `height=0`
- **الأحداث:** `@scroll`
```html
<edge-scroll-view horizontal snap hideBar>
  <edge-chip label="الكل" selected></edge-chip>
  <edge-chip label="جديد"></edge-chip>
</edge-scroll-view>
```

---

## 4. الأزرار والإجراءات (5)

![عناصر الأزرار والإجراءات كما تظهر.](images/edge-guide-4.png)

### `<edge-button>`
زر مصمم للمس الإبهام بـ 7 أنماط جاهزة ومؤشر تحميل مدمج وأيقونات واهتزاز لمسي خفيف عند الضغط.
- **الخصائص:** `label=''`, `icon=''`, `iconEnd=''`, `variant='filled'` (`filled|tonal|soft|outline|text|danger|success`), `size='md'` (`sm|md|lg`), `full=false`, `round=false`, `square=false`, `loading=false`, `disabled=false`, `badge=''`, `type='button'`, `bg=''`, `color=''`, `haptics=true`
- **الأحداث:** `@click`
```html
<edge-button label="حفظ" icon="check" variant="filled" full @click={save}></edge-button>
```

### `<edge-button-group>`
شريط اختيارات مقسّم (Segmented Control) لاختيار وضع واحد مثل يومي / أسبوعي / شهري.
- **الخصائص:** `k-model`, `options=[]`, `full=true`, `size='md'`, `disabled=false`, `bg=''`, `activeColor=''`
- **الأحداث:** `@update:modelValue`
```html
<edge-button-group k-model="view" options={[
  { label: 'يومي', value: 'day' },
  { label: 'أسبوعي', value: 'week' }
]}></edge-button-group>
```

### `<edge-fab>`
الزر العائم فوق الشاشة — استخدمه كزر `+` دائري، أو زر عريض بعنوان (`extended`)، أو قائمة إجراءات منبثقة (`actions`).
- **الخصائص:** `icon='plus'`, `label=''`, `extended=false`, `position='end'`, `bg=''`, `color=''`, `size='md'`, `variant='filled'`, `hidden=false`, `loading=false`, `disabled=false`, `actions=[]`
- **الأحداث:** `@click`, `@action`
```html
<edge-fab icon="plus" @click={addItem}></edge-fab>
```

### `<edge-chip>`
شريحة خفيفة للوسوم والفلاتر السريعة، تدعم التحديد وزر الإغلاق.
- **الخصائص:** `label=''`, `icon=''`, `selected=false`, `check=false`, `closable=false`, `disabled=false`, `size='md'`, `tone='neutral'`
- **الأحداث:** `@click`, `@close`
```html
<edge-chip label="نشط" selected closable @click={toggle} @close={remove}></edge-chip>
```

### `<edge-pressable>`
يحوّل أي بطاقة أو عنصر مخصص إلى مساحة قابلة للضغط بتأثير لمسي ودعم للضغط المطوّل.
- **الخصائص:** `feedback='opacity'` (`opacity|scale|highlight|none`), `radius=0`, `disabled=false`, `haptics=false`
- **الأحداث:** `@press`, `@longpress`, `@pressin`, `@pressout`
```html
<edge-pressable feedback="scale" haptics @press={open} @longpress={showMenu}>
  <div class="card">اضغط أو استمر بالضغط</div>
</edge-pressable>
```

---

## 5. النماذج والمدخلات (6)

![عناصر النماذج والمدخلات كما تظهر.](images/edge-guide-5.png)

### `<edge-text-input>`
حقل نصي مريح للهاتف (يمنع التكبير التلقائي المزعج في iOS) مع عنوان، تلميح، رسالة خطأ، زر مسح، وإظهار كلمة المرور.
- **الخصائص:** `k-model`, `label=''`, `placeholder=''`, `type='text'`, `icon=''`, `hint=''`, `error=''`, `clearable=false`, `multiline=false`, `rows=3`, `maxlength=0`, `disabled=false`, `readonly=false`, `required=false`, `loading=false`, `counter=false`, `prefix=''`, `suffix=''`, `variant='outline'`, `size='md'`
- **الأحداث:** `@update:modelValue`, `@enter`, `@focus`, `@blur`
```html
<edge-text-input k-model="email" label="البريد الإلكتروني" type="email" clearable @enter={submit}></edge-text-input>
```

### `<edge-select>`
قائمة منسدلة أنيقة تفتح منتقي النظام الأصلي في الهاتف.
- **الخصائص:** `k-model`, `options=[]`, `label=''`, `placeholder=''`, `hint=''`, `error=''`, `icon=''`, `variant='outline'`, `disabled=false`, `required=false`
- **الأحداث:** `@update:modelValue`
```html
<edge-select k-model="country" label="الدولة" options={['الصومال', 'السعودية', 'الإمارات']} placeholder="اختر…"></edge-select>
```

### `<edge-toggle>`
مفتاح تشغيل وإيقاف جاهز لشاشات الإعدادات مع عنوان ووصف مختصر تحته.
- **الخصائص:** `k-model`, `label=''`, `subtitle=''`, `icon=''`, `color=''`, `disabled=false`, `loading=false`
- **الأحداث:** `@update:modelValue`
```html
<edge-toggle k-model="notify" label="الإشعارات" subtitle="تحديثات الطلبات"></edge-toggle>
```

### `<edge-checkbox>`
مربع اختيار مناسب للمس للموافقة على الشروط أو قوائم المهام.
- **الخصائص:** `k-model`, `label=''`, `subtitle=''`, `color=''`, `disabled=false`, `indeterminate=false`
- **الأحداث:** `@update:modelValue`
```html
<edge-checkbox k-model="agree" label="أوافق على الشروط والأحكام"></edge-checkbox>
```

### `<edge-radio-group>`
اختيار خيار واحد من عدة خيارات، سواء كصفوف عادية أو بطاقات قابلة للنقر (`cards`).
- **الخصائص:** `k-model`, `options=[]`, `horizontal=false`, `cards=false`, `color=''`
- **الأحداث:** `@update:modelValue`
```html
<edge-radio-group k-model="plan" cards options={[
  { label: 'مجاني', value: 'free', subtitle: '$0 شهريًا' },
  { label: 'احترافي', value: 'pro', subtitle: '$9 شهريًا' }
]}></edge-radio-group>
```

### `<edge-slider>`
شريط تمرير سلس لاختيار الأرقام مثل مستوى الصوت أو نطاق السعر مع عرض القيمة مباشرة.
- **الخصائص:** `k-model`, `min=0`, `max=100`, `step=1`, `label=''`, `showValue=false`, `unit=''`, `iconStart=''`, `iconEnd=''`, `color=''`, `disabled=false`
- **الأحداث:** `@update:modelValue`, `@change`
```html
<edge-slider k-model="volume" min={0} max={100} step={5} label="الصوت" unit="%" showValue></edge-slider>
```

---

## 6. القوائم والشبكات والصفحات (7)

![عناصر القوائم والشبكات والصفحات كما تظهر.](images/edge-guide-6.png)

### `<edge-list>`
قائمة صفوف جاهزة لشاشات الإعدادات أو القوائم — مرّر مصفوفة `items` للسرعة أو استخدم موضع `item` لتصميم الصف بنفسك.
- **الخصائص:** `items=[]`, `inset=false`, `margin=12`, `divider=true`, `dense=false`, `header=''`, `footer=''`
- **الأحداث:** `@select`
```html
<edge-list inset header="الإعدادات" items={[
  { title: 'الإشعارات', icon: 'bell', chevron: true },
  { title: 'الخصوصية', icon: 'lock', chevron: true }
]} @select={openRow}></edge-list>
```

### `<edge-virtual-list>`
يحافظ على سلاسة التمرير حتى مع آلاف العناصر لأنه يرسم الصفوف الظاهرة أمام المستخدم فقط.
- **الخصائص:** `items=[]`, `itemHeight=56`, `height=0`, `overscan=6`
- **الأحداث:** `@end`
```html
<edge-virtual-list items={rows} itemHeight={56} height={420} @end={loadMore}>
  <template k-slot:item="row"><div class="p-3">{row.title}</div></template>
</edge-virtual-list>
```

### `<edge-lazy-grid>`
شبكة متعددة الأعمدة (ممتازة للمنتجات والصور) تحمّل العناصر على دفعات كلما نزل المستخدم للأسفل.
- **الخصائص:** `items=[]`, `columns=2`, `min=0`, `gap=8`, `step=24`
- **الأحداث:** `@more`
```html
<edge-lazy-grid items={photos} columns={2} gap={10} @more={loadMore}>
  <template k-slot:item="p"><edge-image src={p.url} ratio="1/1" radius={12}></edge-image></template>
</edge-lazy-grid>
```

### `<edge-accordion>`
أقسام قابلة للفتح والطي — مثالية للأسئلة الشائعة أو تفاصيل الطلبات.
- **الخصائص:** `title=''`, `icon=''`, `k-model`, `items=[]`, `single=false`, `inset=false`
- **الأحداث:** `@update:modelValue`, `@toggle`
```html
<edge-accordion title="معلومات الشحن" k-model="open">
  التوصيل خلال يومين إلى ثلاثة أيام عمل.
</edge-accordion>
```

### `<edge-carousel>`
شريط بطاقات يُسحب أفقيًا مع إظهار طرف البطاقة التالية حتى يدرك المستخدم فورًا إمكانية السحب.
- **الخصائص:** `items=[]`, `peek=28`, `gap=12`, `dots=true`, `autoplay=0`
- **الأحداث:** `@change`
```html
<edge-carousel items={banners} dots @change={onSlide}>
  <template k-slot:item="b"><edge-image src={b.img} ratio="16/9" radius={16}></edge-image></template>
</edge-carousel>
```

### `<edge-pager>`
شرائح بعرض الشاشة الكامل للتنقل بالسحب — مناسبة لشاشات الترحيب أو استعراض الصور.
- **الخصائص:** `k-model`, `count=0`, `dots=true`, `height=0`
- **الأحداث:** `@update:modelValue`
```html
<edge-pager k-model="step" count={3} dots height={300}>
  <div>شريحة 1</div>
  <div>شريحة 2</div>
  <div>شريحة 3</div>
</edge-pager>
```

### `<edge-refreshable>`
يضيف حركة السحب للأسفل لتحديث البيانات (Pull to Refresh) حول أي قائمة أو محتوى.
- **الخصائص:** `refreshing=false`, `threshold=70`, `height=0`
- **الأحداث:** `@refresh`
```html
<edge-refreshable refreshing={loading} @refresh={reload}>
  <edge-list items={orders}></edge-list>
</edge-refreshable>
```

---

## 7. النوافذ المنبثقة والقوائم (3)

![النوافذ المنبثقة والقوائم كما تظهر.](images/edge-guide-7.png)

### `<edge-bottom-sheet>`
لوحة تصعد من أسفل الشاشة ويمكن إغلاقها بسهولة بالسحب للأسفل.
- **الخصائص:** `k-model`, `title=''`, `subtitle=''`, `size='auto'`, `handle=true`, `closeButton=false`, `dismissible=true`
- **الأحداث:** `@update:modelValue`, `@close`
```html
<edge-bottom-sheet k-model="sheetOpen" title="تصفية النتائج">
  <edge-button label="تطبيق" full @click={apply}></edge-button>
</edge-bottom-sheet>
```

### `<edge-modal>`
نافذة حوار للتأكيدات والتنبيهات أو النماذج السريعة مع موضع `footer` لأزرار الإجراءات.
- **الخصائص:** `k-model`, `title=''`, `icon=''`, `tone='accent'`, `position='center'`, `fullscreen=false`, `dismissible=true`, `closeButton=true`
- **الأحداث:** `@update:modelValue`, `@close`
```html
<edge-modal k-model="confirmOpen" title="حذف العنصر؟">
  لا يمكن التراجع عن هذا الإجراء.
  <template k-slot:footer>
    <edge-button label="حذف" variant="danger" @click={remove}></edge-button>
  </template>
</edge-modal>
```

### `<edge-menu>`
قائمة خيارات تنبثق من أي زر، وعند إضافة `sheet` تظهر كلوحة خيارات سفلية مريحة على الهاتف.
- **الخصائص:** `items=[]`, `align='end'`, `sheet=false`
- **الأحداث:** `@select`, `@open`, `@close`
```html
<edge-menu sheet items={[{ label: 'تعديل', id: 'edit' }, { label: 'حذف', id: 'del' }]} @select={onPick}>
  <edge-button icon="more" square variant="text"></edge-button>
</edge-menu>
```

---

## 8. النصوص والوسائط والتنبيهات (7)

![عناصر النصوص والوسائط والتنبيهات كما تظهر.](images/edge-guide-8.png)

### `<edge-text>`
نصوص متناسقة للموبايل مع أحجام جاهزة وألوان هادئة وقصّ تلقائي بعد عدد معين من الأسطر (`lines={2}`).
- **الخصائص:** `value=''`, `size='md'` (`xs|sm|md|lg|xl|2xl`), `weight=400`, `color=''`, `muted=false`, `tone=''`, `align=''`, `lines=0`, `mono=false`, `upper=false`
```html
<edge-text size="lg" weight={700} lines={2}>النشاط الأخير</edge-text>
```

### `<edge-icon>`
يعرض أيقونة SVG مدمجة عبر `name` أو صورة عبر `src` أو إيموجي عبر `text`، ويعكس أيقونات الاتجاه تلقائيًا في RTL.
- **الخصائص:** `name=''`, `size=24`, `color=''`, `src=''`, `text=''`, `stroke=2`, `filled=false`, `mirror='auto'`
```html
<edge-icon name="heart" size={24} color="#e11d48"></edge-icon>
```

### `<edge-image>`
صورة بالتحميل الكسول تحافظ على أبعادها حتى لا تهتز الصفحة أثناء التحميل.
- **الخصائص:** `src=''`, `alt=''`, `ratio=''`, `radius=0`, `round=false`, `fit='cover'`, `placeholder=''`, `width=0`, `height=0`
- **الأحداث:** `@load`, `@error`
```html
<edge-image src="photo.jpg" ratio="16/9" radius={14}></edge-image>
```

### `<edge-badge>`
عداد صغير أو وسم حالة أو نقطة إشعار نابضة تثبّتها على الأيقونات والتبويبات.
- **الخصائص:** `value=''`, `dot=false`, `max=99`, `tone='danger'`, `soft=false`, `ring=false`, `pulse=false`
```html
<edge-badge value={5} tone="danger"></edge-badge>
<edge-badge dot pulse tone="success"></edge-badge>
```

### `<edge-progress-bar>`
يعرض نسبة التقدم للرفع أو المزامنة كشريط أفقي أو حلقة دائرية (`circle`).
- **الخصائص:** `value=0`, `max=100`, `height=6`, `color=''`, `tone='accent'`, `label=''`, `showValue=false`, `indeterminate=false`, `circle=false`, `size=64`
```html
<edge-progress-bar value={65} showValue></edge-progress-bar>
<edge-progress-bar circle value={80} showValue></edge-progress-bar>
```

### `<edge-activity-indicator>`
مؤشر تحميل دائري خفيف لحالات الانتظار وجلب البيانات.
- **الخصائص:** `size=28`, `color=''`, `label='Loading'`, `thickness=3`
```html
<edge-activity-indicator size={32}></edge-activity-indicator>
```

### `<edge-shape>`
شكل هندسي ملون (دائرة أو نجمة أو مربع مدور) — مفيد لصور الأحرف الرمزية وشارات الأيقونات.
- **الخصائص:** `shape='circle'`, `size=40`, `width=0`, `height=0`, `color=''`, `border=''`, `radius=12`
```html
<edge-shape shape="circle" size={44} color="#fb5f02">K</edge-shape>
```

---

## 9. الإيماءات والخرائط والرسم والويب (4)

![الإيماءات والخريطة والرسم والويب كما تظهر.](images/edge-guide-9.png)

### `<edge-gesture-area>`
يلتقط إيماءات اللمس — النقر، النقر المزدوج، الضغط المطوّل، والسحب في أي اتجاه — فوق أي عنصر تضعه بداخله.
- **الأحداث:** `@tap`, `@doubletap`, `@longpress`, `@swipe`, `@swipeleft`, `@swiperight`, `@swipeup`, `@swipedown`
```html
<edge-gesture-area @swipeleft={next} @swiperight={prev} @doubletap={like}>
  <edge-image src={photo} ratio="4/3"></edge-image>
</edge-gesture-area>
```

### `<edge-map>`
بطاقة خريطة تفاعلية جاهزة تعتمد على OpenStreetMap مباشرة — بلا مفتاح API وبلا مكتبات خارجية.
- **الخصائص:** `lat=2.0469`, `lng=45.3182`, `zoom=14`, `height=260`, `label=''`, `provider='osm'`, `showControls=true`
- **الأحداث:** `@locate`, `@directions`
```html
<edge-map lat={2.0469} lng={45.3182} zoom={14} label="مقديشو" @locate={onLocate}></edge-map>
```

### `<edge-canvas>`
مساحة رسم ثنائية الأبعاد عالية الدقة مع دعم اللمس والمؤشر — مناسبة للتوقيع الإلكتروني أو الرسوم البسيطة.
- **الخصائص:** `width=0`, `height=200`, `redraw=0`
- **الأحداث:** `@draw`, `@pointer`
```html
<edge-canvas height={220} redraw={tick} @draw={renderCanvas}></edge-canvas>
```

### `<edge-web-view>`
يعرض ملف HTML محليًا أو صفحة ويب داخل شاشة تطبيقك مع شريط عنوان علوي اختياري.
- **الخصائص:** `src=''`, `height=0`, `sandbox='allow-scripts allow-forms allow-popups'`, `title='Web page'`, `showBar=true`
- **الأحداث:** `@load`, `@error`
```html
<edge-web-view src="web-demo.html" height={420} title="المساعدة"></edge-web-view>
```
