import path from 'node:path';
import { ROOT_DIR, ensureDataDirs } from '../paths';
import { openAgencyDatabase } from './db';
import { createAgencyApp } from './app';
import { assertEncryptionKeyConfigured } from './crypto';

ensureDataDirs();
try {
  assertEncryptionKeyConfigured();
} catch (error) {
  console.error(`[queryfern-agency] ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

const db = openAgencyDatabase();
const app = createAgencyApp({
  db,
  staticDir: process.env.QUERYFERN_STATIC_DIR || path.join(ROOT_DIR, 'dist-agency'),
});

const port = Number(process.env.PORT) || 8787;
const host = process.env.QUERYFERN_HOST || '0.0.0.0';
app.listen(port, host, () => {
  console.log(`[queryfern-agency] API server listening on http://${host}:${port}`);
});

export { app };
