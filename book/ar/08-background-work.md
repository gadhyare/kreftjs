# الفصل الثامن: العمل في الخلفية: الطوابير والبريد والذاكرة المؤقتة والجدولة والبث الفوري

لكل أداة مجلدها في `backend/app/` وأمر `kreft make:` يولّد ملفها:

```js
await dispatch(new SendWelcome(user))                   // app/Jobs: يعمل في الخلفية (محاولات، وانتظار، وfailed())
await event(new OrderShipped(order))                    // app/Listeners
await Mail.to(user).send(new WelcomeMail(user))         // app/Mail: موضوع، نص، html أو markdown({ … })
await user.notify(new InvoicePaid(invoice))             // app/Notifications: قنوات 'mail' و 'database' و 'broadcast'
await Cache.remember('stats', 600, () => loadStats())   // قاعدة بيانات أو ملف أو ذاكرة أو redis (CACHE_STORE)
const path = await req.file('avatar').store('avatars')  // الرفع؛ Storage.url(path) هو /storage/avatars/…
```

## المهام (Jobs)

```bash
kreft make:job SendReport
```

```js
// app/Jobs/SendReport.js
const { Job } = require('kreftjs/server')

class SendReport extends Job {
  static tries = 3        // أعد المحاولة بعد خطأ، حتى 3 مرات
  static backoff = 10     // ثوانٍ بين المحاولات

  constructor(data) {
    super()
    this.data = data      // النماذج تُخزَّن كمعرّف وتُقرأ من جديد عند التشغيل
  }

  async handle() {
    // العمل نفسه
  }

  failed(error) {
    // بعد آخر محاولة
  }
}

module.exports = SendReport
```

`Job.dispatch(...)` يعيد كائنًا يمكن تسلسل دوال عليه (`delay(seconds)` و`onQueue(name)`) ثم `await`:

```js
await SendReport.dispatch(user)
await SendReport.dispatch(user).delay(60).onQueue('mail')
```

> **تحذير:** `dispatch` يرسل المهمة عندما تكتب `await` (أو `.then`). استدعاؤه ونسيان `await` لا يرسل شيئًا.

المهام والمستمعون والبريد والإشعارات المضافة للطابور تعمل في الخلفية. `kreft dev` و`kreft serve` يعالجان جدول `jobs` كل ثانية. وللتحكم بالعمّال: `kreft queue:work` و`queue:failed` و`queue:retry all` و`queue:flush`. اختر المشغّل بـ `QUEUE_CONNECTION` (`database` أو `redis` أو `sync`).

- **`sync`**: تشغيل فوري في نفس الطلب. ممتاز للاختبارات.
- **`database`**: جدول `jobs`. لا شيء إضافي.
- **`redis`**: الأسرع، ويدعم التأخير. يلزم `REDIS_URL`.

## الأحداث والمستمعون

```js
// app/Events/OrderPlaced.js
class OrderPlaced {
  constructor(order) { this.order = order }
}
module.exports = OrderPlaced
```

```js
// app/Listeners/LogOrder.js
class LogOrder {
  static event = 'OrderPlaced'      // كل مستمع له static event
  // static queue = true            // شغّله لاحقًا على الطابور

  async handle(event) {
    console.log(`[order] #${event.order.id}`)
  }
}
module.exports = LogOrder
```

```js
await event(new OrderPlaced(order))      // يعمل كل المستمعين لهذا الحدث
```

الأحداث تفصل "ما حدث" عن "ماذا نفعل بعد ذلك". أضف مستمعًا جديدًا (إرسال رسالة، تحديث إحصاء) دون أن تلمس شيفرة الطلب.

## البريد

```bash
kreft make:mail OrderReceipt
```

```js
// app/Mail/OrderReceipt.js
const { Mailable } = require('kreftjs/server')

class OrderReceipt extends Mailable {
  constructor(order) {
    super()
    this.order = order
  }

