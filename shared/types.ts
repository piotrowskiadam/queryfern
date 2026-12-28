// Shared types used by both the Express server and the React client.

export interface LanguageOption {
  code: string;
  name: string;
}

export interface LocationOption {
  code: number;
  name: string;
  iso: string;
  languages: LanguageOption[];
}

export interface MonthlyPoint {
  year: number;
  month: number;
  volume: number | null;
}

export interface KeywordRow {
  keyword: string;
  volume: number | null;
  kd: number | null;
  cpc: number | null;
  competition: number | null;
  competitionLevel: string | null;
  intent: string | null;
  foreignIntents: string[];
  trendMonthly: number | null;
  trendQuarterly: number | null;
  trendYearly: number | null;
  monthly: MonthlyPoint[];
  serpFeatures: string[];
  coreKeyword: string | null;
  lastUpdated: string | null;
  lowTopBid: number | null;
  highTopBid: number | null;
  avgBacklinks: number | null;
  avgReferringDomains: number | null;
  avgMainDomainRank: number | null;
  trafficPotential?: number | null;
  tpKeywordsCount?: number | null;
  tpTargetUrl?: string | null;
  categories?: number[];
}

export interface OverviewResponse {
  keyword: string;
  row: KeywordRow;
  location: LocationOption;
  language: LanguageOption;
  cached: boolean;
  cachedAt: string;
  cost: number;
}

export type BulkOverviewRow = KeywordRow & { cached?: boolean };

export interface BulkOverviewResponse {
  rows: BulkOverviewRow[];
  missing: string[];
  cost: number;
  cachedCount: number;
  liveCount: number;
  fetchedAt: string;
  location: LocationOption;
  language: LanguageOption;
}

export type IdeaType = 'matching' | 'related' | 'suggestions';

export interface IdeasResponse {
  type: IdeaType;
  seedKeyword: string;
  items: KeywordRow[];
  totalAvailable: number;
  itemsCount: number;
  sourceLabel: string;
  params: Record<string, string | number | boolean>;
  cached: boolean;
  cachedAt: string;
  cost: number;
}

export interface SerpRow {
  position: number;
  title: string;
  url: string;
  displayUrl: string;
  domain: string;
  description: string | null;
  domainRank: number | null;
  pageRank: number | null;
  backlinks: number | null;
  estTraffic: number | null;
  trafficValue: number | null;
  isVideo?: boolean;
  isFeaturedSnippet?: boolean;
  breadcrumb?: string | null;
}

export interface SerpResponse {
  keyword: string;
  items: SerpRow[];
  itemTypes: string[];
  seResultsCount: number | null;
  peopleAlsoAsk: string[];
  relatedSearches: string[];
  topUrl: string | null;
  fetchedAt: string;
  datetime: string | null;
  cached: boolean;
  cachedAt: string;
  cost: number;
  checkUrl: string | null;
  location: LocationOption;
  language: LanguageOption;
}

export interface TrafficPotentialResponse {
  targetUrl: string;
  etv: number | null;
  keywordCount: number | null;
  cached: boolean;
  cachedAt: string;
  cost: number;
}

export interface CountryVolume {
  code: string;
  name: string;
  volume: number;
  percentage: number;
}

export interface GlobalVolumeResponse {
  keyword: string;
  searchVolume: number | null;
  countries: CountryVolume[];
  cached: boolean;
  cachedAt: string;
  cost: number;
}

export interface KeywordListSummary {
  id: string;
  name: string;
  description: string;
  keywordCount: number;
  createdAt: string;
  updatedAt: string;
  preview: string[];
  targetDomain: string | null;
}

export interface KeywordList {
  id: string;
  name: string;
  description: string;
  keywords: string[];
  createdAt: string;
  updatedAt: string;
  targetDomain: string | null;
}

export interface TrackedDomain {
  domain: string;
  listId?: string;
  listName?: string;
}

export interface ListPositionItem {
  keyword: string;
  position: number | null;
}

export interface ListPositionsResponse {
  listId: string;
  domain: string;
  items: ListPositionItem[];
  foundCount: number;
  totalCount: number;
  location: LocationOption;
  language: LanguageOption;
  cached: boolean;
  cachedAt: string;
  cost: number;
  source: string;
}

export interface UsageEntry {
  ts: string;
  endpoint: string;
  label: string;
  cost: number;
}

export interface UsageSummary {
  today: number;
  month: number;
  total: number;
  calls: number;
  monthCalls: number;
  recent: UsageEntry[];
}

export interface AccountInfo {
  loginMasked: string;
  balance: number | null;
  totalDeposited: number | null;
  currency: string;
  fetchedAt: string;
  dailyLimit?: number | null;
  dailyUsed?: number | null;
}

