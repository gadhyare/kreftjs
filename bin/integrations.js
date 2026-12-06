// Entry point for KreftJS framework integrations (`kreft init`, `kreft init laravel`, `kreft init wordpress`).
// Implementations live in bin/integrations/ and real template files live in templates/integrations/.
'use strict';

const fs = require('fs');
const path = require('path');
const { initLaravel, makeLaravelPage, laravelHelp } = require('./integrations/laravel.js');
const { isLaravelRustApp } = require('./integrations/laravel-rust.js');
const { isLaravelGoApp } = require('./integrations/laravel-go.js');
const { initWordPress } = require('./integrations/wordpress.js');
const { BAAS_PROVIDERS, initBaas } = require('./integrations/baas.js');

function initCommand(args = []) {
  const first = args[0];
  if (first === 'laravel') return initLaravel(args.slice(1));
  if (first === 'wordpress' || first === 'wp') return initWordPress(args.slice(1));
  if (first && BAAS_PROVIDERS[String(first).toLowerCase()]) return initBaas(first, args.slice(1));
  const folder = args.find((a) => !a.startsWith('-')) || process.cwd();
  const root = path.resolve(folder);
  const isLaravelPhp = fs.existsSync(path.join(root, 'artisan')) && fs.existsSync(path.join(root, 'composer.json'));
  if (isLaravelPhp || isLaravelRustApp(root) || isLaravelGoApp(root)) {
    return initLaravel(args);
  }
  if (fs.existsSync(path.join(root, 'wp-config.php')) || fs.existsSync(path.join(root, 'wp-content'))) {
    return initWordPress(args);
  }
  console.log(`
  Attach KreftJS to an existing framework or BaaS backend (Web, Mobile & Desktop):
    kreft init laravel      Add KreftJS to a Laravel, Laravel for Rust or Laravel for Go project (or generate a Sanctum client)
    kreft init wordpress    Add KreftJS to a WordPress project (--plugin for shortcode plugin)
    kreft add supabase      Add Supabase client (Auth, PostgREST, Storage, Edge Functions)
    kreft add firebase      Add Firebase client (Auth, Firestore, Realtime DB, Storage)
    kreft add appwrite      Add Appwrite client (Auth, Databases, Storage)
    kreft add pocketbase    Add PocketBase client (Auth, Collections, Files)
    kreft add nhost         Add Nhost client (Hasura Auth, GraphQL, Storage)
    kreft add convex        Add Convex HTTP client (Queries, Mutations, Actions)
    kreft add directus      Add Directus client (Auth, Items CRUD, Assets)

  Want to create a brand-new standalone KreftJS app instead?
    kreft new my-app
`);
  return { mode: 'help', root };
}

module.exports = { initCommand, initLaravel, initWordPress, makeLaravelPage, laravelHelp, initBaas, BAAS_PROVIDERS };
