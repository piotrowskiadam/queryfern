import type { AccountInfo } from '../shared/types';
import { getMonthSpent, recordUsage } from './store';
import { getCredentials, getSettingsInfo, loginFromHeader, maskLogin, requireCredentials } from './config';
import { AppError, errorMessage } from './errors';

const BASE_URL = 'https://api.dataforseo.com';
const REQUEST_TIMEOUT_MS = 285_000;

interface DataForSeoResponse {
  status_code?: number;
  status_message?: string;
  cost?: number;
  tasks?: Array<{
    id?: string;
    status_code?: number;
    status_message?: string;
    cost?: number;
    result_count?: number;
    result?: unknown[];
    data?: unknown;
  }>;
  message?: string;
}

export interface DfsResult<T = unknown> {
  result: T[];
  cost: number;
  task: NonNullable<DataForSeoResponse['tasks']>[number];
  data: DataForSeoResponse;
}

function friendlyHttpError(status: number, message: string): AppError {
  if (status === 401) {
    return new AppError(
      401,
      'DataForSEO rejected these API credentials. Check your API login/password or Base64 key in Settings.',
      'DFS_UNAUTHORIZED',
      { details: message, needsCredentials: true },
    );
  }
  if (status === 402 || status === 403) {
    return new AppError(
      402,
      'DataForSEO could not bill this request. Check your account balance, plan, or API access in Settings.',
      'DFS_FORBIDDEN',
      { details: message },
    );
  }
  if (status === 429) {
    return new AppError(429, 'DataForSEO rate limit reached. Wait a moment and try again.', 'DFS_RATE_LIMIT', {
      details: message,
    });
  }
  return new AppError(502, `DataForSEO returned an error (HTTP ${status}).`, 'DFS_HTTP_ERROR', {
    details: message,
  });
}

async function rawRequest(
  path: string,
  options: {
    method?: 'GET' | 'POST';
    tasks?: unknown[];
    header?: string;
    label: string;
    free?: boolean;
  },
): Promise<{ json: DataForSeoResponse; cost: number }> {
  const credentials = options.header
    ? { header: options.header, source: 'custom' as const }
    : requireCredentials();

  if (!options.free && !options.header) {
    const { budgetCap } = getSettingsInfo();
    if (budgetCap > 0 && getMonthSpent() >= budgetCap) {
      throw new AppError(
        402,
        `Monthly API budget cap of $${budgetCap.toFixed(2)} reached. Raise or remove the cap in Settings to keep spending.`,
        'BUDGET_CAP',
      );
    }
  }

  const url = `${BASE_URL}${path}`;
  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method || 'GET',
      headers: {
        Authorization: `Basic ${credentials.header}`,
        Accept: 'application/json',
        ...(options.tasks ? { 'Content-Type': 'application/json' } : {}),
      },
      body: options.tasks ? JSON.stringify(options.tasks) : undefined,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new AppError(502, 'Could not reach DataForSEO. Check your internet connection and try again.', 'DFS_NETWORK', {
      details: errorMessage(error),
    });
  }

  const text = await response.text();
  let json: DataForSeoResponse;
  try {
    json = JSON.parse(text) as DataForSeoResponse;
  } catch {
    throw new AppError(502, `DataForSEO returned an unreadable response (HTTP ${response.status}).`, 'DFS_BAD_RESPONSE', {
      details: text.slice(0, 300),
    });
  }

  if (!response.ok) {
    throw friendlyHttpError(response.status, json.status_message || json.message || text.slice(0, 300));
  }
  if (typeof json.status_code === 'number' && json.status_code >= 40000) {
    throw friendlyHttpError(json.status_code >= 50000 ? 502 : 400, json.status_message || 'DataForSEO request failed.');
  }

  const task = json.tasks?.[0];
  const cost = typeof json.cost === 'number' ? json.cost : typeof task?.cost === 'number' ? task.cost : 0;

  if (!options.header && cost > 0) {
    recordUsage({ endpoint: path, label: options.label, cost });
  }

  if (task && typeof task.status_code === 'number' && task.status_code !== 20000) {
    const message = task.status_message || 'DataForSEO could not complete this task.';
    if (task.status_code === 40100 || task.status_code === 40101) {
      throw friendlyHttpError(401, message);
    }
    if (task.status_code === 40200) {
      throw friendlyHttpError(402, message);
    }
    if (task.status_code === 40501) {
      throw new AppError(400, message, 'DFS_INVALID_FIELD', { details: `Task ${task.status_code}` });
    }
    throw new AppError(502, message, 'DFS_TASK_ERROR', { details: `Task ${task.status_code}` });
  }

  return { json, cost };
}

