// Packages Queryfern as an unpacked desktop app with @electron/packager.
// Usage: node desktop/package.mjs [linux|win32|darwin] [x64|arm64]
//   (after `npm run desktop:prepare`)
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const platform = process.argv[2] || 'linux';
const arch = process.argv[3] || 'x64';
if (!['linux', 'win32', 'darwin'].includes(platform)) {
  console.error(`[desktop:package] Unsupported platform: ${platform}`);
  process.exit(1);
}
if (!['x64', 'arm64'].includes(arch)) {
  console.error(`[desktop:package] Unsupported arch: ${arch}`);
  process.exit(1);
}

const iconFile = platform === 'win32' ? 'icon.ico' : platform === 'darwin' ? 'icon.icns' : 'icon.png';
const iconPath = path.join(root, 'desktop', iconFile);
if (!fs.existsSync(iconPath)) {
  console.error(`[desktop:package] Missing desktop/${iconFile}.`);
  process.exit(1);
}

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

// Whitelist exactly what the packaged app needs at runtime. This keeps .env, .data,
// build output, release artifacts, docs, and sources out of every platform bundle.
const allowedDesktop = new Set([
  '/desktop/main.cjs',
  '/desktop/server.cjs',
  '/desktop/icon.png',
  '/desktop/icon.ico',
  '/desktop/icon.icns',
]);

function ignore(file) {
  let rel = file;
  if (path.isAbsolute(file)) {
    const candidate = path.relative(root, file);
    if (candidate && !candidate.startsWith('..')) rel = candidate;
  }
  const p = '/' + rel.split(path.sep).join('/').replace(/^\/+/, '');
  if (p === '/') return false;
  if (p === '/package.json' || p === '/LICENSE') return false;
  if (p === '/dist' || p.startsWith('/dist/')) return false;
  if (p === '/node_modules' || p.startsWith('/node_modules/')) return false;
  if (p === '/desktop') return false;
  if (allowedDesktop.has(p)) return false;
  return true;
}

const appPaths = await packager({
  dir: root,
  name: 'Queryfern',
  executableName: 'queryfern',
  platform,
  arch,
  out: path.join(root, 'release'),
  overwrite: true,
  prune: true,
  icon: iconPath,
  ignore,
  appVersion: require(path.join(root, 'package.json')).version,
});

console.log(`[desktop:package] Packaged ${platform}/${arch} app:`, appPaths.join(', '));
