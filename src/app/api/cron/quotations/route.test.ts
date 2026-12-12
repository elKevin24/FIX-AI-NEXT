import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { GET } from './route';

const mocks = vi.hoisted(() => ({
  tenantFindMany: vi.fn(),
  checkExpiringQuotations: vi.fn(),
  alertExpiringQuotations: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: { tenant: { findMany: mocks.tenantFindMany } },
}));

vi.mock('@/lib/quotation-cron', () => ({
  checkExpiringQuotations: mocks.checkExpiringQuotations,
  alertExpiringQuotations: mocks.alertExpiringQuotations,
}));

describe('/api/cron/quotations', () => {
  const originalCronSecret = process.env['CRON_SECRET'];

  beforeEach(() => {
    vi.clearAllMocks();
    process.env['CRON_SECRET'] = 'super-secret-cron-token-123';
  });

  afterEach(() => {
    if (originalCronSecret === undefined) delete process.env['CRON_SECRET'];
    else process.env['CRON_SECRET'] = originalCronSecret;
  });

  it('returns 401 when the authorization header is missing or invalid', async () => {
    const missing = await GET(new Request('http://localhost/api/cron/quotations'));
    expect(missing.status).toBe(401);

    const wrong = await GET(
      new Request('http://localhost/api/cron/quotations', {
        headers: { authorization: 'Bearer wrong-token' },
      })
    );
    expect(wrong.status).toBe(401);
    expect(mocks.tenantFindMany).not.toHaveBeenCalled();
  });

  it('returns 401 when CRON_SECRET is not configured', async () => {
    delete process.env['CRON_SECRET'];

    const res = await GET(
      new Request('http://localhost/api/cron/quotations', {
        headers: { authorization: 'Bearer super-secret-cron-token-123' },
      })
    );

    expect(res.status).toBe(401);
  });

  it('runs expiring/alert checks for every tenant and aggregates the counts', async () => {
    mocks.tenantFindMany.mockResolvedValue([{ id: 'tenant-1' }, { id: 'tenant-2' }]);
    mocks.checkExpiringQuotations
      .mockResolvedValueOnce({ expiredCount: 2 })
      .mockResolvedValueOnce({ expiredCount: 3 });
    mocks.alertExpiringQuotations
      .mockResolvedValueOnce({ alertedCount: 1 })
      .mockResolvedValueOnce({ alertedCount: 4 });

    const res = await GET(
      new Request('http://localhost/api/cron/quotations', {
        headers: { authorization: 'Bearer super-secret-cron-token-123' },
      })
    );

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ success: true, expired: 5, alerted: 5 });
    expect(mocks.checkExpiringQuotations).toHaveBeenNthCalledWith(1, 'tenant-1');
    expect(mocks.checkExpiringQuotations).toHaveBeenNthCalledWith(2, 'tenant-2');
    expect(mocks.alertExpiringQuotations).toHaveBeenNthCalledWith(1, 'tenant-1');
    expect(mocks.alertExpiringQuotations).toHaveBeenNthCalledWith(2, 'tenant-2');
  });

  it('returns zero counts when there are no tenants', async () => {
    mocks.tenantFindMany.mockResolvedValue([]);

    const res = await GET(
      new Request('http://localhost/api/cron/quotations', {
        headers: { authorization: 'Bearer super-secret-cron-token-123' },
      })
    );

    await expect(res.json()).resolves.toEqual({ success: true, expired: 0, alerted: 0 });
  });

  it('returns 500 when the tenant query fails', async () => {
    mocks.tenantFindMany.mockRejectedValue(new Error('db down'));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await GET(
      new Request('http://localhost/api/cron/quotations', {
        headers: { authorization: 'Bearer super-secret-cron-token-123' },
      })
    );

    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toEqual({ error: 'Internal Server Error' });
    expect(consoleError).toHaveBeenCalledWith('Quotation Cron Error:', 'db down');
    consoleError.mockRestore();
  });
});
