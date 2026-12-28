import type {
  AccountInfo,
  BulkOverviewResponse,
  GlobalVolumeResponse,
  IdeaType,
  IdeasResponse,
  KeywordList,
  KeywordListSummary,
  ListPositionsResponse,
  LocationOption,
  OverviewResponse,
  ProjectsRefreshEstimate,
  ProjectsRefreshResult,
  SerpResponse,
  StatusResponse,
  TrackedDomain,
  TrafficPotentialResponse,
} from '../../shared/types';

export class ApiClientError extends Error {
  status: number;
  code?: string;
  details?: string;
  needsCredentials?: boolean;

  constructor(message: string, init: { status: number; code?: string; details?: string; needsCredentials?: boolean }) {
    super(message);
    this.name = 'ApiClientError';
    this.status = init.status;
    this.code = init.code;
    this.details = init.details;
    this.needsCredentials = init.needsCredentials;
  }
}

type QueryValue = string | number | boolean | null | undefined;

function buildUrl(path: string, params?: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null || value === '') continue;
      search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return `/api${path}${qs ? `?${qs}` : ''}`;
}

async function request<T>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, options: { params?: Record<string, QueryValue>; body?: unknown } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.params), {
      method,
      headers: options.body !== undefined ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiClientError('Could not reach the Queryfern server. Is it running?', { status: 0, code: 'NETWORK' });
  }
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    const body = (data || {}) as { error?: string; code?: string; details?: string; needsCredentials?: boolean };
    throw new ApiClientError(body.error || `Request failed (HTTP ${response.status}).`, {
      status: response.status,
      code: body.code,
      details: body.details,
      needsCredentials: body.needsCredentials,
    });
  }
  return data as T;
}

export const api = {
  status: () => request<StatusResponse>('GET', '/status'),
  account: (refresh = false) => request<{ account: AccountInfo }>('GET', '/account', { params: { refresh: refresh ? 1 : undefined } }),
  saveCredentials: (payload: { apiKey?: string; login?: string; password?: string }) =>
    request<{ status: StatusResponse; account: AccountInfo }>('POST', '/settings/credentials', { body: payload }),
  disconnectCredentials: () => request<{ status: StatusResponse }>('DELETE', '/settings/credentials'),
  updatePreferences: (payload: { budgetCap?: number; cacheTtlHours?: number }) =>
    request<{ status: StatusResponse }>('PATCH', '/settings/preferences', { body: payload }),
  clearCache: () => request<{ removed: number; status: StatusResponse }>('POST', '/cache/clear'),
  locations: () => request<{ locations: LocationOption[] }>('GET', '/locations'),
  overview: (params: { keyword: string; location: number; language: string; refresh?: boolean }) =>
    request<OverviewResponse>('GET', '/overview', { params }),
  bulkOverview: (body: { keywords: string[]; location: number; language: string; refresh?: boolean }) =>
    request<BulkOverviewResponse>('POST', '/overview/bulk', { body }),
  ideas: (params: {
    type: IdeaType;
    keyword: string;
    location: number;
    language: string;
    match?: 'terms' | 'phrase';
    depth?: number;
    limit?: number;
    refresh?: boolean;
  }) => request<IdeasResponse>('GET', '/ideas', { params }),
  serp: (params: { keyword: string; location: number; language: string; full?: boolean; refresh?: boolean }) =>
    request<SerpResponse>('GET', '/serp', { params }),
  globalVolume: (params: { keyword: string; refresh?: boolean }) =>
    request<GlobalVolumeResponse>('GET', '/global-volume', { params }),
  peekGlobalVolume: async (keyword: string): Promise<GlobalVolumeResponse | null> => {
    const data = await request<GlobalVolumeResponse | { available: false }>('GET', '/global-volume', { params: { keyword, peek: 1 } });
    return (data as { available?: boolean }).available === false ? null : (data as GlobalVolumeResponse);
  },
  trafficPotential: (params: { url: string; location: number; language: string; refresh?: boolean }) =>
    request<TrafficPotentialResponse>('GET', '/traffic-potential', { params }),
  lists: () => request<{ lists: KeywordListSummary[] }>('GET', '/lists'),
  list: (id: string) => request<{ list: KeywordList }>('GET', `/lists/${encodeURIComponent(id)}`),
  createList: (body: { name: string; description?: string; keywords?: string[]; targetDomain?: string }) =>
    request<{ list: KeywordList; lists: KeywordListSummary[] }>('POST', '/lists', { body }),
  updateList: (id: string, body: { name?: string; description?: string; targetDomain?: string | null }) =>
    request<{ list: KeywordList; lists: KeywordListSummary[] }>('PATCH', `/lists/${encodeURIComponent(id)}`, { body }),
  deleteList: (id: string) => request<{ lists: KeywordListSummary[] }>('DELETE', `/lists/${encodeURIComponent(id)}`),
  addToList: (id: string, keywords: string[]) =>
    request<{ list: KeywordList; lists: KeywordListSummary[] }>('POST', `/lists/${encodeURIComponent(id)}/keywords`, { body: { keywords } }),
  removeFromList: (id: string, keywords: string[]) =>
    request<{ list: KeywordList; lists: KeywordListSummary[] }>('POST', `/lists/${encodeURIComponent(id)}/keywords/remove`, { body: { keywords } }),
  renameKeyword: (id: string, from: string, to: string) =>
    request<{ list: KeywordList; lists: KeywordListSummary[] }>('PATCH', `/lists/${encodeURIComponent(id)}/keywords`, { body: { from, to } }),
  listPositions: (id: string, params: { location: number; language: string; refresh?: boolean }) =>
    request<ListPositionsResponse>('GET', `/lists/${encodeURIComponent(id)}/positions`, { params }),
  trackedDomains: (keyword: string) => request<{ domains: TrackedDomain[] }>('GET', '/tracking/domains', { params: { keyword } }),
  projectsRefreshEstimate: (params: { location: number; language: string; listIds?: string[] }) =>
    request<ProjectsRefreshEstimate>('GET', '/projects/refresh/estimate', {
      params: { ...params, listIds: params.listIds?.length ? params.listIds.join(',') : undefined },
    }),
  refreshAllProjects: (body: { location: number; language: string; listIds?: string[] }) =>
    request<ProjectsRefreshResult>('POST', '/projects/refresh', { body }),
};
