import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import type { StatusResponse } from '../shared/types';
import { AppError } from './errors';
import { parseFlag } from './flags';
import { getFavicon, normalizeFaviconDomain } from './favicons';
import {
  clearStoredApiKey,
  credentialFromLoginPassword,
  getAuthStatus,
  getSettingsInfo,
  getStoredSettings,
  normalizeCredential,
  saveStoredSettings,
} from './config';
import { clearCache, cacheStats } from './cache';
import { getAccountInfo, invalidateAccountCache, testCredential } from './dataforseo';
import { getLocations } from './locations';
import {
  addKeywordsToList,
  createKeywordList,
  deleteKeywordList,
  getKeywordList,
  getUsageSummary,
  listSummaries,
  listTrackedDomainsForKeyword,
  removeKeywordsFromList,
  renameKeywordInList,
  updateKeywordList,
} from './store';
import { getListPositions } from './services/positions';
import { getProjectsRefreshEstimate, refreshAllProjects } from './services/projects';
import {
  getBulkOverview,
  getGlobalVolume,
  getIdeas,
  getOverview,
  getSerp,
  getTrafficPotential,
  peekGlobalVolume,
} from './services/explorer';
import { ROOT_DIR } from './paths';

export function resolveAppVersion(): string {
  if (process.env.QUERYFERN_APP_VERSION) return process.env.QUERYFERN_APP_VERSION;
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8')) as { version?: string };
    if (pkg.version) return pkg.version;
  } catch {
    // Fall through to a neutral version when package.json is unavailable.
  }
  return '0.0.0';
}

export function buildStatus(): StatusResponse {
  return {
    auth: getAuthStatus(),
    settings: getSettingsInfo(),
    usage: getUsageSummary(),
    cache: cacheStats(),
    listsCount: listSummaries().length,
    version: resolveAppVersion(),
  };
}

export function createBaseApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));
  return app;
}

export interface SharedRouteOptions {
  /** Register the single-user local settings routes (`/api/settings/*`). Agency implements workspace-scoped routes instead. */
  localAdminRoutes?: boolean;
  /** Register `/api/account`. Agency mounts its own admin-only handler. */
  accountRoute?: boolean;
  /** Register `/api/cache/clear`. Agency mounts its own admin-only handler. */
  cacheClearRoute?: boolean;
}

