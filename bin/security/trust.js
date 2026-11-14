'use strict';
/*
 * Trust checks that need the registry itself, not only the lockfile:
 *
 *   registry signatures   every version on the public npm registry is signed by the registry (ECDSA P-256 over
 *                         "name@version:integrity"). The signature is checked against the registry's published keys, so
 *                         a tarball or metadata changed by a mirror, a proxy or a man-in-the-middle is refused.
 *   provenance downgrade  a package whose earlier versions were published with a provenance attestation (built and
 *                         published by CI, linked to its source) and whose new version has none was most likely published
 *                         by hand with a stolen token: the pattern of the 2025 npm worm and account takeovers.
 *   release age           a version younger than security.minimumReleaseAgeHours is refused: most hijacked versions are
 *                         found and removed from the registry within hours, so waiting is a strong, simple defence.
 *                         Two exceptions, and every other check still applies to them: a young version that FIXES a known
 *                         advisory of the version you have (or of the older version you would get instead) is allowed, so
 *                         the wait never keeps you on a vulnerable version; and `--allow-new name@1.2.3` lets one exact
 *                         version through once, for an urgent fix the advisory database does not know about yet.
 *
 * Only packages from https://registry.npmjs.org are checked against its keys; other registries are reported as
 * not verifiable (warning). The fetch functions are replaceable for tests (injected.registry).
 */
const crypto = require('crypto');
const rules = require('./rules.js');

const NPM = 'https://registry.npmjs.org';

