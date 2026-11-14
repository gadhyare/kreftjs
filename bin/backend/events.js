/*
 * Events and listeners.
 *
 *   // app/Events/OrderShipped.js
 *   class OrderShipped {
 *     constructor(order) { this.order = order }
 *     broadcastOn() { return [new PrivateChannel(`orders.${this.order.id}`)] }   // optional: send it to browsers too
 *   }
 *
 *   // app/Listeners/SendShipmentNotice.js — found by itself
 *   class SendShipmentNotice {
 *     static event = 'OrderShipped'        // the event's class name (or the class, or a list)
 *     static queue = true                  // optional: run it later, on the queue (or a queue name)
 *     static tries = 3                     // queued listeners retry like jobs (backoff, timeout too)
 *     shouldQueue(event) { return event.order.total > 0 }   // optional
 *     async handle(event) { await Mail.to(event.order.email).send(new ShipmentMail(event.order)) }
 *     failed(event, error) { … }
 *   }
 *
 *   // a subscriber: app/Listeners/UserEventSubscriber.js with subscribe(events) { events.listen('user.login', …) }
 *
 *   await event(new OrderShipped(order))      or   Event.dispatch('user.login', user)
 *   Event.listen('user.login', (user) => Log.info('login', { id: user.id }))
 *   Event.listen('user.*', (event, ...payload) => …)          // every event whose name starts with user.
 *   Event.fake(); …; Event.assertDispatched(OrderShipped)      // in tests
 */
