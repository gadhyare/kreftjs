/*
 * Enterprise ORM extensions for KreftJS models:
 *   - OptimisticLockError (409), MultipleRecordsFoundError (409), LazyLoadingViolationError (500)
 *   - UUIDv4 & monotonic sortable ULID generators
 *   - Polymorphic morphMap registry
 *   - Built-in field-level audit trail (listeners + optional audit_logs table)
 *   - Strict lazy-loading guard (N+1 prevention)
 */
const crypto = require('crypto');

class OptimisticLockError extends Error {
  constructor(model, id, expectedVersion) {
    super(
      `Concurrent modification detected on [${model}]${id != null ? ' #' + id : ''} (expected version ${expectedVersion}). Reload the record and retry.`
    );
    this.name = 'OptimisticLockError';
    this.status = 409;
    this.model = model;
    this.id = id;
    this.expectedVersion = expectedVersion;
  }
}

class MultipleRecordsFoundError extends Error {
  constructor(model, count) {
    super(`Expected a single [${model}] record in sole(), but found ${count}.`);
    this.name = 'MultipleRecordsFoundError';
    this.status = 409;
    this.model = model;
    this.count = count;
  }
}

class LazyLoadingViolationError extends Error {
  constructor(model, relation) {
    super(
      `Attempted to lazy load [${relation}] on model [${model}] while lazy loading is disabled. Eager load it with ${model}.with('${relation}') or call model.load('${relation}').`
    );
    this.name = 'LazyLoadingViolationError';
    this.status = 500;
    this.model = model;
    this.relation = relation;
  }
}

/* ------------------------------------------------------------------ UUID & monotonic ULID */
const ULID_CHARS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
let lastUlidTime = 0;
let lastUlidRand = null;

function generateUuid() {
  return crypto.randomUUID();
}

function generateUlid(nowMs = Date.now()) {
  let time = nowMs;
  const timeChars = new Array(10);
  for (let i = 9; i >= 0; i--) {
    timeChars[i] = ULID_CHARS[time % 32];
    time = Math.floor(time / 32);
  }

  // Keep ULIDs strictly sortable even when generated within the same millisecond.
  let rand;
  if (nowMs === lastUlidTime && lastUlidRand) {
    rand = Uint8Array.from(lastUlidRand);
    for (let i = 15; i >= 0; i--) {
      if (rand[i] < 31) { rand[i]++; break; }
      rand[i] = 0;
    }
  } else {
    const bytes = crypto.randomBytes(16);
    rand = new Uint8Array(16);
    for (let i = 0; i < 16; i++) rand[i] = bytes[i] & 31;
    lastUlidTime = nowMs;
  }
  lastUlidRand = rand;

  let randStr = '';
  for (let i = 0; i < 16; i++) randStr += ULID_CHARS[rand[i]];
  return timeChars.join('') + randStr;
}

/* ------------------------------------------------------------------ Polymorphic morph map */
const morphAliasToClass = new Map();
const morphClassToAlias = new Map();

function registerMorphMap(map = {}, merge = true) {
  if (!merge) {
    morphAliasToClass.clear();
    morphClassToAlias.clear();
  }
  for (const [alias, ModelClass] of Object.entries(map)) {
    morphAliasToClass.set(alias, ModelClass);
    morphClassToAlias.set(ModelClass, alias);
  }
  return Object.fromEntries(morphAliasToClass.entries());
}

function clearMorphMap() {
  morphAliasToClass.clear();
  morphClassToAlias.clear();
}

function resolveMorphAlias(ModelClass) {
  if (morphClassToAlias.has(ModelClass)) return morphClassToAlias.get(ModelClass);
  if (ModelClass && typeof ModelClass.morphClass === 'string' && ModelClass.morphClass) return ModelClass.morphClass;
  return ModelClass ? ModelClass.name : '';
}

function resolveMorphClass(aliasOrName) {
  if (!aliasOrName) return null;
  if (morphAliasToClass.has(aliasOrName)) return morphAliasToClass.get(aliasOrName);
  const app = require('./app.js');
  return app.find(aliasOrName, 'model') || app.find(aliasOrName) || null;
}

/* ------------------------------------------------------------------ Lazy-loading guard (N+1) */
let lazyLoadingDisabled = false;
let lazyViolationHandler = null;

function preventLazyLoading(disabled = true) {
  lazyLoadingDisabled = Boolean(disabled);
}

function isLazyLoadingPrevented() {
  return lazyLoadingDisabled;
}

function handleLazyLoadingViolationUsing(fn) {
  lazyViolationHandler = typeof fn === 'function' ? fn : null;
}

function checkLazyLoad(modelInstance, relationName) {
  if (!lazyLoadingDisabled || !modelInstance || !modelInstance.__exists) return;
  if (modelInstance.__relations && modelInstance.__relations[relationName]) return;
  const modelName = modelInstance.constructor ? modelInstance.constructor.name : 'Model';
  if (lazyViolationHandler) {
    lazyViolationHandler(modelInstance, relationName);
    return;
  }
  throw new LazyLoadingViolationError(modelName, relationName);
}

/* ------------------------------------------------------------------ Field-level audit trail */
const auditListeners = new Set();

function onAudit(fn) {
  if (typeof fn !== 'function') throw new Error('Model.onAudit(fn) requires a callback function.');
  auditListeners.add(fn);
  return () => auditListeners.delete(fn);
}

function clearAuditListeners() {
  auditListeners.clear();
}

function scrubAuditFields(ModelClass, obj) {
  if (!obj || typeof obj !== 'object') return null;
  const skip = new Set([
    ...(ModelClass.hidden || []),
    ...(ModelClass.auditExclude || []),
    'password', 'password_hash', 'remember_token', 'two_factor_secret',
  ]);
  const clean = {};
  for (const [k, v] of Object.entries(obj)) {
    if (!skip.has(k)) clean[k] = v;
  }
  return clean;
}

async function recordAudit(ModelClass, event, instance, oldValues, newValues, { Builder, tableExists, now }) {
  if (!ModelClass.auditable) return;
  const entry = {
    model: ModelClass.name,
    table: ModelClass.table,
    record_id: instance[ModelClass.primaryKey] != null ? String(instance[ModelClass.primaryKey]) : null,
    event,
    old_values: scrubAuditFields(ModelClass, oldValues),
    new_values: scrubAuditFields(ModelClass, newValues),
    created_at: now(),
  };

  for (const fn of auditListeners) {
    await fn(entry, instance);
  }

  const auditTable = typeof ModelClass.auditTable === 'string' ? ModelClass.auditTable : 'audit_logs';
  if (auditTable && (await tableExists(auditTable))) {
    await new Builder(auditTable).insert({
      model: entry.model,
      record_id: entry.record_id,
      event: entry.event,
      old_values: entry.old_values ? JSON.stringify(entry.old_values) : null,
      new_values: entry.new_values ? JSON.stringify(entry.new_values) : null,
      created_at: entry.created_at,
    });
  }
}

module.exports = {
  OptimisticLockError,
  MultipleRecordsFoundError,
  LazyLoadingViolationError,
  generateUuid,
  generateUlid,
  registerMorphMap,
  clearMorphMap,
  resolveMorphAlias,
  resolveMorphClass,
  preventLazyLoading,
  isLazyLoadingPrevented,
  handleLazyLoadingViolationUsing,
  checkLazyLoad,
  onAudit,
  clearAuditListeners,
  recordAudit,
};