  build() {
    return this.subject(`إيصال الطلب #${this.order.id}`).markdown({
      greeting: 'شكرًا لطلبك',
      lines: [`المجموع: ${(this.order.total_cents / 100).toFixed(2)} $`],
      action: { text: 'افتح التطبيق', url: process.env.APP_URL || '/' },
    })
  }
}
module.exports = OrderReceipt
```

```js
await Mail.to(user.email).send(new OrderReceipt(order))        // الآن
await Mail.to(user.email).queue(new OrderReceipt(order))       // على الطابور
await Mail.to(user.email).later(600, new OrderReceipt(order))  // بعد 10 دقائق
```

> **ملاحظة:** حتى تضبط `MAIL_URL` في `.env` تُطبع الرسائل في الطرفية بدل أن تُرسل. وهذا مناسب جدًا للتطوير: ترى الرسالة التي كانت ستصل.

## الذاكرة المؤقتة (Cache)

```js
const stats = await Cache.remember('stats', 600, () => loadStats())   // احسب مرة كل 10 دقائق
await Cache.put('k', 'v', 60)
await Cache.get('k')
await Cache.forget('k')
```

متى تُبطل الذاكرة؟ عندما يتغير ما تعتمد عليه:

```js
async store(req) {
  const product = await Product.create(await req.validate({ name: 'required' }))
  await Cache.forget('products:list')          // أبطل القائمة المؤقتة
  return product
}
```

المخازن: `database` أو `file` أو `memory` أو `redis`، بحسب `CACHE_STORE`. `memory` تخص العملية الواحدة؛ لعدة خوادم استعمل `database` أو `redis`.

### الأقفال (Locks)

القفل الذري يضمن أن عملية واحدة فقط تدخل المقطع الحرج:

```js
// أسلوب الدالة: يُحرَّر القفل وحده
await Cache.lock('checkout:' + key, 15, async () => {
  // مقطع لا يدخله إلا واحد في كل مرة (تنتهي صلاحية القفل بعد 15 ثانية)
})

// أسلوب الكائن
const lock = await Cache.lock('report', 30)
if (lock) {
  try { /* العمل */ } finally { await lock.release() }
}