export async function dfsGet<T = unknown>(
  path: string,
  label: string,
  options: { free?: boolean; header?: string } = {},
): Promise<{ result: T[]; cost: number; data: DataForSeoResponse }> {
  const { json, cost } = await rawRequest(path, { method: 'GET', label, ...options });
  return { result: (json.tasks?.[0]?.result ?? []) as T[], cost, data: json };
}

export async function dfsPostTask<T = unknown>(
  path: string,
  task: Record<string, unknown>,
  label: string,
): Promise<DfsResult<T>> {
  const { json, cost } = await rawRequest(path, { method: 'POST', tasks: [task], label });
  const taskResult = json.tasks?.[0];
  return {
    result: (taskResult?.result ?? []) as T[],
    cost,
    task: taskResult || {},
    data: json,
  };
}

/* ------------------------------------------------------------------ */
/* Account + credential checks                                         */
/* ------------------------------------------------------------------ */

interface UserDataResult {
  login?: string;
  money?: {
    total?: number;
    balance?: number;
    limits?: { day?: { total?: number } };
    statistics?: { day?: { total?: number } };
  };
}

function parseAccount(result: UserDataResult | undefined, loginHint?: string, fetchedAt = new Date().toISOString()): AccountInfo {
  const login = result?.login || loginHint || 'unknown';
  const money = result?.money || {};
  return {
    loginMasked: maskLogin(login) || '•••',
    balance: typeof money.balance === 'number' ? money.balance : null,
    totalDeposited: typeof money.total === 'number' ? money.total : null,
    currency: 'USD',
    fetchedAt,
    dailyLimit: typeof money.limits?.day?.total === 'number' ? money.limits.day.total : null,
    dailyUsed: typeof money.statistics?.day?.total === 'number' ? money.statistics.day.total : null,
  };
}

/** Validate a candidate credential without saving it. Throws AppError on failure. */
export async function testCredential(header: string, loginHint?: string): Promise<AccountInfo> {
  const { result } = await dfsGet<UserDataResult>('/v3/appendix/user_data', 'Account check', {
    free: true,
    header,
  });
  if (!result.length) {
    throw new AppError(502, 'DataForSEO accepted the connection but returned no account data.', 'DFS_ACCOUNT_EMPTY');
  }
  return parseAccount(result[0], loginHint);
}

let accountCache: { header: string; cachedAt: number; info: AccountInfo } | null = null;
const ACCOUNT_TTL_MS = 60_000;

export async function getAccountInfo(force = false): Promise<AccountInfo> {
  const credentials = requireCredentials();
  if (!force && accountCache && accountCache.header === credentials.header && Date.now() - accountCache.cachedAt < ACCOUNT_TTL_MS) {
    return accountCache.info;
  }
  const { result } = await dfsGet<UserDataResult>('/v3/appendix/user_data', 'Account', { free: true });
  if (!result.length) {
    throw new AppError(502, 'DataForSEO returned no account data.', 'DFS_ACCOUNT_EMPTY');
  }
  const info = parseAccount(result[0], loginFromHeader(credentials.header));
  accountCache = { header: credentials.header, cachedAt: Date.now(), info };
  return info;
}

export function invalidateAccountCache(): void {
  accountCache = null;
}

export function hasCredentials(): boolean {
  return getCredentials() !== null;
}
