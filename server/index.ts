import path from 'node:path';
import { ROOT_DIR, ensureDataDirs } from './paths';
import {
  createBaseApp,
  registerErrorHandlers,
  registerSharedRoutes,
  registerStatic,
} from './app-core';
import { registerLocalReportRoutes } from './local-reports';

ensureDataDirs();

const app = createBaseApp();
registerSharedRoutes(app);
registerLocalReportRoutes(app);
registerErrorHandlers(app);
registerStatic(app, process.env.QUERYFERN_STATIC_DIR || path.join(ROOT_DIR, 'dist'));

const port = Number(process.env.PORT) || 8787;
const host = process.env.QUERYFERN_HOST || undefined;
const onListening = () => {
  console.log(`[queryfern] API server listening on http://${host || 'localhost'}:${port}`);
};
if (host) {
  app.listen(port, host, onListening);
} else {
  app.listen(port, onListening);
}

export { app };
