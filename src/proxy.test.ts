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
});
