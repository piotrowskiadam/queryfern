import fs from 'node:fs';
import path from 'node:path';

export const ROOT_DIR = process.cwd();
export const DATA_DIR = path.resolve(process.env.QUERYFERN_DATA_DIR || path.join(ROOT_DIR, '.data'));
export const CACHE_DIR = path.join(DATA_DIR, 'cache');

export function ensureDataDirs(): void {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
}
