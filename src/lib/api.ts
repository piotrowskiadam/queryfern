import type {
  AccountInfo,
  AgencyMe,
  AgencyMember,
  AgencyRefreshSchedule,
  UpdateAgencyRefreshScheduleInput,
  AgencyMemberWithSecret,
  AgencySetupStatus,
  AgencyWorkspaceInfo,
  AgencyWorkspaceResponse,
  BulkOverviewResponse,
  CreateLocalReportInput,
  CreateReportInput,
  LocalReportCreateResponse,
  LocalReportDetailResponse,
  LocalReportListResponse,
  PublicReportResponse,
  ReportCreateResponse,
  ReportDetailResponse,
  ReportListResponse,
  ReportMetadata,
  UpdateReportInput,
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
import { t } from '../i18n/translations';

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

let csrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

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

async function request<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, options: { params?: Record<string, QueryValue>; body?: unknown } = {}): Promise<T> {
  let response: Response;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET' && csrfToken) headers['X-CSRF-Token'] = csrfToken;
  try {
    response = await fetch(buildUrl(path, options.params), {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiClientError(t('Could not reach the Queryfern server. Is it running?'), { status: 0, code: 'NETWORK' });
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
    const sessionExpired = body.code === 'UNAUTHENTICATED' || body.code === 'SESSION_EXPIRED';
    if (
      response.status === 401 &&
      sessionExpired &&
      !path.startsWith('/auth') &&
      !path.startsWith('/setup') &&
      !path.startsWith('/public') &&
      typeof window !== 'undefined'
    ) {
      window.dispatchEvent(new Event('queryfern:unauthorized'));
    }
    throw new ApiClientError(body.error || t('Request failed (HTTP {status}).', { status: response.status }), {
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

  /* --------------------------- Agency edition --------------------------- */
  authSetupStatus: () => request<AgencySetupStatus>('GET', '/auth/setup-status'),
  setup: (body: { workspaceName: string; name: string; email: string; password: string; setupToken?: string }) =>
    request<AgencyMe>('POST', '/setup', { body }),
  authLogin: (body: { email: string; password: string }) => request<AgencyMe>('POST', '/auth/login', { body }),
  authMe: () => request<AgencyMe>('GET', '/auth/me'),
  authLogout: () => request<{ ok: boolean }>('POST', '/auth/logout', { body: {} }),
  authLogoutAll: () => request<{ ok: boolean }>('POST', '/auth/logout-all', { body: {} }),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean; mustChangePassword: boolean }>('POST', '/auth/change-password', { body }),
  agencyWorkspace: () => request<AgencyWorkspaceResponse>('GET', '/workspace'),
  updateAgencyWorkspace: (body: { name?: string; agencyName?: string; budgetCap?: number; cacheTtlHours?: number }) =>
    request<{ workspace: AgencyWorkspaceInfo }>('PATCH', '/workspace', { body }),
  uploadAgencyLogo: (dataUrl: string) =>
    request<{ workspace: AgencyWorkspaceInfo }>('PUT', '/workspace/logo', { body: { dataUrl } }),
  deleteAgencyLogo: () =>
    request<{ workspace: AgencyWorkspaceInfo }>('DELETE', '/workspace/logo'),
  agencyUsage: () => request<{ usage: import('../../shared/types').UsageSummary }>('GET', '/workspace/usage'),
  projectRefreshSchedule: (projectId: string) =>
    request<{ schedule: AgencyRefreshSchedule }>('GET', `/lists/${encodeURIComponent(projectId)}/schedule`),
  updateProjectRefreshSchedule: (projectId: string, body: UpdateAgencyRefreshScheduleInput) =>
    request<{ schedule: AgencyRefreshSchedule }>('PATCH', `/lists/${encodeURIComponent(projectId)}/schedule`, { body }),
  runProjectRefreshScheduleNow: (projectId: string) =>
    request<{ started: boolean }>('POST', `/lists/${encodeURIComponent(projectId)}/schedule/run`, { body: {} }),
  saveAgencyCredentials: (body: { apiKey?: string; login?: string; password?: string }) =>
    request<{ ok: boolean; loginMasked: string }>('PUT', '/workspace/credentials', { body }),
  disconnectAgencyCredentials: () => request<{ ok: boolean }>('DELETE', '/workspace/credentials'),
  agencyMembers: () => request<{ members: AgencyMember[] }>('GET', '/workspace/members'),
  createAgencyMember: (body: { email: string; name: string; role?: 'admin' | 'editor'; password?: string }) =>
    request<AgencyMemberWithSecret>('POST', '/workspace/members', { body }),
  resetAgencyMemberPassword: (id: string, password?: string) =>
    request<AgencyMemberWithSecret>('POST', `/workspace/members/${encodeURIComponent(id)}/reset-password`, {
      body: password ? { password } : {},
    }),
  updateAgencyMember: (id: string, body: { role?: 'admin' | 'editor'; disabled?: boolean }) =>
    request<{ user: AgencyMember }>('PATCH', `/workspace/members/${encodeURIComponent(id)}`, { body }),
  deleteAgencyMember: (id: string) => request<{ ok: boolean }>('DELETE', `/workspace/members/${encodeURIComponent(id)}`),

  /* --------------------------- Local reports (Freelancer) --------------------------- */
  localReports: () => request<LocalReportListResponse>('GET', '/reports'),
  localReport: (id: string) => request<LocalReportDetailResponse>('GET', `/reports/${encodeURIComponent(id)}`),
  createLocalReport: (body: CreateLocalReportInput) => request<LocalReportCreateResponse>('POST', '/reports', { body }),
  deleteLocalReport: (id: string) => request<{ ok: boolean }>('DELETE', `/reports/${encodeURIComponent(id)}`),

  /* --------------------------- Agency reports --------------------------- */
  agencyReports: (projectId?: string) =>
    request<ReportListResponse>('GET', '/reports', { params: { projectId } }),
  agencyReport: (id: string) => request<ReportDetailResponse>('GET', `/reports/${encodeURIComponent(id)}`),
  createReport: (body: CreateReportInput) => request<ReportCreateResponse>('POST', '/reports', { body }),
  updateReport: (id: string, body: UpdateReportInput) =>
    request<{ report: ReportMetadata }>('PATCH', `/reports/${encodeURIComponent(id)}`, { body }),
  revokeReport: (id: string) =>
    request<{ report: ReportMetadata }>('POST', `/reports/${encodeURIComponent(id)}/revoke`, { body: {} }),
  deleteReport: (id: string) => request<{ ok: boolean }>('DELETE', `/reports/${encodeURIComponent(id)}`),
  publicReport: (token: string) =>
    request<PublicReportResponse>('GET', `/public/reports/${encodeURIComponent(token)}`),
  unlockPublicReport: (token: string, password: string) =>
    request<PublicReportResponse>('POST', `/public/reports/${encodeURIComponent(token)}/unlock`, { body: { password } }),
};
