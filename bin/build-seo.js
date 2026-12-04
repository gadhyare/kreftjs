'use strict';
/*
 * Automatic build-time SEO and AI discovery for `kreft build`.
 *
 * Writes into dist/ (only when the developer did not supply their own):
 *   - sitemap.xml   all public, non-parameterized pages (never dev/auth/admin routes)
 *   - robots.txt    allows crawling, disallows /api/ and /admin/, links sitemap.xml and llms.txt
 *   - llms.txt      llmstxt.org summary of the site and its public pages for AI readers
 *   - index.html    fills in missing Open Graph, Twitter Card, canonical, JSON-LD WebSite,
 *                   sitemap, and llms.txt discovery tags without overwriting user-written tags
 *
 * Zero dependencies, runs no project code, and never reads secrets.
 */
const fs = require('fs');
const path = require('path');
const { cleanValue } = require('./env.js');
const { SEO } = require('./backend/support.js');

const PLACEHOLDER_ORIGIN = 'http://localhost:8000';
const LOCAL_HOST = /^(localhost|127\.|0\.0\.0\.0$|\[::1\]$)/i;
const escAttr = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const decodeBasic = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();

function resolveSiteUrl(explicitUrl) {
  const raw = cleanValue(explicitUrl || process.env.APP_URL || '');
  if (!raw) return { baseUrl: PLACEHOLDER_ORIGIN, isReal: false };
  try {
    const parsed = new URL(raw);
    if (!/^https?:$/.test(parsed.protocol)) return { baseUrl: PLACEHOLDER_ORIGIN, isReal: false };
    // Never leak embedded credentials or query/fragment strings into public SEO files.
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    const baseUrl = `${parsed.origin}${cleanPath}`;
    return { baseUrl, isReal: !LOCAL_HOST.test(parsed.hostname) };
  } catch (_) {
    return { baseUrl: PLACEHOLDER_ORIGIN, isReal: false };
  }
}

