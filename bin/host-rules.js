/*
 * kreft build: page-address rules for every kind of host, not only Apache.
 *
 * A Kreft site is one index.html. A visitor who opens /blog/first-post directly, or reloads it, asks the host for
 * that address, and the host must answer with index.html so the app can show the page. Each host has its own way
 * to say so. dist/.htaccess only works on Apache (shared hosting, Hostinger, GoDaddy, cPanel). This file writes the
 * same rule for the other hosts, so the site works wherever it is uploaded:
 *
 *   _redirects        Netlify, Cloudflare Pages, Render and other static hosts that read this file
 *   web.config        IIS (Windows hosting, Azure App Service)
 *   nginx-kreft.conf  nginx (a VPS, or a host with its own nginx): include it in the site's server block
 *   404.html          hosts that show this page for every unknown address (GitHub Pages, S3 error page)
 *
 * A host with none of these (a plain folder with no rules) only answers the home page on a reload. For that host,
 * build the pages ahead of time with kreft build --prerender: each page is then a file of its own.
 * A file the app already has in its folder is kept as it is, like an .htaccess you wrote yourself.
 */
const fs = require('fs');
const path = require('path');

// The site's folder on the host: "/" for a domain, "/app/" for a folder of a domain. Returns null for a relative
// base (the desktop build has no server, so it gets no rules).
function siteBase(html) {
  const match = /<base\b[^>]*\bhref="([^"]*)"/i.exec(html);
  const base = match ? match[1] : '/';
  if (!base.startsWith('/')) return null;
  return base.endsWith('/') ? base : base + '/';
}

function redirectsFile(base) {
  // Netlify and Cloudflare Pages serve a real file first and use this rule only for the other addresses
  return '# Written by kreft build: every address that is not a file opens index.html (turn off: kreft build --no-htaccess)\n' +
    `${base}*  ${base}index.html  200\n`;
}

function webConfigFile(base) {
  // The match is relative to the folder that holds web.config. An address whose last part has a dot is a file: it stays a 404.
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Written by kreft build: every address that is not a file or a folder opens index.html (to leave it out, build with the no-htaccess flag) -->
<configuration>
  <system.webServer>
    <rewrite>
      <rules>
        <rule name="Kreft pages" stopProcessing="true">
          <match url="^(?!api/)(?![^?]*\\.[A-Za-z0-9]+$)" />
          <conditions logicalGrouping="MatchAll">
            <add input="{REQUEST_FILENAME}" matchType="IsFile" negate="true" />
            <add input="{REQUEST_FILENAME}" matchType="IsDirectory" negate="true" />
          </conditions>
          <action type="Rewrite" url="${base}index.html" />
        </rule>
      </rules>
    </rewrite>
  </system.webServer>
</configuration>
`;
}

function nginxFile(base) {
  // Put this inside the server { } block of the site, replace the root with the folder where dist/ is on the server
  return `# Written by kreft build. Put this inside the server { } block of the site, then run: nginx -s reload
# The site is the folder ${base} of the domain. Files: the folder where dist/ is on the server.
location ${base} {
    try_files $uri $uri/ ${base}index.html;
}

# index.html names the other files with a hash (app.js?v=3f2a9c1b): that address never changes, so keep it for a year
location ~* \\.(js|css)$ {
    expires 1y;
    add_header Cache-Control "public, immutable";
}
location = ${base}index.html {
    add_header Cache-Control "no-cache";
}
`;
}

const RULE_FILES = [
  ['_redirects', redirectsFile],
  ['web.config', webConfigFile],
  ['nginx-kreft.conf', nginxFile],
];

// dist/index.html is read from disk: the SEO step may have changed it after the build wrote it.
function writeHostRules(dist) {
  const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const base = siteBase(html);
  if (!base) return;
  for (const [name, make] of RULE_FILES) {
    const target = path.join(dist, name);
    if (!fs.existsSync(target)) fs.writeFileSync(target, make(base));
  }
  // the same app for an unknown address: the router reads the address and shows the page
  const notFound = path.join(dist, '404.html');
  if (!fs.existsSync(notFound)) fs.writeFileSync(notFound, html);
}

module.exports = { writeHostRules, siteBase };
