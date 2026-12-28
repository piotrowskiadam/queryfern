import { AsyncLocalStorage } from 'node:async_hooks';
import type { SettingsInfo } from '../shared/types';
import type { ProjectStore, UsageStore } from './storage/types';

export type QueryfernEdition = 'freelancer' | 'agency';
export type AgencyRole = 'admin' | 'editor';

export interface ContextCredentials {
  header: string;
  login: string;
  source: 'settings' | 'env';
}

export interface RequestContext {
  edition: QueryfernEdition;
  workspaceId?: string;
  userId?: string | null;
  role?: AgencyRole;
  sessionId?: string;
  csrfToken?: string;
  mustChangePassword?: boolean;
  credentials: ContextCredentials | null;
  settings: SettingsInfo;
  stores: {
    projects?: ProjectStore;
    usage?: UsageStore;
  };
}

const storage = new AsyncLocalStorage<RequestContext>();

export function runWithContext<T>(context: RequestContext, callback: () => T): T {
  return storage.run(context, callback);
}

export function getRequestContext(): RequestContext | undefined {
  return storage.getStore();
}