function titleFromPath(routePath) {
  if (!routePath || routePath === '/') return 'Home';
  const last = routePath.replace(/\/+$/, '').split('/').pop() || 'Page';
  return last.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

// Collect public, indexable pages statically (never runs project code; skips dev/auth/admin/param routes).
function collectPublicPages(root, html, pageRoutes = [], omitted = []) {
  const seen = new Map();
  const add = (routePath, title) => {
    if (!routePath || !routePath.startsWith('/') || /[:*]/.test(routePath)) return;
    const clean = routePath.length > 1 ? routePath.replace(/\/+$/, '') : '/';
    if (!seen.has(clean)) seen.set(clean, { path: clean, title: title || titleFromPath(clean) });
    else if (title && seen.get(clean).title === titleFromPath(clean)) seen.get(clean).title = title;
  };
  add('/', 'Home');

  const isOmitted = (target) => target && omitted.some((dir) => String(target).replace(/^\.?\//, '').startsWith(dir));
  const routesDir = path.join(root, 'routes');
  let routeSources = String(html || '');
  if (fs.existsSync(routesDir)) {
    const { readRoutes } = require('./map.js');
    const files = fs.readdirSync(routesDir).filter((f) => /\.(?:kreft|kreftjs)$/i.test(f)).sort();
    for (const file of files) {
      const full = path.join(routesDir, file);
      const src = fs.readFileSync(full, 'utf8');
      routeSources += '\n' + src;
      let entries = [];
      try { entries = readRoutes(src, file); } catch (_) { continue; }
      for (const r of entries) {
        if (r.verb === 'redirect' || isOmitted(r.target)) continue;
        if ((r.middleware || []).some((m) => m !== 'guest')) continue;
        add(r.path, r.title);
      }
    }
  }

  for (const line of String(html || '').split('\n')) {
    if (/redirect\s*:/.test(line) || !/component\s*:/.test(line)) continue;
    for (const m of line.matchAll(/path\s*:\s*['"]([^'"]+)['"]/g)) add(m[1]);
  }

  // Only include file-based pages/ routes when the app opts into 'pages/' routing, and skip pages already wired in routes/
  if (/['"]pages\/['"]/.test(String(html || ''))) {
    for (const r of pageRoutes || []) {
      if (!r || !r.path || r.middleware) continue;
      if (r.component && (routeSources.includes(`'${r.component}'`) || routeSources.includes(`"${r.component}"`))) continue;
      add(r.path, r.title);
    }
  }
  return [...seen.values()];
}

function buildLlmsTxt({ name, description, baseUrl, pages }) {
  const lines = [`# ${name}`, ''];
  if (description) lines.push(`> ${description}`, '');
  lines.push('## Pages', '');
  for (const p of pages) {
    const loc = `${baseUrl}${p.path === '/' ? '/' : p.path}`;
    lines.push(`- [${p.title}](${loc})`);
  }
  lines.push('', '## Discovery', '', `- [Sitemap](${baseUrl}/sitemap.xml)`, `- [Robots](${baseUrl}/robots.txt)`, '');
  return lines.join('\n');
}

function enrichIndexHtml(html, { title, description, baseUrl, isReal }) {
  if (!/<\/head>/i.test(html)) return html;
  const has = (re) => re.test(html);
  const add = [];

  if (description && !has(/<meta\b[^>]*\bname\s*=\s*["']description["']/i)) {
    add.push(`<meta name="description" content="${escAttr(description)}" data-kreft-seo>`);
  }
  if (!has(/<meta\b[^>]*\bproperty\s*=\s*["']og:type["']/i)) {
    add.push('<meta property="og:type" content="website" data-kreft-seo>');
  }
  if (title && !has(/<meta\b[^>]*\bproperty\s*=\s*["']og:title["']/i)) {
    add.push(`<meta property="og:title" content="${escAttr(title)}" data-kreft-seo>`);
  }
  if (description && !has(/<meta\b[^>]*\bproperty\s*=\s*["']og:description["']/i)) {
    add.push(`<meta property="og:description" content="${escAttr(description)}" data-kreft-seo>`);
  }
  if (isReal && !has(/<meta\b[^>]*\bproperty\s*=\s*["']og:url["']/i)) {
    add.push(`<meta property="og:url" content="${escAttr(baseUrl + '/')}" data-kreft-seo>`);
  }
  if (!has(/<meta\b[^>]*\bname\s*=\s*["']twitter:card["']/i)) {
    add.push('<meta name="twitter:card" content="summary" data-kreft-seo>');
  }
  if (title && !has(/<meta\b[^>]*\bname\s*=\s*["']twitter:title["']/i)) {
    add.push(`<meta name="twitter:title" content="${escAttr(title)}" data-kreft-seo>`);
  }
  if (description && !has(/<meta\b[^>]*\bname\s*=\s*["']twitter:description["']/i)) {
    add.push(`<meta name="twitter:description" content="${escAttr(description)}" data-kreft-seo>`);
  }
  if (isReal && !has(/<link\b[^>]*\brel\s*=\s*["']canonical["']/i)) {
    add.push(`<link rel="canonical" href="${escAttr(baseUrl + '/')}" data-kreft-seo>`);
  }
  if (!has(/<link\b[^>]*\brel\s*=\s*["']sitemap["']/i)) {
    add.push('<link rel="sitemap" type="application/xml" href="sitemap.xml">');
  }
  if (!has(/href\s*=\s*["'][^"']*llms\.txt["']/i)) {
    add.push('<link rel="alternate" type="text/plain" title="LLMs.txt" href="llms.txt">');
  }
  if (title && !has(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["']/i)) {
    const schema = { '@context': 'https://schema.org', '@type': 'WebSite', name: title };
    if (description) schema.description = description;
    if (isReal) schema.url = baseUrl + '/';
    const safeJson = JSON.stringify(schema).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
    add.push(`<script type="application/ld+json" data-kreft-seo>${safeJson}</script>`);
  }
  if (!add.length) return html;
  return html.replace(/<\/head>/i, () => add.map((t) => '  ' + t).join('\n') + '\n</head>');
}

function applyBuildSeo({ dist, root, html, pageRoutes = [], omitted = [], siteUrl = null }) {
  const { baseUrl, isReal } = resolveSiteUrl(siteUrl);
  const pages = collectPublicPages(root, html, pageRoutes, omitted);
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const descMatch = html.match(/<meta\b[^>]*\bname\s*=\s*["']description["'][^>]*\bcontent\s*=\s*["']([^"']*)["']/i)
    || html.match(/<meta\b[^>]*\bcontent\s*=\s*["']([^"']*)["'][^>]*\bname\s*=\s*["']description["']/i);
  const title = decodeBasic((titleMatch && titleMatch[1]) || process.env.PUBLIC_APP_NAME || process.env.APP_NAME || '');
  const description = decodeBasic((descMatch && descMatch[1]) || '');
  const written = [];

  const sitemapFile = path.join(dist, 'sitemap.xml');
  if (!fs.existsSync(sitemapFile)) {
    fs.writeFileSync(sitemapFile, SEO.sitemap(pages.map((p) => p.path), { baseUrl }));
    written.push('sitemap.xml');
  }
  const robotsFile = path.join(dist, 'robots.txt');
  if (!fs.existsSync(robotsFile)) {
    const robots = SEO.robots({ allow: '/', disallow: ['/api/', '/admin/'], sitemapUrl: `${baseUrl}/sitemap.xml` })
      + `# AI discovery: ${baseUrl}/llms.txt\n`;
    fs.writeFileSync(robotsFile, robots);
    written.push('robots.txt');
  }
  const llmsFile = path.join(dist, 'llms.txt');
  if (!fs.existsSync(llmsFile)) {
    fs.writeFileSync(llmsFile, buildLlmsTxt({ name: title || 'Web Application', description, baseUrl, pages }));
    written.push('llms.txt');
  }

  const enriched = enrichIndexHtml(html, { title, description, baseUrl, isReal });
  if (enriched !== html) fs.writeFileSync(path.join(dist, 'index.html'), enriched);
  return { baseUrl, isReal, pages, written };
}

// In production (`kreft serve`), replace the local build placeholder origin with the live server APP_URL.
function rewriteLocalOrigin(text, liveAppUrl) {
  const { baseUrl, isReal } = resolveSiteUrl(liveAppUrl);
  if (!isReal || !text || !text.includes(PLACEHOLDER_ORIGIN)) return text;
  return text.split(PLACEHOLDER_ORIGIN).join(baseUrl);
}

module.exports = { applyBuildSeo, collectPublicPages, resolveSiteUrl, rewriteLocalOrigin, PLACEHOLDER_ORIGIN };
