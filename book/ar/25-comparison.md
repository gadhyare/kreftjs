# الفصل الخامس والعشرون: مقارنة مع Angular و Vue و React و Svelte و Next و Nuxt و SvelteKit و Astro و Nest و AdonisJS و Kreft

هذه خريطة تساعدك على الاختيار، وليست ترتيبًا من الأفضل إلى الأسوأ. كل هذه الأدوات جيدة، وأغلبها أقدم وأكبر وأشهر من Kreft.

أول ما يجب معرفته: **هذه الأدوات الإحدى عشرة ليست من نوع واحد**، فلا تصح مقارنتها كلها في جدول واحد.

| النوع | الأدوات | ما الذي تعطيك إياه |
|---|---|---|
| مكتبة أو إطار واجهات | React، Vue، Svelte، Angular | المكوّنات والتفاعل في المتصفح |
| إطار فوقي (meta-framework) | Next (فوق React)، Nuxt (فوق Vue)، SvelteKit (فوق Svelte) | واجهة + رسم على الخادم + مسارات API |
| إطار مواقع المحتوى | Astro | صفحات شبه ثابتة مع «جزر» تفاعلية |
| إطار خلفية | NestJS، AdonisJS | API وخدمات؛ AdonisJS على طريقة Laravel مع قاعدة بيانات وتسجيل دخول |
| إطار كامل | Kreft | واجهة + خلفية + قاعدة بيانات + تسجيل دخول في أداة واحدة |

## 1. نظرة عامة

| | النوع | الجهة الراعية | أول ظهور | اللغة | الترخيص |
|---|---|---|---|---|---|
| **Angular** | إطار واجهات كامل | Google | 2016 (بعد AngularJS 2010) | TypeScript إلزاميًا | MIT |
| **React** | مكتبة واجهات | Meta | 2013 | JavaScript أو TypeScript مع JSX | MIT |
| **Vue** | إطار واجهات تدريجي | مجتمع مستقل (Evan You) | 2014 | JavaScript أو TypeScript | MIT |
| **Svelte** | مترجم واجهات | مجتمع مستقل، بدعم Vercel | 2016 | JavaScript أو TypeScript | MIT |
| **Next.js** | إطار فوق React | Vercel | 2016 | TypeScript أولًا | MIT |
| **Nuxt** | إطار فوق Vue | NuxtLabs ثم Vercel | 2016 | TypeScript أولًا | MIT |
| **Astro** | مواقع المحتوى | شركة Astro ومجتمعها | 2021 | TypeScript أولًا | MIT |
| **SvelteKit** | إطار فوق Svelte | مجتمع Svelte، بدعم Vercel | 2020 (الإصدار 1.0 في 2022) | JavaScript أو TypeScript | MIT |
| **NestJS** | خلفية Node.js | مجتمع مستقل (Kamil Myśliwiec) | 2017 | TypeScript | MIT |
| **AdonisJS** | خلفية MVC على طريقة Laravel | مجتمع مستقل (Harminder Virk) | 2015 | TypeScript | MIT |
| **Kreft** | إطار كامل | مشروع صغير جديد | 2026 (الإصدار الحالي 0.1.19) | JavaScript أو TypeScript | Elastic-2.0 |

ملاحظة عن الترخيص: Elastic-2.0 يسمح بالاستخدام والتعديل، لكنه ليس ترخيصًا مفتوح المصدر بتعريف OSI (يمنع مثلًا تقديم الإطار نفسه كخدمة مُدارة). الباقي كله MIT.

## 2. الواجهة: Angular و React و Vue و Svelte و Kreft

| | **Angular** | **React** | **Vue** | **Svelte** | **Kreft** |
|---|---|---|---|---|---|
| **شكل المكوّن** | صنف TypeScript + قالب HTML | دالة تعيد JSX | ملف `.vue` | ملف `.svelte` | ملف `.kreft` |
| **التفاعلية** | Signals (و RxJS) | `useState` وإعادة تنفيذ الدالة | `ref` و `reactive` | Runes: `$state` و `$derived` | `state` و `derive` و `action` |
| **Virtual DOM** | لا | نعم | نعم | لا | لا |
| **القوالب** | `@if` و `@for` | JavaScript داخل JSX | `v-if` و `v-for` | `{#if}` و `{#each}` | `k-if` و `{for x in list}` |
| **الموجّه (Router)** | مدمج | مكتبة خارجية | رسمي منفصل (Vue Router) | مع SvelteKit | مدمج |
| **الحالة المشتركة** | خدمات + Signals | Context أو Zustand أو Redux | Pinia | Stores و Runes | `store` مدمج، مع حفظ تلقائي |
| **النماذج والتحقق** | مدمج وقوي | مكتبات خارجية | مكتبات خارجية | مكتبات خارجية | مدمج |
| **CSS محصور بالمكوّن** | نعم | لا (مكتبات أو CSS Modules) | `<style scoped>` | نعم تلقائيًا | `<style scoped>` |
| **العربية و RTL** | i18n رسمي | مكتبات خارجية | مكتبة vue-i18n | مكتبات خارجية | مدمج |
| **منحنى التعلّم** | حاد | متوسط | سهل | سهل | سهل (كلمات بسيطة) |
| **المكتبات وفرص العمل** | كبيرة جدًا، خاصة في الشركات | الأكبر | كبيرة | متوسطة وتنمو | صغيرة وجديدة |

