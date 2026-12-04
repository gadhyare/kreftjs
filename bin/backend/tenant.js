'use strict';
/*
 * Multi-Tenant & Team isolation for KreftJS.
 *
 * Supports BOTH:
 *   1. Shared-database row isolation: set `static tenantScoped = true` (and optional `static tenantColumn = 'team_id'`)
 *      on any Model — every SELECT, UPDATE, DELETE, and CREATE is automatically scoped & stamped with the active tenant.
 *   2. Database-per-tenant isolation: register tenant databases with `Tenant.registerDatabase(id, urlOrDb)` and pass
 *      `{ databasePerTenant: true }` to `Tenant.middleware()`.
 *
 * Also provides `TeamRoles` for wildcard role-based permissions (`owner: ['*']`, `admin: ['members:*']`, `viewer: ['*:read']`).
 */
const { AsyncLocalStorage } = require('async_hooks');
const { DB } = require('./query.js');

const store = new AsyncLocalStorage();
let strictMode = false;
const tenantDbs = new Map(); // tenantId -> connectionName

class TenantContextError extends Error {
  constructor(message = 'No active tenant context. Ensure Tenant.middleware() or Tenant.run(id, fn) is active.') {
    super(message);
    this.name = 'TenantContextError';
    this.status = 403;
  }
}

function normalizeTenant(tenantOrId) {
  if (tenantOrId == null) return { id: null, tenant: null };
  if (typeof tenantOrId === 'object') {
    const id = tenantOrId.id ?? tenantOrId.tenant_id ?? tenantOrId.team_id ?? null;
    return { id, tenant: tenantOrId };
  }
  return { id: tenantOrId, tenant: { id: tenantOrId } };
}

const Tenant = {
  // Run `fn` inside an isolated tenant context (safe across concurrent async requests)
  run(tenantOrId, fn) {
    const { id, tenant } = normalizeTenant(tenantOrId);
    const connName = id != null ? tenantDbs.get(String(id)) : null;
    const exec = () => store.run({ id, tenant, bypassed: false }, fn);
    return connName ? DB.using(connName, exec) : exec();
  },

  // Explicitly bypass tenant scoping (for super-admin / system maintenance tasks)
  withoutTenant(fn) {
    const cur = store.getStore() || { id: null, tenant: null };
    return store.run({ ...cur, bypassed: true }, fn);
  },

  current() {
    const cur = store.getStore();
    return cur && !cur.bypassed ? cur.tenant : null;
  },

  id() {
    const cur = store.getStore();
    return cur && !cur.bypassed ? cur.id : null;
  },

  check() {
    return Tenant.id() != null;
  },

  isBypassed() {
    const cur = store.getStore();
    return Boolean(cur && cur.bypassed);
  },

  // Fail closed: throw 403 if a tenantScoped model is queried without an active tenant (and not bypassed)
  strict(enabled = true) {
    strictMode = Boolean(enabled);
    return Tenant;
  },

  isStrict() {
    return strictMode;
  },

  // Database-per-tenant registration (works seamlessly with Tenant.run & Tenant.middleware)
  async registerDatabase(tenantId, dbOrUrl, opts = {}) {
    const key = `tenant:${tenantId}`;
    await DB.addConnection(key, dbOrUrl, opts);
    tenantDbs.set(String(tenantId), key);
    return key;
  },

  databaseFor(tenantId) {
    return tenantDbs.get(String(tenantId)) || null;
  },

  clearDatabases() {
    tenantDbs.clear();
  },

  // Resolve tenant ID from a Request using configurable strategies
  async resolve(req, opts = {}) {
    if (typeof opts.resolve === 'function') return opts.resolve(req);
    const headerName = opts.header !== undefined ? opts.header : 'x-tenant-id';
    if (headerName && req && typeof req.header === 'function') {
      const h = req.header(headerName) || req.header('x-team-id');
      if (h != null && String(h).trim() !== '') return String(h).trim();
    }
    if (opts.param && req && typeof req.param === 'function') {
      const p = req.param(opts.param);
      if (p != null && String(p).trim() !== '') return String(p).trim();
    }
    if (opts.subdomain && req && typeof req.header === 'function') {
      const host = String(req.header('host') || '').split(':')[0].toLowerCase();
      const parts = host.split('.');
      if (parts.length >= 3 && parts[0] !== 'www') return parts[0];
    }
    if (req && req.user) {
      const u = req.user;
      if (u.current_team_id != null) return u.current_team_id;
      if (u.team_id != null) return u.team_id;
      if (u.tenant_id != null) return u.tenant_id;
    }
    return null;
  },

  // Ready-to-use HTTP middleware: resolves tenant, checks authorization, sets req.tenant/req.tenantId, runs inside Tenant.run()
  middleware(opts = {}) {
    const { required = true, authorize = null, load = null } = opts;
    return async function tenantMiddleware(req, next) {
      const resolved = await Tenant.resolve(req, opts);
      if (resolved == null) {
        if (required) throw Object.assign(new Error('Tenant or team context is required.'), { status: 400 });
        return next(req);
      }
      const tenantObj = typeof load === 'function' ? await load(resolved, req) : normalizeTenant(resolved).tenant;
      if (!tenantObj) throw Object.assign(new Error('Tenant or team not found.'), { status: 404 });
      const tenantId = normalizeTenant(tenantObj).id;
      if (typeof authorize === 'function' && !(await authorize(req, tenantObj, tenantId))) {
        throw Object.assign(new Error('You do not have access to this team or tenant.'), { status: 403 });
      }
      req.tenant = tenantObj;
      req.tenantId = tenantId;
      return Tenant.run(tenantObj, () => next(req));
    };
  },
};

// Role-based permissions for teams (supports '*', 'resource:*', '*:action', and exact matches)
const roleMap = new Map([
  ['owner', ['*']],
  ['admin', ['team:*', 'members:*', 'projects:*', 'billing:read']],
  ['member', ['projects:read', 'projects:create', 'projects:update']],
  ['viewer', ['*:read']],
]);

const TeamRoles = {
  define(definitions = {}) {
    for (const [role, perms] of Object.entries(definitions)) {
      roleMap.set(String(role).toLowerCase(), [].concat(perms || []).map(String));
    }
    return TeamRoles;
  },
  permissions(role) {
    return [...(roleMap.get(String(role || '').toLowerCase()) || [])];
  },
  can(role, ability) {
    const perms = roleMap.get(String(role || '').toLowerCase());
    if (!perms || !perms.length) return false;
    const want = String(ability || '');
    const [res, act] = want.split(':');
    return perms.some((p) => (
      p === '*'
      || p === want
      || (res && p === `${res}:*`)
      || (act && p === `*:${act}`)
    ));
  },
  roles() {
    return [...roleMap.keys()];
  },
};

module.exports = { Tenant, TeamRoles, TenantContextError };
