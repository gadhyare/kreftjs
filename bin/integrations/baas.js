// Cross-platform BaaS integrations for KreftJS (Web, Mobile Capacitor, Desktop Tauri/Electron):
//   kreft add supabase | firebase | appwrite | pocketbase | nhost | convex | directus
'use strict';

const path = require('path');
const { copyTemplate, appendEnvExample } = require('./shared.js');

const BAAS_PROVIDERS = {
  supabase: {
    name: 'Supabase',
    file: 'supabase.js',
    envKey: 'PUBLIC_SUPABASE_URL',
    envBlock: '# Supabase (Auth, PostgREST, Storage, Edge Functions)\nPUBLIC_SUPABASE_URL=https://your-project.supabase.co\nPUBLIC_SUPABASE_ANON_KEY=your-anon-key',
    usage: "import { supabase } from './lib/supabase.js'\n    const rows = await supabase.from('todos').select('*')",
  },
  firebase: {
    name: 'Firebase',
    file: 'firebase.js',
    envKey: 'PUBLIC_FIREBASE_API_KEY',
    envBlock: '# Firebase (Auth, Firestore, Realtime DB, Storage)\nPUBLIC_FIREBASE_API_KEY=your-web-api-key\nPUBLIC_FIREBASE_PROJECT_ID=your-project-id\nPUBLIC_FIREBASE_DATABASE_URL=https://your-project-default-rtdb.firebaseio.com',
    usage: "import { firebase } from './lib/firebase.js'\n    const items = await firebase.collection('todos').list()",
  },
  appwrite: {
    name: 'Appwrite',
    file: 'appwrite.js',
    envKey: 'PUBLIC_APPWRITE_ENDPOINT',
    envBlock: '# Appwrite (Auth, Databases, Storage)\nPUBLIC_APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1\nPUBLIC_APPWRITE_PROJECT_ID=your-project-id',
    usage: "import { appwrite } from './lib/appwrite.js'\n    const docs = await appwrite.db('main', 'todos').list()",
  },
  pocketbase: {
    name: 'PocketBase',
    file: 'pocketbase.js',
    envKey: 'PUBLIC_POCKETBASE_URL',
    envBlock: '# PocketBase (Auth, Collections, Files)\nPUBLIC_POCKETBASE_URL=http://127.0.0.1:8090',
    usage: "import { pb } from './lib/pocketbase.js'\n    const list = await pb.collection('posts').list()",
  },
  nhost: {
    name: 'Nhost',
    file: 'nhost.js',
    envKey: 'PUBLIC_NHOST_SUBDOMAIN',
    envBlock: '# Nhost (Hasura Auth, GraphQL, Storage)\nPUBLIC_NHOST_SUBDOMAIN=your-subdomain\nPUBLIC_NHOST_REGION=eu-central-1',
    usage: "import { nhost } from './lib/nhost.js'\n    const data = await nhost.graphql('{ todos { id title } }')",
  },
  convex: {
    name: 'Convex',
    file: 'convex.js',
    envKey: 'PUBLIC_CONVEX_URL',
    envBlock: '# Convex (Queries, Mutations, Actions)\nPUBLIC_CONVEX_URL=https://your-deployment.convex.cloud',
    usage: "import { convex } from './lib/convex.js'\n    const items = await convex.query('tasks:list', {})",
  },
  directus: {
    name: 'Directus',
    file: 'directus.js',
    envKey: 'PUBLIC_DIRECTUS_URL',
    envBlock: '# Directus (Auth, Items CRUD, Assets)\nPUBLIC_DIRECTUS_URL=https://your-directus.example.com',
    usage: "import { directus } from './lib/directus.js'\n    const posts = await directus.items('posts').list()",
  },
};

function initBaas(providerName, args = []) {
  const key = String(providerName || '').toLowerCase();
  const spec = BAAS_PROVIDERS[key];
  if (!spec) {
    throw new Error(`Unknown backend provider "${providerName}". Supported: ${Object.keys(BAAS_PROVIDERS).join(', ')}`);
  }
  const force = args.includes('--force') || args.includes('-f');
  const folder = args.find((a) => !a.startsWith('-')) || process.cwd();
  const root = path.resolve(folder);
  const lay = require('../layout.js').layout(root);
  const front = lay.frontend || root;
  const projectRoot = lay.project || root;
  const created = [];
  const skipped = [];
  const ctx = { force, created, skipped };

  copyTemplate(['baas', spec.file], path.join(front, 'lib', spec.file), ctx, projectRoot);
  const envUpdated = appendEnvExample(projectRoot, spec.envKey, spec.envBlock);

  console.log(`\n  KreftJS <-> ${spec.name} (Web, Mobile & Desktop) configured:`);
  for (const f of created) console.log(`    CREATED  ${f}`);
  if (envUpdated) console.log(`    UPDATED  .env.example  (${spec.envKey})`);
  for (const f of skipped) console.log(`    KEPT     ${f}`);
  console.log(`\n  Usage (works identically on Web, Mobile Capacitor, and Desktop Tauri/Electron):\n    ${spec.usage}\n`);

  return { mode: key, provider: key, root: projectRoot, created, skipped, envUpdated };
}

module.exports = { BAAS_PROVIDERS, initBaas };