العدّاد نفسه في كل واحدة:

```jsx
// React
function Counter() {
  const [count, setCount] = useState(0)
  return <button onClick={() => setCount(count + 1)}>{count}</button>
}
```

```vue
<!-- Vue -->
<script setup>
import { ref } from 'vue'
const count = ref(0)
</script>
<template><button @click="count++">{{ count }}</button></template>
```

```svelte
<!-- Svelte -->
<script>let count = $state(0)</script>
<button onclick={() => count++}>{count}</button>
```

```ts
// Angular
@Component({
  selector: 'app-counter',
  template: `<button (click)="count.update(n => n + 1)">{{ count() }}</button>`,
})
export class Counter { count = signal(0) }
```

```html
<!-- Kreft -->
state count = 0
action add() { count++ }

<view><button @click={add}>{count}</button></view>
```

## 3. التطبيق الكامل: Next و Nuxt و SvelteKit و Astro و Nest و AdonisJS و Kreft

| | **Next.js** | **Nuxt** | **SvelteKit** | **Astro** | **NestJS** | **AdonisJS** | **Kreft** |
|---|---|---|---|---|---|---|---|
| **ما هو** | إطار React | إطار Vue | إطار Svelte | مواقع محتوى بجزر تفاعلية | خلفية (وحدات وحقن اعتماديات) | خلفية MVC على طريقة Laravel | واجهة وخلفية معًا |
| **المكوّنات** | React | Vue | Svelte | ملفات Astro، وبداخلها React أو Vue أو Svelte | لا يوجد | قوالب Edge، أو React و Vue و Svelte عبر Inertia | ملفات `.kreft` |
| **رسم الصفحات على الخادم** | نعم، لكل زائر (SSR و SSG و ISR و Server Components) | نعم، لكل زائر (SSR و SSG) | نعم، لكل زائر، أو مسبقًا (prerender) | نعم، غالبًا وقت البناء | لا | قوالب Edge، أو SSR مع Inertia | وقت البناء (`--prerender`)، وعند الطلب لمحركات البحث ومعاينات الروابط فقط |
| **JavaScript المرسل للمتصفح** | React + كود الصفحة | Vue + كود الصفحة | قليل (Svelte يُترجَم) | يقترب من الصفر | — | حسب الواجهة التي تختارها | الإطار دائمًا (نحو 47 كيلوبايت مضغوطة) |
| **طبقة قاعدة البيانات** | لا (Prisma أو Drizzle) | لا | لا | لا | لا (TypeORM أو Prisma أو MikroORM) | Lucid (Active Record) مع migrations و seeders و factories | Active Record مدمج، مع migrations و seeders و factories |
| **تسجيل الدخول و 2FA ورموز API** | لا (Auth.js وغيرها) | لا (وحدة إضافية) | لا (Better Auth وغيرها) | لا | لا (Passport أو كودك) | تسجيل الدخول ورموز API رسمية، و2FA بحزم إضافية | الثلاثة مدمجة في كل مشروع جديد |
| **الطوابير والبريد والجدولة والكاش** | لا | لا | لا | لا | وحدات | البريد والكاش رسميان، والطوابير والجدولة بحزم إضافية | مدمج |
| **تطبيقات الهاتف وسطح المكتب** | لا (React Native مشروع آخر) | لا (Capacitor يدويًا) | لا (Capacitor أو Tauri يدويًا) | لا | لا | لا | أوامر جاهزة: Capacitor و Electron و Tauri و HarmonyOS |
| **MCP لوكلاء الذكاء الاصطناعي** | لا | لا | لا | لا | لا | لا | مدمج |
| **تثبيت الحزم بفحص أمني** | npm أو pnpm كما هما | npm أو pnpm كما هما | npm أو pnpm كما هما | npm أو pnpm كما هما | npm أو pnpm كما هما | npm أو pnpm كما هما | `kreft add`: التوقيع و provenance وعمر الإصدار والأسماء المقلَّدة وفحص الكود قبل التثبيت |
| **اعتماديات التشغيل** | كثيرة | كثيرة | قليلة | كثيرة | بعضها | بعضها | لا شيء |
| **النشر** | Vercel أو أي خادم Node | أي خادم (Nitro) | أي مكان عبر adapters | أي استضافة ثابتة | أي خادم Node | أي خادم Node | ملفات ثابتة، أو خادم Node مع الخلفية |
| **المجتمع والتوظيف** | كبير جدًا | كبير | متوسط ويكبر | كبير | كبير | متوسط | صغير وجديد |

