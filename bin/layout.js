/*
 * Where a project's parts are.
 *
 * New projects (kreft new) keep frontend and backend apart:
 *   frontend/   the only folder a browser can reach: index.html, pages, components, routes/web.kreft …
 *   backend/    never served: routes/api.js, app/, database/ (and server/)
 *   .env, package.json, node_modules/   at the top, next to both
 *
 * Older projects have everything in one folder; that still works.
 */
const fs = require('fs');
const path = require('path');

const isFile = (f) => { try { return fs.statSync(f).isFile(); } catch (_) { return false; } };
const isDir = (f) => { try { return fs.statSync(f).isDirectory(); } catch (_) { return false; } };

function projectDir(start) {
  const here = path.resolve(start);
  if (isFile(path.join(here, 'frontend', 'index.html')) || (isDir(path.join(here, 'frontend')) && isDir(path.join(here, 'backend')))) {
    return here;
  }
  for (let dir = here; ; dir = path.dirname(dir)) {
    if (isFile(path.join(dir, 'package.json'))) return dir;
    if (dir === path.dirname(dir)) return here;
  }
}

// layout('.') → { project, split, frontend, backend, public, source, import, export, config }
function layout(start = '.') {
  const here = path.resolve(start);
  // started inside frontend/, backend/, source/, public/ etc.: the project is the folder above
  const up = path.dirname(here);
  const knownFront = ['frontend', 'source', 'Source', 'src', 'public', 'Public'];
  const knownBack = ['backend', 'app', 'server'];
  // started inside generated `dist-expo/` output: climb to the parent Kreft project
  const isExpoOut = path.basename(here) === 'dist-expo' && isDir(path.join(here, '_kreft'));
  const hasParentProject = isExpoOut && (
    knownFront.some((d) => isFile(path.join(up, d, 'index.html')) || isFile(path.join(up, d, 'routes', 'web.kreft')))
    || isFile(path.join(up, 'index.html'))
  );
  const isSub = [...knownFront, ...knownBack].includes(path.basename(here));
  const hasParentFront = knownFront.some((d) => isFile(path.join(up, d, 'index.html')));
  // Only climb if `here` is not itself a project root (e.g. a host placing the app in /opt/render/project/src, /app, or ~/public).
  const isOwnProject = !hasParentProject && (isFile(path.join(here, 'package.json'))
    || isFile(path.join(here, '.kreft-deploy'))
    || (isDir(path.join(here, 'backend')) && (isDir(path.join(here, 'frontend')) || isDir(path.join(here, 'public')))));
  const base = hasParentProject || (!isOwnProject && isSub && (hasParentFront || isFile(path.join(up, 'index.html')))) ? up : here;
  const project = projectDir(base);

  // find frontend directory: frontend, source, Source, src, public, Public.
  // An Expo app may have neither index.html nor routes (a single screen): pages/*.kreft still marks it.
  const hasKreftPages = (dir) => {
    const pages = path.join(dir, 'pages');
    if (!isDir(pages)) return false;
    const pending = [pages];
    while (pending.length) {
      const cur = pending.pop();
      for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
        if (entry.isDirectory()) pending.push(path.join(cur, entry.name));
        else if (/\.(?:kreftjs|kreft)$/i.test(entry.name)) return true;
      }
    }
    return false;
  };
  const hasFrontendMarker = (dir) => isFile(path.join(dir, 'index.html')) || isFile(path.join(dir, 'routes', 'web.kreft')) || hasKreftPages(dir);
  const frontFound = knownFront.find((d) => hasFrontendMarker(path.join(project, d)));
  const frontend = frontFound ? path.join(project, frontFound) : path.join(project, 'frontend');

  // find backend directory: backend, app, server
  const backFound = knownBack.find((d) => isDir(path.join(project, d)));
  const backend = backFound ? path.join(project, backFound) : path.join(project, 'backend');

  // find optional auxiliary directories: public, source, import, export, config
  const findAux = (names) => {
    const n = names.find((name) => isDir(path.join(project, name)));
    return n ? path.join(project, n) : null;
  };

  const publicDir = findAux(['public', 'Public']);
  const sourceDir = findAux(['source', 'Source', 'src']);
  const importDir = findAux(['import', 'Import', 'imports', 'Imports']);
  const exportDir = findAux(['export', 'Export', 'exports', 'Exports']);
  const configDir = findAux(['config', 'Config']);

  const split = Boolean(frontFound) || hasFrontendMarker(frontend);
  return {
    project,
    split,
    frontend: split ? frontend : here,
    backend: split && isDir(backend) ? backend : project,
    public: publicDir,
    source: sourceDir,
    import: importDir,
    export: exportDir,
    config: configDir,
  };
}

module.exports = { layout, projectDir };
