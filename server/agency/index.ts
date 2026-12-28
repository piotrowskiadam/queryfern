import path from 'node:path';
import { ROOT_DIR, ensureDataDirs } from '../paths';
import { openAgencyDatabase } from './db';
import { createAgencyApp } from './app';
import { assertEncryptionKeyConfigured } from './crypto';
import { startAgencyScheduler } from './scheduler';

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

const scheduler =
  process.env.QUERYFERN_DISABLE_SCHEDULER === '1' ? null : startAgencyScheduler(db);

const port = Number(process.env.PORT) || 8787;
const host = process.env.QUERYFERN_HOST || '0.0.0.0';
const server = app.listen(port, host, () => {
  console.log(`[queryfern-agency] API server listening on http://${host}:${port}`);
});

let shuttingDown = false;
function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[queryfern-agency] ${signal} received; shutting down gracefully`);
  const force = setTimeout(() => {
    console.error('[queryfern-agency] Forced shutdown after timeout');
    process.exit(1);
  }, 10_000);
  force.unref();
  scheduler?.stop();
  server.close(() => {
    try {
      db.close();
    } catch {
      // ignore close errors during shutdown
    }
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

export { app, server };