## 4. الأداء في رسم القوائم

هذه أرقام تشغيل Kreft نفسه لاختبار [js-framework-benchmark](https://github.com/krausest/js-framework-benchmark) بتاريخ 2026-11-05 (Chrome 156، Apple M5، وسيط 8 تكرارات، بالمللي ثانية، والأقل أفضل). النتيجة **لم تُقدَّم** للمشروع الرسمي، وأُجريت على Kreft 0.0.19-beta، فاعتبرها مؤشرًا لا حكمًا. Angular لم يكن ضمن هذا التشغيل. التفاصيل في `bench/README.md`.

| الاختبار | vanilla | Svelte 5 | Vue 3.5 | React 19 | Kreft |
|---|---|---|---|---|---|
| إنشاء 1,000 صف | 33.9 | 36.9 | 40.7 | 42.7 | 51.0 |
| تحديث كل عاشر صف | 17.6 | 19.5 | 22.3 | 26.1 | 20.6 |
| تبديل صفين | 19.9 | 22.4 | 23.0 | 157.5 | 27.1 |
| إنشاء 10,000 صف | 353.0 | 382.6 | 409.9 | 594.2 | 510.4 |
| **المتوسط الهندسي مقابل vanilla** | 1.00 | 1.15 | 1.23 | 1.75 | 1.36 |

![سرعة عرض القوائم: المتوسط الهندسي مقارنةً بـ Vanilla، والأقل أسرع](../../docs/images-ar/charts/benchmark-speed.png)

![الذاكرة بعد إنشاء 1000 صف: الأقل أفضل](../../docs/images-ar/charts/benchmark-memory.png)

الخلاصة: Kreft أسرع من React في هذا الاختبار، وأبطأ من Svelte و Vue، خاصة في إنشاء صفوف كثيرة.

## 5. متى تختار كل واحدة

- **Angular:** فريق كبير أو مؤسسة تريد بنية صارمة واحدة، و TypeScript في كل مكان، وكل شيء من مصدر واحد (موجّه، نماذج، HTTP، اختبارات).
- **React:** تريد أكبر عدد من المكتبات والمطورين والوظائف، أو ستبني تطبيق هاتف بـ React Native.
- **Vue:** تريد إطارًا سهل التعلّم بتوثيق ممتاز، ويمكن إدخاله تدريجيًا في مشروع قائم.
- **Svelte:** تريد أقل كود وأصغر حزمة وأفضل أداء، ولا يهمك أن المجتمع أصغر.
- **Next.js:** فريقك يعرف React، وتحتاج SEO ورسمًا على الخادم لكل زائر مع streaming.
- **Nuxt:** الشيء نفسه لكن فريقك يعرف Vue.
- **SvelteKit:** تريد رسمًا على الخادم لكل زائر مع أقل JavaScript في المتصفح، ويعجبك Svelte.
- **Astro:** الموقع محتوى في أغلبه (مدونة، توثيق، صفحات تسويق) وتريد إرسال أقل JavaScript ممكن.
- **NestJS:** تبني API كبيرًا أو خدمات مصغّرة مع فرق كثيرة، وستختار الواجهة بنفسك.
- **AdonisJS:** تريد خلفية على طريقة Laravel (قاعدة بيانات، تسجيل دخول، تحقق، بريد) بمجتمع أكبر وسنوات من الاستخدام الفعلي، وستختار الواجهة بنفسك أو تستعمل Inertia.
- **Kreft:** تريد تطبيقًا كاملًا (شاشات، قاعدة بيانات، تسجيل دخول، مهام خلفية، بريد، هاتف وسطح مكتب) من أداة واحدة بلا اعتماديات تقريبًا، على طريقة Laravel، وفريقك صغير يكفيه تعلّم إطار واحد، أو تريد دعم العربية و RTL من البداية، أو تريد تثبيت حزم npm بفحص أمني قبل أن تدخل مشروعك.

## 6. ما يجب أن تزنه قبل اختيار Kreft

- ما زال في المرحلة التجريبية، ومجتمعه صغير، ولم يُشغَّل بعد على نطاق واسع.
- المكتبات الجاهزة لملفات `.kreft` قليلة.
- الصفحة الكاملة تُرسم على الخادم لمحركات البحث ومعاينات الروابط فقط؛ باقي الزوار يرسمها متصفحهم. إن احتجت SSR لكل زائر فاختر Next أو Nuxt.
- تطبيق Kreft يرسل الإطار إلى المتصفح دائمًا (نحو 47 كيلوبايت مضغوطة)، وهو ملف واحد فلا تحذف أدوات الحزم أجزاء منه؛ للمواقع الثابتة الخالصة Astro أخف، و SvelteKit يرسل أقل.
- تطبيقات الهاتف تعمل داخل WebView وليست واجهات أصلية مثل React Native.
- iOS و Windows و Linux و HarmonyOS لم تُختبر بعد في اختبارات Kreft نفسها.
- الترخيص Elastic-2.0 وليس MIT.