async function getJson(url, { accept = 'application/json', maxBytes = 32 * 1024 * 1024, timeout = 20000, body = null } = {}) {
  const res = await fetch(url, body ? { method: 'POST', headers: { Accept: accept, 'Content-Type': 'application/json' }, body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(timeout) }
    : { headers: { Accept: accept }, redirect: 'error', signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw Error(`${url}: HTTP ${res.status}`);
  const reader = res.body.getReader();
  const chunks = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) { reader.cancel(); throw Error(`${url}: response too large`); }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

// the real registry: its signing keys (once per run) and the abbreviated document of a package (every version's dist)
function npmRegistry() {
  let keys = null;
  return {
    keys: () => (keys = keys || getJson(`${NPM}/-/npm/v1/keys`).then((r) => r.keys || [])),
    packument: (name) => getJson(`${NPM}/${name.replace('/', '%2f')}`, { accept: 'application/vnd.npm.install-v1+json' }),
    // { name: [versions] } -> { name: [advisories that affect any of those versions] }
    advisories: (versions) => getJson(`${NPM}/-/npm/v1/security/advisories/bulk`, { body: versions }),
  };
}

const fromNpm = (resolved) => { try { return new URL(resolved).origin === NPM; } catch (_) { return false; } };

// valid | invalid | missing | unknown-key | expired-key
function verifySignature(m, keys) {
  const sigs = m && m.dist && Array.isArray(m.dist.signatures) ? m.dist.signatures : [];
  if (!sigs.length) return { status: 'missing' };
  const published = m.time && m.time[m.version] ? Date.parse(m.time[m.version]) : NaN;
  const message = Buffer.from(`${m.name}@${m.version}:${m.dist.integrity}`);
  let status = 'unknown-key', keyid = null;
  for (const s of sigs) {
    const k = keys.find((x) => x.keyid === s.keyid);
    if (!k) continue;
    keyid = s.keyid;
    // a key is good for what was published before it expired
    if (k.expires && !(published < Date.parse(k.expires))) { status = 'expired-key'; continue; }
    let ok = false;
    try { ok = crypto.verify('sha256', message, { key: Buffer.from(k.key, 'base64'), format: 'der', type: 'spki' }, Buffer.from(s.sig, 'base64')); } catch (_) { ok = false; }
    if (ok) return { status: 'valid', keyid };
    status = 'invalid';
  }
  return { status, keyid };
}

const hasProvenance = (v) => Boolean(v && v.dist && v.dist.attestations && v.dist.attestations.provenance);

// the newest earlier version that had provenance, when this one has none
function provenanceDowngrade(m, doc) {
  if (!doc || !doc.versions || !m.time || !m.time[m.version]) return null;
  if (hasProvenance(doc.versions[m.version]) || hasProvenance(m)) return null;
  const at = Date.parse(m.time[m.version]);
  let best = null;
  for (const [v, info] of Object.entries(doc.versions)) {
    if (v === m.version || !hasProvenance(info) || !m.time[v]) continue;
    const t = Date.parse(m.time[v]);
    if (t < at && (!best || t > best.t)) best = { v, t };
  }
  return best && best.v;
}

const parts = (v) => { const m = /^(\d+)\.(\d+)\.(\d+)(-.*)?$/.exec(v); return m ? { n: [+m[1], +m[2], +m[3]], pre: Boolean(m[4]) } : null; };
const newer = (a, b) => { for (let i = 0; i < 3; i++) if (a.n[i] !== b.n[i]) return a.n[i] > b.n[i]; return false; };

// the newest older stable version that is old enough, preferring the same major (a suggestion, not an automatic choice)
function olderSuggestion(m, cutoff) {
  const cur = parts(m.version);
  if (!cur || !m.time) return null;
  let same = null, any = null;
  for (const [v, when] of Object.entries(m.time)) {
    const p = parts(v);
    if (!p || p.pre || !newer(cur, p) || !(Date.parse(when) <= cutoff)) continue;
    if (!any || newer(p, any.p)) any = { v, p };
    if (p.n[0] === cur.n[0] && (!same || newer(p, same.p))) same = { v, p };
  }
  return (same || any) ? (same || any).v : null;
}

/*
 * Returns Map("name@version" -> { signature, keyid, provenance, downgrade, ageHours, young, suggest, unverifiable }).
 * Signatures are checked for every package; provenance and release age for the packages this installation judges.
 */
async function review({ graph, metadata, judged, p, registry, now = Date.now(), progress = () => {}, previous = new Map(), allowNew = [] }) {
  const out = new Map();
  let keys = null, keysError = null;
  if (p.verifySignatures && graph.some((n) => fromNpm(n.resolved))) {
    try { keys = await registry.keys(); } catch (e) { keysError = e.message; }
  }
  const docs = new Map();
  const judgedNames = [...new Set(graph.filter((n) => judged.has(n.location) && fromNpm(n.resolved)).map((n) => n.name))];
  if (p.blockProvenanceDowngrade && judgedNames.length) {
    progress(`Checking provenance history of ${judgedNames.length} new package${judgedNames.length === 1 ? '' : 's'}...`);
    let next = 0;
    const worker = async () => { while (next < judgedNames.length) { const name = judgedNames[next++]; try { docs.set(name, await registry.packument(name)); } catch (_) { docs.set(name, null); } } };
    await Promise.all(Array.from({ length: Math.min(4, judgedNames.length) }, worker));
  }
  const cutoff = now - p.minimumReleaseAgeHours * 3600 * 1000;
  for (const n of graph) {
    const key = `${n.name}@${n.version}`;
    if (out.has(key) && !judged.has(n.location)) continue;
    const m = metadata.get(key);
    const t = out.get(key) || {};
    if (!fromNpm(n.resolved)) t.unverifiable = true;
    else if (m && p.verifySignatures) {
      if (keys) Object.assign(t, (({ status, keyid }) => ({ signature: status, keyid }))(verifySignature(m, keys)));
      else { t.signature = 'keys-unavailable'; t.keysError = keysError; }
    }
    if (m && hasProvenance(m)) t.provenance = true;
    if (m && judged.has(n.location)) {
      t.judged = true;
      if (p.blockProvenanceDowngrade && fromNpm(n.resolved)) { const d = provenanceDowngrade(m, docs.get(n.name)); if (d) t.downgrade = d; }
      const published = m.time && m.time[m.version] ? Date.parse(m.time[m.version]) : NaN;
      if (p.minimumReleaseAgeHours > 0 && !rules.listCovers(p.minimumReleaseAgeExclude, n.name, n.version)) {
        if (Number.isNaN(published)) t.ageUnknown = true;
        else {
          t.ageHours = Math.max(0, Math.floor((now - published) / 3600000));
          if (published > cutoff) {
            t.young = true; t.suggest = olderSuggestion(m, cutoff);
            if (rules.listCovers(allowNew, n.name, n.version)) t.allowedNew = true;
          }
        }
      }
    }
    out.set(key, t);
  }
  await securityFixes(graph, out, previous, registry, progress);
  return out;
}

// A young version that fixes an advisory of the version you have, or of the older version you would get instead, is let
// through: the wait must never keep you on a vulnerable version. If the advisory service cannot answer, the wait stays.
async function securityFixes(graph, out, previous, registry, progress) {
  const young = [];
  for (const n of graph) {
    const t = out.get(`${n.name}@${n.version}`);
    if (!t || !t.young || t.allowedNew || young.some((y) => y.t === t)) continue;
    const olds = [...new Set([...(previous.get(n.name) || []), t.suggest].filter((v) => v && v !== n.version))];
    if (olds.length) young.push({ n, t, olds });
  }
  if (!young.length || !registry.advisories) return;
  progress('Checking whether the new versions fix known advisories...');
  const before = {}, after = {};
  for (const { n, olds } of young) { before[n.name] = [...new Set([...(before[n.name] || []), ...olds])]; after[n.name] = [...new Set([...(after[n.name] || []), n.version])]; }
  let oldAdv, newAdv;
  try { [oldAdv, newAdv] = await Promise.all([registry.advisories(before), registry.advisories(after)]); } catch (e) {
    for (const { t } of young) t.fixCheck = `advisory service unavailable (${e.message})`;
    return;
  }
  for (const { n, t, olds } of young) {
    const still = new Set(((newAdv && newAdv[n.name]) || []).map((a) => a.id));
    const fixed = ((oldAdv && oldAdv[n.name]) || []).filter((a) => a && !still.has(a.id));
    if (fixed.length) {
      t.securityFix = fixed.slice(0, 5).map((a) => ({ id: a.id, title: a.title, severity: a.severity, url: a.url, vulnerable: a.vulnerable_versions }));
      t.fixesFrom = olds;
    }
  }
}

module.exports = { review, verifySignature, provenanceDowngrade, olderSuggestion, npmRegistry, fromNpm, NPM };
