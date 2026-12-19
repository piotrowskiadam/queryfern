import { describe, expect, it } from 'vitest';
import { credentialFromLoginPassword, loginFromHeader, maskLogin, normalizeCredential } from '../config';

describe('credential normalisation', () => {
  it('accepts a Base64-encoded login:password key', () => {
    const key = Buffer.from('someone@example.com:super-secret').toString('base64');
    const normalized = normalizeCredential(key);
    expect(normalized.login).toBe('someone@example.com');
    expect(Buffer.from(normalized.header, 'base64').toString('utf8')).toBe('someone@example.com:super-secret');
  });

  it('accepts a raw login:password string and normalises it to Base64', () => {
    const normalized = normalizeCredential('someone@example.com:super-secret');
    expect(normalized.login).toBe('someone@example.com');
    expect(normalized.header).toBe(Buffer.from('someone@example.com:super-secret').toString('base64'));
  });

  it('rejects malformed keys and missing passwords', () => {
    expect(() => normalizeCredential('')).toThrow(/Paste a DataForSEO API key/);
    expect(() => normalizeCredential('not-base64-or-a-key')).toThrow(/does not look like/);
    expect(() => normalizeCredential('login-only:')).toThrow(/does not look like/);
    expect(() => normalizeCredential(Buffer.from('login-only').toString('base64'))).toThrow(/does not look like/);
    expect(() => credentialFromLoginPassword('', 'secret')).toThrow(/both/);
  });

  it('masks logins and recovers the login from a header', () => {
    expect(maskLogin('someone@example.com')).toBe('so•••••@example.com');
    expect(maskLogin('abcdef')).toBe('ab•••ef');
    expect(maskLogin(null)).toBeNull();
    const header = credentialFromLoginPassword('user@example.com', 'pw').header;
    expect(loginFromHeader(header)).toBe('user@example.com');
  });
});