// انتظر حتى 5 ثوانٍ للحصول عليه
await Cache.lock('report', 30).block(5, async () => { /* … */ })
```

استعمالها الكلاسيكي: منع النقر المزدوج على "ادفع" من إنشاء طلبين (انظر الفصل الحادي عشر).

## الملفات المرفوعة

```js
const path = await req.file('avatar').store('avatars')
```

يحفظ باسم عشوائي ولا يثق بالاسم الأصلي أبدًا. فقط الامتدادات المعروفة (صور، PDF، نص، مكتب، صوت، فيديو، أرشيفات) تحتفظ بامتدادها؛ وغيرها يُخزَّن `.bin`. استعمل `file.isImage()` لتفحص ترويسة الملف الحقيقية لا اسمه فقط.

الملفات في القرص العام تُخدَّم من `/storage/…` كتنزيلات بيانات خام، فلا يمكن لـ `.html` أو `.svg` مرفوع أن يشغّل سكربتات في موقعك.

```js
const url = Storage.url(path)          // /storage/avatars/xxxx.png
```

## الجدولة (Scheduling)

```js
// backend/routes/console.js
Schedule.call(async () => { await Post.onlyTrashed().forceDelete() }).daily().name('clean-trash')
Schedule.job(new SendReport()).weekdays().at('08:00')
Schedule.command('send:report Daily').hourly()
```

`kreft dev` و`kreft serve` يفحصان الجدول كل دقيقة. اضبط `SCHEDULER=off` لتشغّله من cron بـ `kreft schedule:run`؛ و`kreft schedule:list` يعرض ما هو مخطط.

## Redis

لدى Kreft عميل Redis خاص به (RESP2 عبر TCP أو TLS) بلا حزمة إضافية. يعمل مع Redis وValkey وخدمات Redis المستضافة.

```env
CACHE_STORE=redis
QUEUE_CONNECTION=redis
REDIS_URL=rediss://default:secret@host:6379/0      # أو REDIS_HOST وREDIS_PORT وREDIS_USERNAME وREDIS_PASSWORD وREDIS_DB
REDIS_PREFIX=kreft_
```

```bash
kreft redis:ping        # PONG (1ms) — 127.0.0.1:6379/0
```

Redis يعطيك أيضًا أقفالًا ذرية (`Cache.lock('report', 30)`) والنشر والاشتراك (publish/subscribe).

## الإعدادات

الإعدادات تأتي من `.env` و`backend/config/*.js` والقيم الافتراضية عبر مساعد واحد:

```js
const { config } = require('kreftjs/server')

config('app.name', 'My app')
config('database.default', 'sqlite')
config.has('redis.connections.default')
config.set('app.debug', false)
```

## الجلسات وعدم النشاط

طبقتان تخرجان المستخدم الغائب:

```env
SESSION_LIFETIME=120            # دقائق خمول قبل أن يُسقط الخادم الجلسة
PUBLIC_SESSION_TIMEOUT=15       # دقائق قبل أن ترسل الصفحة نفسها المستخدم إلى /login
PUBLIC_SESSION_WARNING=2        # دقائق تحذير قبل ذلك
AUTH_TOKEN_DAYS=30              # رمز لم يُستعمل هذه الأيام يتوقف
```

قيم `PUBLIC_` تُنسخ إلى المتصفح (`Kreftjs.env`)؛ لا تضع فيها أسرارًا أبدًا.

## خلف وسيط (Proxy)

عنوان الزائر يأتي من الاتصال. خلف nginx أو Cloudflare أو موزّع أحمال اذكر وسطاءك:

```env
TRUSTED_PROXIES=10.0.0.1          # أو *
TRUSTED_PROXY_HOPS=1              # مع *: كم وسيطًا أمامك
```

`X-Forwarded-For` يُقرأ من اليمين، فلا يستطيع الزائر اختيار عنوانه بنفسه.

## المهام المتقدمة

كل خيار اختياري، ويُكتب في صنف المهمة نفسه:

```js
const { Job, RateLimited, WithoutOverlapping } = require('kreftjs/server')

class ImportCsv extends Job {
  static tries = 5                 // عدد المحاولات كلها (0 = بلا حد؛ وعندها أعطِ retryUntil())
  static backoff = 'exponential'   // أو 10، أو [10, 60, 300]: ثوانٍ قبل المحاولة التالية
  static timeout = 120             // أقصى ثوانٍ لمحاولة واحدة
  static maxExceptions = 3         // الأخطاء المسموح بها (release() ليس خطأ)
  static queue = 'imports'         // طابور باسمه
  static unique = true             // لا تُضاف مرتين ما دامت واحدة بنفس uniqueId() تنتظر

  constructor(file) { super(); this.file = file }
  uniqueId() { return this.file.id }
  middleware() {
    return [new RateLimited('imports', { max: 30, per: 60 }), new WithoutOverlapping(`file:${this.file.id}`)]
  }

  async handle() {
    if (await busy()) return this.release(30)   // أعدها إلى الطابور بعد 30 ثانية
    if (broken(this.file)) return this.fail('الملف ليس CSV.')   // بلا محاولات أخرى
  }
}
```

- **`RateLimited(key, { max, per })`**: على الأكثر `max` مهمة بهذا المفتاح كل `per` ثانية، والباقي ينتظر النافذة التالية.
- **`WithoutOverlapping(key)`**: لا تعمل مهمتان بالمفتاح نفسه في الوقت نفسه.
- **`ThrottlesExceptions(10, 600)`**: بعد 10 أخطاء متتالية تنتظر المهمة 10 دقائق.
- **`Skip.when(fn)`**: تُحذف المهمة دون تشغيل.

## السلاسل والدفعات

```js
const { Bus } = require('kreftjs/server')

// واحدة بعد الأخرى؛ إن فشلت واحدة تُلغى البقية وتعمل مهمة catch (ومعها this.chainError)
await Bus.chain([new FetchFeed(url), new ParseFeed(url)]).catch(new FeedBroke(url)).dispatch()

// معًا، مع نسبة التقدم
const batch = await Bus.batch(rows.map((r) => new ImportRow(r)))
  .name('استيراد المستخدمين')
  .then(new ImportDone(admin))       // نجحت كلها
  .catch(new ImportFailed(admin))    // أول فشل
  .finally(new CleanUp())            // انتهت كلها، بنجاح أو بغيره
  .allowFailures()                   // استمر بعد الفشل (وإلا أُلغيت الدفعة)
  .dispatch()

const b = await Bus.findBatch(batch.id)
b.progress()   // من 0 إلى 100    b.failedJobs    b.finished()    await b.cancel()
```

داخل مهمة من دفعة: `await this.batch()`. الردود (then و catch و finally) مهام وليست دوالًّا، لأن الدالة لا يمكن تخزينها وتشغيلها في عملية أخرى. تُحفظ الدفعات في جدول `job_batches` (التطبيقات القديمة: `kreft queue:batches-table` ثم `kreft migrate`).

## العمّال

```bash
kreft queue:work --queue=high,default      # الطوابير بهذا الترتيب؛ Ctrl+C أو SIGTERM ينهي المهمة الحالية أولًا
kreft queue:work --max-jobs=500 --max-time=3600 --memory=256
kreft queue:failed                         # ثم queue:retry <id|all> أو queue:forget <id> أو queue:prune-failed --hours=48
kreft queue:monitor high,default --max=100 # كم مهمة تنتظر؛ رمز خروج 1 فوق الحد (للتنبيه)
kreft queue:batches                        # ثم queue:retry-batch <id> و queue:prune-batches
```

المهمة التي مات عاملها أثناء تشغيلها تُؤخذ من جديد بعد `QUEUE_RETRY_AFTER` ثانية (90 افتراضيًا؛ اجعلها أكبر من أطول `timeout`). ومع Redis تُحفظ المهام المحجوزة وحدها، فلا يضيع شيء إذا توقف العامل فجأة. وللاختبارات: `QUEUE_CONNECTION=memory`.

## اختبار المهام والأحداث

```js
Queue.fake()
await placeOrder()
Queue.assertPushed(SendInvoice, (job) => job.order.id === 1)
Bus.assertChained([FetchFeed, ParseFeed])
Queue.restore()

Event.fake()
await shipOrder()
Event.assertDispatched(OrderShipped)
Event.restore()
```

وفي الأحداث أيضًا: `Event.listen('user.*', fn)` لكل حدث يبدأ اسمه بـ `user.`، ومشتركون (صنف فيه `subscribe(events)` في `app/Listeners`)، و`Event.once` و`Event.until`. المستمع الذي على الطابور يعيد المحاولة مثل المهمة، ويستقبل `failed(event, error)`.

## البث الفوري (Real-time)

أرسل الأحداث من الخادم إلى المتصفحات المفتوحة لحظة وقوعها. في Kreft خادم WebSocket خاص به بلا أي حزمة إضافية، ومعه Server-Sent Events بديلًا، وقنوات خاصة وقنوات حضور، وعميل في المتصفح يعيد الاتصال وحده.

```bash
kreft make:event OrderShipped --broadcast
```

```js
// app/Events/OrderShipped.js
const { PrivateChannel } = require('kreftjs/server')
class OrderShipped {
  constructor(order) { this.order = order }
  broadcastOn() { return [new PrivateChannel(`orders.${this.order.id}`)] }
  broadcastAs() { return 'order.shipped' }              // اختياري: اسمه في المتصفح
  broadcastWith() { return { id: this.order.id } }      // اختياري: ما يصل إلى المتصفح
}

await event(new OrderShipped(order))                    // المستمعون يعملون، والمتصفحات تستلمه
await broadcast(new OrderShipped(order)).toOthers(req)  // للجميع إلا المتصفح الذي أرسل هذا الطلب
await Broadcast.to('news').emit('headline', { title })  // بلا صنف حدث
```

```js
// في المتصفح
Kreftjs.private(`orders.${id}`).listen('order.shipped', (e) => { order.status = 'shipped' })
Kreftjs.channel('news').listen('headline', (e) => headlines.unshift(e))
```

## من يستمع: routes/channels.js

القناة العامة مفتوحة للجميع. أما القناة التي يبدأ اسمها بـ `private-` أو `presence-` فتحتاج إذنًا يُقرَّر في `backend/routes/channels.js`:

```js
const { Broadcast } = require('kreftjs/server')

Broadcast.channel('orders.{id}', async (user, id) => (await Order.find(id))?.user_id === user.id)
Broadcast.channel('App.Models.User.{id}', (user, id) => String(user.id) === id)
Broadcast.channel('chat.{room}', (user) => ({ id: user.id, name: user.name }))   // حضور: ما يراه الآخرون
```

قبل الانضمام يطلب المتصفح `POST /api/broadcasting/auth`. يمر هذا الطلب بالـ middleware `auth` (كوكي الجلسة مع ترويسة XSRF، أو رمز API) ثم بالدالة. والجواب رمز موقّع بـ `APP_KEY` لهذا الاتصال وهذه القناة وحدهما، فلا يصلح لاتصال آخر ولا لقناة أخرى. `kreft channel:list` يعرض القنوات، و`kreft make:channel Project` يولّد صنف قناة.

## قنوات الحضور والهمس

```js
const room = Kreftjs.presence('chat.lobby')
  .here((members) => { online = members })        // من هنا عند دخولك
  .joining((member) => online.push(member))
  .leaving((member) => online = online.filter((m) => m.id !== member.id))
room.members.value                                // قائمة تفاعلية بالحاضرين

room.whisper('typing', { name: me.name })         // إلى الآخرين مباشرة
room.listenForWhisper('typing', (e) => typing = e.name)
Kreftjs.leaveChannel('chat.lobby')
```

المستخدم الذي فتح عدة نوافذ يُحسب مرة واحدة.

## الإشعارات في المتصفح

أضف `'broadcast'` إلى `via()`:

```js
class InvoicePaid extends Notification {
  via() { return ['database', 'broadcast'] }
  toBroadcast(user) { return { amount: this.invoice.amount } }
}
Kreftjs.private(`App.Models.User.${me.id}`).notification((n) => toast(n.amount))
```

## عدة عمليات أو خوادم

`BROADCAST_CONNECTION=memory` (الافتراضي) يناسب عملية خادم واحدة. ومع عدة عمليات (عامل طوابير، أو عدة خوادم خلف موازن أحمال) اجعله `redis`: تمر الأحداث عبر Redis pub/sub، ويُحفظ الحاضرون في Redis، فيصل البث من `kreft queue:work` إلى المتصفحات المتصلة بخادم الويب.

## الحدود والأمان

- كل اشتراك في قناة خاصة أو قناة حضور يُفحص على الخادم.
- لا يتصل متصفح من موقع آخر: يجب أن يكون `Origin` هذا الموقع أو `APP_URL` أو `BROADCAST_ALLOWED_ORIGINS`.
- الإطارات مقنّعة والنص UTF-8 فقط، ولا ضغط (فلا قنابل ضغط).
- حدود قابلة للضبط في `.env`: حجم الرسالة (`BROADCAST_MAX_MESSAGE_KB`، 16)، والاتصالات لكل عنوان (`BROADCAST_MAX_CONNECTIONS_PER_IP`، 100) وكلها (`BROADCAST_MAX_CONNECTIONS`، 10000)، والقنوات لكل اتصال (`BROADCAST_MAX_CHANNELS`، 100)، والرسائل في كل نافذة (`BROADCAST_MAX_MESSAGES`، 100 كل 10 ثوانٍ)، والإطارات من أي نوع بما فيها ping والأجزاء (`BROADCAST_MAX_FRAMES`، 1000)، وأجزاء الرسالة الواحدة (`BROADCAST_MAX_FRAGMENTS`، 128).
- الاتصال البطيء جدًا في القراءة يُقطع بدل أن يملأ الذاكرة، والعناوين المحظورة (`SHIELD=true`) لا تتصل.

للاختبار: `Broadcast.fake()` ثم `Broadcast.assertBroadcast(OrderShipped)` و`Broadcast.assertBroadcastOn('private-orders.1')`.

## تمارين

1. اجعل تسجيل مستخدم جديد يطلق حدثًا `UserRegistered` له مستمعان: واحد يرسل بريد ترحيب على الطابور، وآخر يزيد عدّادًا في الذاكرة المؤقتة.
2. اكتب مهمة تحذف الملفات المؤقتة وجدولها كل ليلة الساعة 03:00.
3. استعمل `Cache.lock` لمنع تشغيل تقرير ثقيل مرتين في آن واحد.
4. اجعل صفحة الطلب تتحدث وحدها عند شحنه: حدث `OrderShipped` على قناة خاصة `orders.{id}`، وصلاحيتها في `routes/channels.js`.
5. اصنع غرفة دردشة بقناة حضور تعرض من هنا الآن، و"يكتب الآن…" بالهمس.
