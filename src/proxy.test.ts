import { describe, it, expect, vi, beforeEach } from 'vitest';
import { proxy } from './proxy';
import { auth } from '@/auth';
import { NextRequest } from 'next/server';

vi.mock('@/auth');

function createMockRequest(urlStr: string, method: string = 'GET', ip: string = '127.0.0.1'): NextRequest {
  const url = new URL(urlStr);
  const req = new NextRequest(url, {
    method,
    headers: {
      'x-forwarded-for': ip,
    },
  });
  return req;
}

describe('Proxy Middleware Routing & Auth Protection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redirects unauthenticated user from /dashboard to /login with callbackUrl', async () => {
    vi.mocked(auth).mockResolvedValue(null as any);
    const req = createMockRequest('http://localhost:3000/dashboard/tickets');
    const response = await proxy(req);

    expect(response.status).toBe(307);
    const location = response.headers.get('location');
    expect(location).toContain('/login?callbackUrl=%2Fdashboard%2Ftickets');
  });

  it('returns 401 for unauthenticated internal API requests', async () => {
    vi.mocked(auth).mockResolvedValue(null as any);
    const req = createMockRequest('http://localhost:3000/api/tickets');
    const response = await proxy(req);

    expect(response.status).toBe(401);
  });

  it('allows public API endpoints without authentication (/api/health, /api/ready, /api/auth)', async () => {
    vi.mocked(auth).mockResolvedValue(null as any);
    
    const healthReq = createMockRequest('http://localhost:3000/api/health');
    const healthRes = await proxy(healthReq);
    expect(healthRes.status).toBe(200);

    const readyReq = createMockRequest('http://localhost:3000/api/ready');
    const readyRes = await proxy(readyReq);
    expect(readyRes.status).toBe(200);
  });

  it('redirects authenticated user from /login to /dashboard', async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: 'u1', role: 'ADMIN', passwordMustChange: false },
    } as any);

    const req = createMockRequest('http://localhost:3000/login');
    const response = await proxy(req);

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('http://localhost:3000/dashboard');
  });

  it('redirects authenticated user requiring password change to /dashboard/profile/change-password', async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: 'u1', role: 'ADMIN', passwordMustChange: true },
    } as any);

    const req = createMockRequest('http://localhost:3000/dashboard/tickets');
    const response = await proxy(req);

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('http://localhost:3000/dashboard/profile/change-password');
  });

  it('allows user requiring password change to access the change-password page itself', async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: 'u1', role: 'ADMIN', passwordMustChange: true },
    } as any);

    const req = createMockRequest('http://localhost:3000/dashboard/profile/change-password');
    const response = await proxy(req);

    expect(response.status).toBe(200);
  });

  it.each([
    '/',
    '/forgot-password',
    '/reset-password',
    '/tickets/status',
    '/api/health',
    '/api/ready',
    '/api/auth/session',
    '/api/cron/quotations',
  ])('does not invoke auth() for public route %s', async (path) => {
    const req = createMockRequest(`http://localhost:3000${path}`);
    const response = await proxy(req);

    expect(response.status).toBe(200);
    expect(auth).not.toHaveBeenCalled();
  });

  it.each([
    '/login',
    '/login/',
    '/LOGIN',
    '/dashboard',
    '/dashboard/',
    '/Dashboard/Users',
    '/dashboard/tickets',
    '/api/tickets',
    '/API/tickets',
  ])('invokes auth() for protected or auth-aware route %s', async (path) => {
    vi.mocked(auth).mockResolvedValue(null as any);
    const req = createMockRequest(`http://localhost:3000${path}`);
    await proxy(req);

    expect(auth).toHaveBeenCalledTimes(1);
  });

  it('allows public non-prefixed collision route /login-evil without invoking auth()', async () => {
    const req = createMockRequest('http://localhost:3000/login-evil');
    const response = await proxy(req);

    expect(response.status).toBe(200);
    expect(auth).not.toHaveBeenCalled();
  });

  it('allows /api/health/ with trailing slash without invoking auth()', async () => {
    const req = createMockRequest('http://localhost:3000/api/health/');
    const response = await proxy(req);

    expect(response.status).toBe(200);
    expect(auth).not.toHaveBeenCalled();
  });

  it('allows /dashboard/profile/change-password/ with trailing slash and query params when passwordMustChange is true', async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: 'u1', role: 'ADMIN', passwordMustChange: true },
    } as any);

    const req = createMockRequest('http://localhost:3000/dashboard/profile/change-password/?from=login');
    const response = await proxy(req);

    expect(response.status).toBe(200);
    expect(auth).toHaveBeenCalledTimes(1);
  });

  it.each([
    '/api/healthcheck',
    '/api/auth-custom',
    '/api/cronjobs',
    '/api/ready-check',
  ])('protects internal API route %s against prefix-collision bypass of isPublicApi', async (path) => {
    vi.mocked(auth).mockResolvedValue(null as any);
    const req = createMockRequest(`http://localhost:3000${path}`);
    const response = await proxy(req);

    expect(auth).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(401);
  });

  it.each([
    '/dashboard',
    '/dashboard/notifications',
    '/dashboard/tickets',
    '/dashboard/tickets/create',
    '/dashboard/tickets/create-with-template',
    '/dashboard/tickets/pool',
    '/dashboard/tickets/00000000-0000-4000-8000-000000000001',
    '/dashboard/parts',
    '/dashboard/parts/create',
    '/dashboard/pos',
    '/dashboard/pos/history',
    '/dashboard/pos/quotations',
    '/dashboard/pos/returns',
    '/dashboard/cash-register',
    '/dashboard/customers',
    '/dashboard/customers/create',
    '/dashboard/invoices',
    '/dashboard/reports',
    '/dashboard/search',
    '/dashboard/settings',
    '/dashboard/settings/business',
    '/dashboard/settings/sla',
    '/dashboard/settings/service-templates',
    '/dashboard/settings/service-templates/create',
    '/dashboard/settings/service-templates/analytics',
    '/dashboard/admin/audit-logs',
    '/dashboard/users',
    '/dashboard/users/create',
    '/dashboard/technicians/workload',
    '/dashboard/profile/change-password',
  ])('redirects unauthenticated request to %s -> 307 /login?callbackUrl=...', async (path) => {
    vi.mocked(auth).mockResolvedValue(null as any);
    const req = createMockRequest(`http://localhost:3000${path}`);
    const response = await proxy(req);

    expect(response.status).toBe(307);
    const location = response.headers.get('location');
    expect(location).toBe(`http://localhost:3000/login?callbackUrl=${encodeURIComponent(path)}`);
  });

  it.each([
    '/dashboard-public',
    '/api-public',
  ])('does not misclassify non-segment prefix route %s as protected /dashboard or /api', async (path) => {
    vi.mocked(auth).mockResolvedValue(null as any);
    const req = createMockRequest(`http://localhost:3000${path}`);
    const response = await proxy(req);

    expect(response.status).toBe(200);
    expect(auth).not.toHaveBeenCalled();
  });

  it('normalizes repeated trailing slashes on /login// and redirects authenticated users', async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: 'u1', role: 'ADMIN', passwordMustChange: false },
    } as any);

    const req = createMockRequest('http://localhost:3000/login//');
    const response = await proxy(req);

    expect(auth).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('http://localhost:3000/dashboard');
  });

  it('initializes Upstash Ratelimit with distinct @fix/proxy-auth and @fix/proxy-search prefixes', async () => {
    const prevUrl = process.env['UPSTASH_REDIS_REST_URL'];
    const prevToken = process.env['UPSTASH_REDIS_REST_TOKEN'];
    const ratelimitConfigs: Array<Record<string, unknown>> = [];

    try {
      vi.resetModules();
      process.env['UPSTASH_REDIS_REST_URL'] = 'https://example-redis.upstash.io';
      process.env['UPSTASH_REDIS_REST_TOKEN'] = 'test-token';

      vi.doMock('@upstash/redis', () => ({
        Redis: class MockRedis {
          constructor(public readonly cfg: unknown) {}
        },
      }));

      const slidingWindowMock = vi.fn((max: number, window: string) => ({ max, window }));
      vi.doMock('@upstash/ratelimit', () => ({
        Ratelimit: Object.assign(
          class MockRatelimit {
            constructor(cfg: Record<string, unknown>) {
              ratelimitConfigs.push(cfg);
            }
            limit = vi.fn(async () => ({ success: true, reset: Date.now() + 60000 }));
          },
          { slidingWindow: slidingWindowMock }
        ),
      }));

      await import('./proxy');

      expect(ratelimitConfigs).toHaveLength(2);
      const prefixes = ratelimitConfigs.map((c) => c['prefix']);
      expect(prefixes).toEqual(['@fix/proxy-auth', '@fix/proxy-search']);
      expect(new Set(prefixes).size).toBe(2);
    } finally {
      vi.doUnmock('@upstash/redis');
      vi.doUnmock('@upstash/ratelimit');
      if (prevUrl === undefined) delete process.env['UPSTASH_REDIS_REST_URL'];
      else process.env['UPSTASH_REDIS_REST_URL'] = prevUrl;
      if (prevToken === undefined) delete process.env['UPSTASH_REDIS_REST_TOKEN'];
      else process.env['UPSTASH_REDIS_REST_TOKEN'] = prevToken;
      vi.resetModules();
    }
  });
});
