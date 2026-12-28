import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

export type Edition = 'freelancer' | 'agency';

export interface RunningServer {
  base: string;
  dataDir: string;
  logs: () => string;
  stop: () => Promise<void>;
}

const ROOT = process.cwd();
export const US_LOCATION = 2840;
export const EN_LANGUAGE = 'en';

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

async function waitForServer(url: string, child: ChildProcess, logs: () => string, timeoutMs = 30_000): Promise<void> {
  const startedAt = Date.now();
  let exited = false;
  child.once('exit', () => {
    exited = true;
  });
  while (Date.now() - startedAt < timeoutMs) {
    if (exited) throw new Error(`Server exited before becoming ready.\n${logs()}`);
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // keep polling
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Timed out waiting for ${url}.\n${logs()}`);
}

export async function startServer(edition: Edition, prepare?: (dataDir: string) => void): Promise<RunningServer> {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), `queryfern-e2e-${edition}-`));
  fs.mkdirSync(dataDir, { recursive: true });
  prepare?.(dataDir);
  const port = await getFreePort();
  const tsxCli = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const entry = edition === 'agency' ? path.join(ROOT, 'server', 'agency', 'index.ts') : path.join(ROOT, 'server', 'index.ts');
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.startsWith('DATAFORSEO_') || key.startsWith('QUERYFERN_')) delete env[key];
  }
  Object.assign(env, {
    PORT: String(port),
    QUERYFERN_HOST: '127.0.0.1',
    QUERYFERN_DATA_DIR: dataDir,
    QUERYFERN_ENV_FILE: path.join(dataDir, 'test.env'),
    QUERYFERN_APP_VERSION: 'e2e',
    QUERYFERN_STATIC_DIR: path.join(ROOT, edition === 'agency' ? 'dist-agency' : 'dist'),
    NODE_ENV: 'production',
  });
  if (edition === 'agency') {
    env.QUERYFERN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
    env.QUERYFERN_DISABLE_SCHEDULER = '1';
  }

  const child = spawn(process.execPath, [tsxCli, entry], {
    cwd: ROOT,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout?.on('data', (chunk: Buffer) => {
    output += chunk.toString();
  });
  child.stderr?.on('data', (chunk: Buffer) => {
    output += chunk.toString();
  });
  const logs = () => output.slice(-6000);
  const base = `http://127.0.0.1:${port}`;
  try {
    await waitForServer(`${base}${edition === 'agency' ? '/api/health' : '/api/status'}`, child, logs);
  } catch (error) {
    child.kill('SIGKILL');
    fs.rmSync(dataDir, { recursive: true, force: true });
    throw error;
  }

  return {
    base,
    dataDir,
    logs,
    stop: async () => {
      if (!child.killed) {
        child.kill('SIGTERM');
        await Promise.race([
          new Promise<void>((resolve) => child.once('exit', () => resolve())),
          new Promise<void>((resolve) => setTimeout(resolve, 3000)),
        ]);
        if (child.exitCode === null) child.kill('SIGKILL');
      }
      fs.rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

export function cacheFileName(namespace: string, parts: Array<string | number | boolean | null | undefined>): string {
  const hash = crypto.createHash('sha1').update(JSON.stringify(parts)).digest('hex').slice(0, 32);
  const safeNamespace = namespace.replace(/[^a-z0-9_-]/gi, '').slice(0, 32);
  return `${safeNamespace}-${hash}.json`;
}

export function writeCacheEntry(
  dataDir: string,
  namespace: string,
  parts: Array<string | number | boolean | null | undefined>,
  value: unknown,
  cachedAt = new Date().toISOString(),
): void {
  const dir = path.join(dataDir, 'cache');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, cacheFileName(namespace, parts)), JSON.stringify({ cachedAt, value }), 'utf8');
}

export function sampleKeywordRow(keyword: string): Record<string, unknown> {
  return {
    keyword,
    volume: 1200,
    kd: 32,
    cpc: 1.5,
    competition: 0.4,
    competitionLevel: 'MEDIUM',
    intent: 'commercial',
    foreignIntents: ['informational'],
    trendMonthly: 5.2,
    trendQuarterly: 12,
    trendYearly: null,
    monthly: [{ year: 2026, month: 11, volume: 1100 }, { year: 2026, month: 12, volume: 1200 }],
    serpFeatures: ['people_also_ask'],
    coreKeyword: keyword,
    lastUpdated: '2026-12-01T00:00:00.000Z',
    lowTopBid: 1,
    highTopBid: 2,
    avgBacklinks: 10,
    avgReferringDomains: 5,
    avgMainDomainRank: 40,
    trafficPotential: 320,
    tpKeywordsCount: 4,
    tpTargetUrl: 'https://example.com/guide',
    categories: [1, 2],
  };
}

export function seedCachedKeywords(dataDir: string, listId: string, keywords: string[], targetDomain: string | null, cachedAt = new Date().toISOString()): void {
  for (const keyword of keywords) {
    writeCacheEntry(
      dataDir,
      'overview',
      [keyword, US_LOCATION, EN_LANGUAGE],
      { keyword, row: sampleKeywordRow(keyword), fetchedAt: cachedAt },
      cachedAt,
    );
  }
  if (targetDomain) {
    writeCacheEntry(
      dataDir,
      'list-positions',
      [listId, targetDomain, US_LOCATION, EN_LANGUAGE, keywords.map((keyword) => keyword.toLowerCase()).join('\n')],
      {
        items: keywords.map((keyword, index) => ({ keyword, position: index === 0 ? 4 : null })),
        foundCount: 1,
        totalCount: keywords.length,
      },
      cachedAt,
    );
  }
}

export function seedFreelancerData(
  dataDir: string,
  input: { id: string; name: string; description?: string; keywords: string[]; targetDomain?: string | null },
): string {
  const now = new Date().toISOString();
  const list = {
    id: input.id,
    name: input.name,
    description: input.description || '',
    keywords: input.keywords,
    targetDomain: input.targetDomain ?? null,
    createdAt: now,
    updatedAt: now,
  };
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'lists.json'), JSON.stringify({ lists: [list] }, null, 2), 'utf8');
  seedCachedKeywords(dataDir, list.id, input.keywords, list.targetDomain, now);
  return list.id;
}