const listeners = new Map(); // event name → [listener]
const wildcards = [];        // { pattern, re, listener }
const nameOf = (e) => (typeof e === 'string' ? e : typeof e === 'function' ? e.name : e && e.constructor ? e.constructor.name : String(e));
const isClass = (f) => typeof f === 'function' && /^class\s/.test(Function.prototype.toString.call(f));
const wildcardRe = (p) => new RegExp('^' + String(p).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');

let fake = null; // { only: Set | null, dispatched: [] }

async function callListener(L, event, payload) {
  if (typeof L === 'function' && !isClass(L)) return L(event, ...payload);
  if (typeof L === 'function' && L.queue) {
    const inst = new L();
    if (typeof inst.shouldQueue === 'function' && !(await inst.shouldQueue(event, ...payload))) return undefined;
    await require('./queue.js').push('listener', L.name, {
      event: event && typeof event === 'object' ? { class: event.constructor.name, data: { ...event } } : event,
      payload,
    }, { queue: typeof L.queue === 'string' ? L.queue : undefined, delay: Number(L.delay) || 0 });
    return undefined;
  }
  const inst = typeof L === 'function' ? new L() : L;
  return inst.handle(event, ...payload);
}

// the event says where browsers get it: broadcastOn() → channels (see broadcast.js)
async function maybeBroadcast(event, payload) {
  if (!event || typeof event !== 'object' || typeof event.broadcastOn !== 'function') return;
  if (typeof event.broadcastWhen === 'function' && !(await event.broadcastWhen())) return;
  await require('./broadcast.js').Broadcast.event(event, payload);
}

const Event = {
  listen(event, listener) {
    for (const ev of [].concat(event)) {
      const key = nameOf(ev);
      if (key.includes('*')) { wildcards.push({ pattern: key, re: wildcardRe(key), listener }); continue; }
      if (!listeners.has(key)) listeners.set(key, []);
      listeners.get(key).push(listener);
    }
    return () => Event.off(event, listener);
  },
  off(event, listener) {
    for (const ev of [].concat(event)) {
      const key = nameOf(ev);
      const list = listeners.get(key);
      if (list) { const i = list.indexOf(listener); if (i >= 0) list.splice(i, 1); }
      for (let i = wildcards.length - 1; i >= 0; i--) if (wildcards[i].pattern === key && wildcards[i].listener === listener) wildcards.splice(i, 1);
    }
  },
  // a subscriber class: subscribe(events) { events.listen('a', …); return { b: 'handleB' } }
  subscribe(Subscriber) {
    const sub = typeof Subscriber === 'function' ? new Subscriber() : Subscriber;
    const map = sub.subscribe(Event);
    if (map && typeof map === 'object') {
      for (const [ev, method] of Object.entries(map)) for (const m of [].concat(method)) Event.listen(ev, typeof m === 'function' ? m : (...a) => sub[m](...a));
    }
  },
  once(event, listener) {
    const off = Event.listen(event, async (...a) => { off(); return listener(...a); });
    return off;
  },
  hasListeners: (event) => (listeners.get(nameOf(event)) || []).length > 0 || wildcards.some((w) => w.re.test(nameOf(event))),
  forget(event) { listeners.delete(nameOf(event)); for (let i = wildcards.length - 1; i >= 0; i--) if (wildcards[i].pattern === nameOf(event)) wildcards.splice(i, 1); },
  reset() { listeners.clear(); wildcards.length = 0; },
  // runs every listener (queued ones go to the queue); a listener that returns false stops the rest.
  // An event with broadcastOn() is also sent to the browsers listening on its channels.
  async dispatch(event, ...payload) {
    const name = nameOf(event);
    if (fake && (!fake.only || fake.only.has(name))) { fake.dispatched.push({ name, event, payload }); return []; }
    const list = [...(listeners.get(name) || []), ...wildcards.filter((w) => w.re.test(name)).map((w) => w.listener)];
    const results = [];
    for (const L of list) {
      const r = await callListener(L, event, payload);
      if (r === undefined && typeof L === 'function' && isClass(L) && L.queue) continue;
      results.push(r);
      if (r === false) break;
    }
    await maybeBroadcast(event, payload);
    return results;
  },
  // the first answer that is not null / undefined
  async until(event, ...payload) {
    for (const L of listeners.get(nameOf(event)) || []) {
      const r = await callListener(L, event, payload);
      if (r != null) return r;
    }
    return null;
  },
  listeners: () => [
    ...[...listeners].map(([event, list]) => ({ event, listeners: list.map((l) => (l && l.name) || 'Closure') })),
    ...wildcards.map((w) => ({ event: w.pattern, listeners: [(w.listener && w.listener.name) || 'Closure'] })),
  ],

  // tests: Event.fake() (or Event.fake([OrderShipped])) records events instead of running their listeners
  fake(only) { fake = { only: only ? new Set([].concat(only).map(nameOf)) : null, dispatched: [] }; return Event; },
  restore() { fake = null; return Event; },
  dispatched(event, fn) {
    if (!fake) throw new Error('Call Event.fake() first.');
    return fake.dispatched.filter((d) => d.name === nameOf(event) && (!fn || fn(d.event, ...d.payload))).map((d) => d.event);
  },
  assertDispatched(event, fnOrCount) {
    const list = Event.dispatched(event, typeof fnOrCount === 'function' ? fnOrCount : null);
    if (typeof fnOrCount === 'number' ? list.length !== fnOrCount : !list.length) throw new Error(`Expected ${nameOf(event)} to be dispatched${typeof fnOrCount === 'number' ? ` ${fnOrCount} time(s), it was ${list.length}` : ''}.`);
  },
  assertNotDispatched(event, fn) { if (Event.dispatched(event, fn).length) throw new Error(`${nameOf(event)} was dispatched.`); },
  assertNothingDispatched() { if (!fake) throw new Error('Call Event.fake() first.'); if (fake.dispatched.length) throw new Error(`Events were dispatched: ${fake.dispatched.map((d) => d.name).join(', ')}.`); },
  assertListening(event, listener) {
    const want = nameOf(listener);
    const found = (listeners.get(nameOf(event)) || []).some((l) => l === listener || (l && l.name === want));
    if (!found) throw new Error(`${want} does not listen to ${nameOf(event)}.`);
  },
};
const event = (e, ...payload) => Event.dispatch(e, ...payload);

module.exports = { Event, event, nameOf };
