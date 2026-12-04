// WordPress integration (`kreft add wordpress` / `kreft init:wordpress`)
// Generates either a Headless WP/WooCommerce REST client or a `[kreft]` shortcode plugin (`--plugin`).
'use strict';

const fs = require('fs');
const path = require('path');
const { copyTemplate, copyRuntime, appendEnvExample } = require('./shared.js');

function initWordPress(args = []) {
  const force = args.includes('--force') || args.includes('-f');
  const pluginMode = args.includes('--plugin');
  const folder = args.find((a) => !a.startsWith('-')) || process.cwd();
  const root = path.resolve(folder);
  const isWpDir = pluginMode || fs.existsSync(path.join(root, 'wp-config.php')) || fs.existsSync(path.join(root, 'wp-content'));
  const created = [];
  const skipped = [];
  const ctx = { force, created, skipped };

  if (isWpDir) {
    const baseDir = fs.existsSync(path.join(root, 'wp-content'))
      ? path.join(root, 'wp-content', 'plugins', 'kreftjs-widgets')
      : path.join(root, 'wp-plugin', 'kreftjs-widgets');

    copyTemplate(['wordpress', 'plugin', 'kreftjs-widgets.php'], path.join(baseDir, 'kreftjs-widgets.php'), ctx, root);
    copyTemplate(['wordpress', 'plugin', 'assets', 'kreft-wp-mount.js'], path.join(baseDir, 'assets', 'kreft-wp-mount.js'), ctx, root);
    copyTemplate(['laravel', 'public', 'kreft', 'Counter.kreft'], path.join(baseDir, 'components', 'Counter.kreft'), ctx, root);
    copyRuntime(path.join(baseDir, 'assets', 'kreftjs.js'), ctx, root);

    console.log('\n  KreftJS WordPress Plugin generated:');
    for (const f of created) console.log(`    CREATED  ${f}`);
    for (const f of skipped) console.log(`    KEPT     ${f}`);
    console.log('\n  Activate "KreftJS Widgets" in WordPress Admin → Plugins, then use:\n    [kreft component="Counter" start="5"]\n');
    return { mode: 'wordpress-plugin', root, pluginDir: baseDir, created, skipped };
  }

  const lay = require('../layout.js').layout(root);
  const front = lay.frontend || root;
  const projectRoot = lay.project || root;
  copyTemplate(['wordpress', 'client', 'wordpress.js'], path.join(front, 'lib', 'wordpress.js'), ctx, projectRoot);
  const envUpdated = appendEnvExample(projectRoot, 'PUBLIC_WP_URL', '# WordPress site URL (REST API v2 & WooCommerce Store API)\nPUBLIC_WP_URL=https://example.com');

  console.log('\n  KreftJS ↔ WordPress (Headless REST API & WooCommerce) configured:');
  for (const f of created) console.log(`    CREATED  ${f}`);
  if (envUpdated) console.log('    UPDATED  .env.example  (PUBLIC_WP_URL)');
  for (const f of skipped) console.log(`    KEPT     ${f}`);
  console.log(`\n  Usage:\n    import { wp } from './lib/wordpress.js'\n    const posts = await wp.posts({ per_page: 10 })\n    const products = await wp.wc.products()\n  Need a WordPress plugin with [kreft] shortcodes instead? Run: kreft add wordpress --plugin\n`);
  return { mode: 'wordpress-headless', root: projectRoot, created, skipped, envUpdated };
}

module.exports = { initWordPress };
