// Bundles the Agency server entry + CLI for container/runtime use (no tsx needed).
// Usage: npm run agency:build-server
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'dist-server');

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(path.join(outDir, 'data'), { recursive: true });

const shared = {
  bundle: true,
  platform: 'node',
  format: 'esm',
  packages: 'external',
  target: 'node22',
  sourcemap: false,
  logLevel: 'info',
};

await esbuild.build({
  ...shared,
  entryPoints: [path.join(root, 'server/agency/index.ts')],
  outfile: path.join(outDir, 'agency.mjs'),
});
await esbuild.build({
  ...shared,
  entryPoints: [path.join(root, 'server/agency/cli.ts')],
  outfile: path.join(outDir, 'cli.mjs'),
});
fs.copyFileSync(
  path.join(root, 'server/data/locations-fallback.json'),
  path.join(outDir, 'data/locations-fallback.json'),
);
console.log('[agency:build-server] Built dist-server/agency.mjs, dist-server/cli.mjs, and data/locations-fallback.json');