export interface AuthStatus {
  configured: boolean;
  source: 'settings' | 'env' | 'none';
  loginMasked: string | null;
}

export interface SettingsInfo {
  budgetCap: number;
  cacheTtlHours: number;
}

export interface StatusResponse {
  auth: AuthStatus;
  settings: SettingsInfo;
  usage: UsageSummary;
  cache: { entries: number; bytes: number };
  listsCount: number;
  version: string;
}

export interface ApiErrorBody {
  error: string;
  code?: string;
  details?: string;
  needsCredentials?: boolean;
}

/* ------------------------------------------------------------------ */
/* Queryfern Agency                                                    */
/* ------------------------------------------------------------------ */

export type AgencyRole = 'admin' | 'editor';

export interface AgencySetupStatus {
  needsSetup: boolean;
  setupTokenRequired: boolean;
}

export interface AgencyMe {
  user: { id: string; email: string; name: string };
  workspace: { id: string; name: string; agencyName: string | null; hasLogo: boolean; logoUrl: string | null };
  role: AgencyRole;
  csrfToken: string;
  mustChangePassword: boolean;
  version: string;
}

export interface AgencyWorkspaceInfo {
  id: string;
  name: string;
  agencyName: string | null;
  budgetCap: number;
  cacheTtlHours: number;
  createdAt: string;
  hasLogo: boolean;
  logoUpdatedAt: string | null;
  logoUrl: string | null;
}

export interface AgencyWorkspaceResponse {
  workspace: AgencyWorkspaceInfo;
  auth: { configured: boolean; source: 'settings' | 'none'; loginMasked: string | null };
  memberCount: number;
}

export interface AgencyMember {
  id: string;
  email: string;
  name: string;
  role: AgencyRole;
  mustChangePassword: boolean;
  disabled: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}

export interface AgencyMemberWithSecret {
  user: AgencyMember;
  temporaryPassword: string | null;
}

export interface ProjectsRefreshEstimateList {
  listId: string;
  listName: string;
  keywordCount: number;
  targetDomain: string | null;
  checksPositions: boolean;
  keywordEntries?: number;
}

export interface ProjectsRefreshEstimate {
  location: LocationOption;
  language: LanguageOption;
  totals: {
    lists: number;
    activeLists: number;
    listsWithDomain: number;
    keywords: number;
    uniqueKeywords: number;
    batches: number;
    positionChecks: number;
  };
  estimate: {
    overviewCost: number;
    positionsCost: number;
    totalCost: number;
  };
  lists: ProjectsRefreshEstimateList[];
}

export interface ProjectsRefreshListResult {
  listId: string;
  listName: string;
  keywordCount: number;
  targetDomain: string | null;
  foundCount: number | null;
  totalCount: number | null;
  positions: ListPositionItem[] | null;
  error?: string | null;
}

export interface ProjectsRefreshResult {
  refreshedAt: string;
  location: LocationOption;
  language: LanguageOption;
  totals: {
    lists: number;
    activeLists: number;
    listsWithDomain: number;
    uniqueKeywords: number;
    overviewFetched: number;
    overviewMissing: string[];
    positionChecks: number;
    positionsChecked: number;
    positionsFound: number;
  };
  cost: {
    overview: number;
    positions: number;
    total: number;
  };
  lists: ProjectsRefreshListResult[];
  failures: Array<{ scope: string; message: string }>;
}

/* ------------------------------------------------------------------ */
/* Queryfern Agency — reports                                          */
/* ------------------------------------------------------------------ */

export type ReportStatus = 'active' | 'revoked' | 'expired';
export type ReportSectionId = 'summary' | 'keywords' | 'positions' | 'notes';

export interface ReportSnapshotKeyword {
  keyword: string;
  volume: number | null;
  kd: number | null;
  cpc: number | null;
  competition: number | null;
  competitionLevel: string | null;
  intent: string | null;
  foreignIntents: string[];
  trendMonthly: number | null;
  trendQuarterly: number | null;
  trendYearly: number | null;
  monthly: MonthlyPoint[];
  serpFeatures: string[];
  coreKeyword: string | null;
  lastUpdated: string | null;
  lowTopBid: number | null;
  highTopBid: number | null;
  avgBacklinks: number | null;
  avgReferringDomains: number | null;
  avgMainDomainRank: number | null;
  trafficPotential: number | null;
}

export interface ReportSnapshotPositionItem {
  keyword: string;
  position: number | null;
}

export interface ReportSnapshotPositions {
  domain: string;
  items: ReportSnapshotPositionItem[];
  foundCount: number;
  totalCount: number;
}