export function registerSharedRoutes(app: express.Express, options: SharedRouteOptions = {}): void {
  const q = (value: unknown): string => (Array.isArray(value) ? String(value[0] ?? '') : String(value ?? ''));
  const flag = parseFlag;

  app.get('/api/status', (_req, res) => {
    res.json(buildStatus());
  });

  if (options.accountRoute !== false) {
    app.get('/api/account', async (req, res) => {
      const account = await getAccountInfo(flag(req.query.refresh));
      res.json({ account });
    });
  }

  if (options.localAdminRoutes !== false) {
    app.post('/api/settings/credentials', async (req, res) => {
      const body = req.body || {};
      let candidate: { header: string; login: string };
      if (typeof body.apiKey === 'string' && body.apiKey.trim()) {
        candidate = normalizeCredential(body.apiKey);
      } else if (typeof body.login === 'string' && typeof body.password === 'string') {
        candidate = credentialFromLoginPassword(body.login, body.password);
      } else {
        throw new AppError(400, 'Paste a DataForSEO API key or enter your API login and password.', 'INVALID_CREDENTIALS');
      }
      const account = await testCredential(candidate.header, candidate.login);
      saveStoredSettings({ apiKey: candidate.header });
      invalidateAccountCache();
      res.json({ status: buildStatus(), account });
    });

    app.delete('/api/settings/credentials', (_req, res) => {
      clearStoredApiKey();
      invalidateAccountCache();
      res.json({ status: buildStatus() });
    });

    app.patch('/api/settings/preferences', (req, res) => {
      const body = req.body || {};
      const patch: { budgetCap?: number; cacheTtlHours?: number } = {};
      if (body.budgetCap !== undefined) {
        const cap = Number(body.budgetCap);
        if (!Number.isFinite(cap) || cap < 0 || cap > 10_000) {
          throw new AppError(400, 'Budget cap must be between $0 and $10,000. Use 0 to disable the cap.', 'BAD_SETTINGS');
        }
        patch.budgetCap = Number(cap.toFixed(2));
      }
      if (body.cacheTtlHours !== undefined) {
        const ttl = Number(body.cacheTtlHours);
        if (!Number.isFinite(ttl) || ttl < 1 || ttl > 720) {
          throw new AppError(400, 'Cache lifetime must be between 1 and 720 hours.', 'BAD_SETTINGS');
        }
        patch.cacheTtlHours = Math.round(ttl);
      }
      saveStoredSettings(patch);
      const stored = getStoredSettings();
      res.json({ status: buildStatus(), stored: { budgetCap: stored.budgetCap, cacheTtlHours: stored.cacheTtlHours } });
    });
  }

  if (options.cacheClearRoute !== false) {
    app.post('/api/cache/clear', (_req, res) => {
      const removed = clearCache();
      res.json({ removed, status: buildStatus() });
    });
  }

  /* ------------------------------- Favicons -------------------------------- */

  app.get('/api/favicon', async (req, res) => {
    const domain = normalizeFaviconDomain(req.query.domain);
    if (!domain) {
      res.status(400).set('Cache-Control', 'no-store').end();
      return;
    }
    const icon = await getFavicon(domain);
    if (!icon) {
      res.status(404).set('Cache-Control', 'public, max-age=1800').end();
      return;
    }
    res.set('Content-Type', icon.contentType);
    res.set('Cache-Control', 'public, max-age=2592000, immutable');
    res.send(icon.data);
  });

  /* ------------------------------- Locations ------------------------------- */

  app.get('/api/locations', async (req, res) => {
    const locations = await getLocations({ refresh: flag(req.query.refresh) });
    res.json({ locations });
  });

  /* ------------------------------- Explorer -------------------------------- */

  app.get('/api/overview', async (req, res) => {
    const data = await getOverview(q(req.query.keyword), req.query.location, req.query.language, flag(req.query.refresh));
    res.json(data);
  });

  app.post('/api/overview/bulk', async (req, res) => {
    const body = req.body || {};
    const data = await getBulkOverview({
      keywords: body.keywords,
      location: body.location,
      language: body.language,
      refresh: body.refresh === true,
    });
    res.json(data);
  });

  app.get('/api/ideas', async (req, res) => {
    const data = await getIdeas({
      type: req.query.type,
      keyword: req.query.keyword,
      location: req.query.location,
      language: req.query.language,
      match: req.query.match,
      depth: req.query.depth,
      limit: req.query.limit,
      refresh: flag(req.query.refresh),
    });
    res.json(data);
  });

  app.get('/api/serp', async (req, res) => {
    const data = await getSerp(
      req.query.keyword,
      req.query.location,
      req.query.language,
      flag(req.query.refresh),
      flag(req.query.full),
    );
    res.json(data);
  });

  app.get('/api/global-volume', async (req, res) => {
    if (flag(req.query.peek)) {
      const cached = await peekGlobalVolume(req.query.keyword);
      res.json(cached || { available: false });
      return;
    }
    const data = await getGlobalVolume(req.query.keyword, flag(req.query.refresh));
    res.json(data);
  });

  app.get('/api/traffic-potential', async (req, res) => {
    const data = await getTrafficPotential({
      targetUrl: req.query.url,
      location: req.query.location,
      language: req.query.language,
      refresh: flag(req.query.refresh),
    });
    res.json(data);
  });

  /* --------------------------- Projects refresh ---------------------------- */

  app.get('/api/projects/refresh/estimate', async (req, res) => {
    const data = await getProjectsRefreshEstimate(req.query.location, req.query.language, req.query.listIds);
    res.json(data);
  });

  app.post('/api/projects/refresh', async (req, res) => {
    const body = req.body || {};
    const data = await refreshAllProjects({ location: body.location, language: body.language, listIds: body.listIds });
    res.json(data);
  });

  /* --------------------------------- Lists --------------------------------- */

  app.get('/api/lists', (_req, res) => {
    res.json({ lists: listSummaries() });
  });

  app.get('/api/tracking/domains', (req, res) => {
    res.json({ domains: listTrackedDomainsForKeyword(req.query.keyword) });
  });

  app.post('/api/lists', (req, res) => {
    const list = createKeywordList(req.body || {});
    res.status(201).json({ list, lists: listSummaries() });
  });

  app.get('/api/lists/:id/positions', async (req, res) => {
    const list = getKeywordList(String(req.params.id));
    const data = await getListPositions({
      list,
      location: req.query.location,
      language: req.query.language,
      refresh: flag(req.query.refresh),
    });
    res.json(data);
  });

  app.get('/api/lists/:id', (req, res) => {
    const list = getKeywordList(String(req.params.id));
    res.json({ list });
  });

  app.patch('/api/lists/:id', (req, res) => {
    const list = updateKeywordList(String(req.params.id), req.body || {});
    res.json({ list, lists: listSummaries() });
  });

  app.delete('/api/lists/:id', (req, res) => {
    deleteKeywordList(String(req.params.id));
    res.json({ lists: listSummaries() });
  });

  app.post('/api/lists/:id/keywords', (req, res) => {
    const list = addKeywordsToList(String(req.params.id), req.body?.keywords);
    res.json({ list, lists: listSummaries() });
  });

  app.post('/api/lists/:id/keywords/remove', (req, res) => {
    const list = removeKeywordsFromList(String(req.params.id), req.body?.keywords);
    res.json({ list, lists: listSummaries() });
  });

  app.patch('/api/lists/:id/keywords', (req, res) => {
    const body = req.body || {};
    const list = renameKeywordInList(String(req.params.id), body.from, body.to);
    res.json({ list, lists: listSummaries() });
  });
}

export function registerErrorHandlers(app: express.Express): void {
  app.use('/api', (_req, _res, next) => {
    next(new AppError(404, 'API endpoint not found.', 'NOT_FOUND'));
  });

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) return;
    if (error instanceof AppError) {
      res.status(error.status).json({
        error: error.message,
        code: error.code,
        details: error.details,
        needsCredentials: error.needsCredentials,
      });
      return;
    }
    console.error('[queryfern] Unhandled error:', error);
    res.status(500).json({ error: 'Something went wrong on the server.', code: 'INTERNAL_ERROR' });
  });
}

export function registerStatic(app: express.Express, distDir: string): void {
  const indexFile = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexFile)) return;
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
    res.sendFile(indexFile);
  });
}
