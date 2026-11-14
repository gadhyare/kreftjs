'use strict';
/*
 * Typosquatting: a package whose name is one slip away from a popular one (expres, lodahs, cross-env.js, @type/node) is the
 * cheapest way to get malware installed. A requested name that looks like a popular package, without being it, is blocked
 * and Kreft says which name was probably meant. Naming the package in security.allowedPackages says "I mean this name".
 *
 * Only the names you type are checked: the dependencies of a package are chosen by its maintainers, and the other checks
 * (advisories, signatures, code scan) cover them.
 */
const POPULAR = `
react react-dom react-router react-router-dom react-redux redux @reduxjs/toolkit next vue vuex vue-router nuxt pinia preact
svelte @sveltejs/kit angular @angular/core @angular/common @angular/cli solid-js lit jquery backbone ember-source alpinejs
express koa fastify hapi @hapi/hapi restify connect body-parser cookie-parser cors helmet morgan multer compression
express-session passport passport-local jsonwebtoken bcrypt bcryptjs argon2 jose uuid nanoid
lodash lodash-es underscore ramda immutable immer rxjs async bluebird q p-limit p-queue
axios node-fetch got superagent request undici ky cross-fetch isomorphic-fetch
moment dayjs date-fns luxon chalk colors kleur picocolors ansi-styles debug winston pino bunyan loglevel
commander yargs minimist meow inquirer prompts ora boxen figlet cli-table3 dotenv cross-env env-cmd
webpack webpack-cli webpack-dev-server vite rollup esbuild parcel @babel/core @babel/preset-env @babel/cli babel-loader
typescript ts-node tsx tslib @types/node @types/react @types/express @types/jest eslint prettier stylelint husky lint-staged
jest mocha chai sinon vitest ava tap supertest cypress playwright @playwright/test puppeteer selenium-webdriver karma
mongoose mongodb mysql mysql2 pg sqlite3 better-sqlite3 sequelize typeorm prisma @prisma/client knex redis ioredis
socket.io socket.io-client ws graphql apollo-server @apollo/client graphql-tag
sass node-sass less postcss autoprefixer tailwindcss styled-components @emotion/react classnames clsx
electron electron-builder @capacitor/core @capacitor/cli @tauri-apps/api @tauri-apps/cli react-native expo
fs-extra glob rimraf mkdirp chokidar semver yaml js-yaml xml2js cheerio jsdom marked markdown-it highlight.js
sharp jimp canvas qrcode pdfkit nodemailer twilio stripe aws-sdk @aws-sdk/client-s3 firebase firebase-admin googleapis
zod joi yup ajv validator class-validator formik react-hook-form
three d3 chart.js echarts leaflet mapbox-gl
nodemon pm2 concurrently npm-run-all shelljs execa cross-spawn which
core-js regenerator-runtime whatwg-fetch buffer process events util path-browserify crypto-js node-forge
http-proxy http-proxy-middleware serve serve-static finalhandler mime mime-types qs query-string querystring
object-assign safe-buffer inherits once wrappy graceful-fs minimatch brace-expansion balanced-match
tslint jshint standard xo
uglify-js terser clean-css html-minifier cssnano
handlebars ejs pug mustache nunjucks
`.split(/\s+/).filter(Boolean);
const SET = new Set(POPULAR);

// Damerau-Levenshtein (adjacent swaps count as one), stopping early above `max`
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      rowMin = Math.min(rowMin, d[i][j]);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}

const squash = (s) => s.replace(/[-_.]/g, '');
// look-alike letters and the extras squatters add
const lookalike = (s) => s.replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/[1|]/g, 'l').replace(/0/g, 'o');
const extras = (s) => s.replace(/^(?:node-|nodejs-)/, '').replace(/[-_.]?js$/, '');

// the popular package `name` is probably a misspelling of, or null
function similar(name) {
  const n = String(name).toLowerCase();
  if (SET.has(n)) return null;
  for (const p of POPULAR) {
    if (p === n) return null;
    if (squash(p) === squash(n) || lookalike(n) === p || (extras(n) === p && extras(n) !== n)) return p;
  }
  if (n.length < 4) return null;
  let best = null;
  for (const p of POPULAR) {
    if (p.length < 4) continue;
    const max = Math.min(n.length, p.length) >= 9 ? 2 : 1;
    const d = distance(n, p, max);
    if (d <= max && (!best || d < best.d)) best = { p, d };
  }
  return best && best.p;
}

module.exports = { similar, distance, POPULAR };
