// Checks that relative links and images in repository Markdown docs point to existing files.
// Usage: npm run docs:check
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ignoredDirs = new Set([
  '.git',
  '.data',
  '.release-stage',
  'node_modules',
  'dist',
  'dist-agency',
  'release',
  'release-artifacts',
]);

function collectMarkdown(dir, results = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (ignoredDirs.has(entry.name) || entry.name.startsWith('.release-stage.')) continue;
      collectMarkdown(path.join(dir, entry.name), results);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
      results.push(path.join(dir, entry.name));
    }
  }
  return results;
}

const linkPattern = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

function stripFencedCodeBlocks(text) {
  return text.replace(/```[\s\S]*?```/g, '').replace(/~~~[\s\S]*?~~~/g, '');
}

const files = collectMarkdown(root).sort();
const broken = [];

for (const file of files) {
  const relativeFile = path.relative(root, file).split(path.sep).join('/');
  const text = stripFencedCodeBlocks(fs.readFileSync(file, 'utf8'));
  for (const match of text.matchAll(linkPattern)) {
    const rawTarget = match[1].trim().replace(/^<|>$/g, '');
    if (!rawTarget || rawTarget.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(rawTarget)) continue;
    const withoutHash = rawTarget.split('#')[0].split('?')[0];
    if (!withoutHash) continue;
    let decoded = withoutHash;
    try {
      decoded = decodeURIComponent(withoutHash);
    } catch {
      // keep raw target when percent-decoding fails
    }
    const target = decoded.startsWith('/')
      ? path.join(root, decoded.slice(1))
      : path.resolve(path.dirname(file), decoded);
    if (!fs.existsSync(target)) {
      broken.push({ file: relativeFile, target: rawTarget });
    }
  }
}

if (broken.length) {
  console.error(`[docs:check] Found ${broken.length} broken local Markdown link(s):`);
  for (const entry of broken) {
    console.error(`  ${entry.file} → ${entry.target}`);
  }
  process.exit(1);
}

console.log(`[docs:check] Checked ${files.length} Markdown file(s); all local links resolve.`);