/** Versioned, whitelisted public report payload. Never contains costs, credentials, tokens, or internal IDs. */
export interface ReportSnapshot {
  snapshotVersion: 1;
  title: string;
  generatedAt: string;
  dataAsOf: string | null;
  refreshed: boolean;
  market: {
    location: { code: number; name: string; iso: string };
    language: { code: string; name: string };
  };
  sections: ReportSectionId[];
  project: { name: string; description: string; targetDomain: string | null };
  branding: { agencyName: string; workspaceName: string; logoDataUrl?: string | null };
  keywords: ReportSnapshotKeyword[];
  positions: ReportSnapshotPositions | null;
  notes: string | null;
}

export interface ReportMetadata {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  createdBy: { id: string; name: string } | null;
  tokenHint: string;
  passwordProtected: boolean;
  status: ReportStatus;
  createdAt: string;
  publishedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  viewCount: number;
  lastViewedAt: string | null;
  supersedesReportId: string | null;
  snapshotVersion: number;
}

export interface ReportDetailResponse {
  report: ReportMetadata;
  snapshot: ReportSnapshot;
}

export interface ReportListResponse {
  reports: ReportMetadata[];
}

export interface ReportCreateResponse {
  report: ReportMetadata;
  /** Full share URL containing the raw token. Returned only at publish time. */
  shareUrl: string;
}

export type PublicReportResponse =
  | { passwordRequired: true }
  | { passwordRequired: false; snapshot: ReportSnapshot };

export interface CreateReportInput {
  projectId: string;
  title: string;
  location?: number;
  language?: string;
  sections?: ReportSectionId[];
  keywordSelection?: string[];
  notes?: string;
  branding?: { agencyName?: string };
  expiresAt?: string | null;
  password?: string | null;
  refresh?: boolean;
  supersedesReportId?: string | null;
}

export interface UpdateReportInput {
  title?: string;
  expiresAt?: string | null;
  password?: string | null;
}

/* ------------------------------------------------------------------ */
/* Queryfern Freelancer — local reports                                */
/* ------------------------------------------------------------------ */

export interface LocalReportMetadata {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  createdAt: string;
  dataAsOf: string | null;
  refreshed: boolean;
  sections: ReportSectionId[];
  keywordCount: number;
  snapshotVersion: number;
}

export interface LocalReportDetailResponse {
  report: LocalReportMetadata;
  snapshot: ReportSnapshot;
}

export interface LocalReportListResponse {
  reports: LocalReportMetadata[];
}

export interface LocalReportCreateResponse {
  report: LocalReportMetadata;
  snapshot: ReportSnapshot;
}

export interface CreateLocalReportInput {
  projectId: string;
  title: string;
  location?: number;
  language?: string;
  sections?: ReportSectionId[];
  keywordSelection?: string[];
  notes?: string;
  branding?: { agencyName?: string };
  refresh?: boolean;
}

/* ------------------------------------------------------------------ */
/* Queryfern Agency — scheduled refresh                                */
/* ------------------------------------------------------------------ */

export type AgencyRefreshScheduleStatus = 'idle' | 'running' | 'success' | 'partial' | 'skipped' | 'failed';

export interface AgencyRefreshScheduleFailure {
  scope: string;
  message: string;
}

export interface AgencyRefreshScheduleSummary {
  projectId: string;
  projectName: string;
  refreshedAt: string;
  durationMs: number;
  market: {
    locationCode: number;
    languageCode: string;
    locationName: string;
    languageName: string;
  };
  lists: number;
  activeLists: number;
  uniqueKeywords: number;
  overviewFetched: number;
  overviewMissing: number;
  positionChecks: number;
  positionsChecked: number;
  positionsFound: number;
  serpEnabled: boolean;
  serpFetched: number;
  serpFailed: number;
  cost: {
    overview: number;
    positions: number;
    serp: number;
    total: number;
  };
  failures: AgencyRefreshScheduleFailure[];
  warnings: string[];
}

export interface AgencyRefreshSchedule {
  enabled: boolean;
  runsPerDay: 1 | 2;
  startHourUtc: number;
  includeSerp: boolean;
  locationCode: number;
  languageCode: string;
  lastRunAt: string | null;
  lastStatus: AgencyRefreshScheduleStatus;
  lastMessage: string | null;
  lastSummary: AgencyRefreshScheduleSummary | null;
  nextRunAt: string | null;
}

export interface UpdateAgencyRefreshScheduleInput {
  enabled?: boolean;
  runsPerDay?: 1 | 2;
  startHourUtc?: number;
  includeSerp?: boolean;
  locationCode?: number;
  languageCode?: string;
}
