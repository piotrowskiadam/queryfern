import dotenv from 'dotenv';
import crypto from 'node:crypto';
import type { AuthStatus, SettingsInfo } from '../shared/types';
import { readJsonFile, writeJsonFile } from './store';
import { getRequestContext } from './context';
import { AppError } from './errors';

// The desktop wrapper points QUERYFERN_ENV_FILE at its credentials file; CLI/dev uses .env in cwd.
if (process.env.QUERYFERN_ENV_FILE) {
  dotenv.config({ path: process.env.QUERYFERN_ENV_FILE, quiet: true });
} else {
  dotenv.config({ quiet: true });
}

export interface StoredSettings {
  apiKey?: string;
  budgetCap?: number;
  cacheTtlHours?: number;
  defaultLocationCode?: number;
  defaultLanguageCode?: string;
}

export function getStoredSettings(): StoredSettings {
  return readJsonFile<StoredSettings>('settings.json', {});
}

export function saveStoredSettings(patch: Partial<StoredSettings>): StoredSettings {
  const settings = { ...getStoredSettings(), ...patch };
  writeJsonFile('settings.json', settings);
  return settings;
}

export function clearStoredApiKey(): void {
  const settings = getStoredSettings();
  delete settings.apiKey;
  writeJsonFile('settings.json', settings);
}

export function getSettingsInfo(): SettingsInfo {
  const ctx = getRequestContext();
  if (ctx) return ctx.settings;
  const settings = getStoredSettings();
  const envTtl = Number(process.env.QUERYFERN_CACHE_TTL_HOURS);
  const envCap = Number(process.env.QUERYFERN_MONTHLY_BUDGET_CAP);
  return {
    budgetCap: typeof settings.budgetCap === 'number' && settings.budgetCap > 0 ? settings.budgetCap : envCap > 0 ? envCap : 0,
    cacheTtlHours: typeof settings.cacheTtlHours === 'number' && settings.cacheTtlHours > 0 ? Math.min(720, settings.cacheTtlHours) : envTtl > 0 ? envTtl : 168,
  };
}

export interface Credentials {
  header: string;
  login: string;
  source: 'settings' | 'env';
}

/**
 * Accepts a Base64-encoded "login:password" API key, or a raw "login:password" string.
 * DataForSEO's REST API uses HTTP Basic auth built from the API login + password.
 */
export function normalizeCredential(input: string): { header: string; login: string } {
  let raw = input.trim();
  if (!raw) throw new AppError(400, 'Paste a DataForSEO API key.', 'INVALID_CREDENTIALS');
  // People often paste keys with line breaks from a password manager.
  raw = raw.replace(/\s+/g, '');
  let decoded: string;
  if (raw.includes(':')) {
    decoded = raw;
  } else {
    try {
      decoded = Buffer.from(raw, 'base64').toString('utf8');
    } catch {
      throw new AppError(400, 'That API key is not valid Base64.', 'INVALID_CREDENTIALS');
    }
  }
  const separator = decoded.indexOf(':');
  if (separator <= 0 || separator === decoded.length - 1) {
    throw new AppError(
      400,
      'That does not look like a DataForSEO API key. Paste the Base64 key from app.dataforseo.com/api-access, or enter your API login and password.',
      'INVALID_CREDENTIALS',
    );
  }
  const login = decoded.slice(0, separator).trim();
  const password = decoded.slice(separator + 1);
  if (!login || !password) {
    throw new AppError(400, 'The API key is missing a login or password.', 'INVALID_CREDENTIALS');
  }
  return { header: Buffer.from(`${login}:${password}`).toString('base64'), login };
}

export function credentialFromLoginPassword(login: string, password: string): { header: string; login: string } {
  const cleanLogin = login.trim();
  if (!cleanLogin || !password) {
    throw new AppError(400, 'Enter both your DataForSEO API login and password.', 'INVALID_CREDENTIALS');
  }
  return { header: Buffer.from(`${cleanLogin}:${password}`).toString('base64'), login: cleanLogin };
}

export function maskLogin(login: string | null): string | null {
  if (!login) return null;
  const [local, domain] = login.split('@');
  if (domain) {
    const visible = local.slice(0, Math.min(2, local.length));
    return `${visible}${'•'.repeat(Math.max(3, Math.min(6, local.length - visible.length)))}@${domain}`;
  }
  if (login.length <= 4) return `${login[0]}•••`;
  return `${login.slice(0, 2)}${'•'.repeat(Math.max(3, Math.min(6, login.length - 4)))}${login.slice(-2)}`;
}

export function loginFromHeader(header: string): string {
  try {
    const decoded = Buffer.from(header, 'base64').toString('utf8');
    return decoded.split(':')[0] || 'unknown';
  } catch {
    return 'unknown';
  }
}

export function getCredentials(): Credentials | null {
  const ctx = getRequestContext();
  if (ctx) {
    return ctx.credentials
      ? { header: ctx.credentials.header, login: ctx.credentials.login, source: ctx.credentials.source }
      : null;
  }
  const settings = getStoredSettings();
  if (settings.apiKey) {
    try {
      const normalized = normalizeCredential(settings.apiKey);
      return { ...normalized, source: 'settings' };
    } catch {
      // A malformed saved key should not crash the app; fall through to env.
    }
  }
  const envKey = process.env.DATAFORSEO_API_KEY;
  if (envKey && envKey.trim()) {
    try {
      const normalized = normalizeCredential(envKey);
      return { ...normalized, source: 'env' };
    } catch {
      // fall through to login/password
    }
  }
  const login = process.env.DATAFORSEO_LOGIN;
  const password = process.env.DATAFORSEO_PASSWORD;
  if (login && password) {
    const normalized = credentialFromLoginPassword(login, password);
    return { ...normalized, source: 'env' };
  }
  return null;
}

export function requireCredentials(): Credentials {
  const credentials = getCredentials();
  if (!credentials) {
    throw new AppError(
      401,
      'Connect your DataForSEO API key to start exploring keywords.',
      'NO_CREDENTIALS',
      { needsCredentials: true },
    );
  }
  return credentials;
}

export function getAuthStatus(): AuthStatus {
  const credentials = getCredentials();
  if (!credentials) return { configured: false, source: 'none', loginMasked: null };
  return {
    configured: true,
    source: credentials.source,
    loginMasked: maskLogin(credentials.login),
  };
}
