import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { openAgencyDatabase } from '../agency/db';
import { createAgencyApp, createRateLimiter } from '../agency/app';

const ORIGINAL_KEY = process.env.QUERYFERN_ENCRYPTION_KEY;
const ORIGINAL_SETUP_TOKEN = process.env.QUERYFERN_SETUP_TOKEN;
const ORIGINAL_PUBLIC_URL = process.env.QUERYFERN_PUBLIC_URL;

beforeAll(() => {
  process.env.QUERYFERN_ENCRYPTION_KEY = Buffer.alloc(32, 12).toString('base64');
});

afterAll(() => {
  if (ORIGINAL_KEY === undefined) delete process.env.QUERYFERN_ENCRYPTION_KEY;
  else process.env.QUERYFERN_ENCRYPTION_KEY = ORIGINAL_KEY;
});

afterEach(() => {
  if (ORIGINAL_SETUP_TOKEN === undefined) delete process.env.QUERYFERN_SETUP_TOKEN;
  else process.env.QUERYFERN_SETUP_TOKEN = ORIGINAL_SETUP_TOKEN;
  if (ORIGINAL_PUBLIC_URL === undefined) delete process.env.QUERYFERN_PUBLIC_URL;
  else process.env.QUERYFERN_PUBLIC_URL = ORIGINAL_PUBLIC_URL;
});

async function withServer(callback: (base: string) => Promise<void>): Promise<void> {
  const app = createAgencyApp({ db: openAgencyDatabase(':memory:') });
  const server = await new Promise<http.Server>((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const { port } = server.address() as AddressInfo;
  try {
    await callback(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

describe('Agency security headers and rate limiting', () => {
  it('sends CSP and security headers on public and API responses, plus HSTS on HTTPS public URLs', async () => {
    process.env.QUERYFERN_PUBLIC_URL = 'https://seo.example.com';
    await withServer(async (base) => {
      const res = await fetch(`${base}/api/health`);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
      expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
      expect(res.headers.get('content-security-policy')).toContain("object-src 'none'");
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
      expect(res.headers.get('x-frame-options')).toBe('DENY');
      expect(res.headers.get('referrer-policy')).toBe('no-referrer');
      expect(res.headers.get('cross-origin-opener-policy')).toBe('same-origin');
      expect(res.headers.get('strict-transport-security')).toBe('max-age=31536000');
    });
  });

  it('uses a fixed-window limiter with Retry-After behavior and resets cleanly', () => {
    const limiter = createRateLimiter(1000, 2);
    expect(limiter.consume('key', 0)).toEqual({ allowed: true, retryAfterSeconds: 0 });
    expect(limiter.consume('key', 100)).toEqual({ allowed: true, retryAfterSeconds: 0 });
    expect(limiter.consume('key', 200)).toEqual({ allowed: false, retryAfterSeconds: 1 });
    expect(limiter.consume('other', 200).allowed).toBe(true);
    // Window expires and the bucket starts over.
    expect(limiter.consume('key', 1001).allowed).toBe(true);
    limiter.reset();
    expect(limiter.consume('key', 1002).allowed).toBe(true);
  });

  it('rate-limits repeated setup attempts from the same IP with 429 RATE_LIMITED', async () => {
    process.env.QUERYFERN_SETUP_TOKEN = 'setup-secret';
    await withServer(async (base) => {
      let lastStatus = 0;
      let lastBody: Record<string, any> = {};
      let lastRetryAfter: string | null = null;
      for (let attempt = 0; attempt < 11; attempt += 1) {
        const res = await fetch(`${base}/api/setup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            workspaceName: 'Rate Agency',
            name: 'Owner',
            email: 'owner@example.com',
            password: 'owner password 12345',
          }),
        });
        lastStatus = res.status;
        lastRetryAfter = res.headers.get('retry-after');
        lastBody = (await res.json()) as Record<string, any>;
      }
      expect(lastStatus).toBe(429);
      expect(lastBody.code).toBe('RATE_LIMITED');
      expect(Number(lastRetryAfter)).toBeGreaterThan(0);
      // The rate-limited setup must not have created a user.
      const status = await fetch(`${base}/api/auth/setup-status`);
      expect(await status.json()).toMatchObject({ needsSetup: true, setupTokenRequired: true });
    });
  });
});
