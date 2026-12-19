// Packages Queryfern as an unpacked Linux desktop app with @electron/packager.
// Usage: node desktop/package.mjs   (after `npm run desktop:prepare`)
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// @electron/packager is published as CommonJS; support both export shapes.
const packagerModule = await import('@electron/packager');
const packager = packagerModule.default || packagerModule.packager || packagerModule;

const required = ['dist/index.html', 'desktop/main.cjs', 'desktop/server.cjs', 'desktop/icon.png'];
for (const relative of required) {
  if (!fs.existsSync(path.join(root, relative))) {
    console.error(`[desktop:package] Missing ${relative}. Run "npm run desktop:prepare" first.`);
    process.exit(1);
  }
}

const ignore = [
  /^\/release($|\/)/,
  /^\/docs($|\/)/,
  /^\/\.git($|\/)/,
  /^\/\.data($|\/)/,
  /^\/\.env($|\.)/,
  /^\/src($|\/)/,
  /^\/server($|\/)/,
  /^\/shared($|\/)/,
  /^\/public($|\/)/,
  /^\/index\.html$/,
  /^\/README\.md$/,
  /^\/package-lock\.json$/,
  /^\/tsconfig\.json$/,
  /^\/vite\.config\.ts$/,
  /^\/desktop\/(build\.mjs|package\.mjs|install-local\.sh)$/,
];

const appPaths = await packager({
  dir: root,
  name: 'Queryfern',
  executableName: 'queryfern',
  platform: 'linux',
  arch: 'x64',
  out: path.join(root, 'release'),
  overwrite: true,
  prune: true,
  icon: path.join(root, 'desktop', 'icon.png'),
  ignore,
  appVersion: require(path.join(root, 'package.json')).version,
});

console.log('[desktop:package] Packaged app:', appPaths.join(', '));
