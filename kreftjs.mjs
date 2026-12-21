// kreftjs.mjs: generated from kreftjs.js by bin/esm.js. Do not edit; edit kreftjs.js and run: node bin/esm.js
if (!(globalThis.Kreftjs && globalThis.Kreftjs.__internal)) {
/*!
 * Kreft v0.1.20 — reactive by nature
 * The .kreft component language (state · derive · action · when · watch · on),
 * { } views with k-if / k-each / k-model, components, slots, router, stores,
 * share / receive, event bus and a template engine.
 * One file, no build step, no virtual DOM. MIT License.
 */
(function (global) {
  'use strict';

  // Older phone browsers (before about Chrome 73) lack a few helpers;
  // these small stand-ins are only added when they are missing.
  function defineIfMissing(target, name, implementation) {
    if (target[name]) return;
    Object.defineProperty(target, name, {
      value: implementation,
      writable: true,
      configurable: true,
    });
  }

  defineIfMissing(Object, 'fromEntries', function fromEntries(entries) {
    const result = {};
    for (const entry of entries) {
      result[entry[0]] = entry[1];
    }
    return result;
  });

  defineIfMissing(Array.prototype, 'flat', function flat(depth) {
    const maxDepth = depth === undefined ? 1 : depth;
    const output = [];
    function flattenLevel(list, remainingDepth) {
      for (let i = 0; i < list.length; i++) {
        if (Array.isArray(list[i]) && remainingDepth > 0) {
          flattenLevel(list[i], remainingDepth - 1);
        } else if (i in list) {
          output.push(list[i]);
        }
      }
    }
    flattenLevel(this, maxDepth);
    return output;
  });

  defineIfMissing(Array.prototype, 'flatMap', function flatMap(callback, thisArg) {
    const mapped = Array.prototype.map.call(this, callback, thisArg);
    return Array.prototype.flat.call(mapped, 1);
  });

  defineIfMissing(String.prototype, 'matchAll', function matchAll(pattern) {
    const flags = pattern.global ? pattern.flags : pattern.flags + 'g';
    const globalPattern = new RegExp(pattern.source, flags);
    const matches = [];
    const input = String(this);
    let match;
    while ((match = globalPattern.exec(input)) !== null) {
      matches.push(match);
      // Avoid an infinite loop on zero-length matches.
      if (match[0] === '') globalPattern.lastIndex++;
    }
    return matches[Symbol.iterator]();
  });

  /* ================================================================
   * Utils
   * ================================================================ */
  const isArray = Array.isArray;
  const isObject = (value) => value !== null && typeof value === 'object';
  const isFunction = (value) => typeof value === 'function';
  const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const camelize = (str) => str.replace(/-(\w)/g, (_, char) => char.toUpperCase());
  const hyphenate = (str) => str.replace(/\B([A-Z])/g, '-$1').toLowerCase();
  // HTML lower-cases tag and attribute names, so names are compared case- and hyphen-insensitively.
  const normKey = (str) => String(str).toLowerCase().replace(/-/g, '');
  const warn = (...args) => console.warn('[Kreft warn]', ...args);

  // A request cancelled on purpose (its component was removed, or its own signal) is not a mistake to report.
  const isCancellation = (error) => !!error && (error.name === 'AbortError' || error.cancelled === true);

  function safeCall(fn, context) {
    try {
      const result = fn.call(context);
      if (result && typeof result.then === 'function') {
        result.then(null, (error) => {
          if (!isCancellation(error)) console.error('[Kreft error]', error);
        });
      }
      return result;
    } catch (error) {
      console.error('[Kreft error]', error);
    }
  }

  const text = () => document.createTextNode('');
  // `kreft dev` turns this on: live components are tracked for hot reload and the DevTools panel.
  const devMode = () => !!global.__KREFT_DEV__;
  const liveInstances = new Set();
  const BAD_PATH_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

  function getPath(object, path) {
    let current = object;
    for (const part of String(path).split('.')) {
      if (current == null || BAD_PATH_KEYS.has(part)) return undefined;
      current = current[part];
    }
    return current;
  }

  function looseEqual(a, b) {
    if (Object.is(a, b)) return true;
    if (isObject(a) && isObject(b)) {
      try {
        return JSON.stringify(a) === JSON.stringify(b);
      } catch (_) {
        // Circular references or BigInts cannot be serialized; treat as not equal.
        return false;
      }
    }
    return !isObject(a) && !isObject(b) && String(a) === String(b);
  }

  /* ================================================================
   * Reactivity: effects, dependency tracking, reactive, ref, computed
   * ================================================================ */
  let activeEffect = null;
  let activeScope = null;
  let shouldTrack = true;
  const trackStack = [];

  function pauseTracking() {
    trackStack.push(shouldTrack);
    shouldTrack = false;
  }

  function resetTracking() {
    const previous = trackStack.pop();
    shouldTrack = previous === undefined ? true : previous;
  }

  let effectUid = 0;

  // Memory: a list of 1,000 rows has thousands of effects, so each one should hold only what it needs.
  // While an effect runs, the dependencies it reads are pushed on `collectedDeps`; when it ends, they are copied into an
  // array of exactly the right size. (An array that grows by `push` reserves room for 17 entries, about 150 bytes.)
  // Nested runs are fine: each run owns the part of the stack above the length it started at.
  // An effect can also run again inside its own run (a sync effect whose read changes what it reads). The inner run
  // keeps its dependencies first; the outer run then adds its own to them, so the next run can remove them all.
  const collectedDeps = [];
  const NO_DEPS = Object.freeze([]);

  class ReactiveEffect {
    constructor(fn, scheduler) {
      this.id = effectUid++;
      this.fn = fn;
      if (scheduler) this.scheduler = scheduler;
      this.deps = NO_DEPS;
      this.active = true;
      this.scope = activeScope;
      this.previousInScope = null;
      if (activeScope && activeScope.active) activeScope.addEffect(this);
    }

    run() {
      if (!this.active) return this.fn();
      const prevEffect = activeEffect;
      const prevTrack = shouldTrack;
      const prevScope = activeScope;

      // Re-collect dependencies on every run so stale branches stop triggering updates.
      cleanupEffect(this);
      const firstDep = collectedDeps.length;
      activeEffect = this;
      shouldTrack = true;
      activeScope = this.scope;

      try {
        return this.fn();
      } finally {
        this.keepDeps(firstDep);
        activeEffect = prevEffect;
        shouldTrack = prevTrack;
        activeScope = prevScope;
      }
    }

    // Moves the dependencies this run collected from the shared stack into the effect.
    keepDeps(firstDep) {
      if (collectedDeps.length > firstDep) {
        const collected = collectedDeps.slice(firstDep);
        // The effect ran again inside this run (a sync watcher whose read changed what it reads): keep both lists.
        this.deps = this.deps.length ? this.deps.concat(collected) : collected;
      }
      collectedDeps.length = firstDep;
      // Stopped by its own code while running: what it read after the stop must not keep it subscribed.
      if (!this.active) cleanupEffect(this);
    }

    stop() {
      if (!this.active) return;
      cleanupEffect(this);
      this.active = false;
    }
  }
  // Effects without a scheduler re-run at once when a dependency changes (see triggerEffects).
  ReactiveEffect.prototype.scheduler = null;

  function cleanupEffect(effect) {
    if (!effect.deps.length) return;
    effect.deps.forEach((dep) => dep.delete(effect));
    effect.deps = NO_DEPS;
  }

  // Maps a reactive target object -> DepsByKey (propertyKey -> Set<ReactiveEffect>).
  const targetMap = new WeakMap();

  // The dependencies of one reactive object, by key (a string or a symbol: the keys a proxy trap gets).
  // Its prototype chain is empty, so every key, even "constructor" or "__proto__", is an own property.
  // V8 keeps it as a small object with fast properties: about 60 bytes less than a Map with one or two keys, and
  // a list of 1,000 rows has two of them per row (the row's variables and its item).
  function DepsByKey() {}
  DepsByKey.prototype = Object.create(null);
  const ITERATE_KEY = Symbol('iterate');
  // A `k-for` over an array depends on this one key instead of one key per index (1,000 rows: 1 Set, not 1,000).
  // Any change to an index or to the length triggers it.
  const ARRAY_ITERATE_KEY = Symbol('array iterate');

  function track(target, key) {
    if (!shouldTrack || !activeEffect) return;
    let depsMap = targetMap.get(target);
    if (!depsMap) {
      depsMap = new DepsByKey();
      targetMap.set(target, depsMap);
    }
    let dep = depsMap[key];
    if (!dep) {
      dep = new Set();
      depsMap[key] = dep;
    }
    trackDep(dep);
  }

  function trackDep(dep) {
    if (!shouldTrack || !activeEffect || dep.has(activeEffect)) return;
    dep.add(activeEffect);
    collectedDeps.push(dep);
  }

  // Lets the running effect depend on the whole array at once (see ARRAY_ITERATE_KEY). No separate 'length'
  // dependency is needed: trigger fires ARRAY_ITERATE_KEY for a change to the length as well as to an index.
  function trackArrayIteration(rawArray) {
    track(rawArray, ARRAY_ITERATE_KEY);
  }

  function trigger(target, key, type) {
    const depsMap = targetMap.get(target);
    if (!depsMap) return;

    const effectsToRun = new Set();
    const collectEffects = (dep) => {
      if (!dep) return;
      dep.forEach((effect) => effectsToRun.add(effect));
    };

    collectEffects(depsMap[key]);

    if (type === 'add' || type === 'delete') {
      collectEffects(depsMap[isArray(target) ? 'length' : ITERATE_KEY]);
    }
    if (isArray(target) && (key === 'length' || isIndexKey(key))) {
      collectEffects(depsMap[ARRAY_ITERATE_KEY]);
    }

    // Shrinking an array invalidates effects watching removed indices (for...in lists the string keys, indices too).
    if (isArray(target) && key === 'length') {
      for (const propKey in depsMap) {
        if (isIndexKey(propKey) && Number(propKey) >= target.length) {
          collectEffects(depsMap[propKey]);
        }
      }
    }

    triggerEffects(effectsToRun);
  }

  function isIndexKey(key) {
    return typeof key === 'string' && /^\d+$/.test(key);
  }

  // Pages a navigation is replacing: from the moment the route changes until they are gone, their effects
  // no longer react, so a page being left never loads or watches with the next page's params
  // (`load listing = api.get('/api/listings/' + $route.params.slug)` asked for /listings/undefined).
  const viewPages = new Set();
  let leavingScopes = 0;

  function inLeavingScope(scope) {
    for (let cursor = scope; cursor; cursor = cursor.parent) if (cursor.leaving) return true;
    return false;
  }

  // Marks the mounted pages that `nextLevels` will replace (a kept-alive page is not: it must catch up when shown).
  function markLeavingPages(nextLevels) {
    for (const inst of viewPages) {
      if (inst.keep || !inst.scope || !inst.scope.active || inst.scope.leaving) continue;
      const level = nextLevels[inst.viewDepth];
      const next = level && level.component;
      const resolvedNext = next && next.__loader ? next.__resolved : next;
      if (next && (next === inst.def || resolvedNext === inst.def)) continue;
      inst.scope.leaving = true;
      leavingScopes++;
    }
  }

  function triggerEffects(dep) {
    for (const effect of [...dep]) {
      // An effect never re-triggers itself while it is running.
      if (effect === activeEffect) continue;
      if (leavingScopes && effect.scope && inLeavingScope(effect.scope)) continue;
      if (effect.scheduler) {
        effect.scheduler();
      } else {
        effect.run();
      }
    }
  }

  const RAW = '__v_raw';
  const IS_REACTIVE = '__v_isReactive';
  const SKIP = '__v_skip';
  const reactiveMap = new WeakMap();

  // Array methods that need special dependency tracking.
  const arrayInstrumentations = {};

  ['includes', 'indexOf', 'lastIndexOf'].forEach((methodName) => {
    arrayInstrumentations[methodName] = function instrumentedSearch(...args) {
      const rawArray = toRaw(this);
      track(rawArray, 'length');
      for (let i = 0; i < rawArray.length; i++) {
        track(rawArray, String(i));
      }
      const result = rawArray[methodName](...args);
      // If searching for a reactive proxy failed, retry with unwrapped raw arguments.
      if (result === -1 || result === false) {
        return rawArray[methodName](...args.map(toRaw));
      }
      return result;
    };
  });

  ['push', 'pop', 'shift', 'unshift', 'splice', 'sort', 'reverse'].forEach((methodName) => {
    arrayInstrumentations[methodName] = function instrumentedMutator(...args) {
      // Mutating methods read `length` internally; pause tracking so callers do not depend on it.
      pauseTracking();
      try {
        return Array.prototype[methodName].apply(this, args);
      } finally {
        resetTracking();
      }
    };
  });

  // Flags Kreft itself reads to tell what a value is. Reading them must not subscribe the effect: `isRef(row)` in every
  // row of a list would otherwise make one dependency per row on a key that never changes.
  const UNTRACKED_KEYS = new Set(['__v_isRef', SKIP, '__proto__']);

  const reactiveHandlers = {
    get(target, key, receiver) {
      if (key === IS_REACTIVE) return true;
      if (key === RAW) return target;
      if (UNTRACKED_KEYS.has(key)) return Reflect.get(target, key, receiver);
      if (isArray(target) && hasOwn(arrayInstrumentations, key)) {
        return arrayInstrumentations[key];
      }
      const value = Reflect.get(target, key, receiver);
      if (typeof key === 'symbol') return value;
      track(target, key);
      // Auto-unwrap refs inside plain objects, but preserve them inside arrays.
      if (isRef(value)) return isArray(target) ? value : value.value;
      // Wrap nested objects lazily when they are read.
      return isObject(value) ? reactive(value) : value;
    },

    set(target, key, value, receiver) {
      const oldValue = target[key];
      value = toRaw(value);

      if (!isArray(target) && isRef(oldValue) && !isRef(value)) {
        oldValue.value = value;
        return true;
      }

      const hadKey = isArray(target) && /^\d+$/.test(key)
        ? Number(key) < target.length
        : hasOwn(target, key);
      const result = Reflect.set(target, key, value, receiver);

      // Ignore writes triggered on a prototype chain receiver.
      if (target === toRaw(receiver)) {
        if (!hadKey) {
          trigger(target, key, 'add');
        } else if (!Object.is(oldValue, value)) {
          trigger(target, key, 'set');
        }
      }
      return result;
    },

    deleteProperty(target, key) {
      const hadKey = hasOwn(target, key);
      const result = Reflect.deleteProperty(target, key);
      if (hadKey && result) trigger(target, key, 'delete');
      return result;
    },

    has(target, key) {
      const result = Reflect.has(target, key);
      if (typeof key !== 'symbol') track(target, key);
      return result;
    },

    ownKeys(target) {
      track(target, isArray(target) ? 'length' : ITERATE_KEY);
      return Reflect.ownKeys(target);
    },
  };

  function reactive(target) {
    if (!isObject(target) || target[IS_REACTIVE] || target[SKIP]) return target;
    const tag = Object.prototype.toString.call(target);
    // Only wrap plain objects and arrays (leave DOM nodes, Dates, Maps, etc. untouched).
    if (tag !== '[object Object]' && tag !== '[object Array]') return target;

    const existingProxy = reactiveMap.get(target);
    if (existingProxy) return existingProxy;

    const proxy = new Proxy(target, reactiveHandlers);
    reactiveMap.set(target, proxy);
    return proxy;
  }

  function readonly(target) {
    if (!isObject(target)) return target;
    return new Proxy(target, {
      get(obj, key, receiver) {
        const value = Reflect.get(obj, key, receiver);
        return isObject(value) && typeof key !== 'symbol' && key !== RAW
          ? readonly(value)
          : value;
      },
      set(_, key) {
        warn(`Set operation on key "${String(key)}" failed: target is readonly.`);
        return true;
      },
      deleteProperty(_, key) {
        warn(`Delete operation on key "${String(key)}" failed: target is readonly.`);
        return true;
      },
    });
  }

  function shallowReadonly(target) {
    return new Proxy(target, {
      set(_, key) {
        warn(`Attempting to mutate prop "${String(key)}". Props are readonly.`);
        return true;
      },
      deleteProperty() {
        return true;
      },
    });
  }

  function toRaw(value) {
    const raw = value && value[RAW];
    return raw ? toRaw(raw) : value;
  }

  const isReactive = (value) => !!(value && value[IS_REACTIVE]);

  function markRaw(object) {
    Object.defineProperty(object, SKIP, { value: true, configurable: true });
    return object;
  }

  class RefImpl {
    constructor(value, shallow) {
      this.__v_isRef = true;
      this.dep = new Set();
      this._shallow = shallow;
      this._raw = toRaw(value);
      this._value = shallow ? value : reactive(value);
    }

    get value() {
      trackDep(this.dep);
      return this._value;
    }

    set value(nextValue) {
      const rawValue = toRaw(nextValue);
      if (Object.is(rawValue, this._raw)) return;
      this._raw = rawValue;
      this._value = this._shallow ? nextValue : reactive(nextValue);
      triggerEffects(this.dep);
    }
  }

  class ObjectRefImpl {
    constructor(object, key, defaultValue) {
      this.__v_isRef = true;
      this._obj = object;
      this._key = key;
      this._def = defaultValue;
    }

    get value() {
      const current = this._obj[this._key];
      return current === undefined ? this._def : current;
    }

    set value(nextValue) {
      this._obj[this._key] = nextValue;
    }
  }

  const isRef = (value) => !!(value && value.__v_isRef === true);
  const ref = (value) => (isRef(value) ? value : new RefImpl(value, false));
  const shallowRef = (value) => (isRef(value) ? value : new RefImpl(value, true));
  const unref = (value) => (isRef(value) ? value.value : value);
  const toValue = (value) => (isFunction(value) ? value() : unref(value));

  function toRef(source, key, defaultValue) {
    if (isRef(source)) return source;
    if (isFunction(source)) {
      return {
        __v_isRef: true,
        get value() {
          return source();
        },
      };
    }
    if (key === undefined) return ref(source);
    return new ObjectRefImpl(source, key, defaultValue);
  }

  function toRefs(object) {
    const result = isArray(object) ? new Array(object.length) : {};
    for (const key in object) {
      result[key] = new ObjectRefImpl(object, key);
    }
    return result;
  }

  const triggerRef = (refObj) => triggerEffects(refObj.dep);

  class ComputedRefImpl {
    constructor(getter, setter) {
      this.__v_isRef = true;
      this.dep = new Set();
      this._dirty = true;
      this._setter = setter;
      this.effect = new ReactiveEffect(getter, () => {
        if (this._dirty) return;
        this._dirty = true;
        triggerEffects(this.dep);
      });
    }

    get value() {
      trackDep(this.dep);
      if (this._dirty) {
        this._value = this.effect.run();
        this._dirty = false;
      }
      return this._value;
    }

    set value(nextValue) {
      if (this._setter) {
        this._setter(nextValue);
      } else {
        warn('Write operation failed: computed value is readonly.');
      }
    }
  }

  function computed(getterOrOptions) {
    if (isFunction(getterOrOptions)) {
      return new ComputedRefImpl(getterOrOptions);
    }
    return new ComputedRefImpl(getterOrOptions.get, getterOrOptions.set);
  }

  /* ================================================================
   * Effect scopes — everything created inside a block / component is
   * stopped together when that block or component goes away.
   * ================================================================ */
  // Every row of a list has its own scope, so a scope keeps nothing it does not use: its lists are made on first use,
  // and its effects form a chain through `effect.previousInScope` (newest first) instead of an array.
  class EffectScope {
    constructor(detached) {
      this.active = true;
      this.lastEffect = null;
      this.cleanups = null;
      this.beforeStops = null;
      this.children = null;
      this.parent = detached ? null : activeScope;
      if (this.parent) this.parent.addChild(this);
    }

    addEffect(effect) {
      effect.previousInScope = this.lastEffect;
      this.lastEffect = effect;
    }

    addChild(scope) {
      if (!this.children) this.children = new Set();
      this.children.add(scope);
    }

    // `fn` runs when the scope stops (the component or block goes away).
    addCleanup(fn) {
      if (this.cleanups) this.cleanups.push(fn);
      else this.cleanups = [fn];
    }

    removeCleanup(fn) {
      const index = this.cleanups ? this.cleanups.indexOf(fn) : -1;
      if (index !== -1) this.cleanups.splice(index, 1);
    }

    // `fn` runs when the scope starts to stop, before its children and effects.
    addBeforeStop(fn) {
      if (this.beforeStops) this.beforeStops.push(fn);
      else this.beforeStops = [fn];
    }

    run(fn) {
      const previousScope = activeScope;
      activeScope = this;
      try {
        return fn();
      } finally {
        activeScope = previousScope;
      }
    }

    stop() {
      if (!this.active) return;
      this.active = false;
      if (this.beforeStops) this.beforeStops.forEach((fn) => safeCall(fn));
      if (this.children) this.children.forEach((child) => child.stop());
      this.stopEffects();
      if (this.cleanups) this.cleanups.forEach((fn) => safeCall(fn));
      if (this.parent && this.parent.children) this.parent.children.delete(this);
    }

    // Oldest first, as when the effects were kept in an array.
    stopEffects() {
      const effects = [];
      for (let effect = this.lastEffect; effect; effect = effect.previousInScope) effects.push(effect);
      for (let i = effects.length - 1; i >= 0; i--) effects[i].stop();
      this.lastEffect = null;
    }
  }

  const effectScope = (detached) => new EffectScope(detached);
  const onScopeDispose = (fn) => {
    if (activeScope) activeScope.addCleanup(fn);
  };

  /* ================================================================
   * Scheduler — batches updates into one microtask, parents first
   * ================================================================ */
  const queue = [];
  const postQueue = [];
  const resolved = Promise.resolve();
  const resolvedPromise = resolved;
  let flushPending = false;
  let currentFlush = null;

  function queueFlush() {
    if (flushPending) return;
    flushPending = true;
    currentFlush = resolved.then(flushJobs);
  }

  // `queued` marks a job already waiting, so deduplication is O(1) even with thousands of rows.
  function queueJob(job) {
    if (!job.queued) {
      job.queued = true;
      queue.push(job);
    }
    queueFlush();
  }

  // A job tied to a node waits until that node is connected to the document (ready hooks, directives);
  // if the node's scope is disposed before that happens, the job is dropped.
  function queuePostJob(fn, node) {
    postQueue.push({ fn, node, scope: node ? activeScope : null });
    queueFlush();
  }

  function flushJobs() {
    const runCounts = new Map();
    try {
      while (queue.length) {
        // Run lower IDs first so parent components update before their children.
        queue.sort((a, b) => a.id - b.id);
        const batch = queue.splice(0);
        for (const job of batch) {
          job.queued = false;
          if (job.active === false) continue;

          const count = (runCounts.get(job) || 0) + 1;
          runCounts.set(job, count);
          if (count > 100) {
            warn('Maximum recursive updates exceeded.');
            continue;
          }

          try {
            job.run();
          } catch (error) {
            console.error('[Kreft error]', error);
          }
        }
      }
    } finally {
      // Reset any jobs left behind if an unexpected error interrupted the loop.
      queue.forEach((job) => { job.queued = false; });
      queue.length = 0;
      flushPending = false;
      currentFlush = null;
    }
    flushPostJobs();
  }

  function flushPostJobs() {
    let ranAny = true;
    while (ranAny) {
      ranAny = false;
      const batch = postQueue.splice(0);
      for (const job of batch) {
        if (job.scope && !job.scope.active) continue; // Removed before it ever appeared.
        if (job.node && !job.node.isConnected) {
          postQueue.push(job); // Not mounted in the document yet; keep waiting.
          continue;
        }
        ranAny = true;
        safeCall(job.fn);
      }
    }
  }

  function nextTick(fn) {
    const promise = currentFlush || resolved;
    return fn ? promise.then(fn) : promise;
  }

  // Low-level synchronous effect (internal)
  function effect(fn, options = {}) {
    const reactiveEffect = new ReactiveEffect(fn, options.scheduler);
    if (!options.lazy) reactiveEffect.run();
    const runner = reactiveEffect.run.bind(reactiveEffect);
    runner.effect = reactiveEffect;
    return runner;
  }

  // DOM effect: runs immediately, then re-runs batched on the next microtask.
  // - onceDepth > 0 (`k-once`): views render once and never track dependencies.
  // - memoGate (`k-memo="[a, b]"`): updates pause until one of the memo dependencies changes.
  // - renderOwner: the component currently rendering, used to schedule its `on update` hooks.
  let onceDepth = 0;
  let memoGate = null;
  let renderOwner = null;

  function renderEffect(fn) {
    if (onceDepth) {
      pauseTracking();
      try {
        fn();
      } finally {
        resetTracking();
      }
      return null;
    }

    const domEffect = new RenderEffect(fn, memoGate, renderOwner);
    domEffect.run();
    return domEffect;
  }

  // The effect behind each binding in a view. Its scheduler is a method, not a closure made per binding.
  class RenderEffect extends ReactiveEffect {
    constructor(fn, gate, owner) {
      super(fn);
      this.gate = gate;
      this.owner = owner;
    }

    scheduler() {
      if (this.gate) {
        this.gate.dirty.add(this);
        return;
      }
      queueJob(this);
      if (this.owner) markUpdated(this.owner);
    }
  }

  // `on update` runs once after a batch of changes reaches the component's view.
  function markUpdated(instance) {
    if (instance.updateQueued || !instance.isMounted || !instance.hooks.update.length) return;
    instance.updateQueued = true;
    queuePostJob(() => {
      instance.updateQueued = false;
      if (!instance.scope.active) return;
      instance.scope.run(() => {
        instance.hooks.update.forEach((hook) => safeCall(hook, instance.ctx));
      });
    });
  }

  function sameList(a, b) {
    if (!isArray(a) || !isArray(b)) return Object.is(a, b);
    return a.length === b.length && a.every((item, index) => Object.is(item, b[index]));
  }

  function compileMemo(element, scope, instance) {
    const expression = stripBrace(element.getAttribute('k-memo')) || '[]';
    element.removeAttribute('k-memo');

    const gate = { dirty: new Set() };
    let lastValues;

    const gateCheckJob = {
      id: 0,
      run() {
        if (!depsEffect.active) return;
        const nextValues = depsEffect.run();
        if (sameList(nextValues, lastValues)) return;
        lastValues = nextValues;

        gate.dirty.forEach((job) => {
          if (!job.active) return;
          queueJob(job);
          if (instance) markUpdated(instance);
        });
        gate.dirty.clear();
      },
    };

    const depsEffect = new ReactiveEffect(
      () => evaluate(scope, expression, element),
      () => queueJob(gateCheckJob)
    );
    // Created before the effects it gates, so this check runs first in the scheduler.
    gateCheckJob.id = depsEffect.id;
    lastValues = depsEffect.run();

    const previousGate = memoGate;
    memoGate = gate;
    try {
      compile(element, scope, instance);
    } finally {
      memoGate = previousGate;
    }
  }

  /* ================================================================
   * watch / watchEffect
   * ================================================================ */
  function traverse(value, seen = new Set()) {
    if (!isObject(value) || seen.has(value)) return value;
    seen.add(value);
    if (isRef(value)) {
      traverse(value.value, seen);
    } else if (isArray(value)) {
      value.forEach((item) => traverse(item, seen));
    } else {
      for (const key in value) {
        traverse(value[key], seen);
      }
    }
    return value;
  }

  function createWatchGetter(source, callback, deep, onCleanup) {
    let isMulti = false;
    let getter;

    if (isRef(source)) {
      getter = () => source.value;
    } else if (isReactive(source)) {
      getter = () => source;
      if (deep === undefined) deep = true;
    } else if (isArray(source)) {
      isMulti = true;
      getter = () => source.map((item) => {
        if (isRef(item)) return item.value;
        if (isReactive(item)) return traverse(item);
        if (isFunction(item)) return item();
        return item;
      });
    } else if (isFunction(source)) {
      getter = callback
        ? source
        : () => {
            onCleanup.run();
            return source(onCleanup.register);
          };
    } else {
      warn('Invalid watch source:', source);
      getter = () => {};
    }

    if (callback && deep) {
      const baseGetter = getter;
      getter = () => traverse(baseGetter());
    }

    return { getter, isMulti, deep };
  }

  function doWatch(source, callback, { immediate, deep, flush = 'pre' } = {}) {
    let cleanup;
    const cleanupCtrl = {
      register(fn) {
        cleanup = fn;
      },
      run() {
        if (cleanup) cleanup();
      },
    };

    const spec = createWatchGetter(source, callback, deep, cleanupCtrl);
    const { getter, isMulti } = spec;
    deep = spec.deep;

    let oldValue;
    const runJob = () => {
      if (!watchEffectInstance.active) return;
      if (!callback) return watchEffectInstance.run();

      const newValue = watchEffectInstance.run();
      const hasChanged = deep || (isMulti
        ? newValue.some((val, index) => !Object.is(val, oldValue[index]))
        : !Object.is(newValue, oldValue));

      if (!hasChanged) return;
      if (cleanup) cleanup();
      try {
        callback(newValue, oldValue, cleanupCtrl.register);
      } catch (error) {
        console.error('[Kreft error] in watcher callback', error);
      }
      oldValue = newValue;
    };

    const scheduledRunner = {
      id: 0,
      run: runJob,
      get active() {
        return watchEffectInstance.active;
      },
    };

    const scheduleWatch = () => {
      if (flush === 'sync') runJob();
      else if (flush === 'post') queuePostJob(runJob);
      else queueJob(scheduledRunner);
    };

    const watchEffectInstance = new ReactiveEffect(getter, scheduleWatch);
    scheduledRunner.id = watchEffectInstance.id;

    if (callback) {
      if (immediate) {
        const initialValue = watchEffectInstance.run();
        callback(initialValue, isMulti ? [] : undefined, cleanupCtrl.register);
        oldValue = initialValue;
      } else {
        oldValue = watchEffectInstance.run();
      }
    } else if (flush === 'post') {
      queuePostJob(() => watchEffectInstance.run());
    } else {
      watchEffectInstance.run();
    }

    // Stopping a watcher also runs the cleanup registered by its last execution, once.
    return () => {
      watchEffectInstance.stop();
      if (!cleanup) return;
      const pendingCleanup = cleanup;
      cleanup = undefined;
      try {
        pendingCleanup();
      } catch (error) {
        console.error('[Kreft error] in watcher cleanup', error);
      }
    };
  }

  const watch = (source, callback, options) => doWatch(source, callback, options);
  const watchEffect = (fn, options) => doWatch(fn, null, options);

  /* ================================================================
   * Localization (i18n & l10n)
   * ================================================================ */
  const RTL_LOCALES = new Set(['ar', 'fa', 'ur', 'he', 'yi', 'ps', 'sd', 'ug', 'ckb', 'ku', 'dv', 'arc', 'syr']);
  const BAD_I18N_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const PLURAL_CATEGORIES = ['zero', 'one', 'two', 'few', 'many', 'other'];

  function isRtlLocale(locale) {
    if (!locale) return false;
    const language = String(locale).toLowerCase().split(/[-_]/)[0];
    return RTL_LOCALES.has(language);
  }

  function selectPluralCategory(locale, count) {
    try {
      return new Intl.PluralRules(locale).select(count);
    } catch (_) {
      // Fallback for invalid locale codes or environments without full Intl data.
      return count === 1 ? 'one' : 'other';
    }
  }

  function parseChoice(template, count, locale = 'en') {
    if (!template || typeof template !== 'string') return '';
    const number = Number(count) || 0;
    const segments = template.split('|').map((segment) => segment.trim());

    for (const segment of segments) {
      const exactMatch = segment.match(/^\{(\d+)\}\s*(.*)$/s);
      if (exactMatch) {
        if (Number(exactMatch[1]) === number) return exactMatch[2];
        continue;
      }

      const rangeMatch = segment.match(/^\[(\d+|\*)\s*,\s*(\d+|\*)\]\s*(.*)$/s);
      if (rangeMatch) {
        const min = rangeMatch[1] === '*' ? -Infinity : Number(rangeMatch[1]);
        const max = rangeMatch[2] === '*' ? Infinity : Number(rangeMatch[2]);
        if (number >= min && number <= max) return rangeMatch[3];
        continue;
      }

      const categoryMatch = segment.match(/^\{(zero|one|two|few|many|other)\}\s*(.*)$/is);
      if (categoryMatch) {
        const pluralCategory = selectPluralCategory(locale, number);
        if (categoryMatch[1].toLowerCase() === pluralCategory) return categoryMatch[2];
        continue;
      }
    }

    if (segments.length === 2) {
      return number === 1 ? segments[0] : segments[1];
    }

    if (segments.length > 2) {
      const pluralCategory = selectPluralCategory(locale, number);
      const index = PLURAL_CATEGORIES.indexOf(pluralCategory);
      if (index !== -1 && index < segments.length) return segments[index];
      return segments[segments.length - 1];
    }

    return segments[0] || template;
  }

  function deepMergeDict(target, source) {
    if (!source || typeof source !== 'object') return target;
    for (const [key, value] of Object.entries(source)) {
      if (BAD_I18N_KEYS.has(key)) continue;
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        if (!target[key] || typeof target[key] !== 'object' || Array.isArray(target[key])) {
          target[key] = {};
        }
        deepMergeDict(target[key], value);
      } else {
        target[key] = value;
      }
    }
    return target;
  }

  const initialDocLang = (typeof document !== 'undefined' && document.documentElement && document.documentElement.lang) || 'en';
  const currentLocaleRef = ref(initialDocLang.toLowerCase());
  const fallbackLocaleRef = ref('en');
  const translationsStore = reactive({});

  function setDocAttributes(locale) {
    if (typeof document === 'undefined' || !document.documentElement) return;
    document.documentElement.lang = locale;
    const direction = isRtlLocale(locale) ? 'rtl' : 'ltr';
    document.documentElement.dir = direction;
    document.documentElement.setAttribute('dir', direction);
  }

  function getLocale(lang) {
    if (lang === undefined) return currentLocaleRef.value;
    const clean = String(lang).toLowerCase().trim();
    if (clean && currentLocaleRef.value !== clean) {
      currentLocaleRef.value = clean;
      setDocAttributes(clean);
    }
    return clean;
  }

  function getFallbackLocale(lang) {
    if (lang === undefined) return fallbackLocaleRef.value;
    const clean = String(lang).toLowerCase().trim();
    if (clean) fallbackLocaleRef.value = clean;
    return clean;
  }

  // Adds translations without touching `Kreftjs`, because the page's own text
  // (`window.__KREFT_LANG__`) is loaded while this file is still initializing.
  function addTranslations(localeOrDict, dict) {
    if (!dict && localeOrDict && typeof localeOrDict === 'object') {
      for (const [locale, messages] of Object.entries(localeOrDict)) {
        addTranslations(locale, messages);
      }
      return;
    }
    if (!localeOrDict) return;
    const locale = String(localeOrDict).toLowerCase().trim();
    if (!translationsStore[locale]) translationsStore[locale] = {};
    deepMergeDict(translationsStore[locale], dict);
  }

  function registerTranslations(localeOrDict, dict) {
    addTranslations(localeOrDict, dict);
    return Kreftjs;
  }

  function listLocales() {
    return Object.keys(translationsStore);
  }

  function replacePlaceholders(line, replace = {}) {
    if (typeof line !== 'string') return line;
    if (!replace || typeof replace !== 'object') return line;
    let output = line;
    for (const [key, value] of Object.entries(replace)) {
      if (value == null) continue;
      const strVal = String(value);
      const upperKey = key.toUpperCase();
      const upperVal = strVal.toUpperCase();
      const ucfirstKey = key.charAt(0).toUpperCase() + key.slice(1);
      const ucfirstVal = strVal.charAt(0).toUpperCase() + strVal.slice(1);

      output = output
        .split(':' + key).join(strVal)
        .split(':' + upperKey).join(upperVal)
        .split(':' + ucfirstKey).join(ucfirstVal);
    }
    return output;
  }

  function lookupTranslationInLocale(locale, key) {
    const dict = translationsStore[locale];
    if (!dict || typeof dict !== 'object') return undefined;

    // 1. Direct exact key match (JSON translation strings, e.g. __('Sign In') or __('auth.failed'))
    if (dict[key] !== undefined && !BAD_I18N_KEYS.has(key)) return dict[key];

    // 2. Group and nested dot path match: 'auth.failed' -> dict['auth']['failed']
    let current = dict;
    for (const part of key.split('.')) {
      if (!part || BAD_I18N_KEYS.has(part) || current == null || typeof current !== 'object') {
        return undefined;
      }
      current = current[part];
    }
    return current;
  }

  function getTranslation(key, replace = {}, locale = currentLocaleRef.value) {
    const activeLocale = String(locale || currentLocaleRef.value).toLowerCase();
    const fallbackLocale = String(fallbackLocaleRef.value).toLowerCase();
    const stringKey = String(key || '');

    let message = lookupTranslationInLocale(activeLocale, stringKey);
    if (message === undefined && activeLocale !== fallbackLocale) {
      message = lookupTranslationInLocale(fallbackLocale, stringKey);
    }
    if (message === undefined) return key;
    if (typeof message !== 'string') return message;

    return replacePlaceholders(message, replace);
  }

  function hasTranslation(key, locale = currentLocaleRef.value) {
    return getTranslation(key, {}, locale) !== key;
  }

  function choiceTranslation(key, number, replace = {}, locale = currentLocaleRef.value) {
    const rawMessage = getTranslation(key, {}, locale);
    const chosen = parseChoice(rawMessage, number, locale);
    const replacements = { count: number, ...replace };
    return replacePlaceholders(chosen, replacements);
  }

  if (typeof window !== 'undefined' && window.__KREFT_LANG__) {
    addTranslations(window.__KREFT_LANG__);
  }

  function formatNumber(number, options, locale = currentLocaleRef.value) {
    return new Intl.NumberFormat(locale, options).format(number);
  }

  function formatCurrency(amount, currency = 'USD', locale = currentLocaleRef.value) {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
  }

  function formatDate(date, options, locale = currentLocaleRef.value) {
    const value = date instanceof Date ? date : new Date(date);
    return new Intl.DateTimeFormat(locale, options).format(value);
  }

  /* ================================================================
   * Expressions
   * ================================================================ */
  // Compiled expressions are cached for reuse; oldest entries are evicted past FN_CACHE_MAX
  // so apps that render many dynamic templates do not grow memory without bound.
  const fnCache = new Map();
  const FN_CACHE_MAX = 3000;
  // `kreft build` fills this table with precompiled functions so built apps work under strict CSP.
  const precompiled = Object.create(null);
  const FORBIDDEN_EXP_RE = /(?:^|[^$\w])(?:constructor|__proto__|prototype)(?:[^$\w]|$)/;

  function compileFn(code, params = '__s') {
    if (FORBIDDEN_EXP_RE.test(code)) {
      throw new Error('Forbidden expression access: prototype or constructor poisoning attempt blocked.');
    }
    const cacheKey = params + '\u0000' + code;
    let fn = fnCache.get(cacheKey);
    if (fn) return fn;

    fn = precompiled[cacheKey];
    if (!fn) {
      const paramList = params.split(',');
      try {
        fn = new Function(...paramList, code);
      } catch (error) {
        // Retry after stripping TypeScript annotations (e.g. inline casts in `.kreft` expressions).
        const stripped = stripTypeScript(code);
        if (stripped !== code) {
          fn = new Function(...paramList, stripped);
        } else {
          throw error;
        }
      }
    }

    fnCache.set(cacheKey, fn);
    if (fnCache.size > FN_CACHE_MAX) {
      fnCache.delete(fnCache.keys().next().value);
    }
    return fn;
  }

  const simpleIdentifierPathRE = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/;
  // Expression text -> cached analysis: dotted path segments (e.g. `user.name` -> ['user', 'name']) or compiled fn.
  const exprCache = new Map();

  function exprInfo(expression) {
    let info = exprCache.get(expression);
    if (info === undefined) {
      const trimmed = String(expression).trim();
      const parts = simpleIdentifierPathRE.test(trimmed) ? trimmed.split('.') : null;
      info = { trimmed, parts, fn: null };
      if (exprCache.size > 5000) exprCache.clear();
      exprCache.set(expression, info);
    }
    return info;
  }

  function exprPath(expression) {
    const info = exprInfo(expression);
    return info.parts ? info : null;
  }

  function walkPath(start, parts) {
    let current = start;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (BAD_PATH_KEYS.has(part) || current == null) return undefined;
      current = isRef(current[part]) ? current[part].value : current[part];
    }
    return current;
  }

  function evaluate(scope, expression, element) {
    if (!expression) return undefined;

    // Fast path: zero-eval, strictly CSP-safe path lookup (e.g. `user.name`, `title`, `count`).
    const info = exprInfo(expression);
    if (info.parts) {
      const trimmed = info.trimmed;
      if (trimmed === 'true') return true;
      if (trimmed === 'false') return false;
      if (trimmed === 'null') return null;
      if (trimmed === 'undefined') return undefined;
      return walkPath(scope, info.parts);
    }

    try {
      if (!info.fn) info.fn = compileFn(`with($s){return(${expression})}`, '$s');
      return info.fn(scope);
    } catch (error) {
      warn(`Error evaluating "${expression}":`, error.message, element || '');
    }
  }

  const simplePathRE = /^[A-Za-z_$][\w$]*(?:\s*\.\s*[A-Za-z_$][\w$]*|\[[^\[\]]+\])*$/;
  const fnExpRE = /^\s*(?:async\s+)?(?:\([^)]*?\)|[\w$]+)\s*=>|^\s*(?:async\s+)?function(?:\s+[\w$]+)?\s*\(/;

  // DOM events: `@click={add}` calls `add()` with no arguments (use `$event` to read the event).
  // Component events: `@remove={remove}` calls `remove(...)` with the payload the child emitted.
  function invokeHandler(scope, expression, args, passArgs) {
    if (!expression || !expression.trim()) return;
    try {
      if (simplePathRE.test(expression.trim()) || fnExpRE.test(expression)) {
        const handler = compileFn(`with($s){return(${expression})}`, '$s')(scope);
        if (!isFunction(handler)) return;
        return passArgs || fnExpRE.test(expression) ? handler(...args) : handler();
      }
      return compileFn(`with($s){${expression}}`, '$s,$event,$args')(scope, args[0], args);
    } catch (error) {
      warn(`Error in handler "${expression}":`, error);
    }
  }

  function assign(scope, expression, value) {
    if (!expression) return;
    const trimmed = String(expression).trim();

    // Zero-eval fast path for simple and dotted assignments (e.g. `name`, `user.name`).
    if (simpleIdentifierPathRE.test(trimmed)) {
      const parts = trimmed.split('.');
      let current = scope;
      for (let i = 0; i < parts.length - 1; i++) {
        const part = parts[i];
        if (BAD_PATH_KEYS.has(part) || current == null) return;
        current = isRef(current[part]) ? current[part].value : current[part];
      }
      const lastKey = parts[parts.length - 1];
      if (BAD_PATH_KEYS.has(lastKey) || current == null) return;
      if (isRef(current[lastKey])) {
        current[lastKey].value = value;
      } else {
        current[lastKey] = value;
      }
      return;
    }

    try {
      compileFn(`with($s){${expression}=$v}`, '$s,$v')(scope, value);
    } catch (error) {
      warn(`Cannot assign to "${expression}":`, error.message);
    }
  }

  function toDisplayString(value) {
    if (isRef(value)) value = value.value;
    if (value == null) return '';
    if (isArray(value) || (isObject(value) && value.toString === Object.prototype.toString)) {
      try {
        return JSON.stringify(value, null, 2);
      } catch (_) {
        // Circular structures fall back to default string coercion.
        return String(value);
      }
    }
    return String(value);
  }

  function slug(input, separator = '-') {
    const escapedSep = String(separator).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return String(input == null ? '' : input)
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^\p{Letter}\p{Number}]+/gu, separator)
      .replace(new RegExp(`^${escapedSep}+|${escapedSep}+$`, 'g'), '');
  }

  /* ------------------------------------------------------------------ SEO */
  // The router replaces page SEO on every navigation; Kreftjs.seo() / useSeo() adds to it.
  let seoState = {};
  let baseTitle = null;

  function claimSeoTag(element, attrName) {
    // Remember the original attribute value from index.html so we can restore it on the next route.
    if (!element.hasAttribute('data-kreft-seo') && element.hasAttribute(attrName)) {
      element.setAttribute('data-kreft-orig', element.getAttribute(attrName));
    }
    element.setAttribute('data-kreft-seo', '');
  }

  function setSeoMeta(attrName, name, content) {
    if (content == null || content === '') return;
    let element = document.querySelector(`meta[${attrName}="${name}"]`);
    if (!element) {
      element = document.createElement('meta');
      element.setAttribute(attrName, name);
      document.head.appendChild(element);
    }
    claimSeoTag(element, 'content');
    element.setAttribute('content', String(content));
  }

  function setSeoLink(rel, href) {
    if (!href) return;
    let element = document.querySelector(`link[rel="${rel}"]`);
    if (!element) {
      element = document.createElement('link');
      element.setAttribute('rel', rel);
      document.head.appendChild(element);
    }
    claimSeoTag(element, 'href');
    element.setAttribute('href', String(href));
  }

  function resetPreviousSeoTags() {
    // Remove tags created by the previous page and restore original index.html tags.
    document.head.querySelectorAll('[data-kreft-seo]').forEach((element) => {
      if (element.hasAttribute('data-kreft-ssr')) {
        // Set by SSR for this initial page: keep it until the next navigation.
        element.removeAttribute('data-kreft-ssr');
        return;
      }
      const attrName = element.localName === 'link' ? 'href' : 'content';
      if (element.localName !== 'script' && element.hasAttribute('data-kreft-orig')) {
        element.setAttribute(attrName, element.getAttribute('data-kreft-orig'));
        element.removeAttribute('data-kreft-orig');
        element.removeAttribute('data-kreft-seo');
      } else {
        element.remove();
      }
    });
  }

  function syncHtmlLangAndDir(data) {
    // A page can override <html lang dir>; the next page restores the previous values.
    const root = document.documentElement;
    for (const attr of ['lang', 'dir']) {
      const origAttr = `data-kreft-orig-${attr}`;
      if (root.hasAttribute(origAttr)) {
        const previous = root.getAttribute(origAttr);
        if (previous) root.setAttribute(attr, previous);
        else root.removeAttribute(attr);
        root.removeAttribute(origAttr);
      }
      if (data[attr]) {
        root.setAttribute(origAttr, root.getAttribute(attr) || '');
        root.setAttribute(attr, String(data[attr]));
      }
    }
  }

  function applyAlternateLinks(alternates) {
    // Same page in other languages: `{ en: '/en/about', ar: '/ar/about' }` or `[{ hreflang, href }]`.
    const list = Array.isArray(alternates)
      ? alternates
      : Object.entries(alternates || {}).map(([hreflang, href]) => ({ hreflang, href }));

    for (const { hreflang, href } of list) {
      if (!hreflang || !href) continue;
      const absoluteHref = typeof window !== 'undefined'
        ? new URL(String(href), window.location.href).href
        : String(href);
      const existing = [...document.head.querySelectorAll('link[rel="alternate"][hreflang]')]
        .find((link) => link.getAttribute('hreflang') === hreflang);

      let element = existing;
      if (!element) {
        element = document.createElement('link');
        element.setAttribute('rel', 'alternate');
        element.setAttribute('hreflang', hreflang);
        document.head.appendChild(element);
      }
      claimSeoTag(element, 'href');
      element.setAttribute('href', absoluteHref);
    }
  }

  function applySocialSeoTags(data) {
    const og = data.og || data.openGraph || {};
    const ogTitle = og.title || data.title;
    const ogDesc = og.description || data.description;
    const ogImage = og.image || data.image;
    const ogUrl = og.url || data.canonical || (typeof window !== 'undefined' ? window.location.href.split('#')[0] : '');
    const ogType = og.type || 'website';
    const ogSite = og.siteName || og.site_name || data.siteName || data.site_name;

    if (ogTitle) setSeoMeta('property', 'og:title', ogTitle);
    if (ogDesc) setSeoMeta('property', 'og:description', ogDesc);
    if (ogImage) setSeoMeta('property', 'og:image', ogImage);
    if (ogUrl) setSeoMeta('property', 'og:url', ogUrl);
    if (ogType) setSeoMeta('property', 'og:type', ogType);
    if (ogSite) setSeoMeta('property', 'og:site_name', ogSite);

    const twitter = data.twitter || {};
    const twitterCard = twitter.card || (ogImage ? 'summary_large_image' : 'summary');
    if (twitterCard) setSeoMeta('name', 'twitter:card', twitterCard);
    if (twitter.title || ogTitle) setSeoMeta('name', 'twitter:title', twitter.title || ogTitle);
    if (twitter.description || ogDesc) setSeoMeta('name', 'twitter:description', twitter.description || ogDesc);
    if (twitter.image || ogImage) setSeoMeta('name', 'twitter:image', twitter.image || ogImage);
    if (twitter.site) setSeoMeta('name', 'twitter:site', twitter.site);
    if (twitter.creator) setSeoMeta('name', 'twitter:creator', twitter.creator);
  }

  function applyJsonLd(schemaData) {
    if (!schemaData) return;
    let element = document.querySelector('script[type="application/ld+json"][data-kreft-seo]');
    if (!element) {
      element = document.createElement('script');
      element.type = 'application/ld+json';
      element.setAttribute('data-kreft-seo', '');
      document.head.appendChild(element);
    }
    element.textContent = typeof schemaData === 'string' ? schemaData : JSON.stringify(schemaData);
  }

  function applySEO(seo = {}, replace = true) {
    if (typeof document === 'undefined') return;
    const next = typeof seo === 'string' ? { title: seo } : (seo || {});
    const merged = { ...seoState, ...next };
    for (const key of ['og', 'openGraph', 'twitter']) {
      if (seoState[key] && next[key]) {
        merged[key] = { ...seoState[key], ...next[key] };
      }
    }
    const data = (seoState = replace ? next : merged);

    // A page without a title falls back to index.html's title rather than the previous page's.
    if (baseTitle === null) {
      const titleElement = document.querySelector('title');
      baseTitle = (titleElement && titleElement.getAttribute('data-kreft-orig')) || document.title;
    }
    if (data.title) document.title = data.title;
    else if (replace) document.title = baseTitle;

    resetPreviousSeoTags();
    syncHtmlLangAndDir(data);

    if (data.description) setSeoMeta('name', 'description', data.description);
    if (data.keywords) setSeoMeta('name', 'keywords', Array.isArray(data.keywords) ? data.keywords.join(', ') : data.keywords);
    if (data.robots) setSeoMeta('name', 'robots', data.robots);
    if (data.author) setSeoMeta('name', 'author', data.author);
    if (data.canonical) setSeoLink('canonical', data.canonical);

    applyAlternateLinks(data.alternates);
    applySocialSeoTags(data);
    applyJsonLd(data.schema || data.jsonLd);
  }

  // Scope for k-each / slot locals: checks local variables first, then falls back to parent scope.
  const LOCALS_KEY = Symbol('locals');
  // Names a compiled expression gets as parameters (see compileFn). Inside `with ($s)` the scope is asked first, so a
  // scope that answered for them would make every text binding depend on a `$d` key that never exists.
  const COMPILED_PARAMS = new Set(['$s', '$d', '$event', '$args']);

  // All rows of one list share a parent scope, so they share one proxy handler (not three closures per row).
  const childScopeHandlers = new WeakMap();

  function createChildScope(parent, locals) {
    let handler = childScopeHandlers.get(parent);
    if (!handler) {
      handler = childScopeHandler(parent);
      childScopeHandlers.set(parent, handler);
    }
    return new Proxy(locals, handler);
  }

  function childScopeHandler(parent) {
    return {
      has: (target, key) => !COMPILED_PARAMS.has(key) && (key in target || key in parent),
      get(target, key) {
        if (typeof key === 'symbol') return key === LOCALS_KEY ? target : undefined;
        return key in target ? target[key] : parent[key];
      },
      set(target, key, value) {
        if (key in target) target[key] = value;
        else parent[key] = value;
        return true;
      },
    };
  }

  // Case-insensitive view of an object (HTML lower-cases attribute names).
  function ciProxy(object) {
    const findRealKey = (target, key) => {
      if (key in target) return key;
      const normalized = normKey(key);
      for (const candidate in target) {
        if (normKey(candidate) === normalized) return candidate;
      }
      return undefined;
    };
    return new Proxy(object, {
      get(target, key) {
        if (typeof key === 'symbol') return target[key];
        const realKey = findRealKey(target, key);
        return realKey === undefined ? undefined : target[realKey];
      },
      has(target, key) {
        return typeof key === 'string' ? findRealKey(target, key) !== undefined : key in target;
      },
    });
  }

  /* ================================================================
   * Compiler — walks real DOM, binds each directive to an effect
   * ================================================================ */
  function childList(element) {
    const children = [];
    for (let node = element.firstChild; node; node = node.nextSibling) {
      children.push(node);
    }
    return children;
  }

  function compileNodes(parent, nodes, scope, instance, infos) {
    // Only reuse cached node analysis when the child count matches the analyzed template.
    if (infos && infos.length !== nodes.length) infos = null;
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (node.parentNode === parent) {
        compile(node, scope, instance, infos ? infos[i] : null);
      }
    }
  }

  // ASCII codes for fast first-character checks when scanning element attributes.
  const CHAR_K = 107;     // 'k' (k-* directives)
  const CHAR_DASH = 45;   // '-'
  const CHAR_COLON = 58;  // ':' (bound attributes)
  const CHAR_AT = 64;     // '@' (event listeners)

  function scanElementAttributes(element) {
    let hasK = false;
    let needAttrs = false;
    let hasAnim = false;
    if (!element.hasAttributes()) return { hasK, needAttrs, hasAnim };

    const attrs = element.attributes;
    for (let i = 0; i < attrs.length; i++) {
      const attr = attrs[i];
      const name = attr.name;
      const firstChar = name.charCodeAt(0);
      if (firstChar === CHAR_K) {
        needAttrs = true;
        if (name.charCodeAt(1) === CHAR_DASH) {
          hasK = true;
          if (name.startsWith('k-animate')) hasAnim = true;
        }
      } else if (
        firstChar === CHAR_COLON ||
        firstChar === CHAR_AT ||
        (!needAttrs && attr.value.includes('{') && !name.startsWith('on'))
      ) {
        needAttrs = true;
      }
    }
    return { hasK, needAttrs, hasAnim };
  }

  // Pre-analyze a template node once. A list row clones the same template thousands of times;
  // reading cached flags avoids repeated DOM attribute lookups during compilation.
  function analyzeNode(node) {
    const type = node.nodeType;
    if (type === 3) return { t: type, brace: node.data.includes('{') };
    if (type !== 1) return { t: type };

    const { hasK, needAttrs, hasAnim } = scanElementAttributes(node);
    const kids = [];
    for (let child = node.firstChild; child; child = child.nextSibling) {
      kids.push(analyzeNode(child));
    }
    return { t: type, hasK, needAttrs, hasAnim, tag: node.tagName.toLowerCase(), kids };
  }

  function compile(node, scope, instance, info) {
    const type = node.nodeType;
    if (info && info.t !== type) info = null;
    if (type === 3) {
      return info && !info.brace ? undefined : compileText(node, scope);
    }
    if (type !== 1) return;

    const element = node;
    const { hasK, needAttrs, hasAnim } = info || scanElementAttributes(element);

    if (hasK) {
      if (element.hasAttribute('k-skip')) return element.removeAttribute('k-skip');
      if (element.hasAttribute('k-once')) {
        element.removeAttribute('k-once');
        onceDepth++;
        try {
          return compile(element, scope, instance);
        } finally {
          onceDepth--;
        }
      }
      if (element.hasAttribute('k-match')) return compileMatch(element, scope, instance);
      if (element.hasAttribute('k-if')) return compileIf(element, scope, instance); // k-if before k-each
      if (element.hasAttribute('k-elif') || element.hasAttribute('k-else')) {
        warn('k-elif / k-else has no k-if right before it.', element);
        return element.remove();
      }
      if (element.hasAttribute('k-each') || element.hasAttribute('k-for')) {
        if (!element.hasAttribute('k-each')) {
          element.setAttribute('k-each', element.getAttribute('k-for'));
          element.removeAttribute('k-for');
        }
        return compileFor(element, scope, instance);
      }
      if (element.hasAttribute('k-empty')) {
        warn('k-empty / {empty} needs an k-each / {for} right before it.', element);
        return element.remove();
      }
      // Checked after k-each so each list item gets its own memo gate.
      if (element.hasAttribute('k-memo')) return compileMemo(element, scope, instance);
    }

    const tag = info ? info.tag : element.tagName.toLowerCase();
    if (tag === 'slot') return compileSlot(element, scope, instance);
    if (tag === 'kreft-component') return compileDynamic(element, scope, instance);
    if (tag === 'kreft-view') return compileView(element, scope, instance);
    if (tag === 'kreft-portal') return compileTeleport(element, scope, instance);
    if (tag === 'kreft-section') return compileSection(element, scope, instance);
    if (tag === 'kreft-yield') return compileYield(element, scope, instance);
    if (tag === 'kreft-wait') return compileWait(element, scope, instance);
    if (tag === 'template') return unwrap(element, scope, instance);

    const componentDef = resolveComponent(tag, instance);
    if (componentDef) return mountComponent(element, componentDef, scope, instance);
    compileElement(element, scope, instance, needAttrs, hasAnim, info);
  }

  /* ---------- pipes: { price | currency:'EUR' | upper } ---------- */
  // Returns positions of `targetChar` at the top level of an expression:
  // ignores occurrences inside (), [], {}, strings, or regex literals.
  // For '|', matches only a single pipe (ignoring `||` and `|=`).
  function topLevel(source, targetChar) {
    const positions = [];
    let depth = 0;
    let prevToken = '';

    for (let i = 0; i < source.length; i++) {
      const ch = source[i];

      // Skip string literals.
      if (ch === '"' || ch === "'" || ch === '`') {
        for (i++; i < source.length && source[i] !== ch; i++) {
          if (source[i] === '\\') i++;
        }
        prevToken = ch;
        continue;
      }

      // Skip regex literals (distinguished from division by the preceding token).
      const isRegexStart = ch === '/' && source[i + 1] !== '/' && source[i + 1] !== '*' &&
        (prevToken === '' || '(,=:?!&|{[;+-*%<>~^'.includes(prevToken));
      if (isRegexStart) {
        let inCharClass = false;
        for (i++; i < source.length; i++) {
          if (source[i] === '\\') i++;
          else if (source[i] === '[') inCharClass = true;
          else if (source[i] === ']') inCharClass = false;
          else if (source[i] === '/' && !inCharClass) break;
        }
        prevToken = '/';
        continue;
      }

      if (ch === '(' || ch === '[' || ch === '{') {
        depth++;
      } else if (ch === ')' || ch === ']' || ch === '}') {
        depth--;
      } else if (depth === 0 && ch === targetChar) {
        const isSinglePipe = targetChar !== '|' ||
          (source[i + 1] !== '|' && source[i - 1] !== '|' && source[i + 1] !== '=');
        if (isSinglePipe) positions.push(i);
      }

      if (!/\s/.test(ch)) prevToken = ch;
    }

    return positions;
  }

  function cutAt(source, indices) {
    const segments = [];
    let start = 0;
    for (const index of indices) {
      segments.push(source.slice(start, index));
      start = index + 1;
    }
    segments.push(source.slice(start));
    return segments;
  }

  const pipeCache = new Map();

  // Transforms "price | currency:'EUR' | upper" into nested Kreftjs.__pipe(...) calls.
  // A local function in the component scope takes precedence over built-in/registered pipes.
  function applyPipes(expression) {
    if (typeof expression !== 'string' || expression.indexOf('|') < 0) return expression;
    const cached = pipeCache.get(expression);
    if (cached !== undefined) return cached;

    let result = expression;
    const pipePositions = topLevel(expression, '|');
    if (pipePositions.length) {
      const segments = cutAt(expression, pipePositions);
      let code = '(' + segments[0].trim() + ')';
      let isValid = true;

      for (const segment of segments.slice(1)) {
        const match = /^\s*([A-Za-z_$][\w$]*)\s*([\s\S]*)$/.exec(segment);
        if (!match) {
          isValid = false;
          break;
        }
        const pipeName = match[1];
        const rawArgs = match[2].trim();
        let argList = '';

        if (rawArgs[0] === ':') {
          const inner = rawArgs.slice(1);
          argList = cutAt(inner, topLevel(inner, ':')).map((arg) => arg.trim()).join(', ');
        } else if (rawArgs[0] === '(' && rawArgs[rawArgs.length - 1] === ')') {
          argList = rawArgs.slice(1, -1).trim();
        } else if (rawArgs) {
          isValid = false;
          break;
        }

        const extraArgs = argList ? ', ' + argList : '';
        code = `Kreftjs.__pipe(${JSON.stringify(pipeName)}, typeof ${pipeName} === "function" ? ${pipeName} : null)(${code}${extraArgs})`;
      }

      if (isValid) result = code;
    }

    if (pipeCache.size > 5000) pipeCache.clear();
    pipeCache.set(expression, result);
    return result;
  }

  const pipes = Object.create(null);
  const asText = (value) => (value == null ? '' : String(value));

  // Database timestamps like "2026-11-05 15:39:58" have no timezone suffix;
  // Kreft stores them in UTC, so parse them explicitly as UTC.
  function toDate(value) {
    if (value instanceof Date) return value;
    if (typeof value === 'string' && /^\d{4}-\d\d-\d\d \d\d:\d\d(:\d\d)?$/.test(value)) {
      return new Date(value.replace(' ', 'T') + 'Z');
    }
    return new Date(value);
  }

  function searchList(list, query, fields) {
    if (!isArray(list)) return [];
    const terms = asText(query).trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return list;

    const fieldKeys = fields
      ? (isArray(fields) ? fields : String(fields).split(',').map((s) => s.trim()).filter(Boolean))
      : null;

    return list.filter((item) => {
      if (item == null) return false;
      let haystack;
      if (typeof item === 'object') {
        const values = fieldKeys
          ? fieldKeys.map((key) => asText(item[key]))
          : Object.values(item).map((val) => (val != null && typeof val !== 'object' ? String(val) : ''));
        haystack = values.join(' ').toLowerCase();
      } else {
        haystack = String(item).toLowerCase();
      }
      return terms.every((term) => haystack.includes(term));
    });
  }

  const RELATIVE_TIME_STEPS = [
    ['year', 31536000],
    ['month', 2592000],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ];

  Object.assign(pipes, {
    upper: (value) => asText(value).toUpperCase(),
    lower: (value) => asText(value).toLowerCase(),
    capitalize(value) {
      const str = asText(value);
      return str.charAt(0).toUpperCase() + str.slice(1);
    },
    trim: (value) => asText(value).trim(),
    truncate(value, limit = 50, tail = '…') {
      const str = asText(value);
      return str.length > limit ? str.slice(0, Math.max(0, limit)).trimEnd() + tail : str;
    },
    currency(value, code = 'USD') {
      if (value == null || value === '') return '';
      return formatCurrency(Number(value), code);
    },
    number(value, digits) {
      if (value == null || value === '') return '';
      const options = digits && typeof digits === 'object'
        ? digits
        : digits == null
          ? undefined
          : { maximumFractionDigits: digits, minimumFractionDigits: digits };
      return formatNumber(Number(value), options);
    },
    percent(value, digits = 0) {
      if (value == null || value === '') return '';
      return formatNumber(Number(value), {
        style: 'percent',
        maximumFractionDigits: digits,
        minimumFractionDigits: digits,
      });
    },
    date(value, style = 'medium') {
      if (value == null || value === '') return '';
      const options = typeof style === 'object' ? style : { dateStyle: style };
      return formatDate(toDate(value), options);
    },
    time(value, style = 'short') {
      if (value == null || value === '') return '';
      const options = typeof style === 'object' ? style : { timeStyle: style };
      return formatDate(toDate(value), options);
    },
    ago(value) {
      if (value == null || value === '') return '';
      const seconds = Math.round((toDate(value).getTime() - Date.now()) / 1000);
      if (isNaN(seconds)) return '';
      const formatter = new Intl.RelativeTimeFormat(currentLocaleRef.value, { numeric: 'auto' });
      for (const [unit, unitSeconds] of RELATIVE_TIME_STEPS) {
        if (Math.abs(seconds) >= unitSeconds) {
          return formatter.format(Math.round(seconds / unitSeconds), unit);
        }
      }
      return formatter.format(seconds, 'second');
    },
    json(value, indent = 2) {
      try {
        return JSON.stringify(value, null, indent);
      } catch (_) {
        // Circular structures fall back to string coercion.
        return String(value);
      }
    },
    fallback: (value, defaultValue = '') => (value == null || value === '' ? defaultValue : value),
    join: (value, separator = ', ') => (isArray(value) ? value.join(separator) : asText(value)),
    first(value, count) {
      if (count == null) return value == null ? value : value[0];
      return (value || []).slice(0, count);
    },
    last(value, count) {
      if (count == null) return value == null ? value : value[value.length - 1];
      return (value || []).slice(-count);
    },
    slice: (value, start, end) => (value == null ? value : value.slice(start, end)),
    reverse: (value) => (isArray(value) ? [...value].reverse() : [...asText(value)].reverse().join('')),
    sortBy(value, key, direction = 'asc') {
      if (!isArray(value)) return value;
      let sortKey = key;
      let sortDir = direction;
      if (typeof sortKey === 'string') {
        if (/\.desc$/i.test(sortKey)) {
          sortKey = sortKey.slice(0, -5);
          sortDir = 'desc';
        } else if (/\.asc$/i.test(sortKey)) {
          sortKey = sortKey.slice(0, -4);
          sortDir = 'asc';
        } else if (sortKey.startsWith('-')) {
          sortKey = sortKey.slice(1);
          sortDir = 'desc';
        }
      }
      const multiplier = String(sortDir).toLowerCase() === 'desc' ? -1 : 1;
      return [...value].sort((leftItem, rightItem) => {
        const left = sortKey ? (leftItem && leftItem[sortKey]) : leftItem;
        const right = sortKey ? (rightItem && rightItem[sortKey]) : rightItem;
        if (left == null && right == null) return 0;
        if (left == null) return 1;
        if (right == null) return -1;
        if (typeof left === 'string' && typeof right === 'string') {
          return left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' }) * multiplier;
        }
        return (left > right ? 1 : left < right ? -1 : 0) * multiplier;
      });
    },
    search: searchList,
    count(value) {
      if (value == null) return 0;
      if (typeof value === 'object' && !isArray(value)) return Object.keys(value).length;
      return value.length || 0;
    },
    bytes(value) {
      let amount = Number(value);
      if (!isFinite(amount)) return '';
      const units = ['B', 'KB', 'MB', 'GB', 'TB'];
      let unitIndex = 0;
      while (Math.abs(amount) >= 1024 && unitIndex < units.length - 1) {
        amount /= 1024;
        unitIndex++;
      }
      const formatted = unitIndex ? amount.toFixed(amount < 10 ? 1 : 0) : amount;
      return `${formatted} ${units[unitIndex]}`;
    },
  });

  function definePipe(name, fn) {
    if (!isFunction(fn)) throw new Error(`Kreftjs.pipe("${name}", fn): fn must be a function.`);
    pipes[name] = fn;
  }

  function lookupPipe(name, localFn) {
    const fn = localFn || pipes[name];
    if (fn) return fn;
    warn(`Unknown pipe "${name}". Use a function of your own named ${name}, or Kreftjs.pipe('${name}', fn).`);
    return (value) => value;
  }

  /* ---------- prop types: prop size: 'sm' | 'lg' = 'sm' ---------- */
  // Converts a TypeScript type string into a runtime predicate `(value) => boolean`,
  // or returns null when it cannot be checked at runtime (e.g. `any`, custom interfaces).
  function typeCheck(typeText) {
    const textStr = String(typeText);
    const members = cutAt(textStr, topLevel(textStr, '|')).map((part) => part.trim()).filter(Boolean);
    if (!members.length) return null;

    const checks = [];
    for (const member of members) {
      let check;
      if (member === 'string') check = (v) => typeof v === 'string';
      else if (member === 'number') check = (v) => typeof v === 'number' && !isNaN(v);
      else if (member === 'boolean') check = (v) => typeof v === 'boolean';
      else if (member === 'null') check = (v) => v === null;
      else if (member === 'undefined' || member === 'void') check = (v) => v === undefined;
      else if (member === 'true' || member === 'false') check = (v) => v === (member === 'true');
      else if (member === 'object') check = (v) => v !== null && typeof v === 'object';
      else if (member === 'Date') check = (v) => v instanceof Date;
      else if (member === 'Function' || /=>/.test(member)) check = isFunction;
      else if (/\[\]$/.test(member) || /^(?:readonly\s+)?Array\s*</.test(member) || /^\[/.test(member)) check = isArray;
      else if (/^(?:Record|Partial|Map|Set)\s*</.test(member) || member[0] === '{') check = (v) => v !== null && typeof v === 'object';
      else if (/^(['"`])[\s\S]*\1$/.test(member)) {
        const literal = member.slice(1, -1);
        check = (v) => v === literal;
      } else if (/^-?\d+(?:\.\d+)?$/.test(member)) {
        const num = Number(member);
        check = (v) => v === num;
      } else {
        // Custom type names (`any`, `unknown`, `User`, ...) are not checked at runtime.
        return null;
      }
      checks.push(check);
    }

    return (value) => checks.some((check) => check(value));
  }

  const SIMPLE_PROP_TYPES = { string: String, number: Number, boolean: Boolean };
  const simpleType = (typeText) => SIMPLE_PROP_TYPES[String(typeText).trim()];

  function describeValue(value) {
    if (value === null) return 'null';
    if (isArray(value)) return 'an array';
    if (typeof value === 'string') {
      return `"${value.length > 20 ? value.slice(0, 20) + '…' : value}"`;
    }
    if (typeof value === 'object') return 'an object';
    if (typeof value === 'number' || typeof value === 'boolean') return `${typeof value} ${value}`;
    return typeof value;
  }

  function checkProp(componentName, propName, propOptions, value) {
    if (propOptions.check && value !== undefined && !propOptions.check(value)) {
      warn(`<${componentName}> prop "${propName}" should be ${propOptions.typeText}, but got ${describeValue(value)}.`);
    }
  }

  function typedProp(propOptions, typeInfo) {
    propOptions.typeText = typeInfo.type;
    const checker = typeCheck(typeInfo.type);
    if (checker) propOptions.check = checker;
    if (typeInfo.required) propOptions.required = true;
    if (!propOptions.type) {
      const ctor = simpleType(typeInfo.type);
      if (ctor) propOptions.type = ctor;
    }
    return propOptions;
  }

  /* ---------- { expr } interpolation ---------- */
  // "Hi {name}!" -> [{ text: 'Hi ' }, { expr: 'name', source: '{name}' }, { text: '!' }]; write \{ for a literal brace.
  // A { } whose ( or [ is not closed, like `{item.name(}`, is still an expression: { expr, source, unclosed: '(' }, so the
  // runtime and `kreft check` can say so instead of showing it as text.
  const interpCache = new Map();

  function splitInterp(str) {
    let parts = interpCache.get(str);
    if (parts) return parts;
    parts = splitInterpRaw(str);
    if (interpCache.size > 5000) interpCache.clear();
    interpCache.set(str, parts);
    return parts;
  }

  function splitInterpRaw(str) {
    const parts = [];
    let buffer = '';
    let i = 0;

    while (i < str.length) {
      const ch = str[i];
      if (ch === '\\' && str[i + 1] === '{') {
        buffer += '{';
        i += 2;
        continue;
      }
      if (ch === '{') {
        let end = -1;
        try {
          end = matchBrace(str, i);
        } catch (_) {
          // No bracket closes it: a broken expression, or a lone `{` in the text (below).
        }
        if (end < 0) {
          const broken = unclosedBracket(str, i);
          if (!broken) {
            buffer += ch; // a lone `{` with no `}` to close it is plain text
            i++;
            continue;
          }
          if (buffer) parts.push({ text: buffer });
          buffer = '';
          parts.push({ expr: str.slice(i + 1, broken.end - 1).trim(), source: str.slice(i, broken.end), unclosed: broken.unclosed });
          i = broken.end;
          continue;
        }
        let expr = str.slice(i + 1, end - 1).trim();
        const inner = exactBrace(expr);
        if (inner != null) expr = inner; // `{{ x }}` behaves the same as `{ x }`.
        if (!expr) {
          buffer += str.slice(i, end);
          i = end;
          continue;
        }
        if (buffer) parts.push({ text: buffer });
        buffer = '';
        parts.push({ expr: applyPipes(expr), source: str.slice(i, end) });
        i = end;
        continue;
      }
      buffer += ch;
      i++;
    }

    if (buffer) parts.push({ text: buffer });
    return parts;
  }

  // "{ expr }" -> "expr"; anything else -> null.
  const braceCache = new Map();

  function exactBrace(value) {
    if (typeof value !== 'string') return exactBraceRaw(value);
    let result = braceCache.get(value);
    if (result === undefined) {
      result = exactBraceRaw(value);
      if (braceCache.size > 5000) braceCache.clear();
      braceCache.set(value, result);
    }
    return result;
  }

  function exactBraceRaw(value) {
    const trimmed = (value || '').trim();
    if (trimmed[0] !== '{') return null;
    try {
      return matchBrace(trimmed, 0) === trimmed.length
        ? applyPipes(trimmed.slice(1, -1).trim())
        : null;
    } catch (_) {
      return null;
    }
  }

  function stripBrace(value) {
    const inner = exactBrace(value);
    return inner != null ? inner : value;
  }

  // "btn {active ? 'on' : ''}" -> "`btn ${...}`"; null when there is nothing to interpolate.
  const interpExprCache = new Map();

  function interpToExpr(str) {
    let result = interpExprCache.get(str);
    if (result === undefined) {
      result = interpToExprRaw(str);
      if (interpExprCache.size > 5000) interpExprCache.clear();
      interpExprCache.set(str, result);
    }
    return result;
  }

  // Extracts the JS expression for an attribute value: `{expr}` as-is, or a template literal if interpolated.
  function exprOf(value) {
    const singleExpr = exactBrace(value);
    return singleExpr != null ? singleExpr : interpToExpr(value);
  }

  function interpToExprRaw(str) {
    const parts = splitInterp(str);
    if (!parts.some((part) => part.expr != null)) return null;
    const chunks = parts.map((part) => {
      if (part.expr != null) {
        return '${(function (v) { return v == null ? "" : v; })(' + part.expr + ')}';
      }
      return part.text.replace(/[`\\]/g, '\\$&').replace(/\$\{/g, '\\${');
    });
    return '`' + chunks.join('') + '`';
  }

  const textCache = new Map();

  function textPlan(template) {
    let plan = textCache.get(template);
    if (plan) return plan;

    const parts = splitInterp(template);
    if (!parts.some((part) => part.expr != null)) {
      const plain = parts.map((part) => part.text).join('');
      plan = { plain: plain !== template ? plain : null, code: null, fn: null };
    } else {
      const pieces = parts.map((part) => (part.expr != null ? `$d(${part.expr})` : JSON.stringify(part.text)));
      plan = { plain: null, code: `with($s){return ${pieces.join('+')}}`, fn: null, byPart: false };
    }

    if (textCache.size > 5000) textCache.clear();
    textCache.set(template, plan);
    return plan;
  }

  function compileText(node, scope) {
    const template = node.textContent;
    if (!template.includes('{')) return;
    const plan = textPlan(template);
    if (!plan.code) {
      if (plan.plain != null) node.textContent = plan.plain;
      return;
    }
    if (!plan.fn && !plan.byPart) {
      try {
        plan.fn = compileFn(plan.code, '$s,$d');
      } catch (_) {
        plan.byPart = true;
      }
    }
    if (plan.byPart) {
      compileTextByPart(node, scope, template);
      return;
    }
    renderEffect(() => {
      try {
        node.textContent = plan.fn(scope, toDisplayString);
      } catch (error) {
        warn(`Error in "${template.trim()}":`, error.message);
      }
    });
  }

  // A text whose { } do not all compile, like `{ "{ ok }" } and {count +}`: each { } is compiled on its own, a broken one is
  // shown as it was written with a warning that names only it, and the others still update.
  function compileTextByPart(node, scope, template) {
    const pieces = splitInterp(template).map((part) => {
      if (part.expr == null) return () => part.text;
      let fn = null;
      try {
        if (part.unclosed) throw new SyntaxError(`Missing closing bracket for "${part.unclosed}"`);
        fn = compileFn(`with($s){return $d(${part.expr})}`, '$s,$d');
      } catch (error) {
        warn(`"${part.source}" is not a complete expression:`, error.message);
        return () => part.source;
      }
      return () => {
        try {
          return fn(scope, toDisplayString);
        } catch (error) {
          warn(`Error in "${part.source}":`, error.message);
          return '';
        }
      };
    });
    renderEffect(() => {
      node.textContent = pieces.map((piece) => piece()).join('');
    });
  }

  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const UNESC_MAP = {
    '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"',
    '&#39;': "'", '&#039;': "'", '&apos;': "'", '&nbsp;': ' ',
    '&colon;': ':', '&tab;': '\t', '&newline;': '\n',
  };

  function escapeHtml(input) {
    return input == null ? '' : String(input).replace(/[&<>"']/g, (ch) => ESC_MAP[ch]);
  }

  function decodeEntities(input) {
    return String(input == null ? '' : input)
      .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => {
        const code = parseInt(hex, 16);
        return Number.isNaN(code) ? '' : String.fromCodePoint(Math.min(code, 0x10ffff));
      })
      .replace(/&#(\d+);?/g, (_, dec) => {
        const code = parseInt(dec, 10);
        return Number.isNaN(code) ? '' : String.fromCodePoint(Math.min(code, 0x10ffff));
      })
      .replace(/&(?:amp|lt|gt|quot|#39|#039|apos|nbsp|colon|tab|newline);/gi, (match) => {
        return UNESC_MAP[match.toLowerCase()] || match;
      });
  }

  function stripTags(html) {
    if (html == null) return '';
    return String(html)
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isUnsafeAttrUrl(value) {
    const clean = decodeEntities(value).trim().replace(/[\x00-\x20\s]/g, '');
    if (/^(?:javascript|vbscript|data|file|blob):/i.test(clean)) {
      return !/^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(clean);
    }
    return false;
  }

  // Elements removed along with their subtree, and attributes checked as URLs.
  const DROP_TAGS = new Set([
    'script', 'style', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet',
    'form', 'base', 'meta', 'link', 'svg', 'math', 'noscript', 'template', 'portal',
    'param', 'xmp', 'noembed', 'noframes', 'plaintext',
  ]);
  const URL_ATTRS = new Set([
    'href', 'src', 'action', 'formaction', 'xlink:href', 'poster',
    'data', 'background', 'ping', 'cite', 'longdesc', 'manifest', 'codebase',
  ]);

  function sanitizeNode(parent) {
    for (const child of [...parent.childNodes]) {
      if (child.nodeType === 8) {
        parent.removeChild(child); // Drop HTML comments.
        continue;
      }
      if (child.nodeType !== 1) continue;
      if (DROP_TAGS.has(child.localName)) {
        parent.removeChild(child);
        continue;
      }

      for (const attr of [...child.attributes]) {
        const lowerName = attr.name.toLowerCase();
        if (lowerName.startsWith('on') || lowerName === 'srcdoc' || lowerName === 'is') {
          child.removeAttribute(attr.name);
          continue;
        }
        if (URL_ATTRS.has(lowerName)) {
          if (isUnsafeAttrUrl(attr.value)) child.setAttribute(attr.name, '#');
          continue;
        }
        if (lowerName === 'srcset') {
          const decoded = decodeEntities(attr.value).replace(/[\x00-\x20]/g, ' ');
          if (/(?:^|[\s,])(?:javascript|vbscript|data|file|blob):/i.test(decoded)) {
            child.removeAttribute(attr.name);
          }
          continue;
        }
        if (lowerName === 'style' && /url\s*\(|expression|javascript|@import|behavior|binding/i.test(decodeEntities(attr.value))) {
          child.removeAttribute(attr.name);
        }
      }

      sanitizeNode(child);
    }
  }

  // Parse HTML inside an inert document (nothing loads or executes) so sanitization
  // matches how the browser itself interprets the markup.
  function cleanHtmlDom(html) {
    const inertDoc = document.implementation.createHTMLDocument('');
    const container = inertDoc.createElement('div');
    container.innerHTML = html;
    sanitizeNode(container);
    return container.innerHTML;
  }

  function cleanHtml(raw) {
    if (raw == null) return '';
    let html = String(raw);
    if (typeof document !== 'undefined' && document.implementation && document.implementation.createHTMLDocument) {
      try {
        return cleanHtmlDom(html);
      } catch (_) {
        // Fall through to the regex-based cleaner when DOM parsing is unavailable.
      }
    }

    let previous;
    const blockRegex = /<(script|style|iframe|object|embed|applet|form|svg|math|noscript|template|xmp|noembed|noframes)[\s\S]*?<\/\1>/gi;
    const dangerousTagRegex = /<\/?(?:script|style|iframe|object|embed|applet|form|base|meta|link|svg|math|noscript|template|xmp|noembed|noframes|plaintext)\b[^>]*>/gi;
    do {
      previous = html;
      html = html
        .replace(blockRegex, '')
        .replace(dangerousTagRegex, '')
        .replace(/<!--[\s\S]*?-->/g, '');
    } while (html !== previous);

    return html
      // An attribute can immediately follow a closing quote with no space (<img src="x"onerror=…>):
      // keep that preceding character and drop the event handler.
      .replace(/([\s/"'`])on[a-z0-9_-]+\s*=\s*(['"])[\s\S]*?\2/gi, '$1')
      .replace(/([\s/"'`])on[a-z0-9_-]+\s*=\s*[^>\s]+/gi, '$1')
      .replace(/\b(href|src|action|formaction|xlink:href|poster)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/gi, (match, attr, q1, q2, unquoted) => {
        const url = q1 !== undefined ? q1 : (q2 !== undefined ? q2 : (unquoted || ''));
        return isUnsafeAttrUrl(url) ? `${attr}="#"` : match;
      });
  }

  const EMPTY_ATTRS = [];

  function compileElement(element, scope, instance, needAttrs = true, hasAnim = true, info = null) {
    let modelSpec = null;
    let textExpr = null;
    let htmlExpr = null;
    let hasShow = false;
    let pendingEvents = null;

    const anim = hasAnim ? readAnimate(element) : null;
    let attrList = EMPTY_ATTRS;
    if (needAttrs && element.hasAttributes()) {
      const attrs = element.attributes;
      attrList = new Array(attrs.length);
      for (let i = 0; i < attrs.length; i++) attrList[i] = attrs[i];
    }

    for (let { name, value } of attrList) {
      // Skip plain static attributes (e.g. class="card") immediately.
      const firstChar = name.charCodeAt(0);
      const isSpecialAttr = firstChar === CHAR_COLON || firstChar === CHAR_AT || firstChar === CHAR_K ||
        (value.includes('{') && !name.startsWith('on'));
      if (!isSpecialAttr) continue;

      if (name[0] === ':' || name === 'k-bind' || name.startsWith('k-bind:')) {
        element.removeAttribute(name);
        const attrArg = name[0] === ':' ? name.slice(1) : name.slice(7);
        if (!attrArg) {
          renderEffect(() => {
            const spreadObj = evaluate(scope, value, element) || {};
            for (const key in spreadObj) setAttr(element, key, spreadObj[key]);
          });
        } else {
          bindAttr(element, attrArg, value, scope);
        }
      } else if (name[0] === '@' || name.startsWith('k-on:') || /^k-(click|submit|change|input|keydown|keyup)$/.test(name)) {
        element.removeAttribute(name);
        const eventName = name[0] === '@' ? name.slice(1) : name.startsWith('k-on:') ? name.slice(5) : name.slice(2);
        if (!pendingEvents) pendingEvents = [];
        pendingEvents.push([eventName, stripBrace(value)]);
      } else if (name === 'k-ref') {
        element.removeAttribute(name);
        setRef(instance, value, element);
      } else if (name.startsWith('k-')) {
        element.removeAttribute(name);
        value = stripBrace(value);
        const [fullName, ...modifiers] = name.slice(2).split('.');
        const [directiveName, directiveArg] = fullName.split(':');

        if (directiveName === 'model') {
          modelSpec = { expr: value, mods: modifiers };
        } else if (directiveName === 'show' || directiveName === 'modal' || directiveName === 'dialog') {
          hasShow = true;
          bindShow(element, value, scope, anim);
        } else if (directiveName === 'text') {
          textExpr = value;
        } else if (directiveName === 'html') {
          htmlExpr = value;
        } else if (directiveName === 'cloak') {
          // Attribute already removed once compiled.
        } else {
          bindCustomDirective(element, directiveName, directiveArg, modifiers, value, scope, instance);
        }
      } else if (value.includes('{') && !name.startsWith('on')) {
        // `title={expr}` keeps the expression value; `class="btn {x}"` interpolates into a string.
        const expr = exprOf(value);
        if (expr != null) {
          element.removeAttribute(name);
          bindAttr(element, name, expr, scope);
        }
      }
    }

    if (textExpr != null) {
      renderEffect(() => {
        element.textContent = toDisplayString(evaluate(scope, textExpr, element));
      });
    } else if (htmlExpr != null) {
      renderEffect(() => {
        const html = evaluate(scope, htmlExpr, element);
        element.innerHTML = html == null ? '' : cleanHtml(html);
      });
    } else if (element.firstChild && element.tagName !== 'SCRIPT' && element.tagName !== 'STYLE') {
      compileNodes(element, childList(element), scope, instance, info && info.kids);
    }

    // Bind k-model after children so <select> <option> elements exist.
    if (modelSpec) bindModel(element, modelSpec.expr, modelSpec.mods, scope);
    // Bind events after k-model so @input/@change handlers see updated state.
    if (pendingEvents) {
      for (const [eventName, expr] of pendingEvents) {
        bindEvent(element, eventName, expr, scope);
      }
    }
    if (anim && !hasShow) {
      queuePostJob(() => animate(element, anim.name, 'in'), element);
    }
  }

  function unwrap(element, scope, instance) {
    const parent = element.parentNode;
    const source = element.tagName === 'TEMPLATE' ? element.content : element;
    const children = [...source.childNodes];
    children.forEach((child) => parent.insertBefore(child, element));
    element.remove();
    compileNodes(parent, children, scope, instance);
  }

  /* ---------- attribute / class / style binding ---------- */
  function normalizeClass(value) {
    if (!value) return '';
    if (typeof value === 'string') return value.trim();
    if (isArray(value)) return value.map(normalizeClass).filter(Boolean).join(' ');
    if (isObject(value)) return Object.keys(value).filter((key) => value[key]).join(' ');
    return String(value);
  }

  function normalizeStyle(value) {
    if (!value) return {};
    if (typeof value === 'string') {
      const result = {};
      for (const declaration of value.split(';')) {
        const colonIndex = declaration.indexOf(':');
        if (colonIndex > 0) {
          result[declaration.slice(0, colonIndex).trim()] = declaration.slice(colonIndex + 1).trim();
        }
      }
      return result;
    }
    if (isArray(value)) return Object.assign({}, ...value.map(normalizeStyle));
    return value;
  }

  // Several sources (static class, :class, fallthrough attrs) can each own a "part" of class/style.
  // `element._cls` holds `base` (the static class) and then one property per part ('bind', 'spread', 'a<uid>'), in
  // the order they were first set: one object, so each row of a list with `class={...}` keeps one object, not two.
  function setClassPart(element, partId, value) {
    if (!element._cls) {
      element._cls = { base: element.getAttribute('class') || '' };
    }
    element._cls[partId] = normalizeClass(value);
    const combined = Object.values(element._cls).filter(Boolean).join(' ');
    if (combined) element.setAttribute('class', combined);
    else element.removeAttribute('class');
  }

  function initStyle(element) {
    if (!element._sty) {
      element._sty = { base: element.getAttribute('style') || '', parts: {} };
    }
    return element._sty;
  }

  function setStylePart(element, partId, value) {
    initStyle(element).parts[partId] = normalizeStyle(value);
    renderStyle(element);
  }

  function renderStyle(element) {
    const styleState = element._sty;
    element.setAttribute('style', styleState.base);
    for (const partId in styleState.parts) {
      const declarations = styleState.parts[partId];
      for (const prop in declarations) {
        const val = declarations[prop];
        const normalized = val == null ? '' : val;
        if (prop.startsWith('--')) {
          element.style.setProperty(prop, normalized);
        } else {
          element.style[camelize(prop)] = normalized;
        }
      }
    }
    if (element._vshowHidden) element.style.display = 'none';
    if (!element.getAttribute('style')) element.removeAttribute('style');
  }

  const VALUE_TAGS = ['INPUT', 'TEXTAREA', 'SELECT', 'OPTION'];
  const svgCase = { viewbox: 'viewBox', preserveaspectratio: 'preserveAspectRatio' };
  const DANGEROUS_URI_ATTRS = new Set(['href', 'src', 'action', 'formaction', 'xlink:href', 'poster', 'data', 'background']);
  const BLOCKED_DYNAMIC_TAGS = new Set(['script', 'iframe', 'object', 'embed', 'applet', 'style', 'base', 'meta', 'link']);

  function setAttr(element, key, value) {
    if (BAD_PATH_KEYS.has(key) || /^on[a-z]/i.test(String(key))) return;
    if (key === 'class') return setClassPart(element, 'spread', value);
    if (key === 'style') return setStylePart(element, 'spread', value);

    if (key === 'value' && VALUE_TAGS.includes(element.tagName)) {
      element._value = value;
      const strValue = value == null ? '' : String(value);
      if (element.value !== strValue) element.value = strValue;
      return;
    }
    if (key === 'innerHTML') {
      element.innerHTML = value == null ? '' : cleanHtml(value);
      return;
    }
    if (key === 'textContent') {
      element.textContent = value == null ? '' : value;
      return;
    }

    const lowerKey = String(key).toLowerCase();
    if (lowerKey === 'srcdoc') {
      if (value == null || value === false) element.removeAttribute(key);
      else element.setAttribute('srcdoc', cleanHtml(value));
      return;
    }

    if (DANGEROUS_URI_ATTRS.has(lowerKey)) {
      const trimmedUrl = String(value == null ? '' : value).trim();
      if (isUnsafeAttrUrl(trimmedUrl)) {
        if (typeof console !== 'undefined' && console.warn) {
          console.warn(`[Kreft Security Warning] Blocked dangerous URI in attribute "${key}".`);
        }
        element.removeAttribute(key);
        return;
      }
    }

    if (typeof value === 'boolean' && key in element && !key.startsWith('aria-') && !key.startsWith('data-')) {
      element[key] = value;
      if (!value) element.removeAttribute(key);
      return;
    }

    if (element.namespaceURI === 'http://www.w3.org/2000/svg' && svgCase[key]) {
      key = svgCase[key];
    }

    if (value == null || value === false) {
      element.removeAttribute(key);
    } else {
      element.setAttribute(key, value === true ? '' : String(value));
    }
  }

  function bindAttr(element, key, expr, scope) {
    key = key.split('.')[0];
    if (key === 'key') return;
    if (key === 'class') {
      return renderEffect(() => setClassPart(element, 'bind', evaluate(scope, expr, element)));
    }
    if (key === 'style') {
      return renderEffect(() => setStylePart(element, 'bind', evaluate(scope, expr, element)));
    }
    renderEffect(() => setAttr(element, key, evaluate(scope, expr, element)));
  }

  function syncDialogVisibility(dialog, shouldShow) {
    if (shouldShow) {
      if (dialog.open) return;
      try {
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else dialog.open = true;
      } catch (_) {
        // Fallback when showModal fails (e.g. disconnected or non-modal environment).
        dialog.open = true;
      }
      return;
    }
    if (!dialog.open) return;
    try {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.open = false;
    } catch (_) {
      dialog.open = false;
    }
  }

  function bindShow(element, expr, scope, anim) {
    initStyle(element);
    const isDialog = element && element.tagName === 'DIALOG';
    if (isDialog) {
      element.addEventListener('close', () => {
        try {
          assign(scope, expr, false);
        } catch (_) {
          // Expression may be read-only (e.g. a derived boolean).
        }
      });
    }

    let isFirstRun = true;
    let lastHidden;
    renderEffect(() => {
      const shouldShow = !!evaluate(scope, expr, element);
      const shouldHide = !shouldShow;
      if (shouldHide === lastHidden) return;
      lastHidden = shouldHide;

      if (isDialog) syncDialogVisibility(element, shouldShow);

      const shouldAnimate = anim && (!isFirstRun || anim.first);
      isFirstRun = false;
      if (!shouldAnimate) {
        element._vshowHidden = shouldHide;
        return renderStyle(element);
      }

      if (shouldHide) {
        animate(element, anim.name, 'out', () => {
          element._vshowHidden = true;
          renderStyle(element);
        });
      } else {
        element._vshowHidden = false;
        renderStyle(element);
        queuePostJob(() => animate(element, anim.name, 'in'), element);
      }
    });
  }

  /* ---------- events ---------- */
  const keyAliases = {
    enter: 'Enter', esc: 'Escape', escape: 'Escape', tab: 'Tab', space: ' ',
    up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight',
    delete: ['Delete', 'Backspace'], backspace: 'Backspace',
  };
  const systemMods = ['ctrl', 'shift', 'alt', 'meta'];
  const flowMods = ['prevent', 'stop', 'self', 'once', 'capture', 'passive', 'exact'];
  const mouseButtons = { left: 0, middle: 1, right: 2 };
  const eventConfigs = new Map();

  function eventConfig(rawEventName) {
    let config = eventConfigs.get(rawEventName);
    if (!config) {
      const [type, ...mods] = rawEventName.split('.');
      config = {
        type,
        mods,
        keyMods: mods.filter((mod) => !flowMods.includes(mod) && !systemMods.includes(mod)),
        plain: mods.length === 0, // No modifiers: handler runs with zero guard checks.
        options: {
          capture: mods.includes('capture'),
          passive: mods.includes('passive'),
          once: mods.includes('once'),
        },
      };
      if (eventConfigs.size > 500) eventConfigs.clear();
      eventConfigs.set(rawEventName, config);
    }
    return config;
  }

  function matchesKeyOrMouseModifiers(event, keyMods) {
    if (typeof event.key === 'string') {
      return keyMods.some((mod) => {
        const alias = keyAliases[mod];
        if (alias) return [].concat(alias).includes(event.key);
        return hyphenate(event.key) === mod || event.key.toLowerCase() === mod;
      });
    }
    if ('button' in event) {
      return keyMods.some((mod) => mouseButtons[mod] === event.button);
    }
    return true;
  }

  function bindEvent(element, rawEventName, expr, scope) {
    const { type, mods, keyMods, plain, options } = eventConfig(rawEventName);
    if (gestureTypes.has(type)) return bindGesture(element, type, mods, scope, expr);

    const handler = plain
      ? new PlainEventListener(scope, expr)
      : (event) => {
          if (mods.includes('self') && event.target !== event.currentTarget) return;
          for (const mod of systemMods) {
            if (mods.includes(mod) && !event[mod + 'Key']) return;
          }
          if (mods.includes('exact') && systemMods.some((mod) => !mods.includes(mod) && event[mod + 'Key'])) {
            return;
          }
          if (keyMods.length && !matchesKeyOrMouseModifiers(event, keyMods)) return;
          if (mods.includes('prevent')) event.preventDefault();
          if (mods.includes('stop')) event.stopPropagation();
          invokeHandler(scope, expr, [event]);
        };

    element.addEventListener(type, handler, options);
  }

  // The listener of an event without modifiers, such as `@click="select(row.id)"` in each row of a list.
  // The browser calls `handleEvent` on it; an object with two fields is smaller than a closure and its context.
  class PlainEventListener {
    constructor(scope, expr) {
      this.scope = scope;
      this.expr = expr;
    }

    handleEvent(event) {
      invokeHandler(this.scope, this.expr, [event]);
    }
  }

  /* ---------- events heard once for a whole list ----------
   * A list of 1,000 rows with `@click` on two elements of each row would add 2,000 listeners; each one costs about
   * 180 bytes in the browser. Instead, a plain event of a row with a plan is kept on its element under a symbol, and
   * the element the rows go into (the event root) has one listener per event type, which finds it.
   * The root listens in the capture phase, so the rows' handlers run before the root's own handlers and those of its
   * parents, as they would with a listener on each element, and `$event.stopPropagation()` in a row stops them.
   * While a row handler runs, `$event.currentTarget` is the row's element, as it would be. */
  const SHARED_EVENT_TYPES = new Set([
    'click', 'dblclick', 'contextmenu', 'input', 'change', 'keydown', 'keyup',
    'mousedown', 'mouseup', 'pointerdown', 'pointerup',
  ]);
  const sharedEventKeys = new Map(); // event type -> the symbol a row element keeps its listener under
  const eventRootTypes = new WeakMap(); // event root -> the event types it listens to

  function sharedEventKey(type) {
    let key = sharedEventKeys.get(type);
    if (!key) {
      key = Symbol(`kreft ${type}`);
      sharedEventKeys.set(type, key);
    }
    return key;
  }

  function shareRowEvent(eventRoot, element, type, expr, scope) {
    element[sharedEventKey(type)] = new PlainEventListener(scope, expr);
    let types = eventRootTypes.get(eventRoot);
    if (!types) {
      types = new Set();
      eventRootTypes.set(eventRoot, types);
    }
    if (types.has(type)) return;
    types.add(type);
    eventRoot.addEventListener(type, dispatchSharedEvent, true);
  }

  // Runs the row handlers from the event's target up to the event root, as the event would bubble through them.
  function dispatchSharedEvent(event) {
    const eventRoot = event.currentTarget;
    // In a list inside a list, the outer list's root is reached first and runs the handlers of both lists.
    for (let node = eventRoot.parentNode; node; node = node.parentNode) {
      const types = eventRootTypes.get(node);
      if (types && types.has(event.type)) return;
    }
    const key = sharedEventKey(event.type);
    try {
      for (let node = event.target; node && node !== eventRoot; node = node.parentNode) {
        const listener = node[key];
        if (listener) {
          Object.defineProperty(event, 'currentTarget', { configurable: true, value: node });
          listener.handleEvent(event);
          if (event.cancelBubble) break;
        }
        // An event that does not bubble (dispatched with `bubbles: false`) reaches only its target.
        if (!event.bubbles) break;
      }
    } finally {
      delete event.currentTarget;
    }
  }

  /* ---------- touch gestures: @tap, @longpress, @swipe, @swipeleft/right/up/down ----------
   * Built on pointer events, so they work with a finger, a pen and a mouse. The handler gets
   * { type, target, currentTarget, direction, dx, dy, duration, originalEvent, preventDefault(), stopPropagation() }.
   * A swipe needs 40px of travel (more along one axis than the other) in under 800ms; a tap moves less than 10px and
   * ends before 500ms; a longpress is held 500ms without moving. Modifiers: .prevent .stop .once. */
  const gestureTypes = new Set(['tap', 'longpress', 'swipe', 'swipeleft', 'swiperight', 'swipeup', 'swipedown']);

  function bindGesture(element, type, mods, scope, expr) {
    let startPoint = null;
    let holdTimer = null;
    let completed = false;

    const clearTimer = () => {
      if (holdTimer) clearTimeout(holdTimer);
      holdTimer = null;
    };

    const emitGesture = (details, originalEvent) => {
      if (completed) return;
      if (mods.includes('once')) completed = true;
      if (mods.includes('prevent')) originalEvent.preventDefault();
      if (mods.includes('stop')) originalEvent.stopPropagation();

      const payload = Object.assign({
        type,
        target: originalEvent.target,
        currentTarget: element,
        originalEvent,
        preventDefault: () => originalEvent.preventDefault(),
        stopPropagation: () => originalEvent.stopPropagation(),
      }, details);
      invokeHandler(scope, expr, [payload]);
    };

    // Keep native scrolling on the perpendicular axis while handling swipes.
    if (type.startsWith('swipe') && element.style) {
      const axisAction = type === 'swipeup' || type === 'swipedown' ? 'pan-x' : 'pan-y';
      element.style.touchAction = element.style.touchAction || axisAction;
    }

    element.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      startPoint = { x: event.clientX, y: event.clientY, time: Date.now(), moved: false };
      clearTimer();
      if (type === 'longpress') {
        holdTimer = setTimeout(() => {
          if (!startPoint || startPoint.moved) return;
          const origin = startPoint;
          startPoint = null;
          emitGesture({ dx: 0, dy: 0, duration: Date.now() - origin.time }, event);
        }, 500);
      }
    });

    element.addEventListener('pointermove', (event) => {
      if (!startPoint) return;
      if (Math.abs(event.clientX - startPoint.x) > 10 || Math.abs(event.clientY - startPoint.y) > 10) {
        startPoint.moved = true;
        if (type === 'longpress') clearTimer();
      }
    });

    element.addEventListener('pointercancel', () => {
      startPoint = null;
      clearTimer();
    });

    element.addEventListener('pointerup', (event) => {
      clearTimer();
      if (!startPoint) return;
      const origin = startPoint;
      startPoint = null;

      const dx = event.clientX - origin.x;
      const dy = event.clientY - origin.y;
      const duration = Date.now() - origin.time;

      if (type === 'tap') {
        if (!origin.moved && duration < 500) emitGesture({ dx, dy, duration }, event);
        return;
      }
      if (type === 'longpress') return;

      if (duration > 800 || Math.max(Math.abs(dx), Math.abs(dy)) < 40) return;
      const isHorizontal = Math.abs(dx) >= Math.abs(dy);
      const direction = isHorizontal ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      if (type === 'swipe' || type === 'swipe' + direction) {
        emitGesture({ direction, dx, dy, duration }, event);
      }
    });
  }

  /* ---------- k-model on native elements ---------- */
  function toNumber(value) {
    const parsed = parseFloat(value);
    return isNaN(parsed) ? value : parsed;
  }

  const valueOf = (element) => ('_value' in element ? element._value : element.value);

  function bindModel(element, expr, mods, scope) {
    const tag = element.tagName;
    const inputType = (element.getAttribute('type') || '').toLowerCase();
    const readModel = () => evaluate(scope, expr, element);
    const writeModel = (value) => assign(scope, expr, value);
    const castValue = (value) => (mods.includes('number') ? toNumber(value) : value);

    if (inputType === 'checkbox') {
      renderEffect(() => {
        const model = readModel();
        element.checked = isArray(model)
          ? model.some((item) => looseEqual(item, valueOf(element)))
          : !!model;
      });
      element.addEventListener('change', () => {
        const model = readModel();
        if (isArray(model)) {
          const itemValue = castValue(valueOf(element));
          const existingIndex = model.findIndex((item) => looseEqual(item, itemValue));
          if (element.checked && existingIndex < 0) model.push(itemValue);
          else if (!element.checked && existingIndex > -1) model.splice(existingIndex, 1);
        } else {
          writeModel(element.checked);
        }
      });
      return;
    }

    if (inputType === 'radio') {
      renderEffect(() => {
        element.checked = looseEqual(readModel(), valueOf(element));
      });
      element.addEventListener('change', () => {
        if (element.checked) writeModel(castValue(valueOf(element)));
      });
      return;
    }

    if (tag === 'SELECT') {
      const syncOptions = () => {
        const model = readModel();
        for (const option of [...element.options]) {
          option.selected = element.multiple
            ? isArray(model) && model.some((item) => looseEqual(item, valueOf(option)))
            : looseEqual(model, valueOf(option));
        }
      };
      renderEffect(syncOptions);
      if (typeof MutationObserver !== 'undefined') {
        // Re-sync when <option> children are added or updated later by k-each.
        const observer = new MutationObserver(() => {
          pauseTracking();
          try {
            syncOptions();
          } finally {
            resetTracking();
          }
        });
        observer.observe(element, { childList: true, subtree: true });
        onScopeDispose(() => observer.disconnect());
      }
      element.addEventListener('change', () => {
        const selected = [...element.options]
          .filter((option) => option.selected)
          .map((option) => castValue(valueOf(option)));
        writeModel(element.multiple ? selected : selected[0]);
      });
      return;
    }

    const isNumber = mods.includes('number') || inputType === 'number';
    renderEffect(() => {
      const modelValue = readModel();
      // Do not overwrite while the user is typing an incomplete decimal like "1.".
      if (isNumber && element.value !== '' && toNumber(element.value) === modelValue) return;
      const strValue = modelValue == null ? '' : String(modelValue);
      if (element.value !== strValue) element.value = strValue;
    });

    element.addEventListener(mods.includes('lazy') ? 'change' : 'input', (event) => {
      if (event.isComposing) return; // Wait until IME composition finishes.
      let nextValue = element.value;
      if (mods.includes('trim')) nextValue = nextValue.trim();
      if (isNumber) nextValue = toNumber(nextValue);
      writeModel(nextValue);
    });
    element.addEventListener('compositionend', () => element.dispatchEvent(new Event('input')));
    if (mods.includes('trim')) {
      element.addEventListener('change', () => {
        element.value = element.value.trim();
      });
    }
  }

  /* ---------- custom directives ---------- */
  function resolveFrom(map, name) {
    if (!map) return null;
    const normalized = normKey(name);
    for (const key in map) {
      if (normKey(key) === normalized) return map[key];
    }
    return null;
  }

  function bindCustomDirective(element, name, arg, mods, expr, scope, instance) {
    const rawDirective = resolveFrom(instance.def.directives, name) || instance.appContext.directives[normKey(name)];
    if (!rawDirective) return warn(`Unknown directive: s-${name}`);

    // Hooks supported: ready(el, binding), update(el, binding), destroy(el, binding).
    const directive = isFunction(rawDirective) ? { ready: rawDirective, update: rawDirective } : rawDirective;
    const binding = {
      arg,
      modifiers: Object.fromEntries(mods.map((mod) => [mod, true])),
      instance: instance.ctx,
      value: undefined,
      oldValue: undefined,
    };

    let lifecycleState = 0; // 0 = initial, 1 = mount queued, 2 = mounted
    renderEffect(() => {
      binding.oldValue = binding.value;
      binding.value = expr ? evaluate(scope, expr, element) : undefined;
      if (lifecycleState === 0) {
        lifecycleState = 1;
        queuePostJob(() => {
          lifecycleState = 2;
          if (directive.ready) directive.ready(element, binding);
        }, element);
      } else if (lifecycleState === 2 && directive.update) {
        directive.update(element, binding);
      }
    });

    onScopeDispose(() => {
      if (directive.destroy) directive.destroy(element, binding);
    });
  }

  /* ---------- template refs ---------- */
  function setRef(instance, name, value) {
    if (!instance) return;
    const setupRaw = toRaw(instance.setupState);
    // Populate a matching `state box = null` (or signal) with the element or component.
    if (hasOwn(setupRaw, name)) {
      if (isRef(setupRaw[name])) setupRaw[name].value = value;
      else instance.setupState[name] = value;
    }
    instance.refs[name] = value;

    onScopeDispose(() => {
      if (instance.refs[name] === value) delete instance.refs[name];
      if (!hasOwn(setupRaw, name)) return;
      if (isRef(setupRaw[name])) {
        if (setupRaw[name].value === value) setupRaw[name].value = null;
      } else if (setupRaw[name] === value) {
        instance.setupState[name] = null;
      }
    });
  }

  /* ---------- blocks: a range of DOM nodes + their effect scope ---------- */
  function removeRange(start, end) {
    let current = start;
    while (current) {
      const next = current.nextSibling;
      current.remove();
      if (current === end) break;
      current = next;
    }
  }
  /* ---------- row plans ----------
   * A template that is mounted repeatedly (such as a list row) and has only plain elements,
   * `{text}`, `attr={...}`, `:attr`, and `@event` (no k- directives, components, or slots) is
   * compiled once into a list of direct node operations. Mounting a row clones the template,
   * jumps directly to each target node by child-index path, and binds it without walking the DOM. */
  const PLAN_SKIP_TAGS = new Set(['slot', 'template', 'script', 'style']);
  const OP_TEXT_EFFECT = 0;
  const OP_TEXT_PLAIN = 1;
  const OP_ATTR = 2;
  const OP_EVENT = 3;

  // Optimization for `class={selected === row.id ? 'danger' : ''}`:
  // one watcher tracks `selected`, notifying only the old and new matching rows instead of every row.
  const PATH_SRC = '[A-Za-z_$][\\w$]*(?:\\.[A-Za-z_$][\\w$]*)*';
  const STR_SRC = `(?:'([^'\\\\]*)'|"([^"\\\\]*)")`;
  const SELECTOR_RE = new RegExp(`^\\s*(${PATH_SRC})\\s*===\\s*(${PATH_SRC})\\s*\\?\\s*${STR_SRC}\\s*:\\s*${STR_SRC}\\s*$`);

  function parseSelector(expression) {
    const match = SELECTOR_RE.exec(expression);
    if (!match) return null;
    return {
      left: match[1],
      right: match[2],
      yes: match[3] != null ? match[3] : match[4],
      no: match[5] != null ? match[5] : match[6],
    };
  }

  function buildPlan(root, instance) {
    const operations = [];

    function visit(node, path) {
      const type = node.nodeType;
      if (type === 3) {
        if (node.data.includes('{')) {
          const plan = textPlan(node.data);
          if (plan.code) operations.push({ kind: OP_TEXT_EFFECT, path, plan, tpl: node.data });
          else if (plan.plain != null) operations.push({ kind: OP_TEXT_PLAIN, path, plain: plan.plain });
        }
        return true;
      }
      if (type !== 1) return true; // Comments are ignored by the compiler.

      const tag = node.tagName.toLowerCase();
      if (PLAN_SKIP_TAGS.has(tag) || tag.includes('-') || resolveComponent(tag, instance)) {
        return false;
      }

      const attrs = node.attributes;
      for (let i = 0; i < attrs.length; i++) {
        const name = attrs[i].name;
        const value = attrs[i].value;
        const firstChar = name.charCodeAt(0);

        if (firstChar === CHAR_K && name.charCodeAt(1) === CHAR_DASH) {
          return false; // Any k-* directive falls back to the general compiler.
        }
        if (firstChar === CHAR_COLON) {
          operations.push({ kind: OP_ATTR, path, name, arg: name.slice(1), expr: value });
        } else if (firstChar === CHAR_AT) {
          operations.push({ kind: OP_EVENT, path, name, ev: name.slice(1), expr: stripBrace(value) });
        } else if (value.includes('{') && !name.startsWith('on')) {
          const expr = exprOf(value);
          if (expr != null) {
            const selector = name === 'class' ? parseSelector(expr) : null;
            operations.push({ kind: OP_ATTR, path, name, arg: name, expr, sel: selector });
          }
        }
      }

      let childIndex = 0;
      for (let child = node.firstChild; child; child = child.nextSibling, childIndex++) {
        if (!visit(child, path.concat(childIndex))) return false;
      }
      return true;
    }

    if (!visit(root, [])) return null;
    markSharedEvents(operations);
    return operations;
  }

  // Marks the events of a row plan that the list can hear once for all its rows (see shareRowEvent): those of a
  // type in SHARED_EVENT_TYPES whose every listener in the row is plain (no modifiers). A row that has `@click.stop`
  // somewhere keeps all its click listeners on its elements, so they still run in their usual order.
  function markSharedEvents(operations) {
    const typesWithModifiers = new Set();
    for (const op of operations) {
      if (op.kind !== OP_EVENT) continue;
      const { type, plain } = eventConfig(op.ev);
      if (!plain) typesWithModifiers.add(type);
    }
    for (const op of operations) {
      if (op.kind !== OP_EVENT) continue;
      const { type } = eventConfig(op.ev);
      op.shared = SHARED_EVENT_TYPES.has(type) && !typesWithModifiers.has(type);
    }
  }

  function nodeAt(root, path) {
    let current = root;
    for (let i = 0; i < path.length; i++) {
      current = current.firstChild;
      for (let steps = path[i]; steps > 0; steps--) {
        current = current.nextSibling;
      }
    }
    return current;
  }

  // Shared watcher for one `selected`-like expression across all rows of a list.
  // `subs` maps key -> single row subscriber (common case) or Set of subscribers (duplicate keys).
  function makeSelector(scope, expression, ownerScope) {
    const selector = { current: undefined, subs: new Map(), ready: false };

    const notifyKey = (key) => {
      const subscriber = selector.subs.get(key);
      if (subscriber === undefined) return;
      if (subscriber instanceof Set) {
        subscriber.forEach((rowSub) => rowSub.apply());
      } else {
        subscriber.apply();
      }
    };

    const startWatching = () => {
      renderEffect(() => {
        const nextValue = evaluate(scope, expression);
        const prevValue = selector.current;
        selector.current = nextValue;
        if (selector.ready && !Object.is(prevValue, nextValue)) {
          notifyKey(prevValue);
          notifyKey(nextValue);
        }
        selector.ready = true;
      });
    };

    // Attach to the list's scope so this watcher lives as long as the list, not a single row.
    if (ownerScope) ownerScope.run(startWatching);
    else startWatching();
    return selector;
  }

  function bindSelectorClass(element, scope, parsedSel, context) {
    const locals = scope[LOCALS_KEY];
    if (!locals) return false;

    const rawLocals = toRaw(locals);
    const leftIsLocal = hasOwn(rawLocals, parsedSel.left.split('.')[0]);
    const rightIsLocal = hasOwn(rawLocals, parsedSel.right.split('.')[0]);
    // Optimization applies only when one side is row-local and the other is shared list state.
    if (leftIsLocal === rightIsLocal) return false;

    const watchedExpr = leftIsLocal ? parsedSel.right : parsedSel.left;
    const rowExpr = leftIsLocal ? parsedSel.left : parsedSel.right;
    if (!context.rec.selectors) context.rec.selectors = new Map();

    let selector = context.rec.selectors.get(watchedExpr);
    if (!selector) {
      selector = makeSelector(scope, watchedExpr, context.owner);
      context.rec.selectors.set(watchedExpr, selector);
    }

    const subscription = new SelectorEffect(element, selector, parsedSel, scope, rowExpr);
    if (onceDepth) {
      // `k-once`: the row's key is read once; the row still hears the shared selector, as before.
      pauseTracking();
      try {
        subscription.fn();
      } finally {
        resetTracking();
      }
    } else {
      subscription.run();
    }
    return true;
  }

  // One row's place in a shared selector (see makeSelector): the row's element hears only about its own key.
  // It is also the effect that follows the row's key, and stopping it leaves the selector, so a row needs one
  // object here instead of an effect, a closure, a subscription and a clean-up (about 120 bytes less per row).
  class SelectorEffect extends RenderEffect {
    constructor(element, selector, parsedSel, rowScope, rowExpr) {
      super(followRowKey, memoGate, renderOwner);
      this.element = element;
      this.selector = selector;
      this.parsedSel = parsedSel;
      this.rowScope = rowScope;
      this.rowExpr = rowExpr;
      this.key = undefined;
      this.subscribed = false;
    }

    stop() {
      this.unsubscribe();
      super.stop();
    }

    apply() {
      const isMatch = this.selector.current === this.key;
      setClassPart(this.element, 'bind', isMatch ? this.parsedSel.yes : this.parsedSel.no);
    }

    // Listens under `rowKey`, moving from the old key when the row's key changed.
    follow(rowKey) {
      if (this.subscribed && Object.is(rowKey, this.key)) return;
      this.unsubscribe();
      this.key = rowKey;
      const subs = this.selector.subs;
      const existing = subs.get(rowKey);
      if (existing === undefined) {
        subs.set(rowKey, this);
      } else if (existing instanceof Set) {
        existing.add(this);
      } else {
        subs.set(rowKey, new Set([existing, this]));
      }
      this.subscribed = true;
    }

    unsubscribe() {
      if (!this.subscribed) return;
      const subs = this.selector.subs;
      const existing = subs.get(this.key);
      if (existing === this) {
        subs.delete(this.key);
      } else if (existing instanceof Set) {
        existing.delete(this);
        if (existing.size === 1) subs.set(this.key, existing.values().next().value);
      }
      this.subscribed = false;
    }
  }

  // Runs as the `fn` of a SelectorEffect.
  function followRowKey() {
    this.follow(evaluate(this.rowScope, this.rowExpr));
    this.apply();
  }

  // A text binding of a row plan, such as `{row.label}`. Every row shares one render function, which reads the node,
  // the plan step and the scope from the effect; a closure per row would cost about 50 bytes more.
  class PlannedTextEffect extends RenderEffect {
    constructor(node, op, scope) {
      super(renderPlannedText, memoGate, renderOwner);
      this.node = node;
      this.op = op;
      this.textScope = scope;
    }
  }

  // Runs as the `fn` of a PlannedTextEffect (or of the plain object k-once gives it), so `this` holds what it needs.
  function renderPlannedText() {
    const plan = this.op.plan;
    try {
      if (!plan.fn) plan.fn = compileFn(plan.code, '$s,$d');
      this.node.textContent = plan.fn(this.textScope, toDisplayString);
    } catch (error) {
      warn(`Error in "${this.op.tpl.trim()}":`, error.message);
    }
  }

  function bindPlannedText(node, op, scope) {
    if (onceDepth) {
      // `k-once`: drawn once, with no effect kept (as renderEffect does).
      renderEffect(() => renderPlannedText.call({ node, op, textScope: scope }));
      return;
    }
    new PlannedTextEffect(node, op, scope).run();
  }

  function runPlan(operations, root, scope, context) {
    for (let i = 0; i < operations.length; i++) {
      const op = operations[i];
      const targetNode = nodeAt(root, op.path);

      if (op.kind === OP_TEXT_EFFECT) {
        bindPlannedText(targetNode, op, scope);
      } else if (op.kind === OP_TEXT_PLAIN) {
        targetNode.textContent = op.plain;
      } else if (op.kind === OP_ATTR) {
        if (op.sel && bindSelectorClass(targetNode, scope, op.sel, context)) continue;
        bindAttr(targetNode, op.arg, op.expr, scope);
      } else if (op.shared && context.eventRoot) {
        shareRowEvent(context.eventRoot, targetNode, op.ev, op.expr, scope);
      } else {
        bindEvent(targetNode, op.ev, op.expr, scope);
      }
    }
  }

  // Maps a template node -> cached analysis & row plan after it has been mounted at least twice.
  const tplInfo = new WeakMap();

  function getCachedTemplatePlan(rawTemplate, instance) {
    const record = tplInfo.get(rawTemplate);
    if (!record) {
      tplInfo.set(rawTemplate, { infos: null });
      return { infos: null, plan: null, rec: null };
    }

    if (!record.infos) {
      const rootNodes = rawTemplate.nodeType === 11
        ? childList(rawTemplate)
        : rawTemplate.tagName === 'TEMPLATE'
          ? childList(rawTemplate.content)
          : [rawTemplate];
      record.infos = rootNodes.map(analyzeNode);
    }

    if (record.plan === undefined || record.planInst !== instance || record.planVersion !== compVersion) {
      record.planInst = instance;
      record.planVersion = compVersion;
      const roots = rawTemplate.nodeType === 11
        ? null
        : rawTemplate.tagName === 'TEMPLATE'
          ? childList(rawTemplate.content)
          : [rawTemplate];
      record.plan = roots && roots.length === 1 && roots[0].nodeType === 1
        ? buildPlan(roots[0], instance)
        : null;
      record.planRoot = record.plan ? cleanPlanRoot(roots[0], record.plan) : null;
    }

    return { infos: record.infos, plan: record.plan, rec: record };
  }

  // The template's root without the attributes its plan binds (`@click`, `class={...}`): each row is cloned from it.
  // In the browser, clones share the attribute storage of the element they came from until one of them changes, so
  // removing those attributes from every row would give each row its own copy (about 110 bytes per element).
  function cleanPlanRoot(root, operations) {
    const clean = root.cloneNode(true);
    for (const op of operations) {
      if (op.kind === OP_ATTR || op.kind === OP_EVENT) nodeAt(clean, op.path).removeAttribute(op.name);
    }
    return clean;
  }

  // `listRow` is given for a row of a {for} list: { eventRoot, compact }.
  // - eventRoot: the element the list's rows go into. The row's plain events (`@click="select(row.id)"`) are heard
  //   there, once for the whole list (see shareRowEvent), when the row has a plan.
  // - compact: a row that is a single plain element uses the element itself as its range, without start/end marker
  //   text nodes.
  function mountBlock(parent, before, rawTemplate, scope, instance, customMount, listRow) {
    const compact = !!(listRow && listRow.compact);
    const ownerScope = activeScope;
    const { infos, plan, rec } = customMount
      ? { infos: null, plan: null, rec: null }
      : getCachedTemplatePlan(rawTemplate, instance);

    let start = compact ? null : text();
    let end = compact ? null : text();
    const fragment = document.createDocumentFragment();
    const cloned = plan
      ? rec.planRoot.cloneNode(true)
      : rawTemplate.tagName === 'TEMPLATE'
        ? rawTemplate.content.cloneNode(true)
        : rawTemplate.cloneNode(true);
    const nodes = cloned.nodeType === 11 ? childList(cloned) : [cloned];

    if (start) fragment.appendChild(start);
    nodes.forEach((node) => fragment.appendChild(node));
    if (end) fragment.appendChild(end);

    const blockScope = new EffectScope();
    blockScope.run(() => {
      pauseTracking();
      const prevOwner = renderOwner;
      renderOwner = instance || null;
      try {
        if (customMount) {
          customMount(nodes[0]);
        } else if (plan && nodes.length === 1) {
          const eventRoot = listRow && listRow.eventRoot && listRow.eventRoot.nodeType === 1 ? listRow.eventRoot : null;
          runPlan(plan, nodes[0], scope, { rec, owner: ownerScope, eventRoot });
        } else {
          compileNodes(fragment, nodes, scope, instance, infos);
        }
      } finally {
        resetTracking();
        renderOwner = prevOwner;
      }
    });

    if (compact) {
      const isSinglePlainElement = nodes.length === 1 &&
        nodes[0].nodeType === 1 &&
        fragment.firstChild === nodes[0] &&
        fragment.lastChild === nodes[0];
      if (isSinglePlainElement) {
        start = end = nodes[0];
      } else {
        start = text();
        end = text();
        fragment.insertBefore(start, fragment.firstChild);
        fragment.appendChild(end);
      }
    }

    parent.insertBefore(fragment, before);
    if (start.isConnected) flushPostJobs();

    return new Block(start, end, blockScope);
  }

  // A mounted piece of a view: the nodes from `start` to `end` and the scope of their effects.
  // A class, so the 1,000 rows of a list share its methods instead of making four closures each.
  class Block {
    constructor(start, end, scope) {
      this.start = start;
      this.end = end;
      this.scope = scope;
    }

    stop() {
      this.scope.stop();
    }

    remove() {
      this.scope.stop();
      removeRange(this.start, this.end);
    }

    // Stop effects immediately, but keep nodes in the DOM until their leave animation finishes.
    leave(anim, onDone) {
      this.scope.stop();
      animateRange(this.start, this.end, anim, 'out', () => {
        removeRange(this.start, this.end);
        if (onDone) onDone();
      });
    }

    move(targetParent, targetBefore) {
      const stopAt = this.end.nextSibling;
      let current = this.start;
      while (current && current !== stopAt) {
        const next = current.nextSibling;
        targetParent.insertBefore(current, targetBefore);
        current = next;
      }
    }
  }

  /* ---------- k-match / k-case / k-default ---------- */
  //   <div k-match="status">
  //     <b k-case="'ok'">Fine</b>
  //     <i k-case="'wait', 'queued'">Waiting</i>      several values: any of them matches
  //     <u k-default>Unknown</u>
  //   </div>
  // Rewrites children into k-if / k-elif / k-else so animations, components, and templates work identically.
  function caseCond(subject, rawCases) {
    const values = cutAt(rawCases, topLevel(rawCases, ',')).map((val) => val.trim()).filter(Boolean);
    if (values.length > 1) return `[${values.join(', ')}].includes(${subject})`;
    return `(${subject}) === (${values[0] || 'undefined'})`;
  }

  function compileMatch(element, scope, instance) {
    const subject = stripBrace(element.getAttribute('k-match'));
    element.removeAttribute('k-match');

    let hasStarted = false;
    let defaultBranch = null;

    for (const child of [...element.children]) {
      if (child.hasAttribute('k-case')) {
        const rawCases = stripBrace(child.getAttribute('k-case'));
        child.removeAttribute('k-case');
        child.setAttribute(hasStarted ? 'k-elif' : 'k-if', caseCond(subject, rawCases));
        hasStarted = true;
      } else if (child.hasAttribute('k-default')) {
        child.removeAttribute('k-default');
        if (defaultBranch) {
          warn('k-match has more than one k-default; only the first is used.', child);
        } else {
          defaultBranch = child;
        }
      }
    }

    if (defaultBranch) {
      if (defaultBranch.nextElementSibling) warn('k-default belongs last in k-match.', defaultBranch);
      if (hasStarted) {
        defaultBranch.setAttribute('k-else', '');
        element.appendChild(defaultBranch); // Ensure it sits directly after the last k-case.
      } else {
        defaultBranch.setAttribute('k-if', 'true');
      }
    }

    return compile(element, scope, instance);
  }

  /* ---------- k-if / k-elif / k-else ---------- */
  function collectIfBranches(firstElement) {
    const branches = [{ cond: stripBrace(firstElement.getAttribute('k-if')), el: firstElement }];
    firstElement.removeAttribute('k-if');

    let sibling = firstElement.nextSibling;
    while (sibling) {
      if ((sibling.nodeType === 3 && !sibling.textContent.trim()) || sibling.nodeType === 8) {
        sibling = sibling.nextSibling;
        continue;
      }
      if (sibling.nodeType !== 1) break;

      const nextSibling = sibling.nextSibling;
      if (sibling.hasAttribute('k-elif')) {
        branches.push({ cond: stripBrace(sibling.getAttribute('k-elif')), el: sibling });
        sibling.removeAttribute('k-elif');
        sibling.remove();
        sibling = nextSibling;
      } else if (sibling.hasAttribute('k-else')) {
        branches.push({ cond: null, el: sibling });
        sibling.removeAttribute('k-else');
        sibling.remove();
        break;
      } else {
        break;
      }
    }

    firstElement.remove();
    return branches;
  }

  function compileIf(element, scope, instance) {
    const anchor = text();
    element.parentNode.insertBefore(anchor, element);

    const branches = collectIfBranches(element);
    const anim = readAnimate(element);
    branches.forEach((branch) => readAnimate(branch.el));

    let currentIndex = -1;
    let activeBlock = null;
    let isFirstRun = true;
    let generation = 0;
    const ownerScope = activeScope;

    renderEffect(() => {
      const nextIndex = branches.findIndex((branch) => branch.cond == null || evaluate(scope, branch.cond, branch.el));
      if (nextIndex === currentIndex) return;
      currentIndex = nextIndex;

      const myGeneration = ++generation;
      const shouldAnimateIn = anim && (!isFirstRun || anim.first);
      isFirstRun = false;

      const enterBranch = () => {
        if (myGeneration !== generation || (ownerScope && !ownerScope.active)) return;
        const mountBranch = () => mountBlock(anchor.parentNode, anchor, branches[nextIndex].el, scope, instance);
        activeBlock = nextIndex > -1 ? (ownerScope ? ownerScope.run(mountBranch) : mountBranch()) : null;
        if (activeBlock && shouldAnimateIn) animateRange(activeBlock.start, activeBlock.end, anim, 'in');
      };

      const previousBlock = activeBlock;
      activeBlock = null;
      if (previousBlock && anim) {
        previousBlock.leave(anim, anim.after ? enterBranch : null);
      } else if (previousBlock) {
        previousBlock.remove();
      }

      if (!(previousBlock && anim && anim.after)) enterBranch();
    });
  }

  /* ---------- k-each (keyed with k-key) ---------- */
  const forAliasRE = /^\s*(?:\(([^)]*)\)|([\w$]+(?:\s*,\s*[\w$]+)*))\s+(?:in|of)\s+([\s\S]+)$/;

  function toEntries(source) {
    if (source == null) return [];
    if (isRef(source)) source = source.value;
    if (typeof source === 'number') return Array.from({ length: source }, (_, i) => ({ value: i + 1 }));
    if (typeof source === 'string') return [...source].map((value) => ({ value }));
    if (isArray(source)) return arrayEntries(source);
    if (source[Symbol.iterator]) return Array.from(source, (value) => ({ value }));
    return Object.keys(source).map((key) => ({ value: source[key], key, isObj: true }));
  }

  // A reactive array is read through its raw copy, so the list depends on the array once (ARRAY_ITERATE_KEY)
  // instead of once per index. Its items come out as reading them through the array would give them: objects
  // reactive, signals and derived values as they are (wrapped in a proxy, a derived value's effect would be the
  // proxy, and stopping the real effect would leave the proxy following its state).
  // Only the array's own reactive proxy is read this way. A read-only view of it (Kreftjs.readonly, a `receive`
  // borrow, router.route) is read through the view, so its items stay read-only; it keeps one dependency per index.
  function arrayEntries(array) {
    const rawArray = toRaw(array);
    if (reactiveMap.get(rawArray) !== array) return array.map((value) => ({ value }));
    trackArrayIteration(rawArray);
    return rawArray.map((value) => ({ value: isRef(value) ? value : reactive(value) }));
  }

  // Returns a mask marking positions that form a longest increasing subsequence of old indices.
  // Entries with -1 are newly created blocks; marked blocks can stay in place without DOM moves.
  function stayMask(indices) {
    const length = indices.length;
    const tails = [];
    const prev = new Int32Array(length).fill(-1);
    const mask = new Uint8Array(length);

    for (let i = 0; i < length; i++) {
      const value = indices[i];
      if (value < 0) continue;

      let low = 0;
      let high = tails.length;
      while (low < high) {
        const mid = (low + high) >> 1;
        if (indices[tails[mid]] < value) low = mid + 1;
        else high = mid;
      }

      if (low > 0) prev[i] = tails[low - 1];
      tails[low] = i;
    }

    let cursor = tails.length ? tails[tails.length - 1] : -1;
    while (cursor >= 0) {
      mask[cursor] = 1;
      cursor = prev[cursor];
    }
    return mask;
  }

  // Checks whether the list (first..last block) is the only meaningful content inside `parent`.
  // Whitespace-only text nodes are ignored in table/list container tags.
  const BLANK_OK = new Set(['TABLE', 'TBODY', 'THEAD', 'TFOOT', 'TR', 'UL', 'OL', 'SELECT', 'DATALIST', 'COLGROUP']);

  // Blank text directly inside these elements is never drawn: a table only shows what is in its cells.
  const TABLE_PARTS = new Set(['TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'COLGROUP']);

  // Removes the line breaks and indents between the cells of a list's row template. Each one is a text node in every
  // row: a `<tr>` with four cells written on their own lines had five, about 430 KB for 1,000 rows.
  function dropBlankTableText(root) {
    const blanks = [];
    const visit = (node) => {
      for (let child = node.firstChild; child; child = child.nextSibling) {
        if (child.nodeType === 1) visit(child);
        else if (child.nodeType === 3 && TABLE_PARTS.has(node.tagName) && !child.data.trim()) blanks.push(child);
      }
    };
    visit(root);
    blanks.forEach((node) => node.remove());
  }

  function onlyThisList(parent, first, last, anchor) {
    const allowBlankText = BLANK_OK.has(parent.tagName);
    for (let node = parent.firstChild; node !== first; node = node.nextSibling) {
      if (!node || !allowBlankText || node.nodeType !== 3 || node.data.trim()) return false;
    }
    if (last.nextSibling !== anchor) return false;
    for (let node = anchor.nextSibling; node; node = node.nextSibling) {
      if (!allowBlankText || node.nodeType !== 3 || node.data.trim()) return false;
    }
    return true;
  }

  function extractEmptyTemplate(element) {
    for (let sibling = element.nextSibling; sibling; sibling = sibling.nextSibling) {
      if ((sibling.nodeType === 3 && !sibling.textContent.trim()) || sibling.nodeType === 8) continue;
      if (sibling.nodeType === 1 && sibling.hasAttribute('k-empty')) {
        sibling.removeAttribute('k-empty');
        sibling.remove();
        return sibling;
      }
      break;
    }
    return null;
  }

  function clearAllListBlocks(parent, blocks, anchor) {
    blocks.forEach((entry) => entry.block.stop());
    const firstNode = blocks[0].block.start;
    const lastNode = blocks[blocks.length - 1].block.end;

    if (onlyThisList(parent, firstNode, lastNode, anchor)) {
      // List owns the entire container: clearing textContent is much faster than node-by-node removal.
      parent.textContent = '';
      parent.appendChild(anchor);
      return;
    }

    const range = document.createRange();
    range.setStartBefore(firstNode);
    range.setEndAfter(lastNode);
    range.deleteContents();
  }

  const warnedLoads = new WeakSet();

  function compileFor(element, scope, instance) {
    const expression = stripBrace(element.getAttribute('k-each'));
    element.removeAttribute('k-each');

    const match = expression.match(forAliasRE);
    if (!match) {
      warn(`Invalid k-each expression: "${expression}"`);
      return element.remove();
    }

    const aliases = (match[1] || match[2]).split(',').map((s) => s.trim()).filter(Boolean);
    const sourceExpr = applyPipes(match[3].trim());
    const keyExpr = element.hasAttribute('k-key') ? stripBrace(element.getAttribute('k-key')) : null;
    element.removeAttribute('k-key');

    const emptyTemplate = extractEmptyTemplate(element);
    const anchor = text();
    const hostTag = element.parentNode.tagName;
    element.parentNode.insertBefore(anchor, element);
    element.remove();

    // Trim surrounding whitespace inside <template> for table/list rows so each row can stay a single element.
    if (element.tagName === 'TEMPLATE' && BLANK_OK.has(hostTag)) {
      const content = element.content;
      while (content.firstChild && content.firstChild.nodeType === 3 && !content.firstChild.data.trim()) {
        content.firstChild.remove();
      }
      while (content.lastChild && content.lastChild.nodeType === 3 && !content.lastChild.data.trim()) {
        content.lastChild.remove();
      }
    }
    dropBlankTableText(element.tagName === 'TEMPLATE' ? element.content : element);

    const anim = readAnimate(element);
    // Fast key lookup for `k-key="row.id"` directly from loop locals without creating a proxy per row.
    const keyPath = keyExpr ? exprPath(keyExpr) : null;
    const isLiteralKeyword = keyPath && ['true', 'false', 'null', 'undefined'].includes(keyPath.trimmed);
    const keyDirect = keyPath && aliases.includes(keyPath.parts[0]) && !isLiteralKeyword ? keyPath.parts : null;

    let currentBlocks = [];
    let emptyBlock = null;
    let isFirstRun = true;

    renderEffect(() => {
      const shouldAnimateIn = anim && (!isFirstRun || anim.first);
      isFirstRun = false;

      const beforeRects = anim
        ? new Map(
            currentBlocks
              .map((entry) => [entry, firstEl(entry.block)])
              .filter((pair) => pair[1])
              .map(([entry, node]) => [entry, node.getBoundingClientRect()])
          )
        : null;

      const listValue = evaluate(scope, sourceExpr, element);
      if (listValue && listValue.__kreftLoad && !warnedLoads.has(toRaw(listValue))) {
        warnedLoads.add(toRaw(listValue));
        warn(`k-for="${expression}": "${sourceExpr}" comes from load, so its list is ${sourceExpr}.data (also ${sourceExpr}.loading, ${sourceExpr}.error). Write k-for="${aliases[0]} in ${sourceExpr}.data".`);
      }

      const entries = toEntries(listValue && listValue.__kreftLoad ? [] : listValue);
      if (emptyTemplate) {
        if (!entries.length && !emptyBlock) {
          emptyBlock = mountBlock(anchor.parentNode, anchor, emptyTemplate, scope, instance);
        } else if (entries.length && emptyBlock) {
          emptyBlock.remove();
          emptyBlock = null;
        }
      }

      const parent = anchor.parentNode;
      const oldByKey = new Map();
      currentBlocks.forEach((entry, index) => {
        entry.at = index;
        oldByKey.set(entry.key, entry);
      });

      const nextBlocks = [];
      const seenKeys = new Set();

      entries.forEach((item, index) => {
        const locals = { [aliases[0]]: item.value };
        if (aliases[1]) locals[aliases[1]] = item.isObj ? item.key : index;
        if (aliases[2]) locals[aliases[2]] = index;

        let key = keyDirect
          ? walkPath(locals, keyDirect)
          : keyExpr
            ? evaluate(createChildScope(scope, locals), keyExpr, element)
            : index;

        if (seenKeys.has(key)) {
          warn(`Duplicate k-key values in k-each: ${String(key)}`);
          key = { dup: index };
        }
        seenKeys.add(key);

        let entry = oldByKey.get(key);
        if (entry) {
          oldByKey.delete(key);
          Object.assign(entry.locals, locals); // Reuse existing block and update its loop variables.
        } else {
          entry = { key, locals: reactive(locals), block: null };
        }
        nextBlocks.push(entry);
      });

      if (!anim && oldByKey.size > 16 && oldByKey.size === currentBlocks.length && !emptyBlock) {
        clearAllListBlocks(parent, currentBlocks, anchor);
      } else {
        oldByKey.forEach((entry) => {
          if (anim) entry.block.leave(anim);
          else entry.block.remove();
        });
      }

      // Place blocks from back to front, moving only blocks that are out of order.
      const keepInPlace = anim ? null : stayMask(nextBlocks.map((entry) => (entry.block ? entry.at : -1)));
      let insertBeforeNode = anchor;
      // Batch contiguous newly-created rows into one DocumentFragment for a single DOM insertion.
      let batchFragment = null;
      let batchAnchor = null;

      const flushBatch = () => {
        if (!batchFragment) return;
        parent.insertBefore(batchFragment, batchAnchor);
        batchFragment = null;
        flushPostJobs();
      };

      for (let i = nextBlocks.length - 1; i >= 0; i--) {
        const entry = nextBlocks[i];
        if (!entry.block) {
          if (anim) {
            entry.block = mountBlock(parent, insertBeforeNode, element, createChildScope(scope, entry.locals), instance,
              undefined, { eventRoot: parent, compact: false });
            if (shouldAnimateIn) animateRange(entry.block.start, entry.block.end, anim, 'in');
          } else {
            if (!batchFragment) {
              batchFragment = document.createDocumentFragment();
              batchAnchor = insertBeforeNode;
            }
            entry.block = mountBlock(batchFragment, batchFragment.firstChild, element, createChildScope(scope, entry.locals), instance,
              undefined, { eventRoot: parent, compact: true });
          }
        } else {
          flushBatch();
          const needsMove = keepInPlace ? !keepInPlace[i] : entry.block.end.nextSibling !== insertBeforeNode;
          if (needsMove) entry.block.move(parent, insertBeforeNode);
        }
        insertBeforeNode = entry.block.start;
      }

      flushBatch();
      currentBlocks = nextBlocks;
      if (beforeRects && beforeRects.size) playMoves(beforeRects, anim);
    });
  }

  /* ---------- <slot> ---------- */
  function buildSlotLocals(pattern, props) {
    pattern = (pattern || '').trim();
    if (!pattern) return null;
    const locals = {};

    if (pattern[0] === '{') {
      const bindings = pattern.slice(1, -1).split(',').map((s) => s.trim()).filter(Boolean);
      for (const binding of bindings) {
        const [lhs, defaultExpr] = binding.split('=').map((s) => s.trim());
        const [fromKey, localName] = lhs.split(':').map((s) => s.trim());
        Object.defineProperty(locals, localName || fromKey, {
          enumerable: true,
          get() {
            const value = props[fromKey];
            if (value === undefined && defaultExpr !== undefined) {
              return compileFn(`return (${defaultExpr})`, '')();
            }
            return value;
          },
        });
      }
    } else {
      Object.defineProperty(locals, pattern, {
        enumerable: true,
        get: () => props,
      });
    }

    return locals;
  }

  function compileSlot(element, scope, instance) {
    const slotName = element.getAttribute('name') || 'default';
    const slot = instance && instance.slots[normKey(slotName)];
    const anchor = text();
    element.parentNode.insertBefore(anchor, element);
    element.remove();

    if (!slot) {
      // No slot content supplied by parent: render the fallback children inside <slot>.
      const fallback = document.createDocumentFragment();
      [...element.childNodes].forEach((child) => fallback.appendChild(child));
      mountBlock(anchor.parentNode, anchor, fallback, scope, instance);
      return;
    }

    const slotProps = reactive({});
    for (const { name: attrName, value } of [...element.attributes]) {
      if (attrName === 'name') continue;
      if (attrName[0] === ':' || attrName.startsWith('k-bind:')) {
        const propKey = camelize(attrName[0] === ':' ? attrName.slice(1) : attrName.slice(7));
        renderEffect(() => { slotProps[propKey] = evaluate(scope, value, element); });
      } else if (attrName === 'k-bind') {
        renderEffect(() => Object.assign(slotProps, evaluate(scope, value, element) || {}));
      } else if (value.includes('{') && exprOf(value) != null) {
        const expr = exprOf(value);
        renderEffect(() => { slotProps[camelize(attrName)] = evaluate(scope, expr, element); });
      } else {
        slotProps[camelize(attrName)] = value;
      }
    }

    const locals = buildSlotLocals(slot.pattern, ciProxy(slotProps));
    const slotScope = locals ? createChildScope(slot.scope, locals) : slot.scope;
    // Compiled in the parent's scope, while inheriting `provides` from the component owning the <slot>
    // so values shared by a layout reach slotted children.
    const owner = slot.inst && instance && instance !== slot.inst
      ? Object.create(slot.inst, { provides: { value: instance.provides, writable: true, enumerable: true } })
      : slot.inst;
    mountBlock(anchor.parentNode, anchor, slot.tpl, slotScope, owner);
  }

  /* ---------- k-animate="fade": CSS classes while things come and go ----------
   *   coming in:  fade-in-from -> fade-in-to   (fade-in stays on the whole time)
   *   going out:  fade-out-from -> fade-out-to (fade-out stays on the whole time)
   *   a list item that moves gets <name>-move.
   *   All-platform presets (Web, Mobile, Tablet/Foldable, Desktop, TV):
   *   fade, slide, slide-up, slide-down, slide-left, slide-right, scale, pop, zoom, spring, flip, blur, sheet, pulse, shake.
   * --------------------------------------------------------------------------- */
  const PRESET_CSS = [
    '.fade-in,.fade-out{transition:opacity .25s ease}',
    '.fade-in-from,.fade-out-to{opacity:0}',
    '.slide-in,.slide-out,.slide-up-in,.slide-up-out{transition:opacity .25s cubic-bezier(.22,1,.36,1),transform .25s cubic-bezier(.22,1,.36,1)}',
    '.slide-in-from,.slide-out-to,.slide-up-in-from,.slide-up-out-to{opacity:0;transform:translateY(14px)}',
    '.slide-down-in,.slide-down-out{transition:opacity .25s cubic-bezier(.22,1,.36,1),transform .25s cubic-bezier(.22,1,.36,1)}',
    '.slide-down-in-from,.slide-down-out-to{opacity:0;transform:translateY(-14px)}',
    '.slide-left-in,.slide-left-out{transition:opacity .26s cubic-bezier(.22,1,.36,1),transform .26s cubic-bezier(.22,1,.36,1)}',
    '.slide-left-in-from,.slide-left-out-to{opacity:0;transform:translateX(24px)}',
    '.slide-right-in,.slide-right-out{transition:opacity .26s cubic-bezier(.22,1,.36,1),transform .26s cubic-bezier(.22,1,.36,1)}',
    '.slide-right-in-from,.slide-right-out-to{opacity:0;transform:translateX(-24px)}',
    '.scale-in,.scale-out{transition:opacity .2s ease,transform .2s ease}',
    '.scale-in-from,.scale-out-to{opacity:0;transform:scale(.9)}',
    '.zoom-in,.zoom-out{transition:opacity .24s cubic-bezier(.22,1,.36,1),transform .24s cubic-bezier(.22,1,.36,1)}',
    '.zoom-in-from,.zoom-out-to{opacity:0;transform:scale(.82)}',
    '.pop-in{animation:kreft-pop .35s cubic-bezier(.3,1.6,.6,1)}',
    '.pop-out{transition:opacity .15s ease,transform .15s ease}.pop-out-to{opacity:0;transform:scale(.8)}',
    '@keyframes kreft-pop{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:none}}',
    '.spring-in{animation:kreft-spring .42s cubic-bezier(.22,1.35,.36,1)}',
    '.spring-out{transition:opacity .18s ease,transform .18s ease}.spring-out-to{opacity:0;transform:translateY(10px) scale(.94)}',
    '@keyframes kreft-spring{0%{opacity:0;transform:translateY(18px) scale(.92)}65%{opacity:1;transform:translateY(-3px) scale(1.02)}100%{opacity:1;transform:none}}',
    '.flip-in,.flip-out{transition:opacity .28s ease,transform .28s cubic-bezier(.22,1,.36,1);transform-origin:center}',
    '.flip-in-from,.flip-out-to{opacity:0;transform:perspective(640px) rotateX(-18deg) scale(.96)}',
    '.blur-in,.blur-out{transition:opacity .26s ease,filter .26s ease,transform .26s ease}',
    '.blur-in-from,.blur-out-to{opacity:0;filter:blur(8px);transform:scale(.98)}',
    '.sheet-in,.sheet-out{transition:opacity .28s cubic-bezier(.22,1,.36,1),transform .28s cubic-bezier(.22,1,.36,1)}',
    '.sheet-in-from,.sheet-out-to{opacity:0;transform:translateY(100%)}',
    '.pulse-in{animation:kreft-pulse .4s ease}.pulse-out{transition:opacity .15s ease}.pulse-out-to{opacity:0}',
    '@keyframes kreft-pulse{0%{transform:scale(1)}50%{transform:scale(1.06)}100%{transform:scale(1)}}',
    '.shake-in{animation:kreft-shake .36s ease}.shake-out{transition:opacity .15s ease}.shake-out-to{opacity:0}',
    '@keyframes kreft-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-6px)}40%,80%{transform:translateX(6px)}}',
    '.fade-move,.slide-move,.slide-up-move,.slide-down-move,.slide-left-move,.slide-right-move,.scale-move,.zoom-move,.pop-move,.spring-move,.flip-move,.blur-move,.sheet-move{transition:transform .3s cubic-bezier(.22,1,.36,1)}',
    '@media (prefers-reduced-motion:reduce){.fade-in,.fade-out,.slide-in,.slide-out,.slide-up-in,.slide-up-out,.slide-down-in,.slide-down-out,.slide-left-in,.slide-left-out,.slide-right-in,.slide-right-out,.scale-in,.scale-out,.zoom-in,.zoom-out,.pop-in,.pop-out,.spring-in,.spring-out,.flip-in,.flip-out,.blur-in,.blur-out,.sheet-in,.sheet-out,.pulse-in,.shake-in{animation-duration:1ms!important;transition-duration:1ms!important}}',
  ].join('\n');

  const KEYFRAME_PRESETS = {
    fade: [{ opacity: 0 }, { opacity: 1 }],
    slide: [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }],
    'slide-up': [{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }],
    'slide-down': [{ opacity: 0, transform: 'translateY(-18px)' }, { opacity: 1, transform: 'none' }],
    'slide-left': [{ opacity: 0, transform: 'translateX(24px)' }, { opacity: 1, transform: 'none' }],
    'slide-right': [{ opacity: 0, transform: 'translateX(-24px)' }, { opacity: 1, transform: 'none' }],
    scale: [{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'none' }],
    zoom: [{ opacity: 0, transform: 'scale(.82)' }, { opacity: 1, transform: 'none' }],
    pop: [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.04)', offset: 0.7 }, { opacity: 1, transform: 'none' }],
    spring: [{ opacity: 0, transform: 'translateY(18px) scale(.92)' }, { opacity: 1, transform: 'translateY(-3px) scale(1.02)', offset: 0.65 }, { opacity: 1, transform: 'none' }],
    flip: [{ opacity: 0, transform: 'perspective(640px) rotateX(-18deg) scale(.96)' }, { opacity: 1, transform: 'none' }],
    blur: [{ opacity: 0, filter: 'blur(8px)', transform: 'scale(.98)' }, { opacity: 1, filter: 'blur(0)', transform: 'none' }],
    sheet: [{ opacity: 0, transform: 'translateY(100%)' }, { opacity: 1, transform: 'none' }],
    pulse: [{ transform: 'scale(1)' }, { transform: 'scale(1.06)', offset: 0.5 }, { transform: 'scale(1)' }],
    shake: [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)', offset: 0.2 }, { transform: 'translateX(6px)', offset: 0.4 }, { transform: 'translateX(-6px)', offset: 0.6 }, { transform: 'translateX(6px)', offset: 0.8 }, { transform: 'translateX(0)' }],
  };

  let animEnabled = true;

  function isReducedMotion() {
    if (!animEnabled) return true;
    try {
      return Boolean(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (_) {
      return false;
    }
  }

  let presetsAdded = false;

  function addPresets() {
    if (presetsAdded || typeof document === 'undefined') return;
    presetsAdded = true;
    if (document.querySelector('[data-kreft-presets]')) return; // Already inlined by `kreft build`.
    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-kreft-presets', '');
    styleEl.textContent = PRESET_CSS;
    // Insert first so user styles can override preset rules easily.
    document.head.insertBefore(styleEl, document.head.firstChild);
  }

  function readAnimate(element) {
    if (!element.hasAttributes()) return null;
    const attrs = element.attributes;
    for (let i = 0; i < attrs.length; i++) {
      const { name, value } = attrs[i];
      if (name.charCodeAt(0) !== CHAR_K || (name !== 'k-animate' && !name.startsWith('k-animate.'))) continue;
      element.removeAttribute(name); // Safe to mutate live NamedNodeMap because we return immediately.
      const mods = name.split('.').slice(1);
      addPresets();
      return {
        name: (stripBrace(value) || '').trim() || 'fade',
        first: mods.includes('first'),
        after: mods.includes('after'),
      };
    }
    return null;
  }

  // Wait one animation frame, with a 100ms fallback for background tabs or frozen webviews
  // so `k-animate.after` never blocks mounting the next route forever.
  function raf(fn) {
    if (typeof requestAnimationFrame !== 'function') return setTimeout(fn, 16);
    let ran = false;
    const runOnce = () => {
      if (ran) return;
      ran = true;
      fn();
    };
    requestAnimationFrame(runOnce);
    setTimeout(runOnce, 100);
  }

  // Returns the longest CSS transition or animation duration (plus delay) on `element`, in ms.
  function animTime(element) {
    if (typeof getComputedStyle !== 'function') return 0;
    const style = getComputedStyle(element);
    const parseMsList = (value) => String(value || '0s')
      .split(',')
      .map((part) => (parseFloat(part) || 0) * (/ms\s*$/.test(part) ? 1 : 1000));
    const maxTotal = (durations, delays) => {
      const durationList = parseMsList(durations);
      const delayList = parseMsList(delays);
      return Math.max(0, ...durationList.map((dur, index) => dur + (delayList[index % delayList.length] || 0)));
    };
    return Math.max(
      maxTotal(style.transitionDuration, style.transitionDelay),
      maxTotal(style.animationDuration, style.animationDelay)
    );
  }

  function animate(element, name, direction, onDone) {
    if (element._kreftAnim) element._kreftAnim(); // Cancel any animation already running.
    const className = (suffix) => `${name}-${direction}${suffix}`;
    const classList = element.classList;
    if (isReducedMotion()) {
      element.dispatchEvent(new CustomEvent(`animate-${direction}`, { bubbles: false }));
      element.dispatchEvent(new CustomEvent(`animate-${direction}-end`, { bubbles: false }));
      if (onDone) onDone();
      return;
    }
    let finished = false;
    let timer = null;

    const finish = (cancelled) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      classList.remove(className(''), className('-from'), className('-to'));
      element._kreftAnim = null;
      element.dispatchEvent(new CustomEvent(`animate-${direction}-end`, { bubbles: false }));
      if (!cancelled && onDone) onDone();
    };

    element._kreftAnim = () => finish(true);
    classList.add(className(''), className('-from'));
    element.dispatchEvent(new CustomEvent(`animate-${direction}`, { bubbles: false }));

    raf(() => raf(() => {
      if (finished) return;
      classList.remove(className('-from'));
      classList.add(className('-to'));
      const durationMs = animTime(element);
      if (!durationMs) return finish(false);
      timer = setTimeout(() => finish(false), durationMs + 30);
    }));
  }

  function rangeEls(start, end) {
    const elements = [];
    for (let node = start; node && node !== end; node = node.nextSibling) {
      if (node.nodeType === 1) elements.push(node);
    }
    return elements;
  }

  const firstEl = (block) => block && rangeEls(block.start, block.end)[0];

  // Animate every element in a block; `onDone` runs once the last element finishes.
  function animateRange(start, end, anim, direction, onDone) {
    const elements = anim ? rangeEls(start, end) : [];
    if (!elements.length) return onDone && onDone();

    let remaining = elements.length;
    const onEachDone = () => {
      if (--remaining === 0 && onDone) onDone();
    };
    for (const element of elements) {
      if (direction === 'in') {
        queuePostJob(() => animate(element, anim.name, 'in', onEachDone), element);
      } else {
        animate(element, anim.name, 'out', onEachDone);
      }
    }
  }

  /* ---------- Programmatic all-platform animation API: Kreftjs.animate ----------
   * Works identically on Web, Mobile (iOS/Android), Tablets/Foldables, Desktop (Tauri/Electron), and TV.
   * --------------------------------------------------------------------------- */
  function resolveTargets(target) {
    if (!target) return [];
    if (typeof target === 'string' && typeof document !== 'undefined') return Array.from(document.querySelectorAll(target));
    if (typeof target.length === 'number' && !target.nodeType) return Array.from(target).filter(Boolean);
    return target.nodeType === 1 ? [target] : [];
  }

  function runAnimation(target, presetOrKeyframes = 'fade', opts = {}) {
    const els = resolveTargets(target);
    if (!els.length) return Promise.resolve();
    const force = Boolean(opts && opts.force);
    if (!force && isReducedMotion()) return Promise.resolve();
    const name = typeof presetOrKeyframes === 'string' ? presetOrKeyframes : '';
    const frames = Array.isArray(presetOrKeyframes) ? presetOrKeyframes : (KEYFRAME_PRESETS[name] || KEYFRAME_PRESETS.fade);
    const direction = opts.direction || 'normal';
    const timing = {
      duration: typeof opts.duration === 'number' ? opts.duration : 280,
      delay: typeof opts.delay === 'number' ? opts.delay : 0,
      easing: opts.easing || 'cubic-bezier(.22, 1, .36, 1)',
      direction,
      fill: opts.fill || 'both',
      iterations: opts.iterations || 1,
    };
    return Promise.all(els.map((el) => new Promise((resolve) => {
      if (typeof el.animate === 'function') {
        try {
          const anim = el.animate(frames, timing);
          if (anim && anim.finished && typeof anim.finished.then === 'function') {
            anim.finished.then(() => resolve(), () => resolve());
            return;
          }
          if (anim) { anim.onfinish = () => resolve(); anim.oncancel = () => resolve(); return; }
        } catch (_) { /* fall back to CSS class animation */ }
      }
      addPresets();
      animate(el, name || 'fade', direction === 'reverse' ? 'out' : 'in', resolve);
    }))).then(() => undefined);
  }

  function staggerAnimation(target, presetOrKeyframes = 'slide-up', opts = {}) {
    const els = resolveTargets(target);
    if (!els.length) return Promise.resolve();
    const step = typeof opts.stagger === 'number' ? opts.stagger : 45;
    const baseDelay = typeof opts.delay === 'number' ? opts.delay : 0;
    return Promise.all(els.map((el, index) => runAnimation(el, presetOrKeyframes, { ...opts, delay: baseDelay + index * step }))).then(() => undefined);
  }

  function springAnimation(from, to, onUpdate, opts = {}) {
    const stiffness = typeof opts.stiffness === 'number' ? opts.stiffness : 220;
    const damping = typeof opts.damping === 'number' ? opts.damping : 22;
    const mass = typeof opts.mass === 'number' ? opts.mass : 1;
    const precision = typeof opts.precision === 'number' ? opts.precision : 0.005;
    let stopped = false;
    let value = Number(from) || 0;
    const target = Number(to) || 0;
    let velocity = Number(opts.velocity) || 0;

    if (!opts.force && isReducedMotion()) {
      if (onUpdate) onUpdate(target);
      return { stop() {}, promise: Promise.resolve(target) };
    }

    const promise = new Promise((resolve) => {
      const step = () => {
        if (stopped) return resolve(value);
        const dt = 1 / 60;
        const accel = (-stiffness * (value - target) - damping * velocity) / mass;
        velocity += accel * dt;
        value += velocity * dt;
        const done = Math.abs(value - target) <= precision && Math.abs(velocity) <= precision;
        if (done) {
          value = target;
          if (onUpdate) onUpdate(target);
          return resolve(target);
        }
        if (onUpdate) onUpdate(value);
        raf(step);
      };
      raf(step);
    });
    return { stop() { stopped = true; }, promise };
  }

  function registerAnimation(name, def) {
    if (!name || typeof name !== 'string') return;
    if (Array.isArray(def)) {
      KEYFRAME_PRESETS[name] = def;
      return;
    }
    if (typeof def === 'string' && typeof document !== 'undefined') {
      const styleEl = document.createElement('style');
      styleEl.setAttribute('data-kreft-anim', name);
      styleEl.textContent = def;
      document.head.appendChild(styleEl);
    }
  }

  const animateApi = {
    run: runAnimation,
    stagger: staggerAnimation,
    spring: springAnimation,
    register: registerAnimation,
    get presets() { return Object.keys(KEYFRAME_PRESETS); },
    reducedMotion: isReducedMotion,
    setEnabled(enabled) { animEnabled = Boolean(enabled); },
  };

  // FLIP animation: list items that changed position slide smoothly from their previous spot.
  function playMoves(beforeRects, anim) {
    beforeRects.forEach((oldRect, entry) => {
      const element = firstEl(entry.block);
      if (!element || !element.isConnected || !element.getBoundingClientRect) return;

      const currentRect = element.getBoundingClientRect();
      const dx = oldRect.left - currentRect.left;
      const dy = oldRect.top - currentRect.top;
      if (!dx && !dy) return;

      const moveClass = anim.name + '-move';
      element.classList.remove(moveClass);
      element.style.transitionDuration = '0s';
      element.style.transform = `translate(${dx}px, ${dy}px)`;
      void element.offsetHeight; // Force reflow so the inverse transform applies before transitioning.

      element.classList.add(moveClass);
      element.style.transitionDuration = '';
      element.style.transform = '';
      clearTimeout(element._kreftMove);
      element._kreftMove = setTimeout(() => element.classList.remove(moveClass), animTime(element) + 30);
    });
  }

  /* ---------- keep: pages and components that are put away instead of removed ---------- */
  // The kept entry currently being mounted (its child components register for `on show` / `on hide`).
  let currentKeep = null;

  function keepHooks(keepContext, hookName) {
    if (!keepContext || keepContext.visible === (hookName === 'show')) return;
    keepContext.visible = hookName === 'show';
    keepContext.insts.forEach((instance) => {
      if (!instance.isMounted) return;
      instance.scope.run(() => {
        instance.hooks[hookName].forEach((hookFn) => safeCall(hookFn, instance.ctx));
      });
    });
  }

  // Manages showing one view at a time before `anchor` (used by <kreft-component :is> and <kreft-view>).
  function makeSwitch(anchor, { anim, keep, max }) {
    const ownerScope = activeScope;
    const cache = new Map();
    let currentEntry = null;
    let generation = 0;
    let isFirstRun = true;

    const putAway = (entry, onDone) => {
      if (entry.ctx) {
        keepHooks(entry.ctx, 'hide');
        const moveOffscreen = () => {
          entry.block.move(entry.frag, null);
          if (onDone) onDone();
        };
        if (anim) animateRange(entry.block.start, entry.block.end, anim, 'out', moveOffscreen);
        else moveOffscreen();
      } else if (anim) {
        entry.block.leave(anim, onDone);
      } else {
        entry.block.remove();
        if (onDone) onDone();
      }
    };

    return {
      show(key, mountFn) {
        const myGeneration = ++generation;
        const shouldAnimateIn = anim && (!isFirstRun || anim.first);
        isFirstRun = false;

        const enter = () => {
          if (myGeneration !== generation || (ownerScope && !ownerScope.active) || key == null) return;
          let entry = keep ? cache.get(key) : null;

          if (entry) {
            // Restore cached entry and bump its recency in the LRU map.
            cache.delete(key);
            cache.set(key, entry);
            entry.block.move(anchor.parentNode, anchor);
            keepHooks(entry.ctx, 'show');
            flushPostJobs();
          } else {
            const keepCtx = keep ? { insts: new Set(), visible: true } : null;
            const prevKeep = currentKeep;
            currentKeep = keepCtx || currentKeep;
            try {
              const block = ownerScope ? ownerScope.run(mountFn) : mountFn();
              entry = { key, ctx: keepCtx, block, frag: keepCtx && document.createDocumentFragment() };
            } finally {
              currentKeep = prevKeep;
            }
            if (keep) {
              cache.set(key, entry);
              if (max && cache.size > max) {
                const [oldestKey, oldestEntry] = cache.entries().next().value;
                cache.delete(oldestKey);
                oldestEntry.block.remove();
              }
            }
          }

          currentEntry = entry;
          if (shouldAnimateIn) animateRange(entry.block.start, entry.block.end, anim, 'in');
        };

        const previousEntry = currentEntry;
        currentEntry = null;
        if (previousEntry && anim && anim.after) {
          putAway(previousEntry, enter);
        } else {
          if (previousEntry) putAway(previousEntry);
          enter();
        }
      },
    };
  }

  function readSwitchOptions(element) {
    const anim = readAnimate(element);
    let keep = false;
    let max = 0;
    if (element.hasAttribute('keep')) {
      keep = true;
      max = parseInt(element.getAttribute('keep'), 10) || 0; // `keep="5"` keeps at most 5 entries.
      element.removeAttribute('keep');
    }
    return { anim, keep, max };
  }

  /* ---------- <kreft-component :is> ---------- */
  function compileDynamic(element, scope, instance) {
    const isExpr = element.getAttribute(':is') || element.getAttribute('k-bind:is');
    const staticIs = element.getAttribute('is');
    ['is', ':is', 'k-bind:is'].forEach((attr) => element.removeAttribute(attr));

    const options = readSwitchOptions(element);
    const anchor = text();
    element.parentNode.insertBefore(anchor, element);
    element.remove();

    const switcher = makeSwitch(anchor, options);
    let currentTarget;

    renderEffect(() => {
      const is = isExpr ? evaluate(scope, isExpr, element) : staticIs;
      if (is === currentTarget) return;
      currentTarget = is;
      if (!is) return switcher.show(null);

      let def;
      if (typeof is !== 'string') def = is;
      else if (!isKreftUrl(is)) def = resolveComponent(is, instance);
      else if (ownComponentUrl(is)) def = kreftComponent(is);
      else {
        warn(`Blocked <kreft-component :is="${is}">: a .kreft file is only loaded from this site (same origin, http or https).`);
        return switcher.show(null);
      }

      switcher.show(def || is, () => {
        if (def) {
          return mountBlock(anchor.parentNode, anchor, element, scope, instance, (node) =>
            mountComponent(node, def, scope, instance)
          );
        }
        const tag = String(is || '').trim();
        if (!/^[a-zA-Z][a-zA-Z0-9-]*$/.test(tag) || BLOCKED_DYNAMIC_TAGS.has(tag.toLowerCase())) {
          warn(`Blocked invalid or unsafe dynamic tag "<${tag}>" in <kreft-component>.`);
          return null;
        }
        const clone = document.createElement(tag);
        for (const { name, value } of [...element.attributes]) clone.setAttribute(name, value);
        for (const child of [...element.childNodes]) clone.appendChild(child.cloneNode(true));
        return mountBlock(anchor.parentNode, anchor, clone, scope, instance);
      });
    });
  }

  /* ---------- <kreft-view>: the page for the current route (nested views show child routes) ----------
   * Layouts: the page is shown inside a layout component, in its <slot>.
   *   Kreftjs.router({ layout: 'app', routes })            every page uses layouts/app.kreft
   *   { path: '/admin', component: ..., layout: 'admin' }  this route (and its children) use layouts/admin.kreft
   *   layout admin                                         in a page's .kreft file: this page uses it
   *   layout none / layout: false                          no layout
   * Moving between pages with the same layout keeps the layout mounted (preserving its state).
   * ------------------------------------------------------------------------------------------- */
  const NO_LAYOUT = { __noLayout: true };
  const pageGates = new Map();
  let gateUid = 0;

  function layoutDef(router, spec) {
    if (spec == null || spec === false || spec === 'none' || spec === '') return NO_LAYOUT;
    if (typeof spec !== 'string') return spec; // A component definition object.
    const named = router.__layouts && router.__layouts[spec];
    if (named) return typeof named === 'string' ? kreftComponent(named) : named;
    return kreftComponent(isKreftUrl(spec) ? spec : 'layouts/' + spec + EXT);
  }

  function compileView(element, scope, instance) {
    const router = instance && instance.provides[ROUTER_KEY];
    const anchor = text();
    element.parentNode.insertBefore(anchor, element);

    const isPageOnly = element.hasAttribute('k-page');
    // The top view passes its approved route level through a gate once the page's layout is known.
    const gate = pageGates.get(element.getAttribute('k-page'));
    element.removeAttribute('k-page');
    element.remove();

    if (!router) return warn('<kreft-view> needs a router: app.use(Kreftjs.router({ routes }))');

    let depth = 0;
    let inLayout = false;
    for (let cursor = instance; cursor; cursor = cursor.parent) {
      if (cursor.isLayout) inLayout = true;
      if (cursor.viewDepth != null) {
        depth = cursor.viewDepth + 1;
        break;
      }
    }

    const getLevel = gate || (() => router.__levels.value[depth]);
    if (isPageOnly || inLayout || depth > 0) {
      return showPages(element, anchor, scope, instance, getLevel, depth);
    }

    // Top-level <kreft-view>: resolve the layout first, then render the page inside it.
    const outerSwitch = makeSwitch(anchor, { anim: null, keep: false, max: 0 });
    const loadedTick = ref(0);
    const approvedLevel = shallowRef(null);
    const gateId = String(++gateUid);
    pageGates.set(gateId, () => approvedLevel.value);
    onScopeDispose(() => pageGates.delete(gateId));

    let currentLayout;
    let isFirstLoad = true;

    renderEffect(() => {
      loadedTick.value;
      const routeLevel = getLevel();
      if (!routeLevel) {
        currentLayout = null;
        approvedLevel.value = null;
        return outerSwitch.show(null);
      }

      let spec = routeLevel.layout;
      if (spec === undefined) {
        const rawDef = routeLevel.component;
        const resolvedDef = rawDef && rawDef.__loader ? rawDef.__resolved : rawDef;

        if (rawDef && rawDef.__loader && rawDef.__failed && router.__errors && !routeLevel.isError) {
          const error = rawDef.__failedError;
          return router.abort(500, error && error.message);
        }

        if (rawDef && rawDef.__loader && !resolvedDef && !rawDef.__failed) {
          // Wait for the page file to load first because it may declare its own `layout`.
          const loadPromise = loadDef(rawDef).then(
            () => { loadedTick.value++; },
            (error) => {
              rawDef.__failed = true;
              rawDef.__failedError = error;
              if (router.__errors) {
                console.error('[Kreft error] the page could not be loaded:', error);
                return router.abort(500, error && error.message);
              }
              loadedTick.value++;
            }
          );
          if (isFirstLoad) waitFor(loadPromise);
          return;
        }

        spec = resolvedDef && resolvedDef.layout !== undefined ? resolvedDef.layout : router.__layout;
      }

      isFirstLoad = false;
      const layout = layoutDef(router, spec);
      approvedLevel.value = routeLevel;
      if (layout === currentLayout) return;
      currentLayout = layout;

      const pageView = element.cloneNode(true);
      pageView.setAttribute('k-page', gateId);
      if (layout === NO_LAYOUT) {
        return outerSwitch.show(layout, () => mountBlock(anchor.parentNode, anchor, pageView, scope, instance));
      }

      const layoutHost = document.createElement('kreft-layout');
      layoutHost.appendChild(pageView); // Page view becomes the layout's default <slot>.
      outerSwitch.show(layout, () =>
        mountBlock(anchor.parentNode, anchor, layoutHost, scope, instance, (node) =>
          mountComponent(node, layout, scope, instance, { isLayout: true })
        )
      );
    });
  }

  function showPages(element, anchor, scope, instance, getLevel, depth) {
    const switcher = makeSwitch(anchor, readSwitchOptions(element));
    let currentDef;
    renderEffect(() => {
      const routeLevel = getLevel();
      const componentDef = routeLevel ? routeLevel.component : null;
      if (componentDef === currentDef) return;
      currentDef = componentDef;
      if (!componentDef) return switcher.show(null);

      switcher.show(componentDef, () =>
        mountBlock(anchor.parentNode, anchor, element, scope, instance, (node) =>
          mountComponent(node, componentDef, scope, instance, {
            viewDepth: depth,
            liveProps: () => (getLevel() || {}).props,
          })
        )
      );
    });
  }

  /* ---------- sections & yields ----------
   *   in a page:    <kreft-section name="actions"><button>New</button></kreft-section>
   *   in a layout:  <kreft-yield name="actions">shown when the page has no such section</kreft-yield>
   * The section stays bound to the page (its state, events and styles), rendered where the layout yields.
   * ------------------------------------------------------------------------------------------- */
  const sections = reactive({});

  function compileSection(element, scope, instance) {
    const name = element.getAttribute('name') || 'default';
    const template = document.createDocumentFragment();
    [...element.childNodes].forEach((child) => template.appendChild(child));
    element.remove();

    const entry = markRaw({ tpl: template, scope, inst: instance, owner: activeScope });
    sections[name] = [...(sections[name] || []), entry];
    onScopeDispose(() => {
      sections[name] = (sections[name] || []).filter((item) => item !== entry);
    });
  }

  function compileYield(element, scope, instance) {
    const name = element.getAttribute('name') || 'default';
    const anchor = text();
    element.parentNode.insertBefore(anchor, element);

    const fallback = document.createDocumentFragment();
    [...element.childNodes].forEach((child) => fallback.appendChild(child));
    element.remove();

    let currentEntry;
    let activeBlock = null;
    renderEffect(() => {
      const stack = sections[name] || [];
      const topEntry = stack[stack.length - 1] || null; // Most recently mounted page wins.
      if (topEntry === currentEntry && activeBlock) return;
      currentEntry = topEntry;
      if (activeBlock) activeBlock.remove();

      const mountYield = () => (topEntry
        ? mountBlock(anchor.parentNode, anchor, topEntry.tpl, topEntry.scope, topEntry.inst)
        : mountBlock(anchor.parentNode, anchor, fallback, scope, instance));
      activeBlock = topEntry && topEntry.owner ? topEntry.owner.run(mountYield) : mountYield();
    });

    onScopeDispose(() => {
      if (activeBlock) activeBlock.remove();
    });
  }

  /* ---------- <kreft-wait>: show something else until everything inside has loaded ----------
   *   <kreft-wait>
   *     <UserList />                          (its .kreft file, `load` data, async `on start`)
   *     <p k-waiting>Loading…</p>
   *     <p k-failed="error">Could not load: {error.message}</p>
   *   </kreft-wait>
   * ------------------------------------------------------------------------------------- */
  let currentWait = null;
  let setupWaits = null;

  function waitFor(promise) {
    const waitContext = currentWait;
    if (!waitContext || !promise || !isFunction(promise.then)) return promise;
    if (setupWaits) setupWaits.push(promise);
    waitContext.pending++;
    promise.then(
      () => waitContext.settle(),
      (error) => waitContext.settle(error || new Error('failed'))
    );
    return promise;
  }

  function compileWait(element, scope, instance) {
    const anchor = text();
    element.parentNode.insertBefore(anchor, element);
    element.remove();

    let waitingTemplate = null;
    let failedTemplate = null;
    let failedErrorName = 'error';
    const contentFragment = document.createDocumentFragment();

    for (const child of [...element.childNodes]) {
      if (child.nodeType === 1 && child.hasAttribute('k-waiting')) {
        child.removeAttribute('k-waiting');
        waitingTemplate = child;
      } else if (child.nodeType === 1 && child.hasAttribute('k-failed')) {
        failedErrorName = child.getAttribute('k-failed') || 'error';
        child.removeAttribute('k-failed');
        failedTemplate = child;
      } else {
        contentFragment.appendChild(child);
      }
    }

    const ownerScope = activeScope;
    let waitingBlock = null;
    let finished = false;
    let contentBlock = null;

    const finish = () => {
      if (finished || (ownerScope && !ownerScope.active)) return;
      finished = true;
      if (waitingBlock) waitingBlock.remove();

      if (waitContext.error && failedTemplate) {
        contentBlock.remove();
        const showFailed = () => mountBlock(
          anchor.parentNode,
          anchor,
          failedTemplate,
          createChildScope(scope, { [failedErrorName]: waitContext.error }),
          instance
        );
        if (ownerScope) ownerScope.run(showFailed);
        else showFailed();
      } else {
        if (waitContext.error) console.error('[Kreft error] inside <kreft-wait>', waitContext.error);
        contentBlock.move(anchor.parentNode, anchor);
        flushPostJobs();
      }
    };

    const waitContext = {
      pending: 0,
      error: null,
      showsErrors: !!failedTemplate,
      settle(error) {
        waitContext.pending--;
        if (error && !waitContext.error) waitContext.error = error;
        resolvedPromise.then(() => {
          if (waitContext.error || waitContext.pending <= 0) finish();
        });
      },
    };

    // Build content off-screen first, then move it into the document once all promises settle.
    const offscreenHolder = document.createDocumentFragment();
    const previousWait = currentWait;
    currentWait = waitContext;
    try {
      contentBlock = mountBlock(offscreenHolder, null, contentFragment, scope, instance);
    } finally {
      currentWait = previousWait;
    }

    if (!waitContext.pending) return finish();
    if (waitingTemplate) {
      waitingBlock = mountBlock(anchor.parentNode, anchor, waitingTemplate, scope, instance);
    }
  }

  /* ---------- <kreft-portal to="body"> ---------- */
  function compileTeleport(element, scope, instance) {
    const selector = element.getAttribute('to');
    const target = selector && document.querySelector(selector);
    const fragment = document.createDocumentFragment();
    [...element.childNodes].forEach((child) => fragment.appendChild(child));
    element.remove();

    if (!target) return warn(`Teleport target "${selector}" not found.`);
    const block = mountBlock(target, null, fragment, scope, instance);
    onScopeDispose(() => removeRange(block.start, block.end));
  }

  /* ================================================================
   * Components
   * ================================================================ */
  let compUid = 0;
  let currentInstance = null;
  const getCurrentInstance = () => currentInstance;

  // Makes something that lives as long as the app, even when a component is the first to ask for it,
  // so it is not stopped with that component and the leak finder does not blame it.
  function createForApp(make) {
    const previousInstance = currentInstance;
    const previousScope = activeScope;
    currentInstance = null;
    activeScope = null;
    try {
      return make();
    } finally {
      currentInstance = previousInstance;
      activeScope = previousScope;
    }
  }

  // Bumped whenever app.component() or app.components() registers a new component.
  let compVersion = 0;

  function resolveComponentDir(name, dirs) {
    if (!dirs || !dirs.length) return null;
    const rawName = String(name || '');
    const normalized = normKey(rawName);
    for (let i = 0; i < dirs.length; i++) {
      const { prefix, dir } = dirs[i];
      if (prefix && !normalized.startsWith(prefix)) continue;
      const pascalName = rawName.replace(/(^|[-_])([a-z0-9])/gi, (_, __, ch) => ch.toUpperCase());
      return dir + pascalName + '.kreft';
    }
    return null;
  }

  function resolveComponent(name, instance) {
    if (!instance) return null;
    let memo = instance.compMemo;
    if (!memo || instance.compMemoVersion !== compVersion) {
      memo = instance.compMemo = new Map();
      instance.compMemoVersion = compVersion;
    }

    let resolved = memo.get(name);
    if (resolved === undefined) {
      resolved = resolveFrom(instance.def.components, name) ||
        instance.appContext.components[normKey(name)] ||
        resolveComponentDir(name, instance.appContext.componentDirs) ||
        null;
      memo.set(name, resolved);
    }
    return resolved;
  }

  function normalizePropsOptions(raw) {
    const normalized = {};
    if (!raw) return normalized;
    if (isArray(raw)) {
      raw.forEach((key) => { normalized[camelize(key)] = {}; });
    } else {
      for (const key in raw) {
        const option = raw[key];
        normalized[camelize(key)] = isFunction(option) || isArray(option) ? { type: option } : option || {};
      }
    }
    return normalized;
  }

  const hasType = (option, TypeCtor) => option.type === TypeCtor || (isArray(option.type) && option.type.includes(TypeCtor));

  /* ---------- plain-English aliases ----------
     The everyday word for a prop that carries a jargon name. A component that declares the real prop also answers
     to the alias, so a page can say <edge-modal open>, <edge-text-input value="...">, <edge-button look="glass">
     or <edge-checkbox mixed>, while the original names keep working for every page written before this. */
  const PLAIN_PROP_ALIASES = { value: 'modelValue', open: 'modelValue', look: 'variant', mixed: 'indeterminate' };
  const PLAIN_EVENT_ALIASES = { 'update:value': 'update:modelValue', 'update:open': 'update:modelValue' };
  // every listener name that should hear an event: its own name plus the plain aliases of it
  function plainEventNames(normalized) {
    const names = [normalized];
    for (const alias in PLAIN_EVENT_ALIASES) {
      if (normKey(PLAIN_EVENT_ALIASES[alias]) === normalized) names.push(normKey(alias));
    }
    return names;
  }

  function resolvePropValue(option, value, isPresent) {
    if (value === undefined && hasOwn(option, 'default')) {
      const defaultValue = option.default;
      value = isFunction(defaultValue) && !hasType(option, Function) ? defaultValue() : defaultValue;
    }
    if (hasType(option, Boolean)) {
      if (!isPresent && value === undefined) value = false;
      else if (value === '' && !hasType(option, String)) value = true; // e.g. `<my-comp disabled>`
    }
    return value;
  }

  const VOID_RE = /^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i;
  // The HTML parser does not understand self-closing custom tags (`<MyCard />`), so expand them.
  const expandSelfClosing = (html) =>
    html.replace(
      /<([A-Za-z][\w-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/>/g,
      (match, tag, attrs) => (VOID_RE.test(tag) ? match : `<${tag}${attrs}></${tag}>`)
    );

  // Quotes unquoted brace attributes (`disabled={count === 0}` -> `disabled="{count === 0}"`)
  // because HTML cannot parse spaces in unquoted attribute values.
  const SVG_TAGS = /^(svg|path|circle|rect|line|polyline|polygon|ellipse|g|use|text|tspan|stop|lineargradient|radialgradient|mask|clippath|pattern|symbol|image|foreignobject)$/;
  const SVG_VALIDATED_ATTR_RE = /(\s)(d|points|viewBox|transform|x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|width|height|offset|fill|stroke|stroke-width|stroke-dasharray|pathLength)$/;

  function quoteBraceAttrs(html) {
    let output = '';
    let i = 0;

    while (i < html.length) {
      const openAngle = html.indexOf('<', i);
      if (openAngle < 0) {
        output += html.slice(i);
        break;
      }
      output += html.slice(i, openAngle + 1);
      i = openAngle + 1;
      if (!/[A-Za-z]/.test(html[i] || '')) continue; // Not a start tag (text, comment, or </close>).

      while (i < html.length && html[i] !== '>') {
        const ch = html[i];
        if (ch === '"' || ch === "'") {
          const closeQuote = html.indexOf(ch, i + 1);
          const end = closeQuote < 0 ? html.length : closeQuote + 1;
          output += html.slice(i, end);
          i = end;
          continue;
        }

        if (ch === '=' && html[i + 1] === '{') {
          let end = -1;
          try {
            end = matchBrace(html, i + 1);
          } catch (_) {
            // Leave unmatched braces untouched.
          }
          if (end > 0) {
            // SVG attributes validated immediately by the browser (d, points, viewBox...) are rewritten to
            // `:name="expr"` so raw `{...}` never reaches the SVG parser and triggers console errors.
            const tag = (output.slice(output.lastIndexOf('<') + 1).match(/^[\w-]+/) || [''])[0].toLowerCase();
            const isSvgValidatedAttr = SVG_TAGS.test(tag) && SVG_VALIDATED_ATTR_RE.test(output);
            if (isSvgValidatedAttr) {
              output = output.replace(/(\s)([\w-]+)$/, (_, space, attrName) => `${space}:${attrName}`);
              output += '="' + escAttr(html.slice(i + 2, end - 1)) + '"';
            } else {
              output += '="' + escAttr(html.slice(i + 1, end)) + '"';
            }
            i = end;
            continue;
          }
        }

        output += ch;
        i++;
      }
    }

    return output;
  }

  /* {for user in users key user.id} ... {empty} ... {/for} -> <template k-each> ... <template k-empty> */
  const escAttr = (value) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

  function isIfBlock(braceText) {
    if (!/^\{[ \t]*(?:\/if|if|elif|else)\b/.test(braceText)) return false;
    const inner = braceText.slice(1, -1).trim();
    if (/[\n;]/.test(inner)) return false;
    if (inner === 'else' || inner === '/if' || inner === 'if' || inner === 'elif') return true;

    const match = /^(?:if|elif)\b\s*([\s\S]*)$/.exec(inner);
    if (!match) return false;
    const condition = match[1];
    // Distinguish JS statements like `{ if (a) b() }` from template blocks like `{if (a || b)}`.
    if (condition[0] === '(') {
      try {
        if (matchBrace(condition, 0) < condition.length) return false;
      } catch (_) {
        return false;
      }
    }
    return true;
  }

  function expandBlocks(html) {
    if (!/\{\s*(?:for\b|\/for\s*\}|empty\s*\}|if\b|elif\b|else\s*\}|\/if\s*\})/.test(html)) return html;

    let output = '';
    let i = 0;
    const openStack = [];
    const lineOf = (offset) => html.slice(0, offset).split('\n').length;
    let inTag = false;
    let quoteChar = null;

    while (i < html.length) {
      const ch = html[i];
      if (ch === '\\' && html[i + 1] === '{') {
        output += '\\{';
        i += 2;
        continue;
      }

      if (inTag) {
        if (quoteChar) {
          if (ch === quoteChar) quoteChar = null;
        } else if (ch === '"' || ch === "'") {
          quoteChar = ch;
        } else if (ch === '>') {
          inTag = false;
        }
      } else if (ch === '<' && /[A-Za-z]/.test(html[i + 1] || '')) {
        inTag = true;
      }

      if (ch === '{') {
        let head = /^\{\s*(\/for|empty|for|\/if|if|elif|else)\b/.exec(html.slice(i, i + 16));
        let end = -1;
        if (head) {
          try {
            end = matchBrace(html, i);
          } catch (_) {
            end = -1;
          }
        }

        // Ignore inline JS code samples or handlers like `{ if (a) b() }`.
        if (head && end > 0 && /if|else/.test(head[1]) && !isIfBlock(html.slice(i, end))) {
          head = null;
        }

        if (head && end > 0 && inTag) {
          const keyword = head[1].replace('/', '');
          const suggestion = keyword === 'for' || keyword === 'empty'
            ? 'Repeat the whole element instead: {for item in list}<li>…</li>{/for}'
            : 'Use an expression there: class="{active ? \'on\' : \'\'}"';
          throw new SyntaxError(`{${head[1]}} can't go inside a tag's attributes (line ${lineOf(i)}). ${suggestion}`);
        }

        // Step over regular `{...}` expressions whole so `<` or `>` inside them does not confuse `inTag`.
        if (!head && !quoteChar) {
          let close = -1;
          try {
            close = matchBrace(html, i);
          } catch (_) {
            close = -1;
          }
          if (close > 0) {
            output += html.slice(i, close);
            i = close;
            continue;
          }
        }

        if (head && end > 0) {
          const inner = html.slice(i + 1, end - 1).trim();

          if (/^if[\s(]/.test(inner) || inner === 'if') {
            const cond = inner.slice(2).trim();
            if (!cond) throw new SyntaxError(`Write a condition like {if user} (line ${lineOf(i)})`);
            openStack.push({ type: 'if', hasElse: false });
            output += `<template k-if="${escAttr(cond)}">`;
            i = end;
            continue;
          }

          if (/^elif[\s(]/.test(inner) || inner === 'elif' || inner === 'else') {
            const top = openStack[openStack.length - 1];
            const word = inner === 'else' ? 'else' : 'elif';
            if (!top || top.type !== 'if') {
              const forHint = top && top.type === 'for' ? ' (in a {for}, {empty} shows when the list is empty)' : '';
              throw new SyntaxError(`{${word}} must be inside an {if} … {/if}${forHint} (line ${lineOf(i)})`);
            }
            if (top.hasElse) throw new SyntaxError(`{${word}} after {else}: {else} comes last (line ${lineOf(i)})`);
            if (word === 'else') {
              top.hasElse = true;
              output += '</template><template k-else>';
            } else {
              const cond = inner.slice(4).trim();
              if (!cond) throw new SyntaxError(`Write a condition like {elif user.admin} (line ${lineOf(i)})`);
              output += `</template><template k-elif="${escAttr(cond)}">`;
            }
            i = end;
            continue;
          }

          if (inner === '/if') {
            const top = openStack[openStack.length - 1];
            if (!top || top.type !== 'if') {
              const msg = top
                ? `{/if} where the {for} is not closed yet: add {/for} first (line ${lineOf(i)})`
                : `{/if} without an {if} (line ${lineOf(i)})`;
              throw new SyntaxError(msg);
            }
            openStack.pop();
            output += '</template>';
            i = end;
            continue;
          }

          if (inner === '/for') {
            if (!openStack.length) throw new SyntaxError(`{/for} without a {for} (line ${lineOf(i)})`);
            if (openStack[openStack.length - 1].type === 'if') {
              throw new SyntaxError(`{/for} where the {if} is not closed yet: add {/if} first (line ${lineOf(i)})`);
            }
            openStack.pop();
            output += '</template>';
            i = end;
            continue;
          }

          if (inner === 'empty') {
            const top = openStack[openStack.length - 1];
            if (!top || top.type !== 'for' || top.empty) {
              throw new SyntaxError(`{empty} must be inside a {for} … {/for} (line ${lineOf(i)})`);
            }
            top.empty = true;
            output += '</template><template k-empty>';
            i = end;
            continue;
          }

          if (/^for\s/.test(inner) || /^for\(/.test(inner)) {
            let body = inner.slice(3).trim();
            let animAttr = ''; // e.g. `{for item in list key item.id animate slide}`
            const animMatch = body.match(/\s+animate(\.[\w.]+)?\s+([\w-]+)\s*$/);
            if (animMatch) {
              body = body.slice(0, animMatch.index);
              animAttr = ` k-animate${animMatch[1] || ''}="${animMatch[2]}"`;
            }
            const keyMatch = body.match(/^([\s\S]+?\s(?:in|of)\s[\s\S]+?)\s+key\s+([\s\S]+)$/);
            const loopExpr = keyMatch ? keyMatch[1] : body;
            if (!forAliasRE.test(loopExpr)) {
              throw new SyntaxError(`Write a loop like {for user in users} (line ${lineOf(i)})`);
            }
            openStack.push({ type: 'for', empty: false });
            const keyAttr = keyMatch ? ` k-key="${escAttr(keyMatch[2])}"` : '';
            output += `<template k-each="${escAttr(loopExpr)}"${keyAttr}${animAttr}>`;
            i = end;
            continue;
          }
        }
      }

      output += ch;
      i++;
    }

    if (openStack.length) {
      const unclosed = openStack[openStack.length - 1].type;
      throw new SyntaxError(`A {${unclosed}} block is missing its {/${unclosed}}`);
    }
    return output;
  }

  const prepareTemplate = (source) => quoteBraceAttrs(expandBlocks(expandSelfClosing(source)));

  function getTemplate(def) {
    if (def.__tpl) return def.__tpl;
    let source = def.template;
    if (source == null) {
      warn('Component is missing a template.', def);
      source = '';
    }
    if (source[0] === '#') {
      const node = document.querySelector(source);
      source = node ? (node.tagName === 'TEMPLATE' ? node.innerHTML : node.textContent) : '';
    }
    const templateEl = document.createElement('template');
    templateEl.innerHTML = prepareTemplate(source);
    if (def.__scopeId) markScope(templateEl.content, def.__scopeId); // `<style scoped>`
    return (def.__tpl = templateEl.content);
  }

  const publicGetters = {
    $el: (inst) => inst.getEl(),
    $props: (inst) => inst.props,
    $attrs: (inst) => inst.attrs,
    $slots: (inst) => ciProxy(inst.slots),
    $refs: (inst) => inst.refs,
    $send: (inst) => inst.emit,
    send: (inst) => inst.emit,
    $parent: (inst) => inst.parent && inst.parent.ctx,
    $root: (inst) => inst.root.ctx,
    $tick: () => nextTick,
    $bus: () => bus,
    $store: () => stores,
    env: () => Kreftjs.env,   // PUBLIC_* values from .env, in views and scripts: {env.PUBLIC_APP_NAME}
    abort: () => abortPage,   // abort(404): renders the matching error page
    $env: () => Kreftjs.env,
    $watch: (inst) => (source, callback, options) => inst.scope.run(() => {
      const getter = typeof source === 'string' ? () => getPath(inst.ctx, source) : source.bind(inst.ctx);
      return doWatch(getter, callback.bind(inst.ctx), options);
    }),
    $t: () => getTranslation,
    $trans: () => getTranslation,
    $__: () => getTranslation,
    $choice: () => choiceTranslation,
    $trans_choice: () => choiceTranslation,
    $locale: () => getLocale,
    $dir: () => (locale) => (isRtlLocale(locale || currentLocaleRef.value) ? 'rtl' : 'ltr'),
    online: () => onlineRef.value,
  };

  // The proxy that templates (and `this` in Options API) read and write through.
  function createCtx(instance) {
    const globals = instance.appContext.config.globals;
    const findBucket = (key) => [instance.setupState, instance.data, instance.opts].find((bucket) => hasOwn(toRaw(bucket), key));

    return new Proxy({}, {
      get(_, key) {
        if (typeof key === 'symbol') return undefined;
        const bucket = findBucket(key);
        if (bucket) return bucket[key];
        if (hasOwn(instance.propsOptions, key)) return instance.props[key];
        if (hasOwn(publicGetters, key)) return publicGetters[key](instance);
        if (hasOwn(globals, key)) return globals[key];
        if (hasOwn(Kreftjs, key)) return Kreftjs[key];
        return undefined;
      },
      set(_, key, value) {
        const bucket = findBucket(key);
        if (bucket) {
          bucket[key] = value;
        } else if (hasOwn(instance.propsOptions, key)) {
          warn(`Attempting to mutate prop "${key}". Props are readonly.`);
        } else {
          instance.data[key] = value;
        }
        return true;
      },
      has(_, key) {
        return typeof key === 'string' && (
          !!findBucket(key) ||
          hasOwn(instance.propsOptions, key) ||
          hasOwn(publicGetters, key) ||
          hasOwn(globals, key) ||
          hasOwn(Kreftjs, key)
        );
      },
    });
  }

  function setupComponent(instance) {
    const { def, ctx } = instance;

    if (def.init) {
      const setupResult = def.init(shallowReadonly(instance.props), {
        send: instance.emit,
        attrs: instance.attrs,
        slots: ciProxy(instance.slots),
        expose: (exposed) => { instance.exposed = exposed || {}; },
      });
      if (isObject(setupResult)) {
        instance.setupState = isReactive(setupResult) ? setupResult : reactive(setupResult);
      }
    }

    const opts = toRaw(instance.opts);
    // `receive: ['theme']` or `{ color: 'theme' }` or `{ color: { from: 'theme', fallback: 'light' } }`
    if (def.receive) {
      const entries = isArray(def.receive)
        ? def.receive.map((key) => [key, { from: key }])
        : Object.entries(def.receive).map(([key, val]) => [key, isObject(val) ? val : { from: val }]);
      for (const [localKey, spec] of entries) {
        opts[localKey] = receive(spec.from || localKey, spec.fallback);
      }
    }

    // Plain properties become state, getters become derived values, and functions become bound methods.
    for (const key of Object.keys(def)) {
      if (RESERVED_KEYS.has(key) || key.startsWith('__')) continue;
      const descriptor = Object.getOwnPropertyDescriptor(def, key);
      if (descriptor.get) {
        opts[key] = computed({
          get: () => descriptor.get.call(ctx),
          set: descriptor.set ? (val) => descriptor.set.call(ctx, val) : undefined,
        });
      } else if (isFunction(descriptor.value)) {
        opts[key] = descriptor.value.bind(ctx);
      } else {
        // Clone plain values so each instance has its own state; reactive stores stay shared.
        toRaw(instance.data)[key] = cloneState(descriptor.value);
      }
    }

    if (def.watch) {
      for (const watchPath in def.watch) {
        for (const watcher of [].concat(def.watch[watchPath])) {
          const handler = typeof watcher === 'string'
            ? ctx[watcher]
            : isFunction(watcher)
              ? watcher.bind(ctx)
              : typeof watcher.handler === 'string'
                ? ctx[watcher.handler]
                : watcher.handler.bind(ctx);
          doWatch(() => getPath(ctx, watchPath), handler, isObject(watcher) ? watcher : {});
        }
      }
    }

    if (def.share) {
      const provided = isFunction(def.share) ? def.share.call(ctx) : def.share;
      Reflect.ownKeys(provided).forEach((key) => { instance.provides[key] = provided[key]; });
    }

    if (def.saved) {
      for (const propName of [].concat(def.saved)) {
        const storageKey = `${def.__name || 'app'}.${propName}`;
        if (storage.has(storageKey)) ctx[propName] = storage.get(storageKey);
        keepSaved(() => ctx[propName], (val) => { ctx[propName] = val; }, storageKey);
      }
    }

    // Async `start()` hooks are tracked by any enclosing `<kreft-wait>`.
    if (def.start) waitFor(safeCall(def.start, ctx));

    for (const hookName of ['ready', 'destroy', 'destroyed', 'update', 'show', 'hide']) {
      if (def[hookName]) instance.hooks[hookName].push(def[hookName]);
    }
  }

  const RESERVED_KEYS = new Set([
    'template', 'templateUrl', 'saved', 'props', 'events', 'components', 'directives', 'init',
    'watch', 'share', 'receive', 'start', 'ready', 'destroy', 'destroyed', 'passAttrs', 'update', 'show', 'hide',
  ]);

  function cloneState(value) {
    // Reactive stores, refs, and markRaw objects are intentionally shared across instances.
    if (!isObject(value) || isReactive(value) || isRef(value) || value[SKIP]) return value;
    try {
      return typeof structuredClone === 'function' ? structuredClone(value) : JSON.parse(JSON.stringify(value));
    } catch (_) {
      return value;
    }
  }

  function parseComponentTagAttributes(element, propNorm, parentScope) {
    const attrs = reactive({});
    const listeners = [];
    const staticProps = {};
    const dynamicProps = [];
    const dynamicAttrs = [];
    let refName = null;
    let showExpr = null;
    let spreadExpr = null;

    for (let { name, value } of [...element.attributes]) {
      if (name === 'k-ref') {
        refName = value;
        continue;
      }
      if (name[0] === '@' || name.startsWith('k-')) value = stripBrace(value);
      if (name === 'k-slot' || name.startsWith('k-slot:') || name === 'k-cloak') continue;
      if (name === 'k-show') {
        showExpr = value;
        continue;
      }

      if (name.startsWith('k-model')) {
        const arg = name.split('.')[0].split(':')[1] || 'modelValue';
        dynamicProps.push([propNorm[normKey(arg)] || camelize(arg), value]);
        listeners.push({ norm: normKey('update:' + arg), handler: (val) => assign(parentScope, value, val) });
        continue;
      }

      if (name[0] === '@' || name.startsWith('k-on:')) {
        const raw = name[0] === '@' ? name.slice(1) : name.slice(5);
        listeners.push({
          raw,
          expr: value,
          norm: normKey(raw.split('.')[0]),
          handler: (...args) => invokeHandler(parentScope, value, args, true),
        });
        continue;
      }

      if (name === 'k-bind') {
        spreadExpr = value;
        continue;
      }

      let key = name;
      let isDynamic = false;
      if (name[0] === ':') {
        key = name.slice(1);
        isDynamic = true;
      } else if (name.startsWith('k-bind:')) {
        key = name.slice(7);
        isDynamic = true;
      } else if (name.startsWith('k-')) {
        warn(`Directive "${name}" is not supported on components.`);
        continue;
      } else if (value.includes('{')) {
        const expr = exprOf(value);
        if (expr != null) {
          value = expr;
          isDynamic = true;
        }
      }

      key = key.split('.')[0];
      if (key === 'key') continue;

      const propKey = propNorm[normKey(key)];
      if (propKey) {
        if (isDynamic) dynamicProps.push([propKey, value]);
        else staticProps[propKey] = value;
      } else if (isDynamic) {
        dynamicAttrs.push([key, value]);
      } else {
        attrs[key] = value;
      }
    }

    return { attrs, listeners, staticProps, dynamicProps, dynamicAttrs, refName, showExpr, spreadExpr };
  }

  function bindComponentProps(props, attrs, propsOptions, propNorm, parsed, options, parentScope, element, componentName) {
    const extraProps = options.props || {};
    const { staticProps, dynamicProps, dynamicAttrs, spreadExpr } = parsed;

    for (const key in propsOptions) {
      if (dynamicProps.some((entry) => entry[0] === key)) continue;
      const option = propsOptions[key];
      let value;
      let isPresent = false;

      if (hasOwn(staticProps, key)) {
        value = staticProps[key];
        isPresent = true;
        if (hasType(option, Number) && value !== '' && !isNaN(value)) value = Number(value);
      } else if (hasOwn(extraProps, key)) {
        value = extraProps[key];
        isPresent = true;
      }

      props[key] = resolvePropValue(option, value, isPresent);
      checkProp(componentName, key, option, props[key]);
      if (option.required && !isPresent) warn(`Missing required prop: "${key}"`);
    }

    for (const key in extraProps) {
      if (!hasOwn(propsOptions, key)) attrs[key] = extraProps[key];
    }

    for (const [key, expr] of dynamicProps) {
      if (!hasOwn(propsOptions, key)) {
        dynamicAttrs.push([key, expr]);
        continue;
      }
      renderEffect(() => {
        props[key] = resolvePropValue(propsOptions[key], evaluate(parentScope, expr, element), true);
        checkProp(componentName, key, propsOptions[key], props[key]);
      });
    }

    for (const [key, expr] of dynamicAttrs) {
      renderEffect(() => { attrs[key] = evaluate(parentScope, expr, element); });
    }

    // Route-driven props from `<kreft-view>`.
    if (options.liveProps) {
      renderEffect(() => {
        const liveValues = options.liveProps() || {};
        for (const key in liveValues) {
          const propKey = propNorm[normKey(key)];
          if (propKey) props[propKey] = resolvePropValue(propsOptions[propKey], liveValues[key], true);
          else attrs[key] = liveValues[key];
        }
      });
    }

    if (spreadExpr) {
      renderEffect(() => {
        const spreadObj = evaluate(parentScope, spreadExpr, element) || {};
        for (const key in spreadObj) {
          const propKey = propNorm[normKey(key)];
          if (propKey) props[propKey] = spreadObj[key];
          else attrs[key] = spreadObj[key];
        }
      });
    }
  }

  function extractComponentSlots(element, parentScope, parentInstance) {
    const slots = {};
    const defaultFragment = document.createDocumentFragment();
    let hasDefaultContent = false;
    let ownPattern;

    for (const attr of element.attributes) {
      if (attr.name === 'k-slot' || attr.name === 'k-slot:default') ownPattern = attr.value;
    }

    for (const child of [...element.childNodes]) {
      if (child.nodeType === 1 && child.tagName === 'TEMPLATE') {
        const slotAttr = [...child.attributes].find((attr) => attr.name === 'k-slot' || attr.name.startsWith('k-slot:'));
        if (slotAttr) {
          const slotName = slotAttr.name.slice(7) || 'default';
          slots[normKey(slotName)] = { tpl: child.content, pattern: slotAttr.value, scope: parentScope, inst: parentInstance };
          continue;
        }
      }
      if (child.nodeType === 1 || (child.nodeType === 3 && child.textContent.trim())) {
        hasDefaultContent = true;
      }
      defaultFragment.appendChild(child);
    }

    if (hasDefaultContent && !slots.default) {
      slots.default = { tpl: defaultFragment, pattern: ownPattern, scope: parentScope, inst: parentInstance };
    }
    return slots;
  }

  function mountComponent(element, def, parentScope, parentInst, options = {}) {
    if (typeof def === 'string') def = kreftComponent(def); // e.g. 'components/Card.kreft'
    if (def.__loader && def.__resolved) def = def.__resolved;
    if (isFunction(def)) def = { init: def };

    // Async component or external template file: leave an anchor, load, then mount in place.
    if (def.__loader || (def.templateUrl && !def.__tpl)) {
      const anchor = text();
      element.parentNode.insertBefore(anchor, element);
      element.remove();

      const ownerScope = activeScope;
      const waitCtx = currentWait;
      const keepCtx = currentKeep;

      const loading = loadDef(def).then((resolved) => {
        if (!anchor.parentNode || (ownerScope && !ownerScope.active)) return;
        const mountLoaded = () => mountBlock(anchor.parentNode, anchor, element, parentScope, parentInst,
          (node) => mountComponent(node, resolved, parentScope, parentInst, options));

        const prevWait = currentWait;
        const prevKeep = currentKeep;
        currentWait = waitCtx; // Keep enclosing <kreft-wait> and `keep` active for the loaded component.
        currentKeep = keepCtx;
        try {
          if (ownerScope) ownerScope.run(mountLoaded);
          else mountLoaded();
        } finally {
          currentWait = prevWait;
          currentKeep = prevKeep;
        }
      });

      waitFor(loading);
      loading.catch((error) => console.error('[Kreft error] failed to load component', error));
      return null;
    }

    const appContext = parentInst ? parentInst.appContext : options.appContext;
    const parent = element.parentNode;
    const start = text();
    const end = text();
    parent.insertBefore(start, element);

    const propsOptions = def.__props || (def.__props = normalizePropsOptions(def.props));
    const propNorm = {};
    for (const key in propsOptions) propNorm[normKey(key)] = key;
    // the plain word works too: value -> modelValue, open -> modelValue, look -> variant, mixed -> indeterminate
    for (const alias in PLAIN_PROP_ALIASES) {
      const target = propNorm[normKey(PLAIN_PROP_ALIASES[alias])];
      if (target && !propNorm[normKey(alias)]) propNorm[normKey(alias)] = target;
    }

    const parsed = parseComponentTagAttributes(element, propNorm, parentScope);
    const { attrs, listeners, refName, showExpr } = parsed;
    const props = reactive({});
    const componentName = def.__name || def.name || 'component';

    bindComponentProps(props, attrs, propsOptions, propNorm, parsed, options, parentScope, element, componentName);
    const slots = extractComponentSlots(element, parentScope, parentInst);

    const instance = {
      uid: compUid++,
      def,
      parent: parentInst,
      appContext,
      props,
      attrs,
      slots,
      listeners,
      propsOptions,
      refs: {},
      exposed: null,
      isMounted: false,
      provides: Object.create(parentInst ? parentInst.provides : appContext.provides),
      hooks: { ready: [], destroy: [], destroyed: [], update: [], show: [], hide: [] },
      setupState: reactive({}),
      data: reactive({}),
      opts: reactive({}),
    };
    instance.root = parentInst ? parentInst.root : instance;
    if (options.viewDepth != null) instance.viewDepth = options.viewDepth;
    if (options.isLayout) instance.isLayout = true;

    instance.keep = currentKeep || (parentInst && parentInst.keep) || null;
    if (instance.keep) instance.keep.insts.add(instance);

    if (devMode()) {
      liveInstances.add(instance);
      installLeakFinder();
      instance.hot = {
        el: element.cloneNode(true),
        parentScope,
        options,
        owner: activeScope,
        start: () => start,
        end: () => end,
      };
    }

    const declaredEvents = def.events ? (isArray(def.events) ? def.events : Object.keys(def.events)).map(normKey) : null;
    instance.emit = (eventName, ...args) => {
      const names = plainEventNames(normKey(eventName));
      listeners.forEach((listener) => {
        if (names.includes(listener.norm)) listener.handler(...args);
      });
    };
    instance.getEl = () => {
      for (let node = start.nextSibling; node && node !== end; node = node.nextSibling) {
        if (node.nodeType === 1) return node;
      }
      return null;
    };
    instance.ctx = createCtx(instance);
    instance.scope = new EffectScope();
    instance.scope.addBeforeStop(() => {
      instance.hooks.destroy.forEach((hookFn) => safeCall(hookFn, instance.ctx));
    });
    if (options.viewDepth != null) {
      viewPages.add(instance);
      instance.scope.addCleanup(() => {
        viewPages.delete(instance);
        if (instance.scope.leaving) { instance.scope.leaving = false; leavingScopes--; }
      });
    }
    instance.scope.addCleanup(() => {
      instance.isMounted = false;
      if (instance.keep) instance.keep.insts.delete(instance);
      liveInstances.delete(instance);
      instance.hooks.destroyed.forEach((hookFn) => safeCall(hookFn, instance.ctx));
      // The clean-ups registered after this one have not run yet: look once they all have.
      if (leakFinder.installed) resolved.then(() => reportLeaks(instance));
    });

    // Inside `<kreft-wait>`, wait for `load` / async `on start` promises before rendering the view
    // so the template never renders with half-loaded data.
    const setupDone = [];

    const buildView = () => {
      const fragment = getTemplate(def).cloneNode(true);
      pauseTracking();
      const prevOwner = renderOwner;
      renderOwner = instance;
      try {
        compileNodes(fragment, [...fragment.childNodes], instance.ctx, instance);
      } finally {
        resetTracking();
        renderOwner = prevOwner;
      }

      // Attribute fallthrough: class, style, non-prop attrs, and native listeners land on the single root element.
      const rootElements = [...fragment.childNodes].filter((node) => node.nodeType === 1);
      const nativeListeners = listeners.filter((l) => l.raw && (!declaredEvents || !declaredEvents.includes(l.norm)));

      if (rootElements.length === 1) {
        const root = rootElements[0];
        if (def.passAttrs !== false) applyFallthrough(root, attrs, 'a' + instance.uid);
        nativeListeners.forEach((l) => bindEvent(root, l.raw, l.expr, parentScope));
        if (showExpr) bindShow(root, showExpr, parentScope);
      } else if (rootElements.length > 1 && def.passAttrs !== false && Object.keys(toRaw(attrs)).length) {
        warn('Extraneous non-props attributes were passed to a component with multiple root nodes.');
      }
      return fragment;
    };

    const initialFragment = instance.scope.run(() => {
      const prevInstance = currentInstance;
      const prevWaits = setupWaits;
      currentInstance = instance;
      setupWaits = currentWait ? setupDone : null;
      try {
        setupComponent(instance);
      } catch (error) {
        console.error('[Kreft error] while creating component', def.__name || '', error);
      } finally {
        currentInstance = prevInstance;
        setupWaits = prevWaits;
      }
      return setupDone.length ? document.createDocumentFragment() : buildView();
    });

    parent.insertBefore(initialFragment, element);
    parent.insertBefore(end, element);
    element.remove();

    if (refName && parentInst) {
      setRef(parentInst, refName, instance.exposed ? reactive(instance.exposed) : instance.ctx);
    }

    const mountedJob = () => {
      instance.isMounted = true;
      // Run inside the component's scope with currentInstance set so watchers, timers,
      // and `onDestroy` callbacks registered inside `on ready` clean up with this component.
      const prevInstance = currentInstance;
      currentInstance = instance;
      try {
        instance.scope.run(() => {
          instance.hooks.ready.forEach((hookFn) => safeCall(hookFn, instance.ctx));
          if (instance.keep) instance.hooks.show.forEach((hookFn) => safeCall(hookFn, instance.ctx));
        });
      } finally {
        currentInstance = prevInstance;
      }
    };

    if (setupDone.length) {
      const waitCtx = currentWait;
      const keepCtx = currentKeep;
      waitFor(Promise.all(setupDone).then(
        () => {
          if (!instance.scope.active) return;
          const prevWait = currentWait;
          const prevKeep = currentKeep;
          currentWait = waitCtx;
          currentKeep = keepCtx;
          try {
            end.parentNode.insertBefore(instance.scope.run(buildView), end);
            instance.scope.run(() => queuePostJob(mountedJob, start));
          } finally {
            currentWait = prevWait;
            currentKeep = prevKeep;
          }
        },
        () => { /* Handled by the enclosing <kreft-wait>'s k-failed branch. */ }
      ));
      return instance;
    }

    instance.scope.run(() => queuePostJob(mountedJob, start));
    if (start.isConnected) flushPostJobs();
    return instance;
  }

  function applyFallthrough(root, attrs, partId) {
    const appliedKeys = new Set();
    renderEffect(() => {
      const currentKeys = Object.keys(attrs);
      appliedKeys.forEach((key) => {
        if (!currentKeys.includes(key)) {
          root.removeAttribute(key);
          appliedKeys.delete(key);
        }
      });
      setClassPart(root, partId, attrs.class);
      setStylePart(root, partId, attrs.style);
      currentKeys.forEach((key) => {
        if (key === 'class' || key === 'style') return;
        setAttr(root, key, attrs[key]);
        appliedKeys.add(key);
      });
    });
  }

  /* ---------- share / receive / lifecycle (inside init) ---------- */
  function share(key, value) {
    if (!currentInstance) return warn('share() can only be used inside init().');
    currentInstance.provides[key] = value;
  }

  function receive(key, fallback) {
    const instance = currentInstance;
    if (!instance) return warn('receive() can only be used inside init().');
    const provides = instance.parent ? instance.parent.provides : instance.appContext.provides;
    if (key in provides) return provides[key];
    if (arguments.length > 1) return fallback;
    warn(`Nothing was shared with the key "${String(key)}".`);
  }

  /* ---------- borrowing: `receive cart` reads, `receive mut cart` may change ----------
   * As in Rust, where `&cart` lets you read and `&mut cart` lets you change: the component that writes
   * `shared cart = …` owns it, and one that receives it only reads it unless it says `receive mut cart`.
   * When one changes what it received read-only, Kreft says so and makes the change anyway, so apps made
   * before this rule keep working; a later major version will refuse the change.
   */
  // The state made by `shared`, and the component that owns it. Filled by the `shared` helper in runKreft.
  const sharedOwners = new WeakMap();
  // "Component\0key" pairs already warned about, so a list that changes in a loop warns once. Filled by warnBorrowedChange.
  const borrowWarnings = new Set();

  function warnBorrowedChange(borrow) {
    const pair = borrow.component + '\u0000' + borrow.key;
    if (borrowWarnings.has(pair)) return;
    borrowWarnings.add(pair);
    warn(`${borrow.component} changes "${borrow.key}", but it received it read-only (receive ${borrow.key}). ` +
      `Write \`receive mut ${borrow.key}\` to change it, or let ${borrow.owner}, which owns it, do the change ` +
      '(an action it shares). A later major version of Kreft will refuse this change.');
  }

  const isPlainData = (value) => {
    const tag = Object.prototype.toString.call(value);
    return isObject(value) && (tag === '[object Object]' || tag === '[object Array]');
  };

  // Reading goes through to the owner's state (so it stays reactive); a change warns first.
  function borrowedView(value, borrow) {
    if (!isPlainData(value)) return value;
    let view = borrow.views.get(value);
    if (view) return view;
    view = new Proxy(value, {
      get(target, key) {
        const found = Reflect.get(target, key);
        if (typeof key === 'symbol' || key === RAW || key === IS_REACTIVE) return found;
        return borrowedView(found, borrow);
      },
      set(target, key, newValue) {
        warnBorrowedChange(borrow);
        return Reflect.set(target, key, newValue);
      },
      deleteProperty(target, key) {
        warnBorrowedChange(borrow);
        return Reflect.deleteProperty(target, key);
      },
    });
    borrow.views.set(value, view);
    return view;
  }

  // What `receive key` stores: the owner's state, read-only. Anything not made by `shared` is passed as it is.
  function borrowReadOnly(received, key, component) {
    if (!isRef(received) || !sharedOwners.has(received)) return received;
    const borrow = { key, component, owner: sharedOwners.get(received), views: new WeakMap() };
    return computed({
      get: () => borrowedView(received.value, borrow),
      set: (value) => {
        warnBorrowedChange(borrow);
        received.value = value;
      },
    });
  }

  function createLifecycleHook(hookType, label) {
    return (fn) => {
      if (currentInstance) currentInstance.hooks[hookType].push(fn);
      else warn(`${label}() can only be used inside init().`);
    };
  }

  const onReady = createLifecycleHook('ready', 'onReady');
  const onDestroy = createLifecycleHook('destroy', 'onDestroy');
  const onDestroyed = createLifecycleHook('destroyed', 'onDestroyed');
  const onUpdate = createLifecycleHook('update', 'onUpdate');
  const onShow = createLifecycleHook('show', 'onShow'); // Kept page/component becomes visible again.
  const onHide = createLifecycleHook('hide', 'onHide'); // Kept page/component is put away.
  // Modern Vue/composition aliases
  const onMounted = onReady;
  const onUnmounted = onDestroyed;
  const onBeforeUnmount = onDestroy;
  const onUpdated = onUpdate;

  // Auto-cleaning timer helpers to prevent background memory leaks on navigation.
  function useInterval(fn, ms = 1000) {
    const timerId = setInterval(fn, ms);
    if (activeScope) activeScope.addCleanup(() => clearInterval(timerId));
    return () => clearInterval(timerId);
  }

  function useTimeout(fn, ms = 0) {
    const timerId = setTimeout(fn, ms);
    if (activeScope) activeScope.addCleanup(() => clearTimeout(timerId));
    return () => clearTimeout(timerId);
  }

  // Inactivity watchdog for dashboards: tracks user interaction (mouse, touch, keyboard)
  // and redirects to login when the session expires.
  function useInactivityTimer(options = {}) {
    const config = typeof options === 'number' ? { timeout: options } : (options || {});
    const envTimeout = typeof env !== 'undefined' && env && (env.PUBLIC_SESSION_TIMEOUT || env.SESSION_TIMEOUT);
    const timeoutMs = config.timeout != null
      ? config.timeout
      : (envTimeout ? Number(envTimeout) * 60000 : 15 * 60000);
    const envWarning = typeof env !== 'undefined' && env && env.PUBLIC_SESSION_WARNING;
    const warningMs = config.warningTime != null
      ? config.warningTime
      : (envWarning ? Number(envWarning) * 60000 : 0);

    const rawRedirect = String(config.redirect || '/login?reason=inactive');
    // Only allow relative paths starting with a single '/' to prevent open redirects.
    const redirectUrl = /^\/(?!\/)/.test(rawRedirect) ? rawRedirect : '/login?reason=inactive';
    const activityEvents = config.events || ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'];

    let timeoutId = null;
    let warningTimerId = null;

    function reset() {
      if (timeoutId) clearTimeout(timeoutId);
      if (warningTimerId) clearTimeout(warningTimerId);

      if (warningMs > 0 && warningMs < timeoutMs && typeof config.onWarning === 'function') {
        warningTimerId = setTimeout(() => {
          config.onWarning({
            remainingMs: warningMs,
            remainingMinutes: Math.round(warningMs / 60000),
          });
        }, timeoutMs - warningMs);
      }

      timeoutId = setTimeout(() => {
        if (typeof config.onTimeout === 'function') {
          config.onTimeout();
        } else if (typeof window !== 'undefined') {
          if (typeof Kreftjs !== 'undefined' && Kreftjs.currentRouter && Kreftjs.currentRouter()) {
            Kreftjs.currentRouter().go(redirectUrl);
          } else {
            window.location.href = redirectUrl;
          }
        }
      }, timeoutMs);
    }

    function stop() {
      if (timeoutId) clearTimeout(timeoutId);
      if (warningTimerId) clearTimeout(warningTimerId);
      if (typeof window !== 'undefined') {
        activityEvents.forEach((eventName) => window.removeEventListener(eventName, reset, { passive: true }));
      }
    }

    if (typeof window !== 'undefined') {
      activityEvents.forEach((eventName) => window.addEventListener(eventName, reset, { passive: true }));
    }
    reset();

    if (activeScope) activeScope.addCleanup(stop);
    return { reset, stop, timeoutMs };
  }

  /* ---------- ownership: what a component's script starts belongs to the component ----------
   * As in Rust, where a value is dropped when its owner goes out of scope. Inside a `.kreft` script the names below
   * are versions that stop when the component goes away. A timer or a socket left running after its page is gone
   * keeps that page's state in memory (a leak) and keeps working for nobody.
   * `window.setInterval(…)` is still the browser's own, for the rare timer that must outlive its component.
   */
  // `pool` is where a running timer is noted: timer ids and animation frame ids are counted apart, so they can match.
  const OWNED_TIMERS = {
    setTimeout: { pool: 'timers', stop: 'clearTimeout', once: true },
    setInterval: { pool: 'timers', stop: 'clearInterval', once: false },
    requestAnimationFrame: { pool: 'frames', stop: 'cancelAnimationFrame', once: true },
  };
  const OWNED_TIMER_STOPS = { clearTimeout: 'timers', clearInterval: 'timers', cancelAnimationFrame: 'frames' };
  // How each connection or observer is closed, and the event that says it closed by itself.
  const OWNED_CONNECTIONS = {
    WebSocket: { close: 'close', closedEvent: 'close' },
    EventSource: { close: 'close' },
    BroadcastChannel: { close: 'close' },
    Worker: { close: 'terminate' },
    ResizeObserver: { close: 'disconnect' },
    MutationObserver: { close: 'disconnect' },
    IntersectionObserver: { close: 'disconnect' },
  };

  // A name the browser does not have (ResizeObserver on an old phone, WebSocket on the server) is left alone,
  // so the script fails or checks for it exactly as it would without Kreft.
  // Requests: `fetch` and Kreft's `api`. Where its options are in each `api` call: get(url, options), post(url, body, options).
  const API_OPTIONS_AT = { get: 1, delete: 1, head: 1, post: 2, put: 2, patch: 2, request: 2 };

  // A listener on a desktop or phone bridge returns a function that stops it: `kreftDesktop.onMenu(fn)`,
  // `native.on('resume', fn)`, `native.position.watch(fn)`, `native.pushBack(fn)`. Kreft keeps it and calls it.
  const LISTENER_NAME = /^(?:on(?:[A-Z][\w$]*)?|watch|pushBack)$/;
  // `kreftDesktop` is the Electron or Tauri bridge, `native` the phone's (Capacitor), and `Kreftjs.native` the same one.
  const OWNED_BRIDGES = {
    kreftDesktop: () => global.kreftDesktop,
    native: () => Kreftjs.native,
  };

  function isOwnableName(name) {
    if (name === 'Kreftjs' || name === 'Kreft') return true;
    if (hasOwn(OWNED_BRIDGES, name)) return isObject(OWNED_BRIDGES[name]());
    if (name === 'api') return typeof AbortController !== 'undefined';
    if (name === 'fetch') return typeof global.fetch === 'function' && typeof AbortController !== 'undefined';
    const isListed = hasOwn(OWNED_TIMERS, name) || hasOwn(OWNED_TIMER_STOPS, name) || hasOwn(OWNED_CONNECTIONS, name);
    return isListed && typeof global[name] === 'function';
  }

  function createOwner(instance) {
    const owner = {
      instance,
      timers: new Map(), // id -> the name of the function that stops it
      frames: new Map(),
      connections: new Map(), // object -> the name of its close method
      requests: new Set(), // an AbortController for each request still on its way
      stops: new Set(), // the stop function of each bridge listener still listening
      versions: Object.create(null), // name -> this owner's version of it, made on first use
    };
    instance.scope.addCleanup(() => dropOwned(owner));
    return owner;
  }

  function dropOwned(owner) {
    owner.timers.forEach((stopName, id) => global[stopName](id));
    owner.frames.forEach((stopName, id) => global[stopName](id));
    owner.connections.forEach((closeName, connection) => safeCall(() => connection[closeName]()));
    owner.requests.forEach((controller) => controller.abort());
    owner.stops.forEach((stop) => safeCall(stop));
    owner.stops.clear();
    owner.timers.clear();
    owner.frames.clear();
    owner.connections.clear();
    owner.requests.clear();
  }

  function ownerName(owner) {
    const def = owner.instance.def || {};
    return def.__name || def.name || 'A component';
  }

  // Starting something after the component is gone would leave it running with nobody to stop it.
  function isOwnerGone(owner, what) {
    if (owner.instance.scope.active) return false;
    warn(`${ownerName(owner)}: ${what} was called after the component was removed, so it does not start. ` +
      'This usually happens after an `await`: check that the page is still shown before starting more work.');
    return true;
  }

  function ownedTimer(owner, startName) {
    const { pool, stop, once } = OWNED_TIMERS[startName];
    const running = owner[pool];
    return (callback, ...args) => {
      if (isOwnerGone(owner, startName)) return 0;
      let id;
      // A timer that runs once is forgotten when it has run, so a long-lived component does not collect old ids.
      const run = once && isFunction(callback)
        ? (...runArgs) => { running.delete(id); return callback(...runArgs); }
        : callback;
      id = global[startName](run, ...args);
      running.set(id, stop);
      return id;
    };
  }

  function ownedTimerStop(owner, stopName) {
    const running = owner[OWNED_TIMER_STOPS[stopName]];
    return (id) => {
      running.delete(id);
      return global[stopName](id);
    };
  }

  function ownedConnection(owner, className) {
    const NativeClass = global[className];
    const { close, closedEvent } = OWNED_CONNECTIONS[className];
    function OwnedConnection(...args) {
      if (!new.target) throw new TypeError(`${className} needs \`new\`: new ${className}(…)`);
      const connection = new NativeClass(...args);
      if (isOwnerGone(owner, `new ${className}()`)) {
        connection[close]();
        return connection;
      }
      owner.connections.set(connection, close);
      if (closedEvent) connection.addEventListener(closedEvent, () => owner.connections.delete(connection));
      return connection;
    }
    // `socket instanceof WebSocket` and `WebSocket.OPEN` still work.
    OwnedConnection.prototype = NativeClass.prototype;
    Object.setPrototypeOf(OwnedConnection, NativeClass);
    return OwnedConnection;
  }

  // The error a request gets when it was never sent or was cancelled, as `fetch` gives with an aborted signal.
  function cancelledError(what) {
    const message = `${what} was cancelled because its component was removed.`;
    if (typeof DOMException === 'function') return new DOMException(message, 'AbortError');
    const error = new Error(message);
    error.name = 'AbortError';
    return error;
  }

  // A signal for one request: aborted when the component goes away, or when the caller's own signal is.
  // `release` forgets it once the request is over, so a page that asks every few seconds does not collect them.
  function ownedRequestSignal(owner, callerSignal) {
    const controller = new AbortController();
    owner.requests.add(controller);
    const abortWithCaller = () => controller.abort();
    if (callerSignal && callerSignal.aborted) controller.abort();
    else if (callerSignal) callerSignal.addEventListener('abort', abortWithCaller);
    const release = () => {
      owner.requests.delete(controller);
      if (callerSignal) callerSignal.removeEventListener('abort', abortWithCaller);
    };
    return { signal: controller.signal, release };
  }

  function ownedFetch(owner) {
    return (input, init) => {
      if (isOwnerGone(owner, 'fetch')) return Promise.reject(cancelledError('fetch'));
      const callerSignal = (init && init.signal) || (input && input.signal) || null;
      const request = ownedRequestSignal(owner, callerSignal);
      const response = global.fetch(input, { ...init, signal: request.signal });
      response.then(request.release, request.release);
      return response;
    };
  }

  // The app's `api`, with each request owned by the component. Everything else (setup, before, config …) is the
  // app's own, so a token set with api.setup() after login is used here too.
  function ownedApi(owner) {
    const owned = Object.create(api);
    Object.keys(API_OPTIONS_AT).forEach((method) => {
      owned[method] = (...args) => {
        if (isOwnerGone(owner, `api.${method}`)) return Promise.reject(cancelledError(`api.${method}`));
        const at = API_OPTIONS_AT[method];
        const options = args[at] || {};
        const request = ownedRequestSignal(owner, options.signal);
        args[at] = { ...options, signal: request.signal };
        const response = api[method](...args);
        response.then(request.release, request.release);
        return response;
      };
    });
    return owned;
  }

  function ownedListener(owner, bridge, listen, label) {
    return (...args) => {
      if (isOwnerGone(owner, label)) return () => {};
      const stop = listen.apply(bridge, args);
      if (!isFunction(stop)) return stop;
      owner.stops.add(stop);
      return () => {
        owner.stops.delete(stop);
        return stop();
      };
    };
  }

  // The bridge as it is, except that its listeners, also in its parts (`native.position.watch`), belong to the owner.
  // A Proxy over an empty object: Electron gives the page a frozen bridge, whose own functions cannot be replaced.
  function ownedBridge(owner, bridge, label) {
    const versions = new Map();
    return new Proxy({}, {
      get(_, key) {
        const value = bridge[key];
        if (typeof key !== 'string') return value;
        if (versions.has(key)) return versions.get(key);
        let version;
        if (isFunction(value) && LISTENER_NAME.test(key)) version = ownedListener(owner, bridge, value, `${label}.${key}`);
        else if (isPlainData(value) && !isArray(value)) version = ownedBridge(owner, value, `${label}.${key}`);
        else return value;
        versions.set(key, version);
        return version;
      },
      has: (_, key) => key in bridge,
    });
  }

  // `Kreftjs` in a script: the runtime, with its `api` and `native` owned like the bare names.
  function ownedRuntime(owner) {
    return new Proxy({}, {
      get(_, key) {
        if ((key === 'api' || key === 'native') && isOwnableName(key)) return ownedVersion(owner, key);
        return Kreftjs[key];
      },
      has: (_, key) => key in Kreftjs,
      set(_, key, value) {
        Kreftjs[key] = value;
        return true;
      },
    });
  }

  function ownedVersion(owner, name) {
    if (owner.versions[name]) return owner.versions[name];
    let version;
    if (name === 'Kreftjs' || name === 'Kreft') version = ownedRuntime(owner);
    else if (hasOwn(OWNED_BRIDGES, name)) version = ownedBridge(owner, OWNED_BRIDGES[name](), name);
    else if (name === 'fetch') version = ownedFetch(owner);
    else if (name === 'api') version = ownedApi(owner);
    else if (hasOwn(OWNED_TIMERS, name)) version = ownedTimer(owner, name);
    else if (hasOwn(OWNED_TIMER_STOPS, name)) version = ownedTimerStop(owner, name);
    else version = ownedConnection(owner, name);
    owner.versions[name] = version;
    return version;
  }

  /* ---------- the leak finder (kreft dev only) ----------
   * Code outside a `.kreft` script (an imported .js file, a library) still uses the browser's own timers and
   * listeners. While `kreft dev` runs, Kreft notes the window and document listeners and the intervals that are
   * added while a component is being set up. If they are still there after the component is removed, it says
   * which component, what is still running and how to stop it. A built app never runs any of this.
   */
  // Changed only by the leak finder functions below.
  const leakFinder = {
    installed: false,
    held: new Map(), // component instance -> Set of what it started and has not stopped yet
    found: [], // what removed components left running, for Kreftjs.leaks()
  };
  const LEAKS_KEPT = 200;

  function installLeakFinder() {
    if (leakFinder.installed || typeof window === 'undefined' || typeof document === 'undefined') return;
    leakFinder.installed = true;
    watchListeners(window, 'window');
    watchListeners(document, 'document');
    watchIntervals();
  }

  function heldBy(instance) {
    let records = leakFinder.held.get(instance);
    if (!records) {
      records = new Set();
      leakFinder.held.set(instance, records);
    }
    return records;
  }

  function forgetHeld(matches) {
    leakFinder.held.forEach((records) => {
      records.forEach((record) => {
        if (matches(record)) records.delete(record);
      });
    });
  }

  const captureOf = (options) => (isObject(options) ? !!options.capture : !!options);

  function watchListeners(target, targetName) {
    const add = target.addEventListener;
    const remove = target.removeEventListener;
    target.addEventListener = function (type, listener, options) {
      add.call(target, type, listener, options);
      // A `once` listener removes itself, and one with a `signal` is removed by whoever holds the signal.
      if (!currentInstance || !listener) return;
      if (isObject(options) && (options.once || options.signal)) return;
      heldBy(currentInstance).add({ kind: 'listener', targetName, type, listener, capture: captureOf(options) });
    };
    target.removeEventListener = function (type, listener, options) {
      remove.call(target, type, listener, options);
      const capture = captureOf(options);
      forgetHeld((record) => record.kind === 'listener' && record.targetName === targetName &&
        record.type === type && record.listener === listener && record.capture === capture);
    };
  }

  function watchIntervals() {
    const start = global.setInterval;
    const clearByName = (stopName) => {
      const stop = global[stopName];
      // clearTimeout stops an interval too, so both are watched.
      global[stopName] = function (id) {
        forgetHeld((record) => record.kind === 'interval' && record.id === id);
        return stop.call(global, id);
      };
    };
    global.setInterval = function (...args) {
      const id = start.apply(global, args);
      if (currentInstance) heldBy(currentInstance).add({ kind: 'interval', id });
      return id;
    };
    clearByName('clearInterval');
    clearByName('clearTimeout');
  }

  function describeHeld(record) {
    if (record.kind === 'interval') return 'an interval (setInterval) that still repeats';
    return `a "${record.type}" listener on ${record.targetName}`;
  }

  // Runs once the component's own clean-up is over, so what it stopped on the way out is not reported.
  function reportLeaks(instance) {
    const records = leakFinder.held.get(instance);
    leakFinder.held.delete(instance);
    if (!records || !records.size) return;
    const def = instance.def || {};
    const component = def.__name || def.name || 'A component';
    const running = [...records].map(describeHeld);
    running.forEach((what) => leakFinder.found.push({ component, what }));
    if (leakFinder.found.length > LEAKS_KEPT) leakFinder.found.splice(0, leakFinder.found.length - LEAKS_KEPT);
    warn(`${component} was removed, but it left this running:\n  - ${running.join('\n  - ')}\n` +
      'Stop it in `on destroy { … }`, or start it in the component\'s .kreft script, where Kreft stops it for you.');
  }

  const leaks = () => leakFinder.found.map((leak) => ({ ...leak }));

  /* ================================================================
   * Where an app may run
   *   kreft build --target electron | tauri | desktop | mobile | harmony | tv | extension   writes the target into the built
   *   kreftjs.js (electron:build, tauri:build, mobile:build, harmony:build and extension:build do it for you). Such an app starts only inside its own
   *   shell; in a plain web browser it shows a page that says what it is for, and the app is not mounted.
   *   A web build (the default) and kreftjs.js used without kreft build run anywhere, as before.
   *   kreft dev for a shell (electron:dev, tauri:dev, mobile:dev, or kreft dev --target …) still runs in a browser,
   *   under a notice: the developer can work in the browser, and only the built app is strict.
   * ================================================================ */
  const BUILD_TARGET = ''; // kreft build writes the build's target here: keep this line as it is

  const TARGET_SHELLS = {
    web: null,
    electron: ['electron'],
    tauri: ['tauri'],
    desktop: ['electron', 'tauri'],
    mobile: ['capacitor'],
    harmony: ['harmony'],
    tv: ['capacitor', 'webos', 'tizen'],
    extension: ['extension'],
  };

  const TARGET_KIND = {
    electron: 'desktop',
    tauri: 'desktop',
    desktop: 'desktop',
    mobile: 'mobile',
    harmony: 'harmony',
    tv: 'tv',
    extension: 'extension',
  };

  const TARGET_TEXT = {
    en: {
      desktop: ['This is a desktop app', 'It runs on macOS, Windows and Linux, not in a web browser. Open the app installed on your computer.'],
      mobile: ['This is a phone app', 'It runs on iOS and Android, not in a web browser. Open the app on your phone.'],
      harmony: ['This is a HarmonyOS app', 'It runs on HarmonyOS devices, not in a web browser. Open the app on your device.'],
      tv: ['This is a TV app', 'It runs on a TV, not in a web browser. Open the app on your TV.'],
      extension: ['This is a browser extension', 'It runs inside Chrome, Edge or Firefox once it is installed, not as a web page. Open it from the browser\'s toolbar.'],
      names: { desktop: 'the desktop', mobile: 'phones', harmony: 'HarmonyOS', tv: 'TV', extension: 'a browser extension' },
      dev: (kind) => `Development preview: this app is made for ${kind}. In a web browser it runs only in kreft dev; the built app will not start in a browser.`,
      close: 'Close',
    },
    ar: {
      desktop: ['هذا تطبيق لسطح المكتب', 'يعمل على macOS وWindows وLinux، ولا يعمل في متصفح الويب. افتح التطبيق المثبَّت على جهازك.'],
      mobile: ['هذا تطبيق للهاتف', 'يعمل على iOS وAndroid، ولا يعمل في متصفح الويب. افتح التطبيق من هاتفك.'],
      harmony: ['هذا تطبيق HarmonyOS', 'يعمل على أجهزة HarmonyOS، ولا يعمل في متصفح الويب. افتح التطبيق من جهازك.'],
      tv: ['هذا تطبيق للتلفاز', 'يعمل على التلفاز، ولا يعمل في متصفح الويب. افتح التطبيق من التلفاز.'],
      extension: ['هذه إضافة للمتصفح', 'تعمل داخل Chrome أو Edge أو Firefox بعد تثبيتها، لا كصفحة ويب. افتحها من شريط أدوات المتصفح.'],
      names: { desktop: 'سطح المكتب', mobile: 'الهاتف', harmony: 'HarmonyOS', tv: 'التلفاز', extension: 'إضافة للمتصفح' },
      dev: (kind) => `معاينة أثناء التطوير: هذا التطبيق مصنوع لـ${kind}. يعمل في المتصفح مع kreft dev فقط، والنسخة المبنية لن تعمل في المتصفح.`,
      close: 'إغلاق',
    },
  };

  // Returns the native shell hosting this page, or null when running in a plain browser.
  function detectShell() {
    if (typeof window === 'undefined') return null;
    const win = window;
    const userAgent = (typeof navigator !== 'undefined' && navigator.userAgent) || '';

    // Check Tauri before Electron because Tauri also exposes `window.kreftDesktop`.
    if (win.__TAURI_INTERNALS__ || win.__TAURI__) return 'tauri';
    if (win.kreftDesktop || win.__KREFT_ELECTRON__ || (win.process && win.process.type === 'renderer') || /\bElectron\//.test(userAgent)) {
      return 'electron';
    }
    try {
      if (win.Capacitor && typeof win.Capacitor.isNativePlatform === 'function' && win.Capacitor.isNativePlatform()) {
        return 'capacitor';
      }
    } catch (_) {
      // Not running inside the native Capacitor bridge.
    }
    // HarmonyOS loads local bundle files via `resource://rawfile/index.html`.
    if (win.__KREFT_HARMONY__ || (win.location && win.location.protocol === 'resource:')) return 'harmony';
    // A browser extension's pages load from its own files: chrome-extension:// in Chrome and Edge, moz-extension:// in
    // Firefox, safari-web-extension:// in Safari.
    if (win.location && /^(chrome|moz|safari-web)-extension:$/.test(win.location.protocol)) return 'extension';
    if (win.webOS || win.PalmSystem) return 'webos';
    if (win.tizen) return 'tizen';
    return null;
  }

  // Returns the target written by `kreft build`, or the dev-server target hint in `kreft dev`.
  function appTarget() {
    if (BUILD_TARGET) {
      return { target: hasOwn(TARGET_SHELLS, BUILD_TARGET) ? BUILD_TARGET : 'web', dev: false };
    }
    const devHint = typeof window !== 'undefined' && window.__KREFT_TARGET__;
    const targetName = devHint && typeof devHint.target === 'string' && hasOwn(TARGET_SHELLS, devHint.target)
      ? devHint.target
      : 'web';
    return { target: targetName, dev: targetName !== 'web' };
  }

  // Returns null if the app is allowed to run here; otherwise `{ target, dev }`.
  function targetCheck() {
    const { target, dev } = appTarget();
    const allowedShells = TARGET_SHELLS[target];
    if (!allowedShells) return null;
    const currentShell = detectShell();
    return currentShell && allowedShells.includes(currentShell) ? null : { target, dev };
  }

  function targetText() {
    const lang = String((typeof document !== 'undefined' && document.documentElement && document.documentElement.lang) || '').toLowerCase();
    return lang.startsWith('ar') ? ['ar', TARGET_TEXT.ar] : ['en', TARGET_TEXT.en];
  }

  let targetPageShown = false;
  let targetNoticeShown = false;

  // Renders a safe explanatory page when a native-only build is opened in a plain web browser.
  function showNotInBrowser(check) {
    if (typeof document === 'undefined') return;
    const renderNoticePage = () => {
      if (targetPageShown || !document.body) return;
      targetPageShown = true;

      const [lang, copy] = targetText();
      const [title, message] = copy[TARGET_KIND[check.target]];

      const page = document.createElement('main');
      page.setAttribute('data-kreft-not-in-browser', check.target);
      page.setAttribute('lang', lang);
      page.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
      page.style.cssText = 'color-scheme:light dark;min-height:100vh;box-sizing:border-box;margin:0;padding:24px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center;font:16px/1.6 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:Canvas;color:CanvasText';

      const heading = document.createElement('h1');
      heading.textContent = title;
      heading.style.cssText = 'margin:0;font-size:1.6rem';

      const body = document.createElement('p');
      body.textContent = message;
      body.style.cssText = 'margin:0;max-width:34rem;opacity:.75';

      page.appendChild(heading);
      page.appendChild(body);
      while (document.body.firstChild) document.body.removeChild(document.body.firstChild);
      document.body.style.margin = '0';
      document.body.appendChild(page);
    };

    if (document.body) renderNoticePage();
    else document.addEventListener('DOMContentLoaded', renderNoticePage);
  }

  // In `kreft dev`, allow browser previewing of native-target apps under a dismissible warning bar.
  function showDevTargetNotice(check) {
    if (targetNoticeShown || typeof document === 'undefined' || !document.body) return;
    targetNoticeShown = true;

    const [lang, copy] = targetText();
    const bar = document.createElement('div');
    bar.setAttribute('data-kreft-dev-target', check.target);
    bar.setAttribute('role', 'status');
    bar.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483000;display:flex;gap:12px;align-items:center;padding:10px 14px;border-radius:10px;background:#3b2f00;color:#ffe9a8;font:13px/1.45 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.25)';

    const label = document.createElement('span');
    label.textContent = copy.dev(copy.names[TARGET_KIND[check.target]]);
    label.style.cssText = 'flex:1';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', copy.close);
    closeBtn.style.cssText = 'border:0;background:transparent;color:inherit;font-size:18px;line-height:1;cursor:pointer;padding:2px 6px';
    closeBtn.addEventListener('click', () => bar.remove());

    bar.appendChild(label);
    bar.appendChild(closeBtn);
    document.body.appendChild(bar);
  }

  // Enforce native-only builds as soon as the DOM is ready, even if app code never calls mount().
  if (BUILD_TARGET && BUILD_TARGET !== 'web' && typeof document !== 'undefined') {
    const checkEarly = () => {
      const result = targetCheck();
      if (result && !result.dev) showNotInBrowser(result);
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', checkEarly);
    } else {
      checkEarly();
    }
  }

  /* ================================================================
   * Kreftjs.app — create an application
   * ================================================================ */
  let renderingString = false; // True during Kreftjs.render() into a detached element.

  function createApp(rootComponent = {}, rootProps) {
    const context = {
      components: Object.create(null),
      componentDirs: [],
      directives: Object.create(null),
      provides: Object.create(null),
      config: { globals: {} },
    };

    let appScope = null;
    let container = null;
    let rootInstance = null;

    const app = {
      version: VERSION,
      globals: context.config.globals,

      component(name, def) {
        if (!def) return context.components[normKey(name)];
        if (isObject(def) && !def.__label && !def.__loader) def.__label = name; // Shown in DevTools.
        context.components[normKey(name)] = def;
        compVersion++;
        return app;
      },

      components(prefix, dir) {
        const normalizedPrefix = normKey(prefix || '');
        const normalizedDir = String(dir || '').replace(/\/+$/, '') + '/';
        const alreadyAdded = context.componentDirs.some(
          (entry) => entry.prefix === normalizedPrefix && entry.dir === normalizedDir
        );
        if (!alreadyAdded) {
          context.componentDirs.push({ prefix: normalizedPrefix, dir: normalizedDir });
          compVersion++;
        }
        return app;
      },

      directive(name, def) {
        if (!def) return context.directives[normKey(name)];
        context.directives[normKey(name)] = def;
        return app;
      },

      share(key, value) {
        context.provides[key] = value;
        return app;
      },

      use(plugin, ...options) {
        const installer = isFunction(plugin) ? plugin : plugin.install;
        installer(app, ...options);
        return app;
      },

      mount(target) {
        const check = renderingString ? null : targetCheck();
        if (check && !check.dev) {
          showNotInBrowser(check);
          if (typeof console !== 'undefined') {
            console.warn(`[Kreft] This app is built for "${check.target}" and does not start in a web browser.`);
          }
          return undefined;
        }

        container = typeof target === 'string' ? document.querySelector(target) : target;
        if (!container) return warn(`Failed to mount app: "${target}" not found.`);
        if (rootInstance) return warn('App has already been mounted.');
        if (check) showDevTargetNotice(check);

        let def = rootComponent;
        let source = container.innerHTML;

        // Prerendered / SSR pages store their original uncompiled template inside a hidden <template>.
        if (container.hasAttribute('data-kreft-ssg')) {
          const ssgSource = document.querySelector('template[data-kreft-ssg-source]');
          source = ssgSource ? ssgSource.innerHTML : '';
          container.removeAttribute('data-kreft-ssg');
          container.removeAttribute('data-kreft-ssr');
        }

        if (typeof def !== 'string') {
          // Copy property descriptors so getters stay getters (compiled as derived/computed values).
          def = Object.defineProperties({}, Object.getOwnPropertyDescriptors(rootComponent));
          if (!def.template) def.template = source;
        }

        container.removeAttribute('k-cloak');
        container.removeAttribute('s-cloak');
        container.innerHTML = '';

        const placeholder = document.createElement('div');
        container.appendChild(placeholder);

        appScope = new EffectScope(true);
        appScope.run(() => {
          rootInstance = mountComponent(placeholder, def, null, null, { appContext: context, props: rootProps });
        });
        flushPostJobs();

        if (!rootInstance) return undefined; // Async root component mounts once its file arrives.
        return rootInstance.exposed ? reactive(rootInstance.exposed) : rootInstance.ctx;
      },

      unmount() {
        if (appScope) appScope.stop();
        if (container) container.innerHTML = '';
        rootInstance = null;
      },
    };

    return app;
  }

  /* ================================================================
   * state & shared stores — no .value, getters are derived values
   *   const cart = Kreftjs.store({
   *     items: [],
   *     get total() { return this.items.reduce((s, i) => s + i.price, 0) },
   *     add(item) { this.items.push(item) },
   *   })
   * ================================================================ */
  function state(obj = {}) {
    if (isArray(obj) || isReactive(obj)) return reactive(obj);
    const raw = {};
    const proxy = reactive(raw);
    for (const key of Object.keys(obj)) {
      const descriptor = Object.getOwnPropertyDescriptor(obj, key);
      if (descriptor.get) {
        raw[key] = computed({
          get: () => descriptor.get.call(proxy),
          set: descriptor.set ? (val) => descriptor.set.call(proxy, val) : undefined,
        });
      } else if (isFunction(descriptor.value)) {
        raw[key] = descriptor.value.bind(proxy);
      } else {
        raw[key] = descriptor.value;
      }
    }
    return proxy;
  }

  // Named stores: `Kreftjs.store('cart', { ... })` once, then `Kreftjs.store('cart')` or `$store.cart`.
  // Pass `{ saved: true }` to persist data keys in localStorage across reloads.
  const stores = reactive({});

  function store(name, obj, options = {}) {
    if (typeof name !== 'string') return state(name);
    if (obj !== undefined) {
      stores[name] = isReactive(obj) ? obj : state(obj);
      addStoreTools(stores[name], name);
      if (options.saved) {
        const fields = options.saved === true ? dataKeys(obj) : [].concat(options.saved);
        keepFields(stores[name], fields, 'store.' + name);
      }
    } else if (!(name in toRaw(stores))) {
      warn(`Store "${name}" does not exist yet.`);
    }
    return stores[name];
  }

  // Every store gets non-enumerable `$reset()`, `$patch()`, and `$watch()` helpers.
  const storeLog = [];

  function addStoreTools(storeProxy, name) {
    const raw = toRaw(storeProxy);
    if (hasOwn(raw, '$reset')) return;

    const fields = dataKeys(storeProxy);
    const initialSnapshot = cloneState(Object.fromEntries(fields.map((key) => [key, raw[key]])));
    const defineHidden = (key, value) => {
      Object.defineProperty(raw, key, { value, enumerable: false, configurable: true });
    };

    defineHidden('$name', name);
    defineHidden('$reset', () => {
      const fresh = cloneState(initialSnapshot);
      fields.forEach((key) => { storeProxy[key] = fresh[key]; });
    });
    defineHidden('$patch', (change) => {
      if (isFunction(change)) change(storeProxy);
      else if (isObject(change)) Object.keys(change).forEach((key) => { storeProxy[key] = change[key]; });
    });
    defineHidden('$watch', (fn) =>
      doWatch(() => Object.fromEntries(fields.map((key) => [key, storeProxy[key]])), (now) => fn(now, storeProxy), { deep: true })
    );

    // Wrap action methods so dev mode logs store mutations to the DevTools timeline.
    for (const key of Object.keys(raw)) {
      if (!isFunction(raw[key]) || key[0] === '$') continue;
      const originalFn = raw[key];
      raw[key] = function wrappedStoreAction(...args) {
        if (devMode()) {
          storeLog.push({ store: name, action: key, args, at: Date.now() });
          if (storeLog.length > 200) storeLog.shift();
        }
        return originalFn.apply(this, args);
      };
    }
  }

  // Returns plain data property names (excluding getters, functions, and refs).
  function dataKeys(obj) {
    const raw = isReactive(obj) ? toRaw(obj) : obj;
    return Object.keys(raw).filter((key) => {
      const descriptor = Object.getOwnPropertyDescriptor(raw, key);
      return !descriptor.get && !isFunction(descriptor.value) && !isRef(descriptor.value);
    });
  }

  /* ================================================================
   * Saved data, session data, URL query state & everyday browser helpers
   *   .kreft:  saved todos = []                     (localStorage, key: "<Component>.todos")
   *            saved theme = 'dark' as 'settings.theme'
   *            session step = 1                     (sessionStorage, tab-scoped)
   *            session draft = '' as 'order.draft'
   *            query search = ''                    (synced with ?search= in the URL)
   *            query category = 'All' as 'cat'
   *   JS:      Kreftjs.saved / session / query / storage / sessionStorage
   *            Kreftjs.toggle / copy / online / media
   * Values are stored as JSON under "kreft:<key>". localStorage changes sync across tabs.
   * ================================================================ */
  const STORAGE_PREFIX = 'kreft:';

  function getWebStorage(kind) {
    try {
      return typeof globalThis[kind] !== 'undefined' ? globalThis[kind] : null;
    } catch (_) {
      // Storage may throw in private browsing or sandboxed iframes.
      return null;
    }
  }

  function makeWebStorage(kind) {
    return {
      has(key) {
        const storeObj = getWebStorage(kind);
        try {
          return !!storeObj && storeObj.getItem(STORAGE_PREFIX + key) !== null;
        } catch (_) {
          return false;
        }
      },

      get(key, fallback) {
        const storeObj = getWebStorage(kind);
        try {
          const raw = storeObj && storeObj.getItem(STORAGE_PREFIX + key);
          return raw == null ? fallback : JSON.parse(raw);
        } catch (_) {
          return fallback;
        }
      },

      set(key, value) {
        const storeObj = getWebStorage(kind);
        if (!storeObj) return;
        try {
          storeObj.setItem(STORAGE_PREFIX + key, JSON.stringify(value === undefined ? null : value));
        } catch (error) {
          warn(`Could not save "${key}" (storage full or blocked):`, error.message);
        }
      },

      remove(key) {
        const storeObj = getWebStorage(kind);
        try {
          if (storeObj) storeObj.removeItem(STORAGE_PREFIX + key);
        } catch (_) {
          // Storage blocked.
        }
      },

      // Removes only keys created by Kreft, leaving unrelated app keys untouched.
      clear() {
        const storeObj = getWebStorage(kind);
        if (!storeObj) return;
        try {
          Object.keys(storeObj)
            .filter((key) => key.startsWith(STORAGE_PREFIX))
            .forEach((key) => storeObj.removeItem(key));
        } catch (_) {
          // Storage blocked.
        }
      },

      keys() {
        const storeObj = getWebStorage(kind);
        try {
          if (!storeObj) return [];
          return Object.keys(storeObj)
            .filter((key) => key.startsWith(STORAGE_PREFIX))
            .map((key) => key.slice(STORAGE_PREFIX.length));
        } catch (_) {
          return [];
        }
      },
    };
  }

  const storage = makeWebStorage('localStorage');
  const sessionStore = makeWebStorage('sessionStorage');

  // Read a stored value safely, falling back to `fallback` if corrupt or wrong shape (e.g. array expected).
  function readStoredValue(storeApi, key, fallback) {
    if (!storeApi.has(key)) return fallback;
    const loaded = storeApi.get(key, fallback);
    if (loaded === undefined) return fallback;
    if (isArray(fallback) && !isArray(loaded)) return fallback;
    return loaded;
  }

  // Persist `get()` deeply whenever it changes; optionally sync changes coming from other tabs.
  function keepStored(get, set, key, storeApi, syncTabs) {
    doWatch(get, (value) => storeApi.set(key, value), { deep: true });
    if (!syncTabs || typeof window === 'undefined' || !window.addEventListener) return;

    const onStorage = (event) => {
      if (event.key !== STORAGE_PREFIX + key || event.newValue == null) return;
      try {
        set(JSON.parse(event.newValue));
      } catch (_) {
        // Ignore non-JSON values written externally.
      }
    };
    window.addEventListener('storage', onStorage);
    onScopeDispose(() => window.removeEventListener('storage', onStorage));
  }

  function keepSaved(get, set, key) {
    keepStored(get, set, key, storage, true);
  }

  function keepSession(get, set, key) {
    keepStored(get, set, key, sessionStore, false);
  }

  // Persist multiple fields of one reactive object together under a single storage key.
  function keepFields(obj, fields, key) {
    const stored = storage.get(key);
    if (isObject(stored)) {
      fields.forEach((field) => {
        if (hasOwn(stored, field)) obj[field] = stored[field];
      });
    }
    keepSaved(
      () => Object.fromEntries(fields.map((field) => [field, obj[field]])),
      (nextValues) => {
        if (!isObject(nextValues)) return;
        fields.forEach((field) => {
          if (hasOwn(nextValues, field)) obj[field] = nextValues[field];
        });
      },
      key
    );
  }

  function saved(key, initial) {
    const fallback = isFunction(initial) ? initial() : initial;
    const signal = ref(readStoredValue(storage, key, fallback));
    keepSaved(() => signal.value, (value) => { signal.value = value; }, key);
    return signal;
  }

  function session(key, initial) {
    const fallback = isFunction(initial) ? initial() : initial;
    const signal = ref(readStoredValue(sessionStore, key, fallback));
    keepSession(() => signal.value, (value) => { signal.value = value; }, key);
    return signal;
  }

  /* ---------- Secrets (`secure token = ''`, `secure.get / set / delete / has`) ----------
   * On a phone (`kreft expo:build`) these live in the iOS Keychain / Android Keystore. A browser has no
   * such place, so here they are kept in memory only: gone when the page reloads, and never written to
   * localStorage or sessionStorage. The rules for keys and sizes are the phone's, so an app that works
   * in `kreft dev` works on the phone too. For a login on the web, let the server set an httpOnly cookie.
   */
  const SECURE_KEY_RE = /^[A-Za-z0-9._-]+$/;
  const SECURE_MAX_BYTES = 2048;
  const SECURE_WHEN = ['unlocked', 'unlocked-this-device', 'after-first-unlock', 'after-first-unlock-this-device', 'passcode-this-device'];
  // The page's secrets. Changed only by `secure.set / delete` (and so by `secure x = …` state).
  const secureMemory = new Map();
  const secureListeners = new Set();
  let secureWarned = false;

  function warnSecureInMemory() {
    if (secureWarned) return;
    secureWarned = true;
    warn('secure: a browser has no Keychain, so secure values are kept in memory only and are gone when the page '
      + 'reloads. They are never written to localStorage. On a phone (kreft expo:build) they go to the Keychain / '
      + 'Keystore. For a login on the web, let the server set an httpOnly cookie.');
  }

  function checkSecureKey(key) {
    if (typeof key !== 'string' || !key) throw new Error("secure needs a key, like: secure.get('auth.token')");
    if (SECURE_KEY_RE.test(key)) return;
    const suggestion = key.replace(/[^A-Za-z0-9._-]+/g, '-');
    throw new Error(`secure key "${key}" may use only letters, digits, ".", "-" and "_" (the Keychain refuses others). Try "${suggestion}".`);
  }

  // The key of `secure name = …`: the one after `as`, or `<Component>.<name>`. A file name like [slug].kreft
  // makes a key the Keychain refuses; the message then says to give one with `as` (as `kreft expo:build` does).
  function secureStateKey(componentName, name, customKey) {
    if (customKey) return customKey;
    const key = `${componentName}.${name}`;
    if (SECURE_KEY_RE.test(key)) return key;
    const suggestion = key.replace(/[^A-Za-z0-9._-]+/g, '-');
    throw new Error(`secure ${name} is kept under the key "${key}" (the file name and the name), but the Keychain `
      + `accepts only letters, digits, ".", "-" and "_". Give it a key: secure ${name} = … as '${suggestion}'`);
  }

  // The value as the phone stores it (JSON text), refused above the phone's size limit.
  function secureText(key, value) {
    const text = JSON.stringify(value);
    const bytes = new TextEncoder().encode(text).length;
    if (bytes <= SECURE_MAX_BYTES) return text;
    throw new Error(`secure "${key}" is ${bytes} bytes, but the Keychain and the Keystore hold at most ${SECURE_MAX_BYTES} `
      + 'bytes in one item. Keep only the secret here (a token, a key, a PIN) and the rest in `saved`.');
  }

  function checkSecureOptions(opts) {
    if (opts.when != null && !SECURE_WHEN.includes(opts.when)) {
      throw new Error(`secure: "when" is "${opts.when}", but it must be one of: ${SECURE_WHEN.join(', ')}.`);
    }
  }

  // Validates and stores one value; null or undefined removes it. Tells the `secure` states that use the key.
  function writeSecureMemory(key, value, opts = {}) {
    checkSecureKey(key);
    checkSecureOptions(opts);
    if (opts.biometrics) warn(`secure "${key}": a browser cannot ask for Face ID or a fingerprint, so { biometrics: true } has no effect here.`);
    if (value == null) {
      secureMemory.delete(key);
    } else {
      // A copy, as the phone keeps: changing the object afterwards does not change the stored one.
      const copy = JSON.parse(secureText(key, value));
      warnSecureInMemory();
      secureMemory.set(key, copy);
    }
    for (const listener of secureListeners) listener(key);
  }

  // Secrets go in and come out as copies, as on a phone, where they are text in the Keychain. So a change
  // made in place on a `secure` state is seen by its watcher, which checks the size before it is stored.
  function copySecret(value) {
    if (value === undefined) return undefined;
    return JSON.parse(JSON.stringify(value));
  }

  function readSecureMemory(key, fallback) {
    checkSecureKey(key);
    return secureMemory.has(key) ? copySecret(secureMemory.get(key)) : fallback;
  }

  const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // `secure x = …`: write each change, and follow changes made by `secure.set` elsewhere. Setting it to
  // null removes the item, and the value goes back to its default (as on a phone).
  function keepSecure(get, set, key, initial) {
    // 'sync': the value is written during the assignment itself, so `token = data.token` followed by an
    // api call in the same action already sends the new token (the default flush waits for a tick).
    doWatch(get, (value) => {
      if (secureMemory.has(key) ? sameJson(secureMemory.get(key), value) : sameJson(initial(), value)) return;
      try {
        writeSecureMemory(key, value);
      } catch (error) {
        warn(error.message);
      }
    }, { deep: true, flush: 'sync' });
    const onChange = (changedKey) => {
      if (changedKey !== key) return;
      const next = readSecureMemory(key, initial());
      if (!sameJson(next, get())) set(next);
    };
    secureListeners.add(onChange);
    onScopeDispose(() => secureListeners.delete(onChange));
  }

  // The same calls as on a phone, so one `.kreft` file works in both. They return promises, as there.
  const secure = {
    // `opts` matter only on a phone, but are checked here too, so a typo shows up in `kreft dev`.
    get: async (key, fallback = null, opts = {}) => {
      checkSecureOptions(opts);
      return readSecureMemory(key, fallback);
    },
    set: async (key, value, opts = {}) => {
      writeSecureMemory(key, value, opts);
      return value;
    },
    delete: async (key) => {
      writeSecureMemory(key, null);
      return true;
    },
    remove: (key) => secure.delete(key),
    has: async (key, opts = {}) => {
      checkSecureKey(key);
      checkSecureOptions(opts);
      return secureMemory.has(key);
    },
    // false: there is no Keychain here, values are kept in memory only.
    available: async () => false,
    canUseBiometrics: () => false,
  };

  /* ---------- URL query state (`query search = ''`) ---------- */
  function parseQueryValue(raw, fallback) {
    if (raw === null) return fallback;
    if (typeof fallback === 'boolean') return raw === 'true' || raw === '1';
    if (typeof fallback === 'number') {
      const parsed = Number(raw);
      return isNaN(parsed) ? fallback : parsed;
    }
    if (isArray(fallback)) return raw === '' ? [] : raw.split(',');
    return raw;
  }

  function serializeQueryValue(value, fallback) {
    if (value == null || value === '') return null;
    if (isArray(value)) return value.length ? value.join(',') : null;
    if (value === fallback) return null;
    return String(value);
  }

  function readQueryParam(paramName, fallback) {
    if (typeof window === 'undefined' || !window.location) return fallback;
    try {
      const params = new URLSearchParams(window.location.search);
      return parseQueryValue(params.get(paramName), fallback);
    } catch (_) {
      return fallback;
    }
  }

  function writeQueryParam(paramName, value, fallback) {
    if (typeof window === 'undefined' || !window.location || !window.history || !window.history.replaceState) return;
    try {
      const url = new URL(window.location.href);
      const encoded = serializeQueryValue(value, fallback);
      if (encoded === null) url.searchParams.delete(paramName);
      else url.searchParams.set(paramName, encoded);
      if (url.search !== window.location.search) {
        window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
      }
    } catch (_) {
      // Ignore in opaque origins or sandboxed frames where replaceState is disallowed.
    }
  }

  function keepQuery(get, set, paramName, fallback) {
    doWatch(get, (value) => writeQueryParam(paramName, value, fallback), { deep: true });
    if (typeof window === 'undefined' || !window.addEventListener) return;
    const onPop = () => set(readQueryParam(paramName, fallback));
    window.addEventListener('popstate', onPop);
    onScopeDispose(() => window.removeEventListener('popstate', onPop));
  }

  function query(paramName, initial) {
    const fallback = isFunction(initial) ? initial() : initial;
    const signal = ref(readQueryParam(paramName, fallback));
    keepQuery(() => signal.value, (value) => { signal.value = value; }, paramName, fallback);
    return signal;
  }

  /* ---------- Everyday JS helpers (toggle, copy, online, media) ---------- */
  // Add `item` to `list` if missing, or remove it if present. Returns true when added, false when removed.
  function toggle(list, item, key) {
    if (!isArray(list)) return false;
    const index = key != null
      ? list.findIndex((entry) => entry && entry[key] === (item && item[key]))
      : list.indexOf(item);
    if (index >= 0) {
      list.splice(index, 1);
      return false;
    }
    list.push(item);
    return true;
  }

  // Copy plain text to the clipboard with a safe DOM fallback. Never throws; resolves to true on success.
  async function copy(text) {
    const str = asText(text);
    if (typeof navigator !== 'undefined' && navigator.clipboard && isFunction(navigator.clipboard.writeText)) {
      try {
        await navigator.clipboard.writeText(str);
        return true;
      } catch (_) {
        // Fall through to execCommand fallback when clipboard permission is denied or non-HTTPS.
      }
    }
    if (typeof document === 'undefined' || !document.body) return false;
    const textarea = document.createElement('textarea');
    textarea.value = str;
    textarea.setAttribute('readonly', '');
    textarea.style.cssText = 'position:fixed;opacity:0;pointer-events:none;left:-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    let ok = false;
    try {
      ok = Boolean(document.execCommand && document.execCommand('copy'));
    } catch (_) {
      // execCommand not supported.
    }
    document.body.removeChild(textarea);
    return ok;
  }

  // Reactive online/offline state tracking navigator.onLine.
  const onlineRef = ref(typeof navigator === 'undefined' ? true : navigator.onLine !== false);
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('online', () => { onlineRef.value = true; });
    window.addEventListener('offline', () => { onlineRef.value = false; });
  }

  // Reactive boolean signal tracking a CSS media query (auto-cleans on component destroy).
  function media(queryStr) {
    if (typeof window === 'undefined' || !isFunction(window.matchMedia)) return ref(false);
    const mq = window.matchMedia(String(queryStr));
    const matches = ref(Boolean(mq.matches));
    const onChange = (event) => { matches.value = Boolean(event.matches); };
    if (isFunction(mq.addEventListener)) {
      mq.addEventListener('change', onChange);
      onScopeDispose(() => mq.removeEventListener('change', onChange));
    } else if (isFunction(mq.addListener)) {
      mq.addListener(onChange);
      onScopeDispose(() => mq.removeListener(onChange));
    }
    return matches;
  }

  /* ================================================================
   * API client — every HTTP action, JSON in and out
   *   const users = await Kreftjs.api.get('/api/users', { query: { page: 2 } })
   *   await Kreftjs.api.post('/api/users', { name: 'Maxamuud Xussen' })
   *   await Kreftjs.api.put('/api/users/1', user)      .patch(...)   .delete('/api/users/1')
   *   Kreftjs.api.setup({ base: '/api', token: () => Kreftjs.storage.get('token') })
   *   const github = Kreftjs.api.create({ base: 'https://api.github.com' })
   * Auth headers: sends X-CSRF-TOKEN (from <meta name="csrf-token">), X-XSRF-TOKEN (cookie),
   * X-Requested-With and Accept: application/json. A failed request throws an ApiError
   * with .status, .data and .errors (validation errors).
   * ================================================================ */
  class ApiError extends Error {
    constructor(message, status, data, response) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.data = data;
      this.errors = (data && data.errors) || null;
      this.response = response || null;
    }
  }

  function isBodyAsIs(body) {
    return typeof body === 'string' ||
      (typeof FormData !== 'undefined' && body instanceof FormData) ||
      (typeof Blob !== 'undefined' && body instanceof Blob) ||
      (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) ||
      (typeof ArrayBuffer !== 'undefined' && (body instanceof ArrayBuffer || ArrayBuffer.isView(body)));
  }

  function joinUrl(base, url) {
    if (!base || /^[a-z][a-z0-9+.-]*:\/\//i.test(url)) return url;
    return base.replace(/\/+$/, '') + '/' + String(url).replace(/^\/+/, '');
  }

  // SSR/prerendered pages embed prefetched GET responses in `<script id="kreft-data">`.
  // The first matching GET in the browser consumes that cached payload once.
  let serverData = null;
  let apiInflight = 0;

  function takeServerData(key) {
    if (serverData === null) {
      serverData = {};
      const scriptEl = typeof document !== 'undefined' && document.getElementById && document.getElementById('kreft-data');
      if (scriptEl) {
        try {
          serverData = JSON.parse(scriptEl.textContent) || {};
        } catch (_) {
          serverData = {};
        }
        if (scriptEl.parentNode) scriptEl.parentNode.removeChild(scriptEl);
      }
    }
    if (!Object.prototype.hasOwnProperty.call(serverData, key)) return null;
    const hit = serverData[key];
    delete serverData[key];
    return hit;
  }

  function buildApiHeaders(method, fullUrl, options, body) {
    // Auth headers and tokens are sent only to this site's origin or this client's configured `base`,
    // never to third-party URLs (prevents token leaks and unnecessary CORS preflights).
    let sameOrigin = true;
    let baseOrigin = false;
    try {
      const baseURI = (typeof document !== 'undefined' && document.baseURI) ||
        (typeof location !== 'undefined' && location.href) ||
        'http://localhost/';
      const targetOrigin = new URL(fullUrl, baseURI).origin;
      sameOrigin = typeof location === 'undefined' || targetOrigin === location.origin;
      if (options.base && /^https?:\/\//i.test(options.base)) {
        baseOrigin = targetOrigin === new URL(options.base, baseURI).origin;
      }
    } catch (_) {
      sameOrigin = false;
    }

    const trusted = sameOrigin || baseOrigin;
    const headers = { Accept: 'application/json' };
    if (sameOrigin) headers['X-Requested-With'] = 'XMLHttpRequest';

    if (sameOrigin && method !== 'GET' && method !== 'HEAD' && typeof document !== 'undefined') {
      const csrfMeta = document.querySelector('meta[name="csrf-token"]');
      if (csrfMeta) headers['X-CSRF-TOKEN'] = csrfMeta.getAttribute('content');
      const xsrfMatch = (document.cookie || '').match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
      if (xsrfMatch) headers['X-XSRF-TOKEN'] = decodeURIComponent(xsrfMatch[1]);
    }

    // Allows `broadcast(...).toOthers(req)` on the server to exclude this browser tab.
    if (sameOrigin && currentSocketId) headers['X-Socket-ID'] = currentSocketId;

    const token = options.resolvedToken;
    if (token && trusted) headers.Authorization = 'Bearer ' + token;

    let payload = body;
    if (body != null && !isBodyAsIs(body)) {
      payload = JSON.stringify(body);
      headers['Content-Type'] = 'application/json';
    }
    Object.assign(headers, options.headers);

    return { headers, payload, sameOrigin };
  }

  // `token` is a value or a function, which may return a promise (`() => secure.get('auth.token')`);
  // `secureToken: 'auth.token'` reads it from `secure` before each request.
  async function apiToken(options) {
    let token;
    if (options.secureToken) token = await secure.get(options.secureToken);
    else token = await (isFunction(options.token) ? options.token() : options.token);
    if (token == null || token === '') return null;
    if (typeof token === 'string' || typeof token === 'number') return String(token);
    const from = options.secureToken ? `secure "${options.secureToken}"` : 'the api token';
    throw new ApiError(`${from} holds ${isArray(token) ? 'a list' : 'an object'}, not the token text. `
      + "Save the token itself, like: secure.set('auth.token', data.token)", 0, null);
  }

  function createApi(defaults = {}) {
    let config = { base: '', headers: {}, timeout: 30000, credentials: 'same-origin', ...defaults };
    const hooks = { before: [], after: [], error: [] };

    const addHook = (type) => (fn) => {
      hooks[type].push(fn);
      return () => hooks[type].splice(hooks[type].indexOf(fn), 1);
    };

    async function runAfterHooks(result, response) {
      for (const hookFn of hooks.after) {
        const transformed = await hookFn(result, response);
        if (transformed !== undefined) result = transformed;
      }
      return result;
    }

    // What cancels a request: its `timeout`, its `signal`, or the component that started it going away.
    // Made before the first `await`, because only then does `activeScope` still name that component.
    function startRequestController(options) {
      const cancel = { controller: null, timer: null, timedOut: false, release: () => {} };
      if (typeof AbortController === 'undefined') return cancel;
      const controller = new AbortController();
      cancel.controller = controller;
      if (options.timeout) {
        cancel.timer = setTimeout(() => {
          cancel.timedOut = true;
          controller.abort();
        }, options.timeout);
      }
      if (options.signal) {
        if (options.signal.aborted) controller.abort();
        else options.signal.addEventListener('abort', () => controller.abort());
      }
      // Taken back when the request is over, so a page that asks every few seconds does not collect them.
      const scope = activeScope;
      if (scope) {
        const abortWithComponent = () => controller.abort();
        scope.addCleanup(abortWithComponent);
        cancel.release = () => {
          scope.removeCleanup(abortWithComponent);
        };
      }
      return cancel;
    }

    async function failRequest(error) {
      for (const errorHook of hooks.error) {
        try {
          await errorHook(error);
        } catch (_) {
          // An error hook must not swallow the original request error.
        }
      }
      throw error;
    }

    async function request(method, url, body, opts = {}) {
      const options = { ...config, ...opts, headers: { ...config.headers, ...(opts.headers || {}) } };
      let fullUrl = joinUrl(options.base, url);
      if (options.query) {
        const queryString = stringifyQuery(options.query);
        if (queryString) fullUrl += (fullUrl.includes('?') ? '&' : '?') + queryString.slice(1);
      }

      const cancel = startRequestController(options);
      try {
        return await sendRequest(method, fullUrl, body, options, cancel);
      } finally {
        cancel.release();
      }
    }

    async function sendRequest(method, fullUrl, body, options, cancel) {
      const controller = cancel.controller;
      const timer = cancel.timer;

      try {
        options.resolvedToken = await apiToken(options);
      } catch (error) {
        // A token that cannot be read fails the request like any other error, so api.onError hears it.
        clearTimeout(timer);
        const apiErr = error instanceof ApiError
          ? error
          : new ApiError(String((error && error.message) || error), 0, null, null);
        return failRequest(apiErr);
      }
      const { headers, payload, sameOrigin } = buildApiHeaders(method, fullUrl, options, body);

      let req = {
        method,
        url: fullUrl,
        headers,
        body: payload,
        credentials: options.credentials,
        signal: controller ? controller.signal : undefined,
      };
      for (const beforeHook of hooks.before) {
        req = (await beforeHook(req)) || req;
      }

      // Serve prefetched SSR data for matching same-origin GET requests on initial hydration.
      if (sameOrigin && req.method === 'GET' && typeof location !== 'undefined') {
        let cacheKey = null;
        try {
          const parsedUrl = new URL(req.url, (typeof document !== 'undefined' && document.baseURI) || location.href);
          cacheKey = parsedUrl.pathname + parsedUrl.search;
        } catch (_) {
          // Invalid URL string; skip SSR data lookup.
        }
        const hit = cacheKey && takeServerData(cacheKey);
        if (hit) {
          clearTimeout(timer);
          const initial = options.full
            ? { data: hit.body, status: hit.status, headers: null, response: null, fromServer: true }
            : hit.body;
          return runAfterHooks(initial, null);
        }
      }

      // Optional custom transport handler (e.g. offline/mock handlers).
      if (isFunction(options.handler)) {
        let localResponse;
        try {
          localResponse = await options.handler(req);
        } catch (error) {
          clearTimeout(timer);
          const apiErr = error instanceof ApiError
            ? error
            : new ApiError(String((error && error.message) || error), (error && error.status) || 500, null, null);
          return failRequest(apiErr);
        }
        if (localResponse !== undefined) {
          clearTimeout(timer);
          const status = localResponse && typeof localResponse.status === 'number' ? localResponse.status : 200;
          const data = localResponse && typeof localResponse === 'object' && 'body' in localResponse
            ? localResponse.body
            : localResponse;
          if (status < 200 || status >= 300) {
            const message = (data && typeof data === 'object' && data.message) || `${status} Request failed`;
            return failRequest(new ApiError(message, status, data, null));
          }
          const initial = options.full
            ? { data, status, headers: (localResponse && localResponse.headers) || null, response: null }
            : data;
          return runAfterHooks(initial, null);
        }
      }

      let response;
      apiInflight++;
      try {
        response = await fetch(req.url, {
          method: req.method,
          headers: req.headers,
          body: req.body,
          credentials: req.credentials,
          signal: req.signal,
        });
      } catch (error) {
        apiInflight--;
        clearTimeout(timer);
        const wasCancelled = !cancel.timedOut && !!error && error.name === 'AbortError';
        const message = cancel.timedOut
          ? `Request timed out after ${options.timeout} ms`
          : wasCancelled
            ? 'Request was cancelled'
            : 'Network error: ' + (error && error.message);
        const apiError = new ApiError(message, 0, null, null);
        if (wasCancelled) apiError.cancelled = true;
        return failRequest(apiError);
      }
      clearTimeout(timer);
      apiInflight--;

      const contentType = (response.headers && response.headers.get('content-type')) || '';
      let data = null;
      if (response.status !== 204 && method !== 'HEAD') {
        const textBody = await response.text();
        if (textBody) {
          if (/json/i.test(contentType)) {
            try {
              data = JSON.parse(textBody);
            } catch (_) {
              data = textBody;
            }
          } else {
            data = textBody;
          }
        }
      }

      if (!response.ok) {
        const message = (data && typeof data === 'object' && data.message) || `${response.status} ${response.statusText || 'Request failed'}`;
        return failRequest(new ApiError(message, response.status, data, response));
      }

      const initial = options.full
        ? { data, status: response.status, headers: response.headers, response }
        : data;
      return runAfterHooks(initial, response);
    }

    const api = {
      get: (url, opts) => request('GET', url, undefined, opts),
      delete: (url, opts = {}) => request('DELETE', url, opts.body, opts),
      head: (url, opts) => request('HEAD', url, undefined, opts),
      post: (url, body, opts) => request('POST', url, body, opts),
      put: (url, body, opts) => request('PUT', url, body, opts),
      patch: (url, body, opts) => request('PATCH', url, body, opts),
      request: (method, url, opts = {}) => request(String(method).toUpperCase(), url, opts.body, opts),
      setup(opts = {}) {
        config = { ...config, ...opts, headers: { ...config.headers, ...(opts.headers || {}) } };
        return api;
      },
      create: (opts = {}) => createApi({ ...config, ...opts, headers: { ...config.headers, ...(opts.headers || {}) } }),
      before: addHook('before'),
      after: addHook('after'),
      onError: addHook('error'),
      get config() {
        return { ...config };
      },
    };
    return api;
  }

  // In an installed Tauri app, `window.__KREFT_API_BASE__` points `/api/...` at the configured backend URL.
  const api = createApi(
    typeof window !== 'undefined' && typeof window.__KREFT_API_BASE__ === 'string'
      ? { base: window.__KREFT_API_BASE__ }
      : {}
  );

  /* ================================================================
   * Real-time — events from the server as they happen (WebSocket, with Server-Sent Events as fallback)
   *   Kreftjs.channel('news').listen('headline', (e) => ...)                     public channel
   *   Kreftjs.private(`orders.${id}`).listen('order.shipped', (e) => ...)        authorized in routes/channels.js
   *   Kreftjs.private(`App.Models.User.${me.id}`).notification((n) => ...)       via() -> ['broadcast']
   *   Kreftjs.presence('chat.lobby').here((all) => ...).joining((m) => ...).leaving((m) => ...)
   *       .whisper('typing', { name })   .listenForWhisper('typing', (e) => ...)
   *   Kreftjs.leaveChannel('chat.lobby')   Kreftjs.echo.state.value
   * ================================================================ */
  /* ================================================================
   * Server actions — call a function of your backend (backend/app/Actions/) like a local one
   *   const post = await Kreftjs.actions.posts.create({ title })   // app/Actions/Posts.js -> exports.create
   *   const create = Kreftjs.action('posts/create')                // the same, by name
   *   await form.$submit(Kreftjs.actions.posts.create)             // a 422 fills the form's errors
   * ================================================================ */
  function serverAction(name) {
    const parts = String(name).split(/[./]/).filter(Boolean);
    if (/\.\./.test(String(name)) || parts.length < 2 || parts.some((part) => !/^[\w$-]+$/.test(part))) {
      throw new Error(`Kreftjs.action("${name}"): give "file/action", like "posts/create".`);
    }
    const url = '/api/_actions/' + parts.join('/');
    return (input, opts) => api.post(url, input === undefined ? {} : input, opts);
  }

  function actionsOf(prefix) {
    return new Proxy(function () {}, {
      get(_, key) {
        return typeof key === 'string' && key !== 'then' ? actionsOf(prefix.concat(key)) : undefined;
      },
      apply(_, __, args) {
        return serverAction(prefix.join('/'))(...args);
      },
    });
  }
  const actions = actionsOf([]);

  let currentSocketId = null;

  function createEcho(options) {
    let config = Object.assign({
      path: '/broadcasting',
      authEndpoint: '/api/broadcasting/auth',
      transports: ['websocket', 'sse'],
      host: null,
      api: null,
      reconnect: true,
      maxDelay: 30000,
    }, options || {});

    const connectionState = ref('idle');
    const channels = new Map();
    const outbox = [];

    let connection = null;
    let socketId = null;
    let reconnectAttempt = 0;
    let wsFailures = 0;
    let stopped = false;
    let retryTimer = null;
    let pingTimer = null;
    let pongTimer = null;
    let activityIntervalSec = 25;

    const hasWindow = typeof window !== 'undefined';
    const getOrigin = () => config.host || (hasWindow && location.host) || 'localhost';
    const isSecure = () => hasWindow && location.protocol === 'https:';
    const getBasePath = () => String(config.path || '/broadcasting').replace(/\/+$/, '');

    function setState(nextState) {
      if (connectionState.value !== nextState) connectionState.value = nextState;
    }

    function sendPayload(message) {
      if (!connection || !socketId) {
        outbox.push(message);
        return;
      }
      connection.send(JSON.stringify(message));
    }

    function scheduleReconnect() {
      if (stopped || !config.reconnect || retryTimer) return;
      const delay = Math.min(config.maxDelay, 500 * Math.pow(2, reconnectAttempt)) + Math.floor(Math.random() * 1000);
      reconnectAttempt++;
      setState('reconnecting');
      retryTimer = setTimeout(() => {
        retryTimer = null;
        openConnection();
      }, delay);
    }

    function handleDisconnect() {
      clearInterval(pingTimer);
      clearTimeout(pongTimer);
      const previous = connection;
      connection = null;
      socketId = null;
      currentSocketId = null;
      channels.forEach((channel) => { channel._subscribed = false; });

      if (previous) {
        try {
          previous.close();
        } catch (_) {
          // Connection was already closed.
        }
      }

      if (!stopped) scheduleReconnect();
      else setState('offline');
    }

    function handleMessage(rawText) {
      let message;
      try {
        message = JSON.parse(rawText);
      } catch (_) {
        return;
      }
      if (!message || typeof message.event !== 'string') return;

      if (message.event === 'kreft:connected') {
        socketId = message.data && message.data.socket_id;
        currentSocketId = socketId;
        activityIntervalSec = (message.data && message.data.activity_timeout) || 25;
        reconnectAttempt = 0;
        setState('connected');
        if (connection && connection.kind === 'websocket') wsFailures = 0;

        clearInterval(pingTimer);
        pingTimer = setInterval(() => {
          sendPayload({ event: 'kreft:ping', data: {} });
          clearTimeout(pongTimer);
          // Treat the connection as dead if the server does not reply with pong in 10 seconds.
          pongTimer = setTimeout(() => handleDisconnect(), 10000);
        }, activityIntervalSec * 1000);

        channels.forEach((channel) => channel._subscribe());
        while (outbox.length) sendPayload(outbox.shift());
        return;
      }

      if (message.event === 'kreft:pong') {
        clearTimeout(pongTimer);
        return;
      }

      const channel = message.channel && channels.get(message.channel);
      if (message.event === 'kreft:error') {
        if (channel) channel._fire('kreft:error', message.data);
        else if (typeof console !== 'undefined') console.warn('[Kreftjs.echo] ' + (message.data && message.data.message));
        return;
      }

      if (channel) channel._receive(message);
    }

    function openConnection() {
      if (stopped || connection) return;
      setState(reconnectAttempt ? 'reconnecting' : 'connecting');

      const canUseWs = config.transports.includes('websocket') &&
        typeof WebSocket !== 'undefined' &&
        (wsFailures < 2 || !config.transports.includes('sse'));

      if (canUseWs) {
        let ws;
        try {
          ws = new WebSocket((isSecure() ? 'wss://' : 'ws://') + getOrigin() + getBasePath() + '/ws');
        } catch (_) {
          wsFailures++;
          return scheduleReconnect();
        }

        const wsConn = {
          kind: 'websocket',
          send(payloadText) {
            if (ws.readyState === 1) ws.send(payloadText);
          },
          close() {
            ws.onclose = null;
            try { ws.close(); } catch (_) { /* ignore close error */ }
          },
        };
        connection = wsConn;
        let receivedConnected = false;

        ws.onmessage = (event) => {
          if (typeof event.data !== 'string') return;
          if (event.data.includes('kreft:connected')) receivedConnected = true;
          handleMessage(event.data);
        };
        ws.onclose = () => {
          if (!receivedConnected) wsFailures++;
          if (connection === wsConn) handleDisconnect();
        };
        ws.onerror = () => { /* onclose always follows */ };
        return;
      }

      if (config.transports.includes('sse') && typeof EventSource !== 'undefined') {
        const eventSource = new EventSource(getBasePath() + '/sse');
        const sseConn = {
          kind: 'sse',
          send(payloadText) {
            if (!socketId) return;
            fetch(getBasePath() + '/sse/' + socketId, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: payloadText,
              credentials: 'same-origin',
            }).catch(() => { /* Disconnects are handled by EventSource.onerror. */ });
          },
          close() {
            eventSource.onerror = null;
            eventSource.close();
          },
        };
        connection = sseConn;
        eventSource.onmessage = (event) => handleMessage(event.data);
        eventSource.onerror = () => {
          if (connection === sseConn) handleDisconnect();
        };
        return;
      }

      setState('offline');
    }

    function ensureConnected() {
      stopped = false;
      if (!connection && !retryTimer) openConnection();
    }

    async function authorizeChannel(channelName) {
      const client = config.api || api;
      return client.post(config.authEndpoint, { socket_id: socketId, channel_name: channelName });
    }

    function makeChannel(name) {
      const kind = name.startsWith('presence-') ? 'presence' : name.startsWith('private-') ? 'private' : 'public';
      const handlers = new Map();

      const addHandler = (eventName, fn) => {
        if (!handlers.has(eventName)) handlers.set(eventName, new Set());
        handlers.get(eventName).add(fn);
      };

      const channel = {
        name,
        kind,
        members: ref([]),
        _subscribed: false,
        get subscribed() { return channel._subscribed; },
        get me() { return channel._me || null; },

        _fire(eventName, data, extra) {
          const listeners = handlers.get(eventName);
          if (!listeners) return;
          listeners.forEach((fn) => {
            try {
              fn(data, extra);
            } catch (error) {
              if (typeof console !== 'undefined') console.error(error);
            }
          });
        },

        async _subscribe() {
          if (!socketId) return;
          const activeSocketId = socketId;
          const payload = { event: 'kreft:subscribe', data: { channel: name } };

          if (kind !== 'public') {
            try {
              const authResult = await authorizeChannel(name);
              if (activeSocketId !== socketId) return; // Socket reconnected while authorizing.
              payload.data.auth = authResult && authResult.auth;
              if (authResult && authResult.channel_data) payload.data.channel_data = authResult.channel_data;
            } catch (error) {
              channel._fire('kreft:error', {
                message: (error && error.message) || 'Not allowed on this channel.',
                status: error && error.status,
              });
              return;
            }
          }
          sendPayload(payload);
        },

        _receive(message) {
          if (message.event === 'kreft:subscription_succeeded') {
            channel._subscribed = true;
            if (kind === 'presence' && message.data) {
              channel._me = message.data.me;
              channel.members.value = (message.data.members || []).map((member) => member.user_info || { id: member.user_id });
              channel._fire('kreft:here', channel.members.value);
            }
            channel._fire('kreft:subscribed', message.data);
            return;
          }

          if (message.event === 'kreft:member_added') {
            const info = message.data && (message.data.user_info || { id: message.data.user_id });
            channel.members.value = channel.members.value
              .filter((member) => String(member && member.id) !== String(message.data.user_id))
              .concat([info]);
            channel._fire('kreft:joining', info);
            return;
          }

          if (message.event === 'kreft:member_removed') {
            const info = message.data && (message.data.user_info || { id: message.data.user_id });
            channel.members.value = channel.members.value
              .filter((member) => String(member && member.id) !== String(message.data.user_id));
            channel._fire('kreft:leaving', info);
            return;
          }

          channel._fire(message.event, message.data, message);
          channel._fire('*', message.data, message);
        },

        // `listen('OrderShipped', fn)` or `listen(['a', 'b'], fn)`; auto-cleans up on component unmount.
        listen(eventName, fn) {
          [].concat(eventName).forEach((ev) => addHandler(ev, fn));
          if (activeScope) activeScope.addCleanup(() => channel.stopListening(eventName, fn));
          return channel;
        },

        listenToAll(fn) {
          return channel.listen('*', (data, message) => fn(message.event, data));
        },

        stopListening(eventName, fn) {
          [].concat(eventName).forEach((ev) => {
            if (!fn) handlers.delete(ev);
            else if (handlers.has(ev)) handlers.get(ev).delete(fn);
          });
          return channel;
        },

        notification: (fn) => channel.listen('kreft:notification', fn),
        subscribedTo: (fn) => channel.listen('kreft:subscribed', fn),
        error: (fn) => channel.listen('kreft:error', fn),
        // Client-to-client whispers on private or presence channels.
        whisper(eventName, data) {
          sendPayload({ event: 'client-' + eventName, channel: name, data });
          return channel;
        },
        listenForWhisper: (eventName, fn) => channel.listen('client-' + eventName, fn),
        here(fn) {
          if (channel._subscribed) fn(channel.members.value);
          return channel.listen('kreft:here', fn);
        },
        joining: (fn) => channel.listen('kreft:joining', fn),
        leaving: (fn) => channel.listen('kreft:leaving', fn),
        leave() { echo.leave(name); },
      };

      return channel;
    }

    function channelFor(name) {
      if (!channels.has(name)) {
        const channel = makeChannel(name);
        channels.set(name, channel);
        ensureConnected();
        if (socketId) channel._subscribe();
      }
      return channels.get(name);
    }

    const stripPrefix = (name) => String(name).replace(/^(private-|presence-)/, '');

    const echo = {
      state: connectionState,
      setup(opts) {
        config = Object.assign({}, config, opts || {});
        return echo;
      },
      connect() {
        ensureConnected();
        return echo;
      },
      disconnect() {
        stopped = true;
        clearTimeout(retryTimer);
        retryTimer = null;
        handleDisconnect();
        setState('offline');
        return echo;
      },
      socketId: () => socketId,
      channel: (name) => channelFor(String(name)),
      private: (name) => channelFor('private-' + stripPrefix(name)),
      join: (name) => channelFor('presence-' + stripPrefix(name)),
      leave(name) {
        const candidates = [String(name), 'private-' + stripPrefix(name), 'presence-' + stripPrefix(name)];
        for (const fullName of candidates) {
          if (!channels.has(fullName)) continue;
          channels.delete(fullName);
          if (socketId) sendPayload({ event: 'kreft:unsubscribe', data: { channel: fullName } });
        }
        return echo;
      },
      leaveAll() {
        Array.from(channels.keys()).forEach(echo.leave);
        return echo;
      },
      channels: () => Array.from(channels.keys()),
      onState: (fn) => watch(() => connectionState.value, fn),
    };

    if (hasWindow && typeof window.addEventListener === 'function') {
      window.addEventListener('online', () => {
        if (!connection && channels.size && !stopped) {
          clearTimeout(retryTimer);
          retryTimer = null;
          reconnectAttempt = 0;
          openConnection();
        }
      });
      window.addEventListener('offline', () => {
        if (connection) handleDisconnect();
      });
    }

    return echo;
  }

  let defaultEcho = null;
  const echoInstance = () => defaultEcho || (defaultEcho = createForApp(() => createEcho()));

  /* ================================================================
   * load — data from an async function, with loading and error built in
   *   .kreft:  load users = api.get('/api/users')
   *   JS:      const users = Kreftjs.resource(() => Kreftjs.api.get('/api/users'))
   *   ->  users.data · users.loading · users.error · users.loaded · users.reload()
   * Re-runs automatically when any reactive value read inside `fn` changes.
   * ================================================================ */
  function resource(fn, options = {}) {
    const res = reactive({
      data: options.initial === undefined ? null : options.initial,
      loading: false,
      error: null,
      loaded: false,
    });
    // Marker so `k-for` can warn if a developer loops over `users` instead of `users.data`.
    Object.defineProperty(toRaw(res), '__kreftLoad', { value: true });

    let runId = 0;
    let suppressFirstErrorWarn = !!(currentWait && currentWait.showsErrors);

    const trackPromise = (promise) => {
      const currentRun = ++runId;
      res.loading = true;
      res.error = null;
      return Promise.resolve(promise).then(
        (data) => {
          if (currentRun !== runId) return data;
          res.data = data;
          res.loaded = true;
          res.loading = false;
          return data;
        },
        (error) => {
          if (currentRun !== runId) return undefined;
          res.error = error;
          res.loading = false;
          // Suppress duplicate console warning when `<kreft-wait>` already renders `k-failed`.
          if (!suppressFirstErrorWarn && !isCancellation(error)) {
            warn('load failed:', error && error.message ? error.message : error);
          }
          suppressFirstErrorWarn = false;
          return undefined;
        }
      );
    };

    const invokeLoader = () => {
      try {
        return fn();
      } catch (error) {
        return Promise.reject(error);
      }
    };

    res.reload = markRaw(() => {
      pauseTracking();
      try {
        return trackPromise(invokeLoader());
      } finally {
        resetTracking();
      }
    });

    let isFirstRun = true;
    doWatch(() => {
      // Any reactive reads inside `invokeLoader()` are tracked so changes trigger a reload.
      const promise = invokeLoader();
      pauseTracking();
      try {
        const done = trackPromise(promise);
        if (isFirstRun && currentWait) {
          waitFor(done.then(() => { if (res.error) throw res.error; }));
        }
        isFirstRun = false;
      } finally {
        resetTracking();
      }
    }, null);

    return res;
  }

  /* ================================================================
   * Event bus — talk between any components
   *   Kreftjs.bus.on('saved', fn) · Kreftjs.bus.send('saved', data)
   *   Listeners added inside a component are removed automatically on unmount.
   * ================================================================ */
  function createBus() {
    const listenersByName = new Map();
    const eventBus = {
      on(name, fn) {
        if (!listenersByName.has(name)) listenersByName.set(name, new Set());
        listenersByName.get(name).add(fn);
        const unsubscribe = () => eventBus.off(name, fn);
        if (activeScope) onScopeDispose(unsubscribe);
        return unsubscribe;
      },
      once(name, fn) {
        const unsubscribe = eventBus.on(name, (...args) => {
          unsubscribe();
          fn(...args);
        });
        return unsubscribe;
      },
      off(name, fn) {
        const listeners = listenersByName.get(name);
        if (!listeners) return;
        if (fn) listeners.delete(fn);
        else listeners.clear();
      },
      send(name, ...args) {
        if (devMode() && eventBus === bus) {
          busLog.push({ name, args, at: Date.now() });
          if (busLog.length > 200) busLog.shift();
        }
        for (const fn of [...(listenersByName.get(name) || [])]) {
          try {
            fn(...args);
          } catch (error) {
            console.error('[Kreft error] in bus listener', error);
          }
        }
      },
    };
    return eventBus;
  }

  const bus = createBus();

  /* ================================================================
   * Async components & template files
   *   Kreftjs.lazy(() => import('./User.js'))
   *   { templateUrl: '/views/user.html', ... }
   * ================================================================ */
  const lazy = (loader) => ({ __loader: isFunction(loader) ? loader : loader.loader });

  function loadDef(def) {
    if (def.__loading) return def.__loading;
    def.__loading = (async () => {
      let resolved = def;
      if (def.__loader) {
        const mod = await def.__loader();
        resolved = mod && mod.default ? mod.default : mod;
        def.__resolved = resolved;
      }
      if (typeof resolved === 'string') {
        resolved = def.__resolved = await loadKreft(resolved);
      }
      if (resolved.templateUrl && !resolved.__tpl) {
        const response = await fetch(resolved.templateUrl);
        if (!response.ok) throw new Error(`Could not load template "${resolved.templateUrl}" (${response.status})`);
        resolved.template = await response.text();
        getTemplate(resolved);
      }
      return resolved;
    })();
    return def.__loading;
  }

  /* ================================================================
   * The .kreft language
   *
   *   prop start = 0
   *   state count = start
   *   derive double = count * 2
   *   action add(n = 1) { count += n }
   *   when count > 10 { alert('Big!') }
   *   watch count { console.log(old, '->', value) }
   *   on ready { ... }
   *
   *   <view>
   *     <button @click={add}>{count} x 2 = {double}</button>
   *   </view>
   *
   *   <style scoped> button { color: red } </style>
   * ================================================================ */
  // Component files use `.kreft` (with `.kreftjs` fallback for 0.0.x projects).
  const EXT = '.kreft';
  const LEGACY_EXTS = ['.kreftjs'];
  const EXT_RE = /\.(?:kreftjs|kreft)$/i;
  const COMPONENT_RE = /\.(?:kreftjs|kreft)(?:[?#].*)?$/i;
  const isComponent = (url) => COMPONENT_RE.test(url);
  const isKreftUrl = isComponent;

  // Returns alternative extension variants of a component URL.
  function altExts(url) {
    const match = /^(.*?)(\.(?:kreftjs|kreft))([?#].*)?$/i.exec(url);
    if (!match) return [];
    const currentExt = match[2].toLowerCase();
    return [EXT, ...LEGACY_EXTS]
      .filter((ext) => ext !== currentExt)
      .map((ext) => match[1] + ext + (match[3] || ''));
  }

  // Fetches the component file, trying legacy/alternate extensions on 404.
  async function fetchComponent(absoluteUrl) {
    const response = await fetch(absoluteUrl, { headers: fileHeaders(absoluteUrl) });
    if (response.status !== 404) return { res: response, from: absoluteUrl };
    for (const altUrl of altExts(absoluteUrl)) {
      const retry = await fetch(altUrl, { headers: fileHeaders(absoluteUrl) });
      if (retry.ok) return { res: retry, from: altUrl };
    }
    return { res: response, from: absoluteUrl };
  }

  const kreftCache = new Map();

  // `.kreft` files execute code, so they may only load from the same origin (never data:, blob:, or external origins).
  function ownComponentUrl(url) {
    try {
      const parsed = new URL(url, document.baseURI);
      if (/^(?:data|blob|javascript|vbscript|about):$/i.test(parsed.protocol)) return false;
      if (typeof location === 'undefined') return /^(?:https?|file):$/.test(parsed.protocol);
      if (/^https?:$/.test(location.protocol)) return parsed.origin === location.origin;
      return parsed.protocol === location.protocol && parsed.host === location.host;
    } catch (_) {
      return false;
    }
  }

  function kreftComponent(url) {
    if (!ownComponentUrl(url)) throw new Error(`Refusing to load "${url}": a .kreft file is only loaded from this site (same origin, http or https).`);
    const absoluteUrl = new URL(url, document.baseURI).href;
    if (!kreftCache.has(absoluteUrl)) {
      const altMatch = altExts(absoluteUrl).find((alt) => kreftCache.has(alt));
      if (altMatch) return kreftCache.get(altMatch);
      kreftCache.set(absoluteUrl, lazy(() => loadKreft(absoluteUrl)));
    }
    return kreftCache.get(absoluteUrl);
  }

  // Sends the same Bearer token used by `Kreftjs.api` when fetching protected same-origin `.kreft` files.
  function fileHeaders(absoluteUrl) {
    try {
      if (typeof location === 'undefined' || new URL(absoluteUrl).origin !== location.origin) return {};
    } catch (_) {
      return {};
    }
    const config = api.config;
    let token = isFunction(config.token) ? config.token() : config.token;
    if (config.secureToken) token = secureMemory.get(config.secureToken);
    // A token that comes from a promise cannot be read here, before the fetch: the file is asked for without it.
    if (token && typeof token.then === 'function') return {};
    return token && typeof token !== 'object' ? { Authorization: 'Bearer ' + token } : {};
  }

  // Maps absolute `.kreft` URL -> absolute prebuilt JS chunk URL (`kreft build` code splitting).
  const chunkFiles = new Map();
  function defineChunks(map) {
    for (const key of Object.keys(map || {})) {
      chunkFiles.set(new URL(key, document.baseURI).href, new URL(map[key], document.baseURI).href);
    }
  }

  const loadingScripts = new Map();
  function loadScript(src) {
    if (typeof window !== 'undefined' && typeof window.__kreftLoadScript === 'function') {
      return window.__kreftLoadScript(src); // Used by server-side renderer.
    }
    if (!loadingScripts.has(src)) {
      loadingScripts.set(src, new Promise((resolve, reject) => {
        const scriptEl = document.createElement('script');
        scriptEl.src = src;
        scriptEl.async = true;
        scriptEl.onload = () => resolve();
        scriptEl.onerror = () => {
          loadingScripts.delete(src);
          reject(new Error('Could not load ' + src));
        };
        document.head.appendChild(scriptEl);
      }));
    }
    return loadingScripts.get(src);
  }

  async function loadKreft(url) {
    const absoluteUrl = new URL(url, document.baseURI).href;
    const chunkUrl = chunkFiles.get(absoluteUrl) || chunkFiles.get(altExts(absoluteUrl).find((alt) => chunkFiles.has(alt)));
    if (chunkUrl) {
      const before = kreftCache.get(absoluteUrl);
      await loadScript(chunkUrl);
      const loaded = kreftCache.get(absoluteUrl);
      if (!loaded || loaded === before) throw new Error(`The page file ${chunkUrl} did not define ${url}`);
      return loaded.__loader ? loadDef(loaded) : loaded;
    }

    const { res, from } = await fetchComponent(absoluteUrl);
    if (from !== absoluteUrl && kreftCache.has(absoluteUrl)) {
      kreftCache.set(from, kreftCache.get(absoluteUrl)); // Let hot reload find the component by its actual URL.
    }
    if (!res.ok) throw new Error(`Could not load "${url}" (${res.status})`);
    return compileKreft(await res.text(), from);
  }

  function hashString(input) {
    let hash = 0;
    for (let i = 0; i < input.length; i++) {
      hash = (hash * 31 + input.charCodeAt(i)) | 0;
    }
    return (hash >>> 0).toString(36);
  }

  /* ---------- a small scanner that understands strings, comments and brackets ---------- */
  // `.kreft` scripts may contain regex literals like `/["']/g`; templates never do (so `{/for}` stays a block).
  let scanScript = false;
  const REGEX_BEFORE = /(?:^|[(,=:[!&|?{};+\-*%<>~^]|\b(?:return|typeof|instanceof|in|of|new|delete|void|throw|case|do|else|yield|await))\s*$/;

  function skipLiteral(source, index) {
    const ch = source[index];
    const next = source[index + 1];

    if (ch === '/' && next === '/') {
      const lineEnd = source.indexOf('\n', index);
      return lineEnd < 0 ? source.length : lineEnd;
    }
    if (ch === '/' && next === '*') {
      const commentEnd = source.indexOf('*/', index + 2);
      return commentEnd < 0 ? source.length : commentEnd + 2;
    }
    if (ch === '/' && scanScript && REGEX_BEFORE.test(source.slice(Math.max(0, index - 12), index))) {
      let cursor = index + 1;
      let inCharClass = false;
      while (cursor < source.length && source[cursor] !== '\n') {
        if (source[cursor] === '\\') {
          cursor += 2;
          continue;
        }
        if (source[cursor] === '[') {
          inCharClass = true;
        } else if (source[cursor] === ']') {
          inCharClass = false;
        } else if (source[cursor] === '/' && !inCharClass) {
          cursor++;
          while (/[a-z]/i.test(source[cursor] || '')) cursor++;
          return cursor;
        }
        cursor++;
      }
      return -1; // Not a regex literal; let the caller scan it as normal code.
    }
    if (ch === '"' || ch === "'") {
      let cursor = index + 1;
      while (cursor < source.length && source[cursor] !== ch && source[cursor] !== '\n') {
        cursor += source[cursor] === '\\' ? 2 : 1;
      }
      return cursor + 1;
    }
    if (ch === '`') {
      let cursor = index + 1;
      while (cursor < source.length && source[cursor] !== '`') {
        if (source[cursor] === '\\') cursor += 2;
        else if (source[cursor] === '$' && source[cursor + 1] === '{') cursor = matchBrace(source, cursor + 1);
        else cursor++;
      }
      return cursor + 1;
    }
    return -1;
  }

  // Returns the index just after the closing bracket matching `source[index]`.
  function matchBrace(source, index) {
    let depth = 0;
    for (let cursor = index; cursor < source.length;) {
      const afterLiteral = skipLiteral(source, cursor);
      if (afterLiteral >= 0) {
        cursor = afterLiteral;
        continue;
      }
      const ch = source[cursor];
      if (ch === '{' || ch === '(' || ch === '[') {
        depth++;
      } else if (ch === '}' || ch === ')' || ch === ']') {
        depth--;
        if (depth === 0) return cursor + 1;
      }
      cursor++;
    }
    throw new SyntaxError(`Missing closing bracket for "${source[index]}"`);
  }

  // For a `{` that matchBrace cannot close: the `}` that closes it when the ( and [ left open inside are put aside, as in
  // `{item.name(}`. Returns { end, unclosed } (end just after that `}`, unclosed the first bracket left open), or null when
  // no `}` closes it, as for a lone `{` in a sentence.
  const OPENING_OF = { ')': '(', ']': '[' };
  function unclosedBracket(source, index) {
    const open = [];
    let unclosed = null;
    for (let cursor = index; cursor < source.length;) {
      const afterLiteral = skipLiteral(source, cursor);
      if (afterLiteral >= 0) {
        cursor = afterLiteral;
        continue;
      }
      const ch = source[cursor];
      if (ch === '{' || ch === '(' || ch === '[') {
        open.push(ch);
      } else if (ch === '}') {
        while (open.length && open[open.length - 1] !== '{') unclosed = open.pop();
        open.pop();
        if (!open.length) return unclosed ? { end: cursor + 1, unclosed } : null;
      } else if (OPENING_OF[ch] && open[open.length - 1] === OPENING_OF[ch]) {
        open.pop();
      }
      cursor++;
    }
    return null;
  }

  // Finds the end of a statement: a `;`, or a `\n` outside brackets/strings unless continued on the next line.
  function isExprContinuationBefore(text) {
    const trimmed = text.trim();
    if (!trimmed || /\+\+$|--$/.test(trimmed)) return false;
    return /(?:=>|&&|\|\||\?\?|[=?*,/%^:]|\+(?!\+))$/.test(trimmed);
  }

  function peekAfterNewlineAndComments(source, index) {
    let k = index;
    while (k < source.length) {
      while (k < source.length && /[ \t\r\n]/.test(source[k])) k++;
      if (source[k] === '/' && source[k + 1] === '/') {
        const nl = source.indexOf('\n', k + 2);
        k = nl < 0 ? source.length : nl + 1;
        continue;
      }
      if (source[k] === '/' && source[k + 1] === '*') {
        const end = source.indexOf('*/', k + 2);
        k = end < 0 ? source.length : end + 2;
        continue;
      }
      break;
    }
    return k;
  }

  function isExprContinuationAfter(source, index) {
    const nextIdx = peekAfterNewlineAndComments(source, index);
    if (nextIdx >= source.length) return false;
    const tail = source.slice(nextIdx, nextIdx + 6);
    if (/^\.\.\./.test(tail)) return false;
    return /^(?:\?(?!\.)|\?\.|:|\.(?!\d)|&&|\|\||\?\?|\|(?!\|)|&(?!&))/.test(tail);
  }

  function readExpr(source, index) {
    let cursor = index;
    let lineCodeStart = index;
    while (cursor < source.length) {
      if (source[cursor] === '/' && source[cursor + 1] === '/') {
        const nl = source.indexOf('\n', cursor + 2);
        if (nl < 0) return cursor;
        const codeSoFar = source.slice(lineCodeStart, cursor);
        if (isExprContinuationBefore(codeSoFar) || isExprContinuationAfter(source, nl + 1)) {
          cursor = nl + 1;
          lineCodeStart = cursor;
          continue;
        }
        return cursor;
      }
      const afterLiteral = skipLiteral(source, cursor);
      if (afterLiteral >= 0) {
        cursor = afterLiteral;
        continue;
      }
      const ch = source[cursor];
      if (ch === '(' || ch === '[' || ch === '{') {
        cursor = matchBrace(source, cursor);
        continue;
      }
      if (ch === ';') return cursor;
      if (ch === '\n') {
        const codeSoFar = source.slice(lineCodeStart, cursor);
        if (isExprContinuationBefore(codeSoFar) || isExprContinuationAfter(source, cursor + 1)) {
          cursor++;
          lineCodeStart = cursor;
          continue;
        }
        return cursor;
      }
      cursor++;
    }
    return cursor;
  }

  // Finds the `{` that opens a block, skipping `(...)` and `[...]` groups.
  function findBlock(source, index) {
    let cursor = index;
    while (cursor < source.length) {
      const afterLiteral = skipLiteral(source, cursor);
      if (afterLiteral >= 0) {
        cursor = afterLiteral;
        continue;
      }
      const ch = source[cursor];
      if (ch === '(' || ch === '[') {
        cursor = matchBrace(source, cursor);
        continue;
      }
      if (ch === '{') return cursor;
      if (ch === '\n' && !source.slice(index, cursor).trim()) {
        cursor++;
        continue;
      }
      cursor++;
    }
    throw new SyntaxError('Expected "{"');
  }

  const lineOf = (source, index) => source.slice(0, index).split('\n').length;
  const IDENT = /^[A-Za-z_$][\w$]*$/;

  /* ---------- TypeScript Support: Zero-Dependency Type Stripper ---------- */
  // Finds the top-level assignment `=` in a declaration (outside brackets and `<...>` type generics after `:`).
  function findTopLevelEq(text) {
    let depth = 0;
    let angle = 0;
    let seenColon = false;

    for (let i = 0; i < text.length; i++) {
      const afterLiteral = skipLiteral(text, i);
      if (afterLiteral >= 0) {
        i = afterLiteral - 1;
        continue;
      }
      const ch = text[i];
      const prev = text[i - 1];
      const next = text[i + 1];

      if (ch === '(' || ch === '[' || ch === '{') depth++;
      else if (ch === ')' || ch === ']' || ch === '}') { if (depth > 0) depth--; }
      else if (ch === ':' && depth === 0 && angle === 0) seenColon = true;
      else if (seenColon && depth === 0 && ch === '<' && prev !== '<' && next !== '=') angle++;
      else if (seenColon && depth === 0 && ch === '>' && prev !== '=' && prev !== '-' && angle > 0) angle--;
      else if (
        ch === '=' && depth === 0 && angle === 0 &&
        prev !== '=' && prev !== '!' && prev !== '<' && prev !== '>' &&
        next !== '=' && next !== '>'
      ) {
        return i;
      }
    }
    return -1;
  }

  // Splits a parameter list by top-level `,` and removes TypeScript parameter modifiers & type annotations.
  function stripTsParams(paramsInner) {
    if (!paramsInner || !paramsInner.trim()) return paramsInner;

    const parts = [];
    let start = 0;
    let depth = 0;
    let angle = 0;
    let seenColon = false;

    for (let i = 0; i < paramsInner.length; i++) {
      const afterLiteral = skipLiteral(paramsInner, i);
      if (afterLiteral >= 0) {
        i = afterLiteral - 1;
        continue;
      }
      const ch = paramsInner[i];
      const prev = paramsInner[i - 1];
      const next = paramsInner[i + 1];

      if (ch === '(' || ch === '[' || ch === '{') depth++;
      else if (ch === ')' || ch === ']' || ch === '}') { if (depth > 0) depth--; }
      else if (ch === ':' && depth === 0 && angle === 0) seenColon = true;
      else if (seenColon && depth === 0 && ch === '<' && prev !== '<' && next !== '=') angle++;
      else if (seenColon && depth === 0 && ch === '>' && prev !== '=' && prev !== '-' && angle > 0) angle--;
      else if (ch === ',' && depth === 0 && angle === 0) {
        parts.push(paramsInner.slice(start, i));
        start = i + 1;
        seenColon = false;
      }
    }
    parts.push(paramsInner.slice(start));

    const cleaned = [];
    for (const rawParam of parts) {
      if (!rawParam.trim()) continue;
      const leadingSpace = (rawParam.match(/^\s*/) || [''])[0];
      const param = rawParam.trim().replace(/^(?:(?:public|private|protected|readonly|override)\s+)+/, '');
      if (/^this\s*:/.test(param)) continue; // Drop TypeScript's fake `this` parameter.

      const eqIndex = findTopLevelEq(param);
      const lhs = eqIndex < 0 ? param : param.slice(0, eqIndex).trim();
      const rhs = eqIndex < 0 ? null : stripTypeScript(param.slice(eqIndex + 1).trim());

      // Find the first `:` at depth 0 on `lhs` (outside `{...}` and `[...]` destructuring).
      let colonIdx = -1;
      let braceDepth = 0;
      for (let i = 0; i < lhs.length; i++) {
        const afterLiteral = skipLiteral(lhs, i);
        if (afterLiteral >= 0) {
          i = afterLiteral - 1;
          continue;
        }
        const ch = lhs[i];
        if (ch === '(' || ch === '[' || ch === '{') braceDepth++;
        else if (ch === ')' || ch === ']' || ch === '}') { if (braceDepth > 0) braceDepth--; }
        else if (ch === ':' && braceDepth === 0) {
          colonIdx = i;
          break;
        }
      }

      const binding = (colonIdx < 0 ? lhs : lhs.slice(0, colonIdx)).replace(/\?\s*$/, '').trim();
      cleaned.push(leadingSpace + (rhs != null ? `${binding} = ${rhs}` : binding));
    }

    return cleaned.join(',');
  }

  // Strips TypeScript types, interfaces, type aliases, enums, generics, and `as` assertions from JS/TS code.
  function stripTypeScript(source) {
    if (!source || typeof source !== 'string') return source;
    // Fast bail-out if no TypeScript syntax can possibly be present.
    if (!/[:<>!]|interface\b|type\b|enum\b|\bas\b|\bsatisfies\b|\bdeclare\b|\bpublic\b|\bprivate\b|\bprotected\b|\breadonly\b/.test(source)) {
      return source;
    }

    const prevScan = scanScript;
    scanScript = true;
    try {
      const literals = [];

      // Replace strings, regexes, and comments with placeholders so regex transforms never touch literal contents.
      const maskLiterals = (str) => {
        let output = '';
        let i = 0;
        while (i < str.length) {
          const ch = str[i];
          const next = str[i + 1];
          if (ch === '/' && (next === '/' || next === '*')) {
            const end = skipLiteral(str, i);
            output += str.slice(i, end).replace(/[^\n]/g, ' ');
            i = end;
            continue;
          }
          if (ch === '`') {
            let tpl = '`';
            let j = i + 1;
            while (j < str.length && str[j] !== '`') {
              if (str[j] === '\\') {
                tpl += str.slice(j, j + 2);
                j += 2;
              } else if (str[j] === '$' && str[j + 1] === '{') {
                const close = matchBrace(str, j + 1);
                tpl += '${' + stripTypeScript(str.slice(j + 2, close - 1)) + '}';
                j = close;
              } else {
                tpl += str[j++];
              }
            }
            if (j < str.length) {
              tpl += '`';
              j++;
            }
            const id = literals.length;
            literals.push(tpl);
            output += `__KREFT_LIT_${id}__`;
            i = j;
            continue;
          }
          const afterLiteral = skipLiteral(str, i);
          if (afterLiteral >= 0) {
            const id = literals.length;
            literals.push(str.slice(i, afterLiteral));
            output += `__KREFT_LIT_${id}__`;
            i = afterLiteral;
            continue;
          }
          output += str[i++];
        }
        return output;
      };

      let code = maskLiterals(source);

      // 1. Remove `import type ...` and inline `type` specifiers in `import { type X, Y }`
      code = code.replace(/^[ \t]*import\s+type\s+[^\n;]+(?:;|$)/gm, (m) => m.replace(/[^\n]/g, ' '));
      code = code.replace(/\bimport\s*\{([^}]*)\}\s*from\s*(__KREFT_LIT_\d+__)/g, (m, specs, fromLit) => {
        const items = specs.split(',').map((s) => s.trim()).filter(Boolean);
        const kept = items.filter((s) => !/^type\s+[A-Za-z_$*]/.test(s));
        if (kept.length === items.length) return m;
        if (kept.length === 0) return m.replace(/[^\n]/g, ' ');
        return `import { ${kept.join(', ')} } from ${fromLit}`;
      });
      code = code.replace(/\bexport\s+type\s*\{[^}]*\}(?:\s*from\s*__KREFT_LIT_\d+__)?[ \t]*;?/g, (m) => m.replace(/[^\n]/g, ' '));

      // 2. Remove `declare ...` statements
      code = code.replace(/^[ \t]*(?:export\s+)?declare\s+(?:const|let|var|function|class|abstract|global|module|namespace)\b[\s\S]*?(?:;|\n|$)/gm, (m) => m.replace(/[^\n]/g, ' '));

      // 3. Remove `(export)? interface Name ... { ... }`
      const ifaceRe = /(?:^|[;\n{])[ \t]*(?:export\s+)?(?:declare\s+)?interface\s+[A-Za-z_$][\w$]*/g;
      let ifaceMatch;
      while ((ifaceMatch = ifaceRe.exec(code)) !== null) {
        const startOffset = /^[;\n{]/.test(ifaceMatch[0]) ? ifaceMatch.index + 1 : ifaceMatch.index;
        let open = -1;
        let angle = 0;
        for (let k = ifaceMatch.index + ifaceMatch[0].length; k < code.length; k++) {
          if (code[k] === '<') angle++;
          else if (code[k] === '>' && angle > 0) angle--;
          else if (code[k] === '{' && angle === 0) { open = k; break; }
        }
        if (open < 0) break;
        let close;
        try { close = matchBrace(code, open); } catch (_) { break; }
        const blank = code.slice(startOffset, close).replace(/[^\n]/g, ' ');
        code = code.slice(0, startOffset) + blank + code.slice(close);
        ifaceRe.lastIndex = startOffset + blank.length;
      }

      // 4. Remove `(export)? type Name<...> = ...`
      const typeRe = /(?:^|[;\n{])[ \t]*(?:export\s+)?(?:declare\s+)?type\s+[A-Za-z_$][\w$]*\s*(?:<[\s\S]*?>)?\s*=(?!=)/g;
      let typeMatch;
      while ((typeMatch = typeRe.exec(code)) !== null) {
        const startOffset = /^[;\n{]/.test(typeMatch[0]) ? typeMatch.index + 1 : typeMatch.index;
        let k = typeMatch.index + typeMatch[0].length;
        let depth = 0;
        let angle = 0;
        while (k < code.length) {
          const ch = code[k];
          const next = code[k + 1];
          const prev = code[k - 1];
          if (ch === '(' || ch === '[' || ch === '{') depth++;
          else if (ch === ')' || ch === ']' || ch === '}') { if (depth > 0) depth--; }
          else if (ch === '<' && prev !== '<' && next !== '=') angle++;
          else if (ch === '>' && prev !== '=' && prev !== '-' && angle > 0) angle--;
          else if (depth === 0 && angle === 0) {
            if (ch === ';') { k++; break; }
            if (ch === '\n') {
              const continuation = code.slice(k + 1).match(/^[ \t]*([|&?:])/);
              if (!continuation) break;
            }
          }
          k++;
        }
        const blank = code.slice(startOffset, k).replace(/[^\n]/g, ' ');
        code = code.slice(0, startOffset) + blank + code.slice(k);
        typeRe.lastIndex = startOffset + blank.length;
      }

      // 5. Transform `(export)? (const)? enum Name { ... }` into a runtime object
      code = code.replace(/\b(export\s+)?(?:const\s+)?enum\s+([A-Za-z_$][\w$]*)\s*\{([^{}]*)\}/g, (_, exp, name, body) => {
        const members = body.split(',').map((s) => s.trim()).filter(Boolean);
        let nextVal = 0;
        const assigns = members.map((member) => {
          const eq = member.indexOf('=');
          if (eq < 0) {
            const key = member.trim();
            const val = nextVal++;
            return `$e[$e[${JSON.stringify(key)}] = ${val}] = ${JSON.stringify(key)};`;
          }
          const key = member.slice(0, eq).trim();
          const val = member.slice(eq + 1).trim();
          if (/^-?\d+$/.test(val)) {
            nextVal = Number(val) + 1;
            return `$e[$e[${JSON.stringify(key)}] = ${val}] = ${JSON.stringify(key)};`;
          }
          return `$e[${JSON.stringify(key)}] = ${val};`;
        });
        return `${exp || ''}const ${name} = (function () { const $e = {}; ${assigns.join(' ')} return $e; })()`;
      });

      // 6. Strip class generics & `implements ...`
      code = code.replace(/\b(class\s+[A-Za-z_$][\w$]*)\s*<[^{>;]+>/g, '$1');
      code = code.replace(/\b(extends\s+[A-Za-z_$][\w$.]*)\s*<[^{>;]+>/g, '$1');
      code = code.replace(/\bimplements\s+[A-Za-z_$][\w$.,\s<>]*?(?=\{)/g, '');

      // 7. Strip function generics `function name<T>(...)` and arrow generics `async <T>(...) =>`
      code = code.replace(/\b(function(?:\s*\*)?(?:\s+[A-Za-z_$][\w$]*)?)\s*<[^()>;]+>\s*\(/g, '$1(');
      code = code.replace(/(\basync\s+)<([A-Za-z_$][\w$]*(?:\s+extends\s+[^>()]+)?(?:\s*,\s*[A-Za-z_$][\w$]*(?:\s+extends\s+[^>()]+)?)*\s*,?)>\s*\(/g, '$1(');

      // 8. Strip generic call type arguments `fn<Type>(...)` or `new Map<K, V>(...)`
      const genCallRe = /([A-Za-z_$][\w$]*)<([A-Za-z_$[\]{}\w$.,\s|&?:<>()-]+)>\(/g;
      code = code.replace(genCallRe, (match, fnName, typeInner) => {
        if (fnName === 'if' || fnName === 'for' || fnName === 'while' || fnName === 'switch' || fnName === 'return') return match;
        if (/&&|\|\||===|!==|[+*/]/.test(typeInner)) return match;
        let balance = 0;
        for (let k = 0; k < typeInner.length; k++) {
          if (typeInner[k] === '<') balance++;
          else if (typeInner[k] === '>') {
            balance--;
            if (balance < 0) return match;
          }
        }
        return balance === 0 ? `${fnName}(` : match;
      });

      // 9. Strip parameter types and return types on functions, methods, and arrow functions
      const NON_FN_KW = new Set(['if', 'for', 'while', 'switch', 'with', 'return', 'typeof', 'instanceof', 'delete', 'void', 'throw', 'await', 'yield', 'case', 'new', 'super']);
      let pIdx = 0;
      while (pIdx < code.length) {
        const open = code.indexOf('(', pIdx);
        if (open < 0) break;
        let close;
        try {
          close = matchBrace(code, open);
        } catch (_) {
          pIdx = open + 1;
          continue;
        }

        const before = code.slice(Math.max(0, open - 80), open);
        const prevWordMatch = before.match(/([A-Za-z_$][\w$]*)\s*$/);
        const prevWord = prevWordMatch ? prevWordMatch[1] : '';
        const afterParen = code.slice(close);

        let isArrow = false;
        let isFnBody = false;
        let retEnd = close;

        if (/^\s*=>/.test(afterParen)) {
          isArrow = true;
        } else if (/^\s*\{/.test(afterParen) && !NON_FN_KW.has(prevWord) && (/\bfunction\b/.test(before) || prevWord === 'catch' || /^[A-Za-z_$][\w$]*$/.test(prevWord))) {
          isFnBody = true;
        } else if (/^\s*:/.test(afterParen) && !NON_FN_KW.has(prevWord)) {
          // Scan potential `: ReturnType` up to `=>` or `{`.
          let k = close + afterParen.indexOf(':') + 1;
          let depth = 0;
          let angle = 0;
          while (k < code.length) {
            const ch = code[k];
            const next = code[k + 1];
            const prev = code[k - 1];
            if (ch === '(' || ch === '[' || ch === '{') {
              if (ch === '{' && depth === 0 && angle === 0 && (/\bfunction\b/.test(before) || /^[A-Za-z_$][\w$]*$/.test(prevWord))) {
                const typeSlice = code.slice(close + afterParen.indexOf(':') + 1, k).trim();
                if (typeSlice && !/[;=\n]/.test(typeSlice)) {
                  isFnBody = true;
                  retEnd = k;
                  break;
                }
              }
              depth++;
            } else if (ch === ')' || ch === ']' || ch === '}') {
              if (depth === 0) break;
              depth--;
            } else if (ch === '<' && prev !== '<' && next !== '=') {
              angle++;
            } else if (ch === '>' && prev !== '=' && prev !== '-' && angle > 0) {
              angle--;
            } else if (depth === 0 && angle === 0) {
              if (ch === '=' && next === '>') { isArrow = true; retEnd = k; break; }
              if (ch === ';' || ch === '\n' || (ch === '=' && next !== '>')) break;
            }
            k++;
          }
        }

        if (isArrow || isFnBody) {
          const inner = code.slice(open + 1, close - 1);
          const hasTsParamSyntax = /:|\b(?:public|private|protected|readonly|override|this)\b|\?\s*(?:,|$|=)/.test(inner);
          const strippedInner = hasTsParamSyntax ? stripTsParams(inner) : inner;
          const retBlank = retEnd > close ? code.slice(close, retEnd).replace(/[^\n]/g, '') : '';
          const replacement = '(' + strippedInner + ')' + retBlank;
          code = code.slice(0, open) + replacement + code.slice(retEnd);
          pIdx = open + replacement.length;
        } else {
          pIdx = open + 1;
        }
      }

      // 10. Strip variable type annotations: `const x: Type = ...`, `let count: number;`
      const varRe = /\b(const|let|var)\s+([A-Za-z_$][\w$]*|\{[^{}]*\}|\[[^[\]]*\])\s*!?\s*:\s*/g;
      let varMatch;
      while ((varMatch = varRe.exec(code)) !== null) {
        const colonPos = code.indexOf(':', varMatch.index + varMatch[1].length + varMatch[2].length);
        if (colonPos < 0) continue;
        let k = colonPos + 1;
        let depth = 0;
        let angle = 0;
        while (k < code.length) {
          const ch = code[k];
          const next = code[k + 1];
          const prev = code[k - 1];
          if (ch === '(' || ch === '[' || ch === '{') depth++;
          else if (ch === ')' || ch === ']' || ch === '}') { if (depth === 0) break; depth--; }
          else if (ch === '<' && prev !== '<' && next !== '=') angle++;
          else if (ch === '>' && prev !== '=' && prev !== '-' && angle > 0) angle--;
          else if (depth === 0 && angle === 0) {
            if ((ch === '=' && next !== '>' && next !== '=') || ch === ';' || ch === ',' || ch === '\n') break;
            if ((ch === 'o' && next === 'f' || ch === 'i' && next === 'n') && /\s/.test(prev) && /\s/.test(code[k + 2] || '')) break;
          }
          k++;
        }
        const bangPos = code[colonPos - 1] === '!' ? colonPos - 1 : colonPos;
        const blank = code.slice(bangPos, k).replace(/[^\n]/g, '');
        code = code.slice(0, bangPos) + blank + code.slice(k);
        varRe.lastIndex = bangPos + blank.length;
      }

      // 11. Strip class member access modifiers and class field type annotations
      code = code.replace(/(^[ \t]*)(?:(?:public|private|protected|readonly|override)\s+)+(?=(?:static\s+|async\s+)?[A-Za-z_$][\w$]*\s*[(<:;=])/gm, '$1');
      code = code.replace(/(^[ \t]*(?:static\s+)?[A-Za-z_$][\w$]*)\s*(?:[?!]\s*:\s*[A-Za-z_$[][^=,;\n{}]*(?=\s*(?:=(?![>=])|;|\n))|:\s*[A-Za-z_$[][^=,;\n{}]*(?=\s*(?:=(?![>=])|;)))/gm, '$1');

      // 12. Strip `as Type` and `satisfies Type` assertions
      for (let pass = 0; pass < 2; pass++) {
        code = code.replace(/([A-Za-z0-9_$)\]}])\s+\b(?:as|satisfies)\s+(?:const\b|unknown\b|any\b|never\b|[A-Za-z_$][\w$.]*(?:\s*<[^>;\n]*>)?(?:\[\])*(?:\s*[|&]\s*[A-Za-z_$][\w$.]*(?:\s*<[^>;\n]*>)?(?:\[\])*)*)/g, '$1');
      }

      // 13. Strip non-null assertions `expr!.prop`, `expr![i]`, `expr!)` (preserving `!=` and `!==`)
      code = code.replace(/([A-Za-z0-9_$)\]])!(?!=)(\s*(?:\.|\[|\(|,|;|\)|\}|:|\?|\+|-|\*|\/|%|&|\||\n|$))/g, '$1$2');

      return code.replace(/__KREFT_LIT_(\d+)__/g, (_, id) => literals[Number(id)]);
    } finally {
      scanScript = prevScan;
    }
  }

  /* ---------- the compiler: .kreft source -> component definition ---------- */
  function parseKreftScript(source, url) {
    scanScript = true;
    try {
      return parseKreftScriptInner(source, url);
    } finally {
      scanScript = false;
    }
  }

  function parseKreftScriptInner(source, url) {
    const out = [];
    const imports = [];
    const props = {};
    const events = [];
    const propTypes = {};
    let layout;
    let pageTitle;
    let pageMiddleware;

    // Preserve `prop size: 'sm' | 'lg' = 'sm'` type annotations for runtime prop warnings.
    const notePropType = (lhs, hasDefault) => {
      const colonIdx = lhs.indexOf(':');
      if (colonIdx < 0) return;
      const rawName = lhs.slice(0, colonIdx).trim();
      const name = rawName.replace(/\?$/, '').trim();
      const type = lhs.slice(colonIdx + 1).trim();
      if (!type || !IDENT.test(name)) return;
      const isNullable = /(?:^|[|\s])(?:null|undefined|any|unknown)(?:[|\s]|$)/.test(type);
      propTypes[name] = { type, required: !hasDefault && !/\?$/.test(rawName) && !isNullable };
    };

    const keywordRe = /(prop|state|derive|derived|action|when|watch|on|use|shared|share|receive|event|import|saved|session|secure|query|load|every|after|layout|title|middleware|interface|type)(?![\w$])/y;

    // `saved`, `session`, `secure`, `query`, `load`, and `shared` act as keywords only when followed by `name =`
    // or `name: Type =`, so calls like `load(...)` or `query(...)` remain normal JavaScript.
    const isKeywordDeclaration = (offset, word) => {
      const rest = source.slice(offset + word.length, offset + 300);
      const match = rest.match(/^\s+([A-Za-z_$][\w$]*)\s*([:=])/);
      if (!match) return false;
      if (match[2] === '=') return rest[match.index + match[0].length] !== '=';
      return findTopLevelEq(rest.slice(match.index)) > 0;
    };

    const fail = (offset, message) => {
      throw new SyntaxError(`${message} (${url.split('/').pop()}, line ${lineOf(source, offset)})`);
    };

    const parseNameValue = (startOffset, endOffset, keyword) => {
      const slice = source.slice(startOffset, endOffset).trim();
      const eqIdx = findTopLevelEq(slice);
      const lhs = (eqIdx < 0 ? slice : slice.slice(0, eqIdx)).trim();
      const colonIdx = lhs.indexOf(':');
      const name = (colonIdx < 0 ? lhs : lhs.slice(0, colonIdx)).replace(/\?\s*$/, '').trim();
      if (!IDENT.test(name)) fail(startOffset, `"${keyword}" needs a name, like: ${keyword} count = 0`);
      const rawValue = eqIdx < 0 ? null : slice.slice(eqIdx + 1).trim();
      return { name, value: rawValue == null ? null : stripTypeScript(rawValue) };
    };

    // Advance past a statement terminator (`;` or `\n`), but keep any trailing `//` comment for the next step.
    const afterStmt = (endOffset) => (source[endOffset] === ';' || source[endOffset] === '\n' ? endOffset + 1 : endOffset);

    const readBlock = (startOffset) => {
      const open = findBlock(source, startOffset);
      const close = matchBrace(source, open);
      return {
        head: source.slice(startOffset, open).trim(),
        body: source.slice(open + 1, close - 1),
        end: close,
      };
    };

    let i = 0;
    while (i < source.length) {
      if (/\s/.test(source[i])) { i++; continue; }
      if (source[i] === '/' && (source[i + 1] === '/' || source[i + 1] === '*')) {
        i = skipLiteral(source, i);
        continue;
      }
      if (source.startsWith('<!--', i)) {
        const commentEnd = source.indexOf('-->', i);
        i = commentEnd < 0 ? source.length : commentEnd + 3;
        continue;
      }

      keywordRe.lastIndex = i;
      let match = keywordRe.exec(source);

      const declarationWords = ['saved', 'session', 'secure', 'query', 'load', 'shared'];
      if (match && declarationWords.includes(match[1]) && !isKeywordDeclaration(i, match[1])) {
        match = null;
      }
      if (match && (match[1] === 'watch' || match[1] === 'when') && /^\w+\s*\(/.test(source.slice(i))) {
        match = null;
      }
      // `every 30 seconds { ... }` / `after 2 seconds { ... }` — keep normal JS calls like `every(...)` untouched.
      if (match && (match[1] === 'every' || match[1] === 'after')) {
        const preview = source.slice(i, i + 200);
        if (!isDurationHead(preview) && !/^(?:every|after)[ \t]+[^\n{};=]*\{/.test(preview)) match = null;
      }
      if (match && match[1] === 'interface' && !/^interface\s+[A-Za-z_$][\w$]*/.test(source.slice(i, i + 120))) {
        match = null;
      }
      if (match && match[1] === 'type' && !/^type\s+[A-Za-z_$][\w$]*(?:\s*<[^>]*>)?\s*=(?!=)/.test(source.slice(i, i + 160))) {
        match = null;
      }

      // Page-level metadata directives: `layout admin`, `title 'Users'`, `middleware auth, admin`.
      const layoutMatch = match && match[1] === 'layout' &&
        source.slice(i).match(/^layout[ \t]+(?:(['"])([^'"\n]+)\1|([\w./-]+))[ \t]*;?[ \t]*(?=\n|$|\/\/)/);
      if (match && match[1] === 'layout' && !layoutMatch) match = null;
      if (layoutMatch) {
        layout = layoutMatch[2] || layoutMatch[3];
        if (layout === 'none' || layout === 'false') layout = false;
        i += layoutMatch[0].length;
        continue;
      }

      if (match && match[1] === 'title') {
        const titleMatch = source.slice(i).match(/^title[ \t]+(['"])([^'"\n]*)\1[ \t]*;?[ \t]*(?=\n|$|\/\/)/);
        if (titleMatch) {
          pageTitle = titleMatch[2];
          i += titleMatch[0].length;
          continue;
        }
        match = null;
      }

      if (match && match[1] === 'middleware') {
        const mwMatch = source.slice(i).match(/^middleware[ \t]+([\w.:-]+(?:[ \t]*,[ \t]*[\w.:-]+)*)[ \t]*;?[ \t]*(?=\n|$|\/\/)/);
        if (mwMatch) {
          pageMiddleware = mwMatch[1].split(/[ \t]*,[ \t]*/);
          i += mwMatch[0].length;
          continue;
        }
        match = null;
      }

      if (!match) {
        const end = readExpr(source, i);
        const stmt = stripTypeScript(source.slice(i, end)).trim();
        if (stmt) out.push(stmt + ';');
        i = afterStmt(end);
        continue;
      }

      const word = match[1];
      const afterWord = i + word.length;

      try {
        if (word === 'interface') {
          const open = findBlock(source, afterWord);
          const close = matchBrace(source, open);
          i = afterStmt(close);
          continue;
        }

        if (word === 'type') {
          let k = afterWord + source.slice(afterWord).indexOf('=') + 1;
          let depth = 0;
          let angle = 0;
          while (k < source.length) {
            const afterLit = skipLiteral(source, k);
            if (afterLit >= 0) { k = afterLit; continue; }
            const ch = source[k];
            const next = source[k + 1];
            const prev = source[k - 1];
            if (ch === '(' || ch === '[' || ch === '{') depth++;
            else if (ch === ')' || ch === ']' || ch === '}') { if (depth > 0) depth--; }
            else if (ch === '<' && prev !== '<' && next !== '=') angle++;
            else if (ch === '>' && prev !== '=' && prev !== '-' && angle > 0) angle--;
            else if (depth === 0 && angle === 0) {
              if (ch === ';') { k++; break; }
              if (ch === '\n' && !/^[ \t]*([|&?:])/.test(source.slice(k + 1))) break;
            }
            k++;
          }
          i = afterStmt(k);
          continue;
        }

        if (word === 'import') {
          const end = readExpr(source, i);
          const rawImport = source.slice(i, end).trim();
          if (!/^import\s+type\b/.test(rawImport)) {
            const cleanedImport = stripTypeScript(rawImport).trim();
            if (cleanedImport) imports.push(cleanedImport);
          }
          i = afterStmt(end);
          continue;
        }

        if (word === 'prop' || word === 'event' || word === 'use') {
          const end = readExpr(source, afterWord);
          const body = source.slice(afterWord, end).trim();
          const eqIdx = findTopLevelEq(body);

          if (word === 'prop' && eqIdx > 0) {
            const { name, value } = parseNameValue(afterWord, end, 'prop');
            props[name] = value;
            notePropType(body.slice(0, eqIdx), true);
          } else if (word === 'use' && eqIdx > 0) {
            const { name, value } = parseNameValue(afterWord, end, 'use');
            out.push(`$h.use(${JSON.stringify(name)}, () => (${value}));`);
          } else if ((word === 'prop' || word === 'event') && body.includes(':')) {
            const colonIdx = body.indexOf(':');
            const name = body.slice(0, colonIdx).replace(/\?\s*$/, '').trim();
            if (!IDENT.test(name) && word !== 'event') fail(afterWord, `Invalid name "${name}"`);
            if (word === 'prop') {
              props[name] = null;
              notePropType(body, false);
            } else {
              events.push(name);
            }
          } else {
            for (const rawName of body.split(',').map((s) => s.trim()).filter(Boolean)) {
              const name = rawName.split(':')[0].replace(/\?\s*$/, '').trim();
              if (!IDENT.test(name) && word !== 'event') fail(afterWord, `Invalid name "${name}"`);
              if (word === 'prop') props[name] = null;
              else if (word === 'event') events.push(name);
              else out.push(`$h.use(${JSON.stringify(name)});`);
            }
          }
          i = afterStmt(end);
          continue;
        }

        if (word === 'state' || word === 'derive' || word === 'derived' || word === 'share' || word === 'receive') {
          // `receive mut cart`: a borrow that may change what it receives. `receive mut` alone still receives "mut".
          const mutWord = word === 'receive' ? /^[ \t]+mut[ \t]+(?=[A-Za-z_$])/.exec(source.slice(afterWord, afterWord + 40)) : null;
          const nameStart = mutWord ? afterWord + mutWord[0].length : afterWord;
          const end = readExpr(source, nameStart);
          const { name, value } = parseNameValue(nameStart, end, word);
          if (value == null && word !== 'receive') {
            fail(afterWord, `"${word} ${name}" needs a value, like: ${word} ${name} = 0`);
          }
          const getterFn = `() => (${value == null ? 'undefined' : value})`;
          const helperName = word === 'derived' ? 'derive' : word;
          out.push(word === 'receive'
            ? `$h.receive(${JSON.stringify(name)}, ${getterFn}, ${value != null}, ${!!mutWord});`
            : `$h.${helperName}(${JSON.stringify(name)}, ${getterFn});`);
          i = afterStmt(end);
          continue;
        }

        // `shared settings = { ... }`: reactive state that is also shared with descendant components.
        if (word === 'shared') {
          const end = readExpr(source, afterWord);
          const { name, value } = parseNameValue(afterWord, end, word);
          if (value == null || !String(value).trim()) {
            fail(afterWord, `"shared ${name}" needs a value, like: shared ${name} = { theme: 'dark' }`);
          }
          out.push(`$h.shared(${JSON.stringify(name)}, () => (${value}));`);
          i = afterStmt(end);
          continue;
        }

        if (word === 'saved' || word === 'session' || word === 'secure' || word === 'query') {
          const end = readExpr(source, afterWord);
          const rawText = source.slice(afterWord, end).trim();
          const eqIdx = findTopLevelEq(rawText);
          const lhs = (eqIdx < 0 ? rawText : rawText.slice(0, eqIdx)).trim();
          const colonIdx = lhs.indexOf(':');
          const name = (colonIdx < 0 ? lhs : lhs.slice(0, colonIdx)).replace(/\?\s*$/, '').trim();
          if (!IDENT.test(name)) fail(afterWord, `"${word}" needs a name, like: ${word} count = 0`);

          const rawVal = eqIdx < 0 ? null : rawText.slice(eqIdx + 1).trim();
          if (rawVal == null) fail(afterWord, `"${word} ${name}" needs a value, like: ${word} ${name} = []`);

          const keyMatch = rawVal.match(/^([\s\S]*?)\s+as\s+(['"])([^'"]+)\2\s*$/);
          const cleanVal = stripTypeScript(keyMatch ? keyMatch[1] : rawVal);
          const customKey = keyMatch ? JSON.stringify(keyMatch[3]) : 'null';
          out.push(`$h.${word}(${JSON.stringify(name)}, () => (${cleanVal}), ${customKey});`);
          i = afterStmt(end);
          continue;
        }

        if (word === 'load') {
          const end = readExpr(source, afterWord);
          const { name, value } = parseNameValue(afterWord, end, 'load');
          if (value == null) fail(afterWord, `"load ${name}" needs something to load, like: load ${name} = api.get('/api/${name}')`);
          out.push(`$h.load(${JSON.stringify(name)}, () => (${value}));`);
          i = afterStmt(end);
          continue;
        }

        if (word === 'action') {
          const { head, body, end } = readBlock(afterWord);
          const cleanHead = head.replace(/^(async\s+)?(function\s+)?/, '').trim();
          const nameMatch = cleanHead.match(/^([A-Za-z_$][\w$]*)/);
          if (!nameMatch) fail(afterWord, 'Write an action like: action save(item) { … }');

          const actName = nameMatch[1];
          let restHead = cleanHead.slice(actName.length).trim();

          // Skip optional generic `<T, U>` before `(`.
          if (restHead.startsWith('<')) {
            let angle = 0;
            let k = 0;
            while (k < restHead.length) {
              if (restHead[k] === '<') angle++;
              else if (restHead[k] === '>') {
                angle--;
                if (angle === 0) { k++; break; }
              }
              k++;
            }
            restHead = restHead.slice(k).trim();
          }

          let paramsCode = '()';
          if (restHead.startsWith('(')) {
            const pClose = matchBrace(restHead, 0);
            paramsCode = '(' + stripTsParams(restHead.slice(1, pClose - 1)) + ')';
          } else if (restHead) {
            fail(afterWord, 'Write an action like: action save(item) { … }');
          }

          const cleanBody = stripTypeScript(body);
          const isAsync = /\basync\b/.test(head) || /\bawait\b/.test(cleanBody) ? 'async ' : '';
          out.push(`$h.action(${JSON.stringify(actName)}, ${isAsync}function ${actName}${paramsCode} {${cleanBody}\n});`);
          i = end;
          continue;
        }

        if (word === 'every' || word === 'after') {
          const { head, body, end } = readBlock(afterWord);
          const ms = durationMs(head);
          if (ms == null) {
            const example = word === 'every' ? '30 seconds' : '2 seconds';
            const unitExample = word === 'every' ? 'minute' : 'second';
            fail(afterWord, `Write it like: ${word} ${example} { … } or ${word} ${unitExample} { … } (ms, seconds, minutes or hours)`);
          }
          const cleanBody = stripTypeScript(body);
          const isAsync = /\bawait\b/.test(cleanBody) ? 'async ' : '';
          out.push(`$h.${word}(() => (${ms}), ${isAsync}function () {${cleanBody}\n});`);
          i = end;
          continue;
        }

        if (word === 'when' || word === 'watch') {
          const { head, body, end } = readBlock(afterWord);
          if (!head) fail(afterWord, `"${word}" needs something to check, like: ${word} count > 5 { … }`);

          // Support `watch query after 300ms` and `watch draft after 1 second, at most 5 seconds`.
          const delayMatch = word === 'watch' ? head.match(/^([\s\S]+?)\s+after\s+(\S[\s\S]*)$/) : null;
          const maxMatch = delayMatch ? delayMatch[2].match(/^([\s\S]*?)\s*,\s*at\s+most\s+([\s\S]+)$/) : null;
          const delay = delayMatch ? durationMs(maxMatch ? maxMatch[1] : delayMatch[2]) : null;
          const maxWait = maxMatch ? durationMs(maxMatch[2]) : null;

          if (delayMatch && delay == null) {
            fail(afterWord, `Write it like: watch ${delayMatch[1].trim()} after 300ms { … } (ms, seconds, minutes or hours)`);
          }
          if (maxMatch && maxWait == null) {
            fail(afterWord, `Write it like: watch ${delayMatch[1].trim()} after 1 second, at most 5 seconds { … } (ms, seconds, minutes or hours)`);
          }

          const cleanHead = stripTypeScript(delay != null ? delayMatch[1] : head);
          const cleanBody = stripTypeScript(body);
          const isAsync = /\bawait\b/.test(cleanBody) ? 'async ' : '';
          const delayArg = delay != null ? `, () => (${delay})` : '';
          const maxArg = maxWait != null ? `, () => (${maxWait})` : '';
          out.push(`$h.${word}(() => (${cleanHead}), ${isAsync}function (value, old) {${cleanBody}\n}${delayArg}${maxArg});`);
          i = end;
          continue;
        }

        if (word === 'on') {
          const { head, body, end } = readBlock(afterWord);
          const cleanBody = stripTypeScript(body);
          const isAsync = /\bawait\b/.test(cleanBody) ? 'async ' : '';
          out.push(`$h.on(${JSON.stringify(head)}, ${isAsync}function () {${cleanBody}\n});`);
          i = end;
          continue;
        }
      } catch (error) {
        if (error instanceof SyntaxError && /line \d+\)$/.test(error.message)) throw error;
        fail(i, error.message);
      }
    }

    return { code: out.join('\n'), imports, props, propTypes, events, layout, pageTitle, pageMiddleware };
  }

  // Injects a CSS file imported by a `.kreft` component once, placed before component styles.
  function addStylesheet(href) {
    if (typeof document === 'undefined') return;
    const fullUrl = new URL(href, document.baseURI).href;
    if ([...document.querySelectorAll('link[rel="stylesheet"]')].some((link) => link.href === fullUrl)) return;

    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = fullUrl;
    link.setAttribute('data-kreft-import', '');
    const firstStyle = document.head.querySelector('style[data-kreft], link[data-kreft-presets]');
    document.head.insertBefore(link, firstStyle);
  }

  // Matches local or remote `.json` URLs (excluding bare package specifiers handled by import maps).
  const isJsonUrl = (url) => /^(?:https?:\/\/|file:\/\/|\.{0,2}\/)/i.test(url) && /\.json(?:[?#].*)?$/i.test(url);

  // Fetches a `.json` file as an ES-module-shaped object so default, named, and namespace imports all work.
  async function loadJsonModule(url) {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Could not load JSON "${url}" (HTTP ${response.status}). Check that the file exists and is reachable.`);
    }
    let data;
    try {
      data = await response.json();
    } catch (err) {
      throw new Error(`Invalid JSON in "${url}": ${err && err.message ? err.message : err}`);
    }
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      return { ...data, default: data };
    }
    return { default: data };
  }

  // Loads `import` statements once per `.kreft` file; `.kreft` imports register as local components.
  async function resolveImports(importList, url) {
    const values = {};
    const components = {};

    for (const statement of importList) {
      const match = statement.match(/^import\s+(?:([\s\S]+?)\s+from\s+)?(['"])(.+?)\2/);
      if (!match) {
        warn(`Can't read import: ${statement}`);
        continue;
      }

      const [, bindings, , specifier] = match;
      if (/^(?:kreftjs|kreft)(\.js)?$/.test(specifier)) continue; // Kreft's own APIs are already in scope.

      const resolvedUrl = /^\.{0,2}\//.test(specifier) ? new URL(specifier, url).href : specifier;
      if (isKreftUrl(specifier)) {
        if (bindings && IDENT.test(bindings.trim())) {
          components[bindings.trim()] = kreftComponent(resolvedUrl);
        }
        continue;
      }

      if (/\.css(?:[?#].*)?$/i.test(specifier)) {
        addStylesheet(resolvedUrl === specifier ? Kreftjs.__npmBase + specifier : resolvedUrl);
        continue;
      }

      const mod = await Kreftjs.__import(resolvedUrl);
      if (!bindings) continue;

      for (const part of bindings.split(/,(?![^{]*\})/).map((s) => s.trim())) {
        if (part.startsWith('* as ')) {
          values[part.slice(5).trim()] = mod;
        } else if (part[0] === '{') {
          for (const spec of part.slice(1, -1).split(',').map((s) => s.trim()).filter(Boolean)) {
            const [exportedName, localName] = spec.split(/\s+as\s+/);
            values[(localName || exportedName).trim()] = mod[exportedName.trim()];
          }
        } else {
          values[part] = mod.default;
        }
      }
    }

    return { values, components };
  }

  /* ================================================================
   * Kreftjs.theme — reactive light / dark / system theme controller
   *   theme.current: 'auto' | 'dark' | 'light'
   *   theme.dark / isDark: boolean
   *   theme.toggle(): switches between dark and light
   *   theme.set(mode): 'dark' | 'light' | 'auto'
   * ================================================================ */
  function createTheme() {
    const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';
    const storageKey = 'kreft-theme';

    const getSavedMode = () => {
      try {
        return isBrowser ? localStorage.getItem(storageKey) || 'auto' : 'auto';
      } catch (_) {
        return 'auto';
      }
    };

    const getSystemDark = () => Boolean(
      isBrowser && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
    );

    const currentRef = ref(getSavedMode());
    const systemDarkRef = ref(getSystemDark());

    const syncThemeDom = () => {
      if (!isBrowser) return;
      const mode = currentRef.value;
      const isDark = mode === 'dark' || (mode === 'auto' && systemDarkRef.value);
      const applied = isDark ? 'dark' : 'light';

      document.documentElement.setAttribute('data-theme', applied);
      document.documentElement.setAttribute('data-bs-theme', applied);
      if (document.documentElement.classList) {
        document.documentElement.classList.toggle('dark', isDark);
        document.documentElement.classList.toggle('light', !isDark);
      }
      if (document.documentElement.style.colorScheme !== applied) {
        document.documentElement.style.colorScheme = applied;
      }

      try {
        if (mode === 'auto') localStorage.removeItem(storageKey);
        else localStorage.setItem(storageKey, mode);
      } catch (_) {
        // Storage blocked.
      }
    };

    if (isBrowser) {
      if (window.matchMedia) {
        const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
        const onMediaChange = (event) => {
          systemDarkRef.value = !!event.matches;
          if (currentRef.value === 'auto') syncThemeDom();
        };
        if (mediaQuery.addEventListener) mediaQuery.addEventListener('change', onMediaChange);
        else if (mediaQuery.addListener) mediaQuery.addListener(onMediaChange);
      }
      syncThemeDom();
    }

    const themeObj = reactive({
      get current() { return currentRef.value; },
      set current(val) { themeObj.set(val); },
      get dark() {
        return currentRef.value === 'dark' || (currentRef.value === 'auto' && systemDarkRef.value);
      },
      get isDark() { return this.dark; },
      set(mode) {
        if (mode !== 'dark' && mode !== 'light' && mode !== 'auto') mode = 'auto';
        currentRef.value = mode;
        syncThemeDom();
      },
      toggle() {
        this.set(this.dark ? 'light' : 'dark');
      },
    });

    return themeObj;
  }

  const theme = createTheme();

  function wrapKreftAction(fn) {
    const loadingRef = ref(false);
    const errorRef = ref(null);
    const errorsRef = ref(null);

    const recordError = (error) => {
      errorRef.value = (error && ((error.data && error.data.message) || error.message)) || String(error);
      errorsRef.value = (error && ((error.data && error.data.errors) || error.errors)) || null;
    };

    const wrapped = function wrappedAction(...args) {
      errorRef.value = null;
      errorsRef.value = null;
      let result;
      try {
        result = fn.apply(this, args);
      } catch (error) {
        recordError(error);
        throw error;
      }

      if (result && typeof result.then === 'function') {
        loadingRef.value = true;
        return result.then(
          (val) => {
            loadingRef.value = false;
            return val;
          },
          (error) => {
            loadingRef.value = false;
            recordError(error);
            throw error;
          }
        );
      }
      return result;
    };

    Object.defineProperties(wrapped, {
      loading: { get: () => loadingRef.value, enumerable: true },
      pending: { get: () => loadingRef.value, enumerable: true },
      error: { get: () => errorRef.value, enumerable: true },
      errors: { get: () => errorsRef.value, enumerable: true },
      reset: {
        value: () => {
          loadingRef.value = false;
          errorRef.value = null;
          errorsRef.value = null;
        },
        enumerable: false,
      },
    });
    return wrapped;
  }

  // Runs a compiled `.kreft` component script for a single component instance.
  function runKreft(runFn, imports, props, send) {
    const instance = currentInstance;
    const ctx = instance ? instance.ctx : {};
    const globals = (instance && instance.appContext && instance.appContext.config && instance.appContext.config.globals) || {};
    const stateObj = reactive({});
    const rawState = toRaw(stateObj);
    // Imported values and functions are exposed directly to the component template.
    for (const key in imports) rawState[key] = imports[key];

    const startHooks = [];
    const hasState = (key) => hasOwn(rawState, key);
    const componentName = (instance && instance.def && instance.def.__name) || 'A component';
    // Timers and connections the script starts belong to this component (see "ownership" above).
    let owner = null;
    const isOwned = (key) => !!(instance && instance.scope) && isOwnableName(key);
    const ownedByThis = (key) => {
      if (!owner) owner = createOwner(instance);
      return ownedVersion(owner, key);
    };

    const scope = new Proxy({}, {
      has: (_, key) => typeof key === 'string' && (
        hasState(key) ||
        (instance && hasOwn(instance.propsOptions, key)) ||
        hasOwn(imports, key) ||
        key === 'send' || key === 'props' || key === 'theme' ||
        hasOwn(publicGetters, key) || hasOwn(globals, key) || hasOwn(Kreftjs, key) || isOwned(key)
      ),
      get: (_, key) => {
        if (typeof key !== 'string') return undefined;
        if (hasState(key)) return stateObj[key];
        if (instance && hasOwn(instance.propsOptions, key)) return props[key];
        if (hasOwn(imports, key)) return imports[key];
        if (key === 'send') return send;
        if (key === 'props') return props;
        if (key === 'theme') return theme;
        if (hasOwn(publicGetters, key) || hasOwn(globals, key)) return ctx[key];
        if (isOwned(key)) return ownedByThis(key);
        return Kreftjs[key];
      },
      set: (_, key, value) => {
        if (hasState(key)) {
          stateObj[key] = value;
        } else if (instance && hasOwn(instance.propsOptions, key)) {
          warn(`"${key}" is a prop, so it can't be changed here. Send an event to the parent instead.`);
        } else {
          warn(`"${key}" is not a state. Declare it first: state ${key} = …`);
        }
        return true;
      },
    });

    // Validates a timer delay in ms, clamped to the 32-bit browser timer maximum (~24.8 days).
    function timerWait(value, label) {
      const ms = Number(value);
      if (!(ms >= 0)) {
        warn(`"${label}" needs a time, like 30 seconds, and got ${String(value)}: it does not run.`);
        return null;
      }
      if (ms > 2147483647) {
        warn(`"${label}": ${ms}ms is longer than a browser timer can wait (about 24.8 days); it waits that long instead.`);
        return 2147483647;
      }
      return ms;
    }

    function registerTimer(msFn, callback, repeat) {
      if (typeof window !== 'undefined' && (window.__KREFT_SSR__ || window.__KREFT_PRERENDER__)) return;
      if (!instance || !instance.hooks) return warn(`"${repeat ? 'every' : 'after'}" works inside a component.`);

      let timerId = null;
      let done = false;
      let busy = false;

      const stop = () => {
        if (timerId == null) return;
        (repeat ? clearInterval : clearTimeout)(timerId);
        timerId = null;
      };

      const tick = () => {
        // Prevent overlapping runs if an async callback takes longer than the interval.
        if (busy) return;
        const result = safeCall(callback);
        if (result && typeof result.then === 'function') {
          busy = true;
          result.then(() => { busy = false; }, () => { busy = false; });
        }
      };

      const start = () => {
        if (timerId != null || done) return;
        let wait = timerWait(msFn(), repeat ? 'every' : 'after');
        if (wait == null) return;
        if (repeat && wait < 10) {
          warn(`"every ${wait}ms" would run without a pause: it runs every 10ms.`);
          wait = 10;
        }
        if (repeat) {
          timerId = setInterval(tick, wait);
        } else {
          timerId = setTimeout(() => {
            timerId = null;
            done = true;
            safeCall(callback);
          }, wait);
        }
      };

      instance.hooks.ready.push(start);
      instance.hooks.destroy.push(stop);
      if (repeat) {
        instance.hooks.hide.push(stop);
        instance.hooks.show.push(start);
      }
    }

    const helpers = {
      state: (key, initFn) => { rawState[key] = initFn(); },
      derive: (key, getterFn) => { rawState[key] = computed(getterFn); },
      use: (key, factoryFn) => { rawState[key] = factoryFn ? factoryFn() : store(key); },
      action: (key, fn) => { rawState[key] = wrapKreftAction(fn); },
      saved: (key, initFn, customKey) => {
        const storeKey = customKey || `${(instance && instance.def && instance.def.__name) || 'app'}.${key}`;
        rawState[key] = readStoredValue(storage, storeKey, initFn());
        keepSaved(() => stateObj[key], (val) => { stateObj[key] = val; }, storeKey);
      },
      session: (key, initFn, customKey) => {
        const storeKey = customKey || `${(instance && instance.def && instance.def.__name) || 'app'}.${key}`;
        rawState[key] = readStoredValue(sessionStore, storeKey, initFn());
        keepSession(() => stateObj[key], (val) => { stateObj[key] = val; }, storeKey);
      },
      // A browser has no Keychain: the value is kept in memory only (see `secure` above), never in localStorage.
      secure: (key, initFn, customKey) => {
        const storeKey = secureStateKey((instance && instance.def && instance.def.__name) || 'app', key, customKey);
        rawState[key] = readSecureMemory(storeKey, initFn());
        keepSecure(() => stateObj[key], (val) => { stateObj[key] = val; }, storeKey, () => initFn());
      },
      query: (key, initFn, customKey) => {
        const paramName = customKey || key;
        const fallback = initFn();
        rawState[key] = readQueryParam(paramName, fallback);
        keepQuery(() => stateObj[key], (val) => { stateObj[key] = val; }, paramName, fallback);
      },
      load: (key, loaderFn) => { rawState[key] = resource(loaderFn); },
      share: (key, valueFn) => share(key, valueFn()),
      // `shared key = ...`: local state shared as a live getter/setter so descendants track full replacements.
      shared: (key, initFn) => {
        rawState[key] = initFn();
        const sharedState = computed({ get: () => stateObj[key], set: (val) => { stateObj[key] = val; } });
        sharedOwners.set(sharedState, componentName);
        share(key, sharedState);
      },
      // `receive key` borrows to read; `receive mut key` (mutable) borrows to change (see "borrowing" above).
      receive: (key, fallbackFn, hasFallback, mutable) => {
        const received = hasFallback ? receive(key, fallbackFn()) : receive(key);
        rawState[key] = mutable ? received : borrowReadOnly(received, key, componentName);
      },
      when: (condFn, fn) => doWatch(() => !!condFn(), (matched) => { if (matched) fn(); }, { immediate: true }),
      watch: (sourceFn, fn, delayFn, maxWaitFn) => {
        // Wrap watched objects on each run so in-place mutations still register as changes.
        let isDeep;
        let runHandler = (value, old) => (isDeep ? fn(value.value, old && old.value) : fn(value, old));

        if (delayFn) {
          const baseHandler = runHandler;
          let debounceTimer = null;
          let firstOld;
          let latestValue;
          let firstChangeAt = 0;

          const fire = () => {
            clearTimeout(debounceTimer);
            debounceTimer = null;
            baseHandler(latestValue, firstOld);
          };

          runHandler = (value, old) => {
            if (debounceTimer == null) {
              firstOld = old;
              firstChangeAt = Date.now();
            } else {
              clearTimeout(debounceTimer);
            }
            latestValue = value;

            let wait = timerWait(delayFn(), 'watch … after');
            wait = wait == null ? 0 : wait;
            if (maxWaitFn) {
              const cap = timerWait(maxWaitFn(), 'watch … at most');
              if (cap != null) wait = Math.max(0, Math.min(wait, firstChangeAt + cap - Date.now()));
            }
            debounceTimer = setTimeout(fire, wait);
          };

          // Flush pending debounced work on unmount (e.g. saving a draft) unless running in SSR.
          if (instance && instance.hooks) {
            instance.hooks.destroy.push(() => {
              if (debounceTimer == null) return;
              if (typeof window !== 'undefined' && (window.__KREFT_SSR__ || window.__KREFT_PRERENDER__)) {
                clearTimeout(debounceTimer);
                debounceTimer = null;
                return;
              }
              fire();
            });
          }
        }

        doWatch(() => {
          const val = sourceFn();
          if (isDeep === undefined) isDeep = isObject(val);
          return isDeep ? { value: traverse(val) } : val;
        }, runHandler);
      },
      every: (msFn, fn) => registerTimer(msFn, fn, true),
      after: (msFn, fn) => registerTimer(msFn, fn, false),
      on: (hookName, fn) => {
        if (hookName === 'start') {
          startHooks.push(fn);
        } else if (instance && instance.hooks && hasOwn(instance.hooks, hookName) && hookName !== 'destroyed') {
          instance.hooks[hookName].push(fn);
        } else if (instance) {
          warn(`Unknown "on ${hookName}". Use: on start, ready, update, show, hide or destroy.`);
        }
      },
    };

    runFn(scope, helpers);
    startHooks.forEach((fn) => waitFor(safeCall(fn))); // Async `on start` hooks are waited for by <kreft-wait>.
    return stateObj;
  }

  // Parses human durations like `30 seconds`, `500ms`, `delay ms`, or `minute` into JS ms expressions.
  const DURATION_UNITS = {
    ms: 1, millisecond: 1, milliseconds: 1,
    s: 1000, sec: 1000, secs: 1000, second: 1000, seconds: 1000,
    m: 60000, min: 60000, mins: 60000, minute: 60000, minutes: 60000,
    h: 3600000, hour: 3600000, hours: 3600000,
  };
  const UNIT = '(milliseconds?|ms|seconds?|secs?|s|minutes?|mins?|m|hours?|h)';
  const DURATION_RE = new RegExp(`^\\s*(?:(\\d+(?:\\.\\d+)?)\\s*${UNIT}|([A-Za-z_$][\\w$.]*|\\([^()]*\\))\\s+${UNIT}|(millisecond|second|minute|hour))\\s*$`);

  function durationMs(text) {
    const match = DURATION_RE.exec(String(text));
    if (!match) return null;
    if (match[1]) return String(Number(match[1]) * DURATION_UNITS[match[2]]);
    if (match[3]) return `(${match[3]}) * ${DURATION_UNITS[match[4]]}`;
    return String(DURATION_UNITS[match[5]]);
  }

  function isDurationHead(text) {
    const match = /^(?:every|after)[ \t]+([^\n{]*)\{/.exec(text);
    return !!match && durationMs(match[1]) != null;
  }

  // Pure text split shared by the browser compiler and `kreft build`: `.kreft` source -> structured parts.
  function splitKreft(source, url = 'inline.kreft') {
    const name = (url.split('/').pop() || '').replace(/[?#].*$/, '').replace(EXT_RE, '');
    source = source.replace(/\r\n?/g, '\n');

    // Linear extraction of `<view>...</view>` avoids regex backtracking on large files.
    const viewOpenIdx = source.search(/<view(\s[^>]*)?>/i);
    const viewCloseIdx = source.toLowerCase().lastIndexOf('</view>');
    if (viewOpenIdx === -1 || viewCloseIdx === -1 || viewCloseIdx <= viewOpenIdx) {
      throw new SyntaxError(`${name}.kreft has no <view> … </view>`);
    }

    const viewOpenTagMatch = source.slice(viewOpenIdx).match(/^<view(\s[^>]*)?>/i);
    const viewContentStart = viewOpenIdx + viewOpenTagMatch[0].length;
    const viewContent = source.slice(viewContentStart, viewCloseIdx);
    const fullViewTag = source.slice(viewOpenIdx, viewCloseIdx + 7);

    const styleMatches = [...source.matchAll(/<style(\s[^>]*)?>([\s\S]*?)<\/style>/gi)];
    let script = source;
    // Replace <view> and <style> blocks with spaces (keeping newlines) so line numbers stay accurate.
    for (const blockText of [fullViewTag, ...styleMatches.map((m) => m[0])]) {
      script = script.replace(blockText, (segment) => segment.replace(/[^\n]/g, ' '));
    }
    script = script.replace(/<\/?script(\s[^>]*)?>/gi, (tag) => tag.replace(/[^\n]/g, ' '));

    const parsed = parseKreftScript(script, url);
    return {
      name,
      template: viewContent,
      code: parsed.code,
      imports: parsed.imports,
      props: parsed.props,
      propTypes: parsed.propTypes,
      events: parsed.events,
      layout: parsed.layout,
      styles: styleMatches.map((m) => ({ css: m[2], scoped: /\bscoped\b/.test(m[1] || '') })),
    };
  }

  function propType(sample) {
    if (typeof sample === 'number') return Number;
    if (typeof sample === 'boolean') return Boolean;
    if (typeof sample === 'string') return String;
    return undefined;
  }

  // Builds a runtime component definition from compiled parts (browser compiler or `kreft build`).
  function makeKreftDef(parts, importedValues) {
    const def = {
      __name: parts.name,
      template: parts.template,
      props: parts.props,
      components: parts.components || {},
      init: (props, ctx = {}) => runKreft(parts.run, importedValues || {}, props, ctx.send),
    };
    if (parts.events && parts.events.length) def.events = parts.events;
    if (parts.layout !== undefined) def.layout = parts.layout;
    if (parts.scopeId) def.__scopeId = parts.scopeId;
    return def;
  }

  async function compileKreft(source, url = 'inline.kreft') {
    const parts = splitKreft(source, url);
    const { values, components } = await resolveImports(parts.imports, url);

    let runFn;
    try {
      runFn = new Function('$scope', '$h', `with ($scope) {\n${parts.code}\n}`);
    } catch (error) {
      throw new SyntaxError(`${parts.name}.kreft: ${error.message}`);
    }

    const props = {};
    for (const propName in parts.props) {
      const defaultExpr = parts.props[propName];
      if (defaultExpr == null) {
        props[propName] = {};
      } else {
        const makeDefault = new Function(`return (${defaultExpr})`);
        let sample;
        try {
          sample = makeDefault();
        } catch (_) {
          // Default expression depends on runtime values; skip type inference.
        }
        props[propName] = isFunction(sample)
          ? { type: Function, default: sample }
          : { type: propType(sample), default: makeDefault };
      }
      if (parts.propTypes && parts.propTypes[propName]) {
        typedProp(props[propName], parts.propTypes[propName]);
      }
    }

    let scopeId = null;
    for (let { css, scoped } of parts.styles) {
      if (scoped) {
        scopeId = scopeId || 'data-s-' + hashString(url);
        css = scopeCss(css, scopeId);
      }
      const styleId = 'kreft-style-' + hashString(url + css);
      if (!document.getElementById(styleId)) {
        const styleEl = document.createElement('style');
        styleEl.id = styleId;
        styleEl.setAttribute('data-kreft', url);
        styleEl.textContent = css;
        document.head.appendChild(styleEl);
      }
    }

    return makeKreftDef({
      name: parts.name,
      template: parts.template,
      props,
      events: parts.events,
      layout: parts.layout,
      scopeId,
      components,
      run: runFn,
    }, values);
  }

  // Called by `kreft build` bundles to register precompiled components into the runtime cache.
  function defineCompiled(filePath, parts) {
    const absoluteUrl = new URL(filePath, document.baseURI).href;
    const entry = parts.loadValues
      ? lazy(() => parts.loadValues().then((values) => makeKreftDef(parts, values)))
      : makeKreftDef(parts, {});
    kreftCache.set(absoluteUrl, entry);
  }

  function markScope(fragment, scopeAttr) {
    fragment.querySelectorAll('*').forEach((element) => {
      element.setAttribute(scopeAttr, '');
      if (element.tagName === 'TEMPLATE') markScope(element.content, scopeAttr);
    });
  }

  function scopeSelector(selector, scopeAttr) {
    const deepMatch = selector.match(/^(.*?)\s*:deep\((.*)\)\s*$/); // `.card :deep(a)` targets child components.
    if (deepMatch) {
      const prefix = deepMatch[1] ? scopeSelector(deepMatch[1], scopeAttr) : `[${scopeAttr}]`;
      return `${prefix} ${deepMatch[2]}`;
    }
    // Insert the scope attribute before any trailing pseudo-classes/pseudo-elements.
    const match = selector.match(/^(.*?)((?:::?[\w-]+(?:\([^)]*\))?)*)$/);
    return match[1] + `[${scopeAttr}]` + match[2];
  }

  function scopeCss(css, scopeAttr) {
    const cleaned = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const rewriteBlock = (input) => {
      let output = '';
      let pos = 0;
      while (pos < input.length) {
        const open = input.indexOf('{', pos);
        if (open < 0) {
          output += input.slice(pos);
          break;
        }
        let depth = 1;
        let cursor = open + 1;
        while (cursor < input.length && depth) {
          if (input[cursor] === '{') depth++;
          else if (input[cursor] === '}') depth--;
          cursor++;
        }
        const selector = input.slice(pos, open).trim();
        const body = input.slice(open + 1, cursor - 1);
        if (/^@(media|supports|container|layer)/.test(selector)) {
          output += `${selector}{${rewriteBlock(body)}}`;
        } else if (selector[0] === '@') {
          output += `${selector}{${body}}`; // Leave @keyframes, @font-face untouched.
        } else {
          const scopedList = selector.split(',').map((part) => scopeSelector(part.trim(), scopeAttr)).join(', ');
          output += `${scopedList}{${body}}`;
        }
        pos = cursor;
      }
      return output;
    };
    return rewriteBlock(cleaned);
  }

  const load = (url) => kreftComponent(url);

  /* ================================================================
   * Template engine — render a template + data to an HTML string
   *   Kreftjs.render('<li k-each="u in users">{{ u }}</li>', { users: ['Ali'] })
   * Output is escaped by default ({{ }}); use k-html for trusted HTML.
   * ================================================================ */
  function render(template, data = {}, options = {}) {
    const container = document.createElement('div');
    const app = createApp({ template, init: () => data });
    Object.entries(options.components || {}).forEach(([name, comp]) => app.component(name, comp));
    Object.entries(options.directives || {}).forEach(([name, dir]) => app.directive(name, dir));

    renderingString = true;
    try {
      app.mount(container);
    } finally {
      renderingString = false;
    }

    const html = container.innerHTML;
    app.unmount();
    return html;
  }

  /* ================================================================
   * Router
   *   const router = Kreftjs.router({ routes: [
   *     { path: '/', component: Home },
   *     { path: '/users/:id', component: User, props: true, meta: { title: 'User' } },
   *     { path: '/old', redirect: '/' },
   *     { path: '*', component: NotFound },
   *   ] })
   *   app.use(router)  ->  <kreft-link to="/">, <kreft-view>, $route, $router
   * ================================================================ */
  const ROUTER_KEY = Symbol('router');

  function compileRoute(record) {
    const keys = [];
    let pattern;

    if (record.path === '*' || /\(\.\*\)/.test(record.path)) {
      pattern = '.*';
    } else {
      pattern = record.path
        .replace(/\/$/, '')
        .replace(/[.+^${}|[\]\\]/g, '\\$&')
        .replace(/\/:(\w+)(\?)?/g, (_, name, optional) => {
          keys.push(name);
          return optional ? '(?:/([^/]+))?' : '/([^/]+)';
        })
        .replace(/\/\*$/, '(?:/.*)?');
    }

    const rawComp = record.component;
    const component = typeof rawComp === 'string'
      ? kreftComponent(rawComp)
      : isFunction(rawComp) && !rawComp.template && !rawComp.init
        ? lazy(rawComp)
        : rawComp;

    return markRaw({
      ...record,
      keys,
      regex: new RegExp(`^${pattern}/?$`, 'i'),
      component,
    });
  }

  function parseQuery(queryString) {
    const query = {};
    new URLSearchParams(queryString).forEach((value, key) => {
      if (BAD_PATH_KEYS.has(key)) return;
      if (hasOwn(query, key)) query[key] = [].concat(query[key], value);
      else query[key] = value;
    });
    return query;
  }

  function stringifyQuery(query) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query || {})) {
      for (const item of [].concat(value)) {
        if (item != null) params.append(key, item);
      }
    }
    const serialized = params.toString();
    return serialized ? '?' + serialized : '';
  }

  // Detects the app base path from `<base href="/demo/">` -> `'/demo'`.
  function detectBase() {
    if (typeof document === 'undefined') return '';
    const baseTag = document.querySelector('base[href]');
    return baseTag ? new URL(baseTag.href).pathname.replace(/\/$/, '') : '';
  }

  const ERROR_PAGES = [401, 402, 403, 404, 419, 429, 500, 503];
  const ERROR_TITLES = {
    400: 'Bad Request',
    401: 'Unauthorized',
    402: 'Payment Required',
    403: 'Forbidden',
    404: 'Not Found',
    405: 'Method Not Allowed',
    409: 'Conflict',
    410: 'Gone',
    419: 'Page Expired',
    422: 'Unprocessable Content',
    429: 'Too Many Requests',
    500: 'Server Error',
    502: 'Bad Gateway',
    503: 'Service Unavailable',
    504: 'Gateway Timeout',
  };
  let activeRouter = null;

  /* ---------- route files: routes/web.kreft ----------
   *   Route.view('/', 'pages/Home.kreft').name('home').title('Home')
   *   Route.view('/users/:id', 'pages/User.kreft')                 // :id reaches the page as a prop
   *   Route.middleware('auth').group(() => { Route.view('/dashboard', 'pages/Dashboard.kreft') })
   *   Route.layout('guest').middleware('guest').group(() => { Route.view('/login', 'pages/auth/Login.kreft') })
   *   Route.prefix('/admin').name('admin.').group(() => { ... })
   *   Route.redirect('/home', '/')
   *   Route.view('/settings', 'pages/Settings.kreft').children(() => { Route.view('profile', 'pages/settings/Profile.kreft') })
   */
  // Absolute URL -> `function (Route) { ... }` (populated by `kreft build`).
  const routeFiles = new Map();
  function defineRoutes(filePath, fn) {
    routeFiles.set(new URL(filePath, document.baseURI).href, fn);
  }

  // Folders excluded from a build (e.g. `docs/`) have their routes skipped automatically.
  const omittedDirs = [];
  function omitDirs(list) {
    omittedDirs.push(...[].concat(list).map((dir) => String(dir).replace(/^\.?\/+/, '')));
  }

  function isOmitted(component) {
    return typeof component === 'string' &&
      omittedDirs.some((dir) => component.replace(/^\.?\/+/, '').startsWith(dir));
  }

  function makeRouteBuilder() {
    const topRoutes = [];
    let targetList = topRoutes; // Switched temporarily while inside `.children(...)`.
    const groupStack = [{ prefix: '', middleware: [], name: '', layout: undefined, meta: {} }];
    const currentGroup = () => groupStack[groupStack.length - 1];

    const joinPath = (prefix, segment) => {
      if (segment === '*') return '*';
      if (!prefix) return segment;
      return (prefix.replace(/\/+$/, '') + '/' + String(segment).replace(/^\/+/, '')).replace(/\/+$/, '') || '/';
    };

    function createEntry(record) {
      const group = currentGroup();
      // Child routes keep their own relative path; top-level routes inherit the group prefix.
      record.path = targetList === topRoutes ? joinPath(group.prefix, record.path) : record.path;
      record.middleware = [...group.middleware];
      record.meta = { ...group.meta };
      if (group.layout !== undefined && targetList === topRoutes) record.layout = group.layout;
      if (/:\w/.test(record.path)) record.props = true; // `/users/:id` passes `id` as a prop.
      if (!isOmitted(record.component)) targetList.push(record);

      const routeApi = {
        name(name) { record.name = group.name + name; return routeApi; },
        title(title) { record.meta.title = title; return routeApi; },
        description(desc) { record.meta.description = desc; return routeApi; },
        seo(seoConfig) {
          record.meta.seo = {
            ...(record.meta.seo || {}),
            ...(typeof seoConfig === 'object' ? seoConfig : { title: seoConfig }),
          };
          if (seoConfig && seoConfig.title) record.meta.title = seoConfig.title;
          if (seoConfig && seoConfig.description) record.meta.description = seoConfig.description;
          return routeApi;
        },
        meta(extraMeta) { Object.assign(record.meta, extraMeta); return routeApi; },
        layout(layoutName) { record.layout = layoutName === false || layoutName === 'none' ? false : layoutName; return routeApi; },
        middleware(...names) { record.middleware.push(...names.flat()); return routeApi; },
        withoutMiddleware(...names) {
          const drop = names.flat();
          record.middleware = record.middleware.filter((item) => !drop.includes(item));
          return routeApi;
        },
        props(propsSpec) { record.props = propsSpec; return routeApi; },
        children(fn) {
          const savedList = targetList;
          record.children = [];
          targetList = record.children;
          groupStack.push({ ...currentGroup(), prefix: '' });
          try {
            fn(Route);
          } finally {
            groupStack.pop();
            targetList = savedList;
          }
          return routeApi;
        },
      };
      return routeApi;
    }

    // Fluent builder for grouped attributes: `Route.prefix('/admin').middleware('auth').group(...)`.
    function pendingGroup(attrs = {}) {
      const builder = {
        prefix(value) { attrs.prefix = value; return builder; },
        middleware(...names) { attrs.middleware = [...(attrs.middleware || []), ...names.flat()]; return builder; },
        name(value) { attrs.name = value; return builder; },
        layout(value) { attrs.layout = value; return builder; },
        title(value) { attrs.meta = { ...(attrs.meta || {}), title: value }; return builder; },
        description(value) { attrs.meta = { ...(attrs.meta || {}), description: value }; return builder; },
        seo(value) { attrs.meta = { ...(attrs.meta || {}), seo: value }; return builder; },
        meta(value) { attrs.meta = { ...(attrs.meta || {}), ...value }; return builder; },
        group(fn) { return Route.group(attrs, fn); },
        apiResource(name, comp) { return Route.group(attrs, () => Route.apiResource(name, comp)); },
        resource(name, comp) { return Route.group(attrs, () => Route.resource(name, comp)); },
      };
      return builder;
    }

    const Route = {
      view: (path, component) => createEntry({ path, component }),
      get: (path, component) => createEntry({ path, component }),
      redirect(from, to) {
        const group = currentGroup();
        const fullPath = targetList === topRoutes ? joinPath(group.prefix, from) : from;
        targetList.push({ path: fullPath, redirect: to });
      },
      fallback: (component) => createEntry({ path: '*', component }),
      apiResource(name, component) {
        const entryApi = createEntry({ path: '/' + String(name).replace(/^\/+/, ''), component });
        entryApi.name(String(name).replace(/\//g, '.'));
        const resourceApi = {
          middleware: (...names) => { entryApi.middleware(...names); return resourceApi; },
          name: (routeName) => { entryApi.name(routeName); return resourceApi; },
          names: (routeNames) => {
            entryApi.name(typeof routeNames === 'string' ? routeNames : Object.values(routeNames)[0]);
            return resourceApi;
          },
          title: (title) => { entryApi.title(title); return resourceApi; },
          only: () => resourceApi,
          except: () => resourceApi,
        };
        return resourceApi;
      },
      resource(name, component) { return Route.apiResource(name, component); },
      group(attrs, fn) {
        if (isFunction(attrs)) {
          fn = attrs;
          attrs = {};
        }
        const parentGroup = currentGroup();
        groupStack.push({
          prefix: joinPath(parentGroup.prefix, attrs.prefix || ''),
          middleware: [...parentGroup.middleware, ...[].concat(attrs.middleware || [])],
          name: parentGroup.name + (attrs.name || attrs.as || ''),
          layout: attrs.layout !== undefined ? attrs.layout : parentGroup.layout,
          meta: { ...parentGroup.meta, ...(attrs.meta || {}) },
        });
        try {
          fn(Route);
        } finally {
          groupStack.pop();
        }
        return Route;
      },
      prefix: (value) => pendingGroup().prefix(value),
      middleware: (...names) => pendingGroup().middleware(...names),
      name: (value) => pendingGroup().name(value),
      layout: (value) => pendingGroup().layout(value),
      title: (value) => pendingGroup().title(value),
      description: (value) => pendingGroup().description(value),
      seo: (value) => pendingGroup().seo(value),
      // Developer-only routes (e.g. error monitor, test pages): active in `kreft dev`, omitted in builds.
      dev(fn) {
        const isBuiltApp = Boolean(BUILD_TARGET);
        if (!isBuiltApp) fn(Route);
        return Route;
      },
    };

    return { Route, list: topRoutes };
  }

  async function loadRouteFile(filePath) {
    const absoluteUrl = new URL(filePath, document.baseURI).href;
    let routeFn = routeFiles.get(absoluteUrl) || routeFiles.get(altExts(absoluteUrl).find((alt) => routeFiles.has(alt)));
    if (!routeFn) {
      const { res } = await fetchComponent(absoluteUrl);
      if (!res.ok) throw new Error(`Could not load the route file "${filePath}" (${res.status})`);
      routeFn = new Function('Route', `${await res.text()}\n//# sourceURL=${absoluteUrl}`);
    }
    const { Route, list } = makeRouteBuilder();
    routeFn(Route);
    return list;
  }

  // File-based routing: a folder of pages ('pages/') becomes routes via `Kreftjs.__pages` or `/__kreft/pages.json`.
  const pageLists = new Map();
  function definePages(dir, list) {
    const key = String(dir).replace(/^\.?\/+/, '').replace(/\/*$/, '/');
    pageLists.set(key, list);
  }

  async function loadPageDir(dir) {
    const key = String(dir).replace(/^\.?\/+/, '').replace(/\/*$/, '/');
    let list = pageLists.get(key);
    if (!list) {
      const endpoint = new URL('__kreft/pages.json?dir=' + encodeURIComponent(key), document.baseURI).href;
      const response = await fetch(endpoint, { headers: { Accept: 'application/json' } });
      if (!response.ok) {
        throw new Error(`Could not list the pages of "${key}" (${response.status}): file-based routing works with kreft dev and kreft build`);
      }
      list = await response.json();
    }

    const { Route, list: builtRoutes } = makeRouteBuilder();
    for (const page of list) {
      const routeApi = Route.view(page.path, page.component);
      if (page.name) routeApi.name(page.name);
      if (page.title) routeApi.title(page.title);
      if (page.middleware && page.middleware.length) routeApi.middleware(...page.middleware);
    }
    return builtRoutes;
  }

  function createRouter({ routes = [], mode = 'history', base, scrollToTop = true, layout = null, layouts = null, errors = null, middleware = {} } = {}) {
    const routeFilePaths = [].concat(routes).filter((item) => typeof item === 'string');
    const inlineRoutes = [].concat(routes).filter((item) => item && typeof item === 'object');
    const middlewares = { ...middleware };
    const errorsDir = errors === true ? 'errors' : errors ? String(errors).replace(/\/+$/, '') : null;

    if (base == null) base = mode === 'history' ? detectBase() : '';
    base = base.replace(/\/$/, '');

    const records = [];
    // Flatten nested `children` into full matchable route records, keeping each record's ancestor chain.
    function flatten(list, parentRecord) {
      for (const item of list) {
        let fullPath = item.path;
        if (parentRecord && fullPath !== '*' && fullPath[0] !== '/') {
          fullPath = (parentRecord.path.replace(/\/$/, '') + '/' + fullPath).replace(/\/$/, '') || '/';
        }
        const record = compileRoute({ ...item, path: fullPath });
        record.chain = parentRecord ? [...parentRecord.chain, record] : [record];
        if (item.children) flatten(item.children, record);
        // Push parent after children so an index child (`path: ''`) matches first.
        records.push(record);
      }
    }
    flatten(inlineRoutes, null);

    const routesVersion = ref(0);
    // Load external route files / page directories once before initial navigation, placing `*` fallbacks last.
    const loaded = routeFilePaths.length
      ? Promise.all(routeFilePaths.map((file) => (/\/$/.test(file) ? loadPageDir(file) : loadRouteFile(file)))).then((lists) => {
          // Do not auto-add a file-based page route if an explicit route already points to that component.
          const explicitlyUsed = new Set();
          const markUsed = (list) => {
            for (const item of list) {
              if (typeof item.component === 'string') explicitlyUsed.add(item.component.replace(/^\.?\/+/, ''));
              if (item.children) markUsed(item.children);
            }
          };
          markUsed(inlineRoutes);
          lists.forEach((list, index) => {
            if (!/\/$/.test(routeFilePaths[index])) markUsed(list);
          });

          const merged = lists.map((list, index) => {
            if (!/\/$/.test(routeFilePaths[index])) return list;
            return list.filter((item) => !explicitlyUsed.has(String(item.component).replace(/^\.?\/+/, '')));
          }).flat();

          flatten(merged.filter((item) => item.path !== '*'), null);
          flatten(merged.filter((item) => item.path === '*'), null);

          // Move all wildcard `*` routes to the end so specific routes always win.
          const wildcards = records.filter((rec) => rec.path === '*');
          for (const rec of wildcards) {
            records.splice(records.indexOf(rec), 1);
            records.push(rec);
          }
          routesVersion.value++;
        }, (error) => {
          console.error('[Kreft error] ' + error.message);
        })
      : null;

    const levels = shallowRef([]);
    const route = reactive({
      path: '/',
      fullPath: '/',
      params: {},
      query: {},
      hash: '',
      name: null,
      meta: {},
      matched: null,
      error: null,
    });
    const beforeGuards = [];
    const afterHooks = [];

    let readyResolve;
    const ready = new Promise((resolveFn) => { readyResolve = resolveFn; });

    function resolve(to) {
      routesVersion.value; // Establish reactive dependency for computed `<kreft-link>` targets.
      if (to == null || to === '') {
        warn('A link or go() got no address (undefined): check the value given to "to".');
        to = route.fullPath || '/';
      }

      let path;
      let query = {};
      let hash = '';
      let targetName = null;

      if (typeof to === 'string') {
        const hashIdx = to.indexOf('#');
        if (hashIdx > -1) {
          hash = to.slice(hashIdx);
          to = to.slice(0, hashIdx);
        }
        const queryIdx = to.indexOf('?');
        if (queryIdx > -1) {
          query = parseQuery(to.slice(queryIdx + 1));
          to = to.slice(0, queryIdx);
        }

        const byName = records.find((rec) => rec.name === to);
        if (byName) {
          targetName = byName.name;
          path = byName.path.replace(/:(\w+)\??/g, '').replace(/\/+$/, '') || '/';
        } else {
          const byComp = records.find((rec) => rec.component === to || rec.file === to || rec.path === to);
          if (byComp) {
            targetName = byComp.name || null;
            path = byComp.path.replace(/:(\w+)\??/g, '').replace(/\/+$/, '') || '/';
          } else {
            path = to || '/';
          }
        }
      } else {
        query = to.query || {};
        hash = to.hash || '';
        if (to.name) {
          targetName = to.name;
          const namedRecord = records.find((rec) => rec.name === to.name);
          if (!namedRecord) {
            warn(`No route named "${to.name}".`);
            path = '/';
          } else {
            path = namedRecord.path
              .replace(/:(\w+)\??/g, (_, key) => encodeURIComponent((to.params || {})[key] == null ? '' : (to.params || {})[key]))
              .replace(/\/+$/, '') || '/';
          }
        } else if (to.path == null) {
          // `{ query }` or `{ hash }` alone keeps the current path (same as Vue Router).
          path = route.path || '/';
        } else {
          path = to.path || '/';
        }
      }

      path = '/' + String(path || '').replace(/^\/+/, '');
      let matched = null;
      const params = {};

      for (const record of records) {
        const match = path.match(record.regex);
        if (match) {
          matched = record;
          record.keys.forEach((key, index) => {
            if (match[index + 1] !== undefined) params[key] = decodeURIComponent(match[index + 1]);
          });
          break;
        }
      }

      if (!matched && targetName) {
        matched = records.find((rec) => rec.name === targetName) || null;
      }

      const meta = matched
        ? Object.assign(
            {},
            ...matched.chain.map((rec) => rec.meta || {}),
            { middleware: [...new Set(matched.chain.flatMap((rec) => rec.middleware || []))] }
          )
        : {};

      return {
        path,
        query,
        hash,
        params,
        matched,
        name: matched ? matched.name || null : targetName,
        meta,
        fullPath: path + stringifyQuery(query) + hash,
      };
    }

    function currentLocation() {
      if (mode === 'hash') return location.hash.slice(1) || '/';
      let path = location.pathname;
      if (base && path.startsWith(base)) path = path.slice(base.length);
      path = path.replace(/\/index\.html?$/i, '/') || '/';
      return path + location.search + location.hash;
    }

    const href = (fullPath) => (mode === 'hash' ? '#' + fullPath : base + fullPath);

    function setURL(fullPath, replace) {
      if (mode === 'hash') {
        if (replace) location.replace('#' + fullPath);
        else location.hash = fullPath;
      } else {
        history[replace ? 'replaceState' : 'pushState']({}, '', href(fullPath));
      }
    }

    const onBrowserNav = () => {
      if (currentLocation() !== route.fullPath) navigate(currentLocation(), true, true);
    };

    async function navigate(to, replace = false, fromBrowser = false, depth = 0) {
      if (loaded) await loaded;
      if (depth > 10) return warn('Too many redirects.');

      const target = resolve(to);
      const from = { ...route };

      if (target.matched && target.matched.redirect) {
        const redirectTarget = target.matched.redirect;
        const resolvedRedirect = isFunction(redirectTarget) ? redirectTarget(target) : redirectTarget;
        return navigate(resolvedRedirect, true, false, depth + 1);
      }

      const guards = [...beforeGuards];
      if (target.matched) {
        target.matched.chain.forEach((rec) => {
          if (rec.guard) guards.push(rec.guard);
        });
        const middlewareNames = [...new Set(target.matched.chain.flatMap((rec) => rec.middleware || []))];
        for (const entry of middlewareNames) {
          const [name, rawArgs = ''] = String(entry).split(':');
          const fn = middlewares[name];
          if (!fn) {
            warn(`No middleware "${name}". Add it: Kreftjs.router({ middleware: { ${name}: (to, from) => … } })`);
            continue;
          }
          const args = rawArgs ? rawArgs.split(',') : [];
          guards.push((toRoute, fromRoute) => fn(toRoute, fromRoute, ...args));
        }
      }

      for (const guard of guards) {
        let result;
        try {
          result = await guard(target, from);
        } catch (error) {
          console.error('[Kreft error] in route guard', error);
          return;
        }
        if (result === false) {
          if (fromBrowser) setURL(route.fullPath, true); // Revert browser URL change.
          return;
        }
        if (typeof result === 'string' || isObject(result)) {
          return navigate(result, true, false, depth + 1);
        }
      }

      const matchedRecord = target.matched;
      const propsOf = (rec) => {
        if (!rec.props) return {};
        if (isFunction(rec.props)) return rec.props(target);
        return rec.props === true ? { ...target.params } : rec.props;
      };

      const nextLevels = matchedRecord
        ? matchedRecord.chain.map((rec) => ({ component: rec.component, props: propsOf(rec) }))
        : [];

      if (matchedRecord) {
        // Use the layout declared by the deepest route in the chain that specifies one.
        const layoutRecord = [...matchedRecord.chain].reverse().find((rec) => hasOwn(rec, 'layout'));
        nextLevels[0].layout = layoutRecord ? layoutRecord.layout : undefined;
      }

      // The pages being left stop reacting before the route changes: they may stay on screen while the next
      // page's file loads, and must not run their `load` / `watch` with its params meanwhile.
      markLeavingPages(nextLevels);
      if (!fromBrowser) setURL(target.fullPath, replace);
      Object.assign(route, target, { error: null });

      if (!matchedRecord && errorsDir) {
        showError(404, '');
        afterHooks.forEach((hookFn) => { try { hookFn(route, from); } catch (err) { console.error(err); } });
        return readyResolve();
      }

      levels.value = nextLevels;
      applySEO({
        title: target.meta.title,
        description: target.meta.description,
        ...(target.meta.seo || {}),
      });

      if (scrollToTop && !fromBrowser && !target.hash && typeof window.scrollTo === 'function') {
        try {
          window.scrollTo(0, 0);
        } catch (_) {
          // Scroll unavailable in non-visual environments (e.g. jsdom).
        }
      }

      afterHooks.forEach((hookFn) => {
        try {
          hookFn(route, from);
        } catch (error) {
          console.error(error);
        }
      });
      readyResolve();
    }

    // Renders `errors/<status>.kreft` in place without changing the browser URL.
    function showError(status, message) {
      status = Number(status) || 500;
      const pageFile = ERROR_PAGES.includes(status) ? status : 'error';
      const component = kreftComponent(`${errorsDir}/${pageFile}${EXT}`);
      route.error = { status, message: message || '' };
      levels.value = [{
        component,
        isError: true,
        props: { status, message: message || '', title: ERROR_TITLES[status] || 'Error' },
      }];
      // Mark error pages `noindex` so search engines do not index them.
      applySEO({ title: `${status} | ${ERROR_TITLES[status] || 'Error'}`, robots: 'noindex' });
    }

    const router = {
      route: readonly(route),
      abort(status = 500, message = '') {
        if (!errorsDir) {
          warn(`abort(${status}): turn error pages on with Kreftjs.router({ errors: 'errors', routes })`);
          return;
        }
        showError(status, message);
      },
      __errors: errorsDir,
      resolve,
      href: (to) => href(resolve(to).fullPath),
      go: (to) => (typeof to === 'number' ? history.go(to) : navigate(to, false)),
      push: (to) => navigate(to, false),
      replace: (to) => navigate(to, true),
      back: () => history.back(),
      forward: () => history.forward(),
      before(fn) {
        beforeGuards.push(fn);
        return () => beforeGuards.splice(beforeGuards.indexOf(fn), 1);
      },
      middleware(name, fn) {
        middlewares[name] = fn;
        return router;
      },
      after(fn) {
        afterHooks.push(fn);
        return () => afterHooks.splice(afterHooks.indexOf(fn), 1);
      },
      ready: () => ready,
      has: (name) => records.some((rec) => rec.name === name),
      routes: records,
      __levels: levels,
      __layout: layout,
      __layouts: layouts,
      install(app) {
        app.share(ROUTER_KEY, router);
        app.globals.$router = router;
        app.globals.$route = route;
        app.component('KreftLink', {
          props: {
            to: { type: [String, Object], required: true },
            replace: Boolean,
            activeClass: { type: String, default: 'kreft-link-active' },
            exactClass: { type: String, default: 'kreft-link-exact' },
          },
          init(props) {
            const target = computed(() => resolve(props.to));
            const exact = computed(() =>
              route.path === target.value.path || (Boolean(target.value.name) && route.name === target.value.name)
            );
            const active = computed(() =>
              exact.value ||
              (Boolean(target.value.name) && Boolean(route.name) && route.name.startsWith(target.value.name + '.')) ||
              (target.value.path !== '/' && route.path.startsWith(target.value.path + '/'))
            );
            return {
              href: computed(() => href(target.value.fullPath)),
              classes: computed(() => ({
                [props.activeClass]: active.value,
                [props.exactClass]: exact.value,
              })),
              navigate(event) {
                // Allow modifier-clicks and middle-clicks to open in a new tab/window natively.
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button > 0) return;
                event.preventDefault();
                if (props.replace) router.replace(props.to);
                else router.go(props.to);
              },
            };
          },
          template: '<a :href="href" :class="classes" @click="navigate($event)"><slot></slot></a>',
        });

        // Upgrade legacy hash links like `/demo/#/users` into clean history URLs `/demo/users`.
        if (mode === 'history' && location.hash.startsWith('#/')) {
          history.replaceState(history.state, '', href(location.hash.slice(1)));
        }
        window.addEventListener('popstate', onBrowserNav);
        if (mode === 'hash') window.addEventListener('hashchange', onBrowserNav);
        activeRouter = router;
        navigate(currentLocation(), true, true);
      },
    };

    return router;
  }

  function abortPage(status, message) {
    if (activeRouter) activeRouter.abort(status, message);
    else warn('abort() needs a router.');
  }

  const currentRouter = () => receive(ROUTER_KEY, null);
  const currentRoute = () => {
    const active = receive(ROUTER_KEY, null);
    return active && active.route;
  };

  /* ================================================================
   * Validation — expressive rules, the same in the browser and on the server
   *   Kreftjs.validate({ title: '' }, { title: 'required|min:3' })
   *     -> { title: ['The title field is required.'] }   ({} when everything is fine)
   *   const post = Kreftjs.form({ title: '', email: '' }, { title: 'required|min:3', email: 'required|email' })
   *     k-model="post.title" · {post.$error('title')} · post.$valid · await post.$submit(api.post...)
   * ================================================================ */
  const validationMessages = {
    required: 'The :attribute field is required.',
    required_if: 'The :attribute field is required when :other is :value.',
    accepted: 'The :attribute field must be accepted.',
    string: 'The :attribute field must be text.',
    numeric: 'The :attribute field must be a number.',
    integer: 'The :attribute field must be a whole number.',
    boolean: 'The :attribute field must be true or false.',
    array: 'The :attribute field must be a list.',
    json: 'The :attribute field must be valid JSON.',
    uuid: 'The :attribute field must be a valid UUID.',
    ip: 'The :attribute field must be a valid IP address.',
    ipv4: 'The :attribute field must be a valid IPv4 address.',
    starts_with: 'The :attribute field must start with one of: :values.',
    ends_with: 'The :attribute field must end with one of: :values.',
    lowercase: 'The :attribute field must be lowercase.',
    uppercase: 'The :attribute field must be uppercase.',
    gt: { numeric: 'The :attribute field must be greater than :value.', string: 'The :attribute field must be longer than :value characters.', array: 'The :attribute field must have more than :value items.' },
    gte: { numeric: 'The :attribute field must be at least :value.', string: 'The :attribute field must be at least :value characters.', array: 'The :attribute field must have :value items or more.' },
    lt: { numeric: 'The :attribute field must be less than :value.', string: 'The :attribute field must be shorter than :value characters.', array: 'The :attribute field must have fewer than :value items.' },
    lte: { numeric: 'The :attribute field must be at most :value.', string: 'The :attribute field must be at most :value characters.', array: 'The :attribute field must have :value items or fewer.' },
    required_with: 'The :attribute field is required when :values is present.',
    required_without: 'The :attribute field is required when :values is not present.',
    prohibited: 'The :attribute field must not be sent.',
    filled: 'The :attribute field must have a value.',
    present: 'The :attribute field must be present.',
    decimal: 'The :attribute field must have :decimal decimal places.',
    email: 'The :attribute field must be a valid email address.',
    url: 'The :attribute field must be a valid URL.',
    alpha: 'The :attribute field must only contain letters.',
    alpha_num: 'The :attribute field must only contain letters and numbers.',
    alpha_dash: 'The :attribute field must only contain letters, numbers, dashes and underscores.',
    date: 'The :attribute field must be a valid date.',
    after: 'The :attribute field must be a date after :date.',
    before: 'The :attribute field must be a date before :date.',
    in: 'The selected :attribute is invalid.',
    not_in: 'The selected :attribute is invalid.',
    same: 'The :attribute field must match :other.',
    different: 'The :attribute field and :other must be different.',
    confirmed: 'The :attribute field confirmation does not match.',
    not_common_password: 'The :attribute is too common or too easy to guess. Choose another one.',
    regex: 'The :attribute field format is invalid.',
    digits: 'The :attribute field must be :digits digits.',
    min: { string: 'The :attribute field must be at least :min characters.', numeric: 'The :attribute field must be at least :min.', array: 'The :attribute field must have at least :min items.' },
    max: { string: 'The :attribute field must not be greater than :max characters.', numeric: 'The :attribute field must not be greater than :max.', array: 'The :attribute field must not have more than :max items.' },
    between: { string: 'The :attribute field must be between :min and :max characters.', numeric: 'The :attribute field must be between :min and :max.', array: 'The :attribute field must have between :min and :max items.' },
    size: { string: 'The :attribute field must be :size characters.', numeric: 'The :attribute field must be :size.', array: 'The :attribute field must contain :size items.' },
  };

  function isEmptyValue(value) {
    return value === undefined || value === null ||
      (typeof value === 'string' && value.trim() === '') ||
      (isArray(value) && !value.length);
  }

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  // Rejects the most common passwords (even 8+ chars), repeated characters, sequential runs,
  // and passwords matching the user's email address.
  const COMMON_PASSWORDS = new Set(
    '00000000 11111111 111111111 123123123 12345678 123456789 1234567890 12345678910 123456789a 123456abc 1q2w3e4r 1q2w3e4r5t 1qaz2wsx 88888888 987654321 abc12345 abcd1234 abcdefg1 abcdefgh admin123 admin1234 administrator asdfghjk asdfghjkl baseball1 changeme changeme1 dragon123 football1 freedom1 google123 hello123 hello1234 iloveyou iloveyou1 kreft123 kreftjs123 letmein1 letmein123 login123 master123 monkey123 p@ssw0rd p@ssword pass1234 passpass passw0rd password password1 password12 password123 password1234 princess1 qazwsxedc qwerty12 qwerty123 qwertyui qwertyuiop secret123 shadow123 starwars1 sunshine1 superman1 test1234 testing123 trustno1 welcome1 welcome123 whatever1 zxcvbnm1'.split(' ')
  );

  function isSequentialRun(str) {
    let ascending = true;
    let descending = true;
    for (let i = 1; i < str.length; i++) {
      const diff = str.charCodeAt(i) - str.charCodeAt(i - 1);
      if (diff !== 1) ascending = false;
      if (diff !== -1) descending = false;
    }
    return ascending || descending;
  }

  function isCommonPassword(value, data) {
    const lower = String(value).toLowerCase();
    if (COMMON_PASSWORDS.has(lower) || /^(.)\1+$/.test(lower)) return true;
    if (lower.length >= 6 && isSequentialRun(lower)) return true;
    const email = data && typeof data.email === 'string' ? data.email.toLowerCase() : '';
    return Boolean(email) && (lower === email || lower === email.split('@')[0]);
  }

  function dateOf(refOrDate, data) {
    const raw = hasOwn(data, refOrDate)
      ? data[refOrDate]
      : refOrDate === 'today'
        ? new Date().toDateString()
        : refOrDate;
    const parsed = new Date(raw);
    return isNaN(parsed) ? null : parsed;
  }

  function parseRules(rules) {
    const ruleList = isArray(rules) ? rules : String(rules || '').split('|');
    return ruleList.filter(Boolean).map((rule) => {
      if (isFunction(rule)) return { fn: rule };
      const colonIdx = rule.indexOf(':');
      const name = (colonIdx < 0 ? rule : rule.slice(0, colonIdx)).trim();
      const arg = colonIdx < 0 ? '' : rule.slice(colonIdx + 1);
      return { name, arg, args: name === 'regex' ? [arg] : arg ? arg.split(',') : [] };
    });
  }

  const PRESENCE_RULES = new Set([
    'required', 'required_if', 'required_with', 'required_without', 'accepted', 'present', 'filled',
  ]);

  function validate(data, rules, options = {}) {
    data = data || {};
    const errors = {};
    const customMessages = options.messages || {};
    const customNames = options.names || {};
    const onlyFields = options.only ? new Set([].concat(options.only)) : null;

    for (const field of Object.keys(rules || {})) {
      if (onlyFields && !onlyFields.has(field)) continue;

      const ruleList = parseRules(rules[field]);
      const value = getPath(data, field);
      const attribute = customNames[field] ||
        (hasTranslation(`validation.attributes.${field}`) ? getTranslation(`validation.attributes.${field}`) : field.replace(/[_.]/g, ' '));
      const isNumericField = ruleList.some((r) => r.name === 'numeric' || r.name === 'integer') || typeof value === 'number';
      const kind = isArray(value) ? 'array' : isNumericField ? 'numeric' : 'string';
      const sizeOf = (val) => (isArray(val) ? val.length : isNumericField ? Number(val) : String(val == null ? '' : val).length);
      const isEmpty = isEmptyValue(value);

      if (isEmpty && !ruleList.some((r) => PRESENCE_RULES.has(r.name))) continue;
      if (ruleList.some((r) => r.name === 'sometimes') && !hasOwn(data, field)) continue;

      for (const rule of ruleList) {
        if (rule.fn) {
          const customResult = rule.fn(value, data);
          if (customResult === true || customResult === undefined || customResult === null) continue;
          if (!errors[field]) errors[field] = [];
          errors[field].push(typeof customResult === 'string' ? customResult : `The ${attribute} field is invalid.`);
          break;
        }

        let failed = false;
        let extra = {};
        const [arg1, arg2] = rule.args;

        switch (rule.name) {
          case 'required': failed = isEmpty; break;
          case 'required_if':
            failed = isEmpty && String(getPath(data, arg1)) === String(arg2);
            extra = { other: arg1.replace(/_/g, ' '), value: arg2 };
            break;
          case 'accepted': failed = ![true, 'true', 1, '1', 'yes', 'on'].includes(value); break;
          case 'nullable': case 'sometimes': case 'bail': break;
          case 'string': failed = typeof value !== 'string'; break;
          case 'numeric': failed = value === '' || isNaN(Number(value)); break;
          case 'integer': failed = !/^-?\d+$/.test(String(value)); break;
          case 'boolean': failed = ![true, false, 0, 1, '0', '1', 'true', 'false'].includes(value); break;
          case 'email': failed = !EMAIL_RE.test(String(value)); break;
          case 'url':
            try {
              const parsedUrl = new URL(String(value));
              failed = !/^https?:$/.test(parsedUrl.protocol);
            } catch (_) {
              failed = true;
            }
            break;
          case 'alpha': failed = !/^[\p{L}\p{M}]+$/u.test(String(value)); break;
          case 'alpha_num': failed = !/^[\p{L}\p{M}\p{N}]+$/u.test(String(value)); break;
          case 'alpha_dash': failed = !/^[\p{L}\p{M}\p{N}_-]+$/u.test(String(value)); break;
          case 'date': failed = isNaN(new Date(value)); break;
          case 'after': {
            const targetDate = dateOf(arg1, data);
            failed = !targetDate || !(new Date(value) > targetDate);
            extra = { date: arg1 };
            break;
          }
          case 'before': {
            const targetDate = dateOf(arg1, data);
            failed = !targetDate || !(new Date(value) < targetDate);
            extra = { date: arg1 };
            break;
          }
          case 'in': failed = !rule.args.includes(String(value)); break;
          case 'not_in': failed = rule.args.includes(String(value)); break;
          case 'same':
            failed = value !== getPath(data, arg1);
            extra = { other: arg1.replace(/_/g, ' ') };
            break;
          case 'different':
            failed = value === getPath(data, arg1);
            extra = { other: arg1.replace(/_/g, ' ') };
            break;
          case 'confirmed': failed = value !== getPath(data, field + '_confirmation'); break;
          case 'not_common_password': failed = isCommonPassword(value, data); break;
          case 'regex': {
            const match = rule.arg.match(/^\/(.*)\/([a-z]*)$/);
            failed = !new RegExp(match ? match[1] : rule.arg, match ? match[2] : '').test(String(value));
            break;
          }
          case 'digits':
            failed = !new RegExp(`^\\d{${Number(arg1)}}$`).test(String(value));
            extra = { digits: arg1 };
            break;
          case 'min': failed = sizeOf(value) < Number(arg1); extra = { min: arg1 }; break;
          case 'max': failed = sizeOf(value) > Number(arg1); extra = { max: arg1 }; break;
          case 'between':
            failed = sizeOf(value) < Number(arg1) || sizeOf(value) > Number(arg2);
            extra = { min: arg1, max: arg2 };
            break;
          case 'size': failed = sizeOf(value) !== Number(arg1); extra = { size: arg1 }; break;
          case 'array': failed = !isArray(value) && !(isObject(value) && !rule.args.length); break;
          case 'json':
            try { JSON.parse(String(value)); } catch (_) { failed = true; }
            break;
          case 'uuid': failed = !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value)); break;
          case 'ip':
          case 'ipv4': {
            const isIpv4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(String(value));
            const isIpv6 = /^[0-9a-f:]+$/i.test(String(value)) && String(value).includes(':');
            failed = !isIpv4 && (rule.name === 'ipv4' || !isIpv6);
            break;
          }
          case 'starts_with':
            failed = !rule.args.some((prefix) => String(value).startsWith(prefix));
            extra = { values: rule.args.join(', ') };
            break;
          case 'ends_with':
            failed = !rule.args.some((suffix) => String(value).endsWith(suffix));
            extra = { values: rule.args.join(', ') };
            break;
          case 'lowercase': failed = String(value) !== String(value).toLowerCase(); break;
          case 'uppercase': failed = String(value) !== String(value).toUpperCase(); break;
          case 'gt': case 'gte': case 'lt': case 'lte': {
            const otherSize = hasOwn(data, arg1) ? sizeOf(getPath(data, arg1)) : Number(arg1);
            const currentSize = sizeOf(value);
            const passed = rule.name === 'gt'
              ? currentSize > otherSize
              : rule.name === 'gte'
                ? currentSize >= otherSize
                : rule.name === 'lt'
                  ? currentSize < otherSize
                  : currentSize <= otherSize;
            failed = !passed;
            extra = { value: hasOwn(data, arg1) ? arg1.replace(/_/g, ' ') : arg1 };
            break;
          }
          case 'required_with':
            failed = isEmpty && rule.args.some((otherField) => !isEmptyValue(getPath(data, otherField)));
            extra = { values: rule.args.join(', ') };
            break;
          case 'required_without':
            failed = isEmpty && rule.args.some((otherField) => isEmptyValue(getPath(data, otherField)));
            extra = { values: rule.args.join(', ') };
            break;
          case 'prohibited': failed = !isEmpty; break;
          case 'filled': failed = hasOwn(data, field) && isEmpty; break;
          case 'present': failed = !hasOwn(data, field); break;
          case 'decimal': {
            const range = arg2 ? `${arg1},${arg2}` : arg1;
            const optionalPart = Number(arg1) === 0 ? '?' : '';
            failed = !new RegExp(`^-?\\d+(\\.\\d{${range}})${optionalPart}$`).test(String(value));
            extra = { decimal: arg2 ? `${arg1}-${arg2}` : arg1 };
            break;
          }
          default:
            warn(`Unknown validation rule "${rule.name}" for ${field}.`);
        }

        if (!failed) continue;

        let message = customMessages[`${field}.${rule.name}`] || customMessages[rule.name];
        if (!message && hasTranslation(`validation.${field}.${rule.name}`)) {
          message = getTranslation(`validation.${field}.${rule.name}`);
        }
        if (!message && hasTranslation(`validation.${rule.name}`)) {
          message = getTranslation(`validation.${rule.name}`);
        }
        if (!message) message = validationMessages[rule.name] || 'The :attribute field is invalid.';
        if (isObject(message)) message = message[kind] || message.string || message;

        message = message
          .replace(/:attribute/g, attribute)
          .replace(/:(\w+)/g, (match, key) => (hasOwn(extra, key) ? extra[key] : match));

        if (!errors[field]) errors[field] = [];
        errors[field].push(message);

        // Stop running further rules once a field fails required/required_if.
        if (rule.name === 'required' || rule.name === 'required_if') break;
      }
    }

    return errors;
  }

  validate.messages = validationMessages;

  // Reactive form helper: tracks values, validation errors, busy state, and safe submission.
  function form(initial = {}, rules = {}, options = {}) {
    const initialSnapshot = cloneState(initial);
    const formState = reactive(cloneState(initial));
    const raw = toRaw(formState);
    const meta = reactive({ errors: {}, touched: {}, submitted: false, busy: false });

    const getValues = () => Object.fromEntries(Object.keys(raw).map((key) => [key, formState[key]]));

    const recheck = (only) => {
      const found = validate(getValues(), rules, { ...options, only });
      if (!only) {
        meta.errors = found;
        return found;
      }
      const nextErrors = { ...meta.errors };
      for (const key of [].concat(only)) {
        if (found[key]) nextErrors[key] = found[key];
        else delete nextErrors[key];
      }
      meta.errors = nextErrors;
      return found;
    };

    const defineHelper = (key, valueOrDescriptor) => {
      const descriptor = isFunction(valueOrDescriptor) || !valueOrDescriptor || !valueOrDescriptor.get
        ? { value: valueOrDescriptor, enumerable: false, configurable: true }
        : { ...valueOrDescriptor, enumerable: false, configurable: true };
      Object.defineProperty(raw, key, descriptor);
    };

    defineHelper('$errors', { get: () => meta.errors });
    defineHelper('$busy', { get: () => meta.busy });
    defineHelper('$submitted', { get: () => meta.submitted });
    defineHelper('$valid', { get: () => !Object.keys(validate(getValues(), rules, options)).length });
    defineHelper('$error', (key) => (meta.errors[key] && meta.errors[key][0]) || '');
    defineHelper('$values', getValues);
    defineHelper('$check', (key) => {
      if (!key) meta.submitted = true;
      return !Object.keys(recheck(key)).length;
    });
    defineHelper('$setErrors', (err) => {
      meta.errors = { ...((err && err.errors) || err || {}) };
    });
    defineHelper('$reset', (nextInitial) => {
      const fresh = cloneState(nextInitial || initialSnapshot);
      Object.keys(raw).forEach((key) => { formState[key] = fresh[key]; });
      meta.errors = {};
      meta.touched = {};
      meta.submitted = false;
    });

    // Validates before submitting; server 422 validation errors populate `$errors` automatically.
    defineHelper('$submit', async (sendFn) => {
      meta.submitted = true;
      if (Object.keys(recheck()).length) return false;
      meta.busy = true;
      try {
        const result = sendFn ? await sendFn(getValues()) : true;
        return result === undefined ? true : result;
      } catch (error) {
        if (error && error.errors && isObject(error.errors) && Object.keys(error.errors).length) {
          meta.errors = { ...error.errors };
          return false;
        }
        throw error;
      } finally {
        meta.busy = false;
      }
    });

    // Re-validate individual fields live after the first submit or when `options.live` is enabled.
    for (const key of Object.keys(raw)) {
      doWatch(() => {
        const value = formState[key];
        if (!isObject(value)) return value;
        try { return JSON.stringify(value); } catch (_) { return value; }
      }, () => {
        meta.touched[key] = true;
        if (meta.submitted || meta.errors[key] || options.live) recheck(key);
      });
    }

    return formState;
  }

  /* ================================================================
   * Kreftjs.table('posts') — CRUD client for tables served by `kreft dev --db` / `kreft serve --db`
   *   const posts = Kreftjs.table('posts')
   *   await posts.all({ userId: 3, _sort: '-id', _limit: 20 })   posts.find(1)   posts.count()
   *   await posts.create({ title })   posts.update(1, row)   posts.patch(1, { title })   posts.remove(1)
   * ================================================================ */
  function table(name, { api: client = api, base = '/api' } = {}) {
    const url = base.replace(/\/+$/, '') + '/' + encodeURIComponent(name);
    const itemUrl = (id) => url + '/' + encodeURIComponent(id);

    return {
      name,
      all: (query, opts) => client.get(url, { ...opts, query: { ...(opts && opts.query), ...query } }),
      find: (id, opts) => client.get(itemUrl(id), opts),
      count: async (query) => {
        const response = await client.get(url, { query: { ...query, _limit: 1 }, full: true });
        return Number(response.headers && response.headers.get ? response.headers.get('X-Total-Count') : 0) || 0;
      },
      create: (data, opts) => client.post(url, data, opts),
      update: (id, data, opts) => client.put(itemUrl(id), data, opts),
      patch: (id, data, opts) => client.patch(itemUrl(id), data, opts),
      remove: (id, opts) => client.delete(itemUrl(id), opts),
    };
  }

  /* ================================================================
   * Kreftjs.selection(items, key = 'id') — reactive multi-row selection for tables & bulk actions
   *   use sel = Kreftjs.selection(() => items)
   *   sel.ids, sel.count, sel.all, sel.has(id), sel.toggle(id), sel.toggleAll(), sel.clear()
   * ================================================================ */
  function selection(itemsSource, key = 'id') {
    const getItems = isFunction(itemsSource) ? itemsSource : () => itemsSource;
    const selected = reactive([]);
    const getKey = (item) => (isObject(item) ? item[key] : item);

    return reactive({
      ids: selected,
      get count() { return selected.length; },
      get all() {
        const items = getItems() || [];
        return items.length > 0 && items.every((item) => selected.includes(getKey(item)));
      },
      has(idOrItem) {
        return selected.includes(getKey(idOrItem));
      },
      toggle(idOrItem) {
        const itemKey = getKey(idOrItem);
        const index = selected.indexOf(itemKey);
        if (index >= 0) selected.splice(index, 1);
        else selected.push(itemKey);
      },
      toggleAll() {
        const items = getItems() || [];
        if (this.all) {
          selected.length = 0;
        } else {
          selected.length = 0;
          for (const item of items) selected.push(getKey(item));
        }
      },
      select(...idOrItems) {
        for (const item of idOrItems) {
          const itemKey = getKey(item);
          if (!selected.includes(itemKey)) selected.push(itemKey);
        }
      },
      deselect(...idOrItems) {
        for (const item of idOrItems) {
          const itemKey = getKey(item);
          const index = selected.indexOf(itemKey);
          if (index >= 0) selected.splice(index, 1);
        }
      },
      clear() {
        selected.length = 0;
      },
    });
  }

  /* ================================================================
   * Developer tools (used by `kreft dev`: hot reload and the DevTools panel)
   * ================================================================ */
  function isInside(instance, ancestor) {
    for (let parent = instance.parent; parent; parent = parent.parent) {
      if (parent === ancestor) return true;
    }
    return false;
  }

  const keepable = (value) => !isFunction(value) && !isRef(value) && !isReactive(value);

  function stateOf(instance) {
    const snapshot = {};
    for (const bucket of [instance.setupState, instance.data]) {
      const raw = toRaw(bucket);
      for (const key of Object.keys(raw)) {
        if (keepable(raw[key])) snapshot[key] = raw[key];
      }
    }
    return snapshot;
  }

  // Rebuilds a live component with its updated definition while preserving plain state values.
  function remount(instance) {
    const hotInfo = instance.hot;
    const start = hotInfo && hotInfo.start();
    const end = hotInfo && hotInfo.end();
    if (!start || !start.parentNode) return;

    const preservedState = cloneState(stateOf(instance));
    const hostElement = hotInfo.el.cloneNode(true);
    end.parentNode.insertBefore(hostElement, end.nextSibling);
    instance.scope.stop();
    removeRange(start, end);

    const mountFresh = () => mountComponent(hostElement, instance.def, hotInfo.parentScope, instance.parent, hotInfo.options);
    const freshInstance = hotInfo.owner && hotInfo.owner.active ? hotInfo.owner.run(mountFresh) : mountFresh();
    if (!freshInstance) return;

    for (const bucket of [freshInstance.setupState, freshInstance.data]) {
      const raw = toRaw(bucket);
      for (const key of Object.keys(preservedState)) {
        if (hasOwn(raw, key) && keepable(raw[key])) bucket[key] = preservedState[key];
      }
    }
  }

  // Recompiles a changed `.kreft` file and swaps every live instance in place (false triggers a full reload).
  async function hotUpdate(url, source) {
    const absoluteUrl = new URL(url, document.baseURI).href;
    const entry = kreftCache.get(absoluteUrl);
    if (!entry) return true; // Not loaded yet; next load will fetch the updated version.

    const oldDef = entry.__loader ? entry.__resolved : entry;
    if (!oldDef) return false;

    const oldStyles = [...document.querySelectorAll('style[data-kreft]')]
      .filter((styleEl) => styleEl.getAttribute('data-kreft') === absoluteUrl);
    oldStyles.forEach((styleEl) => { styleEl.id += '-old'; });

    let freshDef;
    try {
      freshDef = await compileKreft(source, absoluteUrl);
    } catch (error) {
      oldStyles.forEach((styleEl) => { styleEl.id = styleEl.id.replace(/-old$/, ''); });
      throw error;
    }

    oldStyles.forEach((styleEl) => styleEl.remove());
    Object.keys(oldDef).forEach((key) => delete oldDef[key]);
    Object.assign(oldDef, freshDef);

    const affected = [...liveInstances].filter((inst) => inst.def === oldDef);
    // Remount only top-most matching instances; nested children remount with their parent.
    affected
      .filter((inst) => !affected.some((other) => other !== inst && isInside(inst, other)))
      .forEach(remount);
    return true;
  }

  // Registers a compiled component definition directly (used by the Vite plugin and bundlers).
  function registerDef(filePath, def) {
    if (!filePath || !def) return def;
    kreftCache.set(filePath, def);
    if (typeof document !== 'undefined') {
      try {
        kreftCache.set(new URL(filePath, document.baseURI).href, def);
      } catch (_) {
        // Non-URL module ID; keep the raw key.
      }
    }
    return def;
  }

  // Swaps a component definition in place after a Vite/HMR module update.
  function hotDef(id, newDef) {
    if (!id || !newDef) return false;
    let existing = kreftCache.get(id);
    if (!existing && typeof document !== 'undefined') {
      try { existing = kreftCache.get(new URL(id, document.baseURI).href); } catch (_) { /* ignore */ }
    }

    const fresh = newDef && newDef.__resolved ? newDef.__resolved : newDef;
    if (!existing) {
      registerDef(id, fresh);
      return true;
    }

    const target = existing.__loader ? existing.__resolved : existing;
    if (!target) {
      registerDef(id, fresh);
      return true;
    }

    Object.keys(target).forEach((key) => delete target[key]);
    Object.assign(target, fresh);

    const affected = [...liveInstances].filter((inst) => inst.def === target);
    affected
      .filter((inst) => !affected.some((other) => other !== inst && isInside(inst, other)))
      .forEach(remount);
    return true;
  }

  const busLog = [];
  const devtools = {
    instances: () => [...liveInstances],
    describe(instance) {
      const derived = {};
      for (const bucket of [instance.setupState, instance.opts]) {
        const raw = toRaw(bucket);
        for (const key of Object.keys(raw)) {
          if (!isRef(raw[key])) continue;
          try {
            derived[key] = raw[key].value;
          } catch (_) {
            // Skip computed values that throw during inspection.
          }
        }
      }
      return {
        uid: instance.uid,
        name: instance.def.__name || instance.def.__label || instance.def.name || 'Anonymous',
        parent: instance.parent ? instance.parent.uid : null,
        props: { ...toRaw(instance.props) },
        state: stateOf(instance),
        derived,
        kept: !!instance.keep,
      };
    },
    set(instance, key, value) { instance.ctx[key] = value; },
    element: (instance) => instance.getEl(),
    stores,
    storeLog,
    busLog,
  };

  const VERSION = '0.1.20';
  const Kreftjs = {
    version: VERSION,

    // PUBLIC_* values from .env injected by `kreft dev` and `kreft build` (never secrets).
    get env() {
      return Object.freeze({ ...((typeof window !== 'undefined' && window.__KREFT_ENV__) || {}) });
    },
    get isVite() {
      return Boolean(typeof window !== 'undefined' && window.__KREFT_VITE__);
    },
    get isTauri() {
      return Boolean(typeof window !== 'undefined' && (window.__TAURI__ || window.__TAURI_INTERNALS__));
    },
    get isElectron() {
      return Boolean(
        typeof window !== 'undefined' && !(window.__TAURI__ || window.__TAURI_INTERNALS__) && (
          window.kreftDesktop ||
          (window.process && window.process.type === 'renderer') ||
          (typeof navigator !== 'undefined' && /electron/i.test(navigator.userAgent))
        )
      );
    },
    get desktop() {
      return (typeof window !== 'undefined' && window.kreftDesktop) || null;
    },
    get target() {
      return appTarget().target;
    },
    get shell() {
      return detectShell();
    },

    abort: abortPage,

    // Apps & components
    app: createApp,
    lazy,
    load,
    compile: compileKreft,
    render,

    // Internal build & bundler hooks (used by `kreft build`, Vite plugin, and DevTools)
    __makeDef: makeKreftDef,
    __registerDef: registerDef,
    __hotDef: hotDef,
    __define: defineCompiled,
    __routes: defineRoutes,
    __pages: definePages,
    __chunks: defineChunks,
    __omit: omitDirs,
    __fileHeaders: (url) => fileHeaders(new URL(url, document.baseURI).href),
    __npmBase: '/__kreft/npm/',
    __import: (url) => (isJsonUrl(url) ? loadJsonModule(url) : import(url)),
    __precompiled: precompiled,
    __hot: hotUpdate,
    __devtools: devtools,
    __presetCss: PRESET_CSS,

    // Reactivity
    signal: ref,
    state,
    derived: computed,
    readonly,
    isSignal: isRef,
    isState: isReactive,
    read: unref,
    unwrap: toRaw,
    raw: markRaw,

    // Persistence, URL query state, browser helpers, HTTP, and server actions
    saved,
    session,
    secure,
    query,
    storage,
    sessionStorage: sessionStore,
    toggle,
    copy,
    online: onlineRef,
    media,
    api,
    ApiError,
    resource,
    action: serverAction,
    actions,

    // Real-time broadcasting (`presence` rather than `join`, since `join` is a template pipe)
    get echo() { return echoInstance(); },
    realtime: createEcho,
    channel: (name) => echoInstance().channel(name),
    private: (name) => echoInstance().private(name),
    presence: (name) => echoInstance().join(name),
    leaveChannel: (name) => echoInstance().leave(name),

    // Data, forms, tables, utilities
    animate: animateApi,
    table,
    validate,
    form,
    selection,
    theme,
    slug,
    seo: (seoData) => applySEO(seoData, false),
    useSeo: (seoData) => applySEO(seoData, false),
    cleanHtml,
    sanitizeHtml: cleanHtml,
    escapeHtml,
    e: escapeHtml,
    stripTags,
    stripTypeScript,

    // Localization & i18n
    locale: getLocale,
    fallbackLocale: getFallbackLocale,
    locales: listLocales,
    translations: registerTranslations,
    dir: (loc) => (isRtlLocale(loc || currentLocaleRef.value) ? 'rtl' : 'ltr'),
    isRtl: (loc) => isRtlLocale(loc || currentLocaleRef.value),
    __: getTranslation,
    t: getTranslation,
    trans: getTranslation,
    choice: choiceTranslation,
    transChoice: choiceTranslation,
    trans_choice: choiceTranslation,
    hasTranslation,
    formatNumber,
    formatCurrency,
    formatDate,

    // Pipes
    pipe: definePipe,
    pipes,
    __pipe: lookupPipe,
    __typeCheck: typeCheck,
    search: searchList,

    // Watchers & scheduling
    watch,
    effect: watchEffect,
    tick: nextTick,
    onCleanup: onScopeDispose,

    // State sharing & messaging
    store,
    bus,
    createBus,
    share,
    receive,

    // Lifecycle & timers
    onReady,
    onDestroy,
    onDestroyed,
    onUpdate,
    onShow,
    onHide,
    onMounted,
    onUnmounted,
    onBeforeUnmount,
    onUpdated,
    useInterval,
    useTimeout,
    useInactivityTimer,
    leaks,

    // Router
    router: createRouter,
    currentRoute,
    currentRouter,
  };

  // Text-only helpers reused by `kreft build` so prebuilt output matches the browser runtime exactly.
  Object.defineProperty(Kreftjs, '__internal', {
    value: {
      expandBlocks,
      prepareTemplate,
      splitKreft,
      splitInterp,
      exactBrace,
      stripBrace,
      interpToExpr,
      quoteBraceAttrs,
      expandSelfClosing,
      scopeCss,
      hashString,
      propType,
      typeCheck,
      caseCond,
      simplePathRE,
      fnExpRE,
      forAliasRE,
      makeKreftDef,
      compileFn,
      evaluate,
      stripTypeScript,
      stripTsParams,
      bindEvent,
      makeRouteBuilder,
    },
  });

  global.Kreftjs = Kreftjs;
  global.Kreft = Kreftjs; // Shorter alias kept for convenience.
})(typeof window !== 'undefined' ? window : globalThis);
}
const Kreftjs = globalThis.Kreftjs;
export default Kreftjs;
export const {
  ApiError,
  abort,
  action,
  actions,
  animate,
  api,
  app,
  bus,
  channel,
  choice,
  cleanHtml,
  compile,
  copy,
  createBus,
  currentRoute,
  currentRouter,
  derived,
  dir,
  e,
  effect,
  escapeHtml,
  fallbackLocale,
  form,
  formatCurrency,
  formatDate,
  formatNumber,
  hasTranslation,
  isRtl,
  isSignal,
  isState,
  lazy,
  leaks,
  leaveChannel,
  load,
  locale,
  locales,
  media,
  onBeforeUnmount,
  onCleanup,
  onDestroy,
  onDestroyed,
  onHide,
  onMounted,
  onReady,
  onShow,
  onUnmounted,
  onUpdate,
  onUpdated,
  online,
  pipe,
  pipes,
  presence,
  query,
  raw,
  read,
  readonly,
  realtime,
  receive,
  render,
  resource,
  router,
  sanitizeHtml,
  saved,
  search,
  secure,
  selection,
  seo,
  session,
  sessionStorage,
  share,
  signal,
  slug,
  state,
  storage,
  store,
  stripTags,
  stripTypeScript,
  t,
  table,
  theme,
  tick,
  toggle,
  trans,
  transChoice,
  trans_choice,
  translations,
  unwrap,
  useInactivityTimer,
  useInterval,
  useSeo,
  useTimeout,
  validate,
  version,
  watch,
} = Kreftjs;
