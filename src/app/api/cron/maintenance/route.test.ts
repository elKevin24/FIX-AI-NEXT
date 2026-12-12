import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { GET } from './route';
import { prisma } from '@/lib/prisma';
import { RunLogsMaintenanceUseCase } from '@/use-cases/audit/AuditUseCases';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    passwordResetToken: {
      deleteMany: vi.fn(),
    },
    sessionLog: {
      updateMany: vi.fn(),
    },
  },
}));

vi.mock('@/use-cases/audit/AuditUseCases', () => ({
  RunLogsMaintenanceUseCase: {
    execute: vi.fn(),
  },
}));

describe('/api/cron/maintenance (#119)', () => {
  const originalCronSecret = process.env['CRON_SECRET'];

  beforeEach(() => {
    vi.clearAllMocks();
    process.env['CRON_SECRET'] = 'super-secret-cron-token-123';
  });

  afterEach(() => {
    if (originalCronSecret === undefined) {
      delete process.env['CRON_SECRET'];
    } else {
      process.env['CRON_SECRET'] = originalCronSecret;
    }
  });

  it('returns 401 when authorization header is missing or invalid', async () => {
    const resMissing = await GET(new Request('http://localhost/api/cron/maintenance'));
    expect(resMissing.status).toBe(401);

    const resWrong = await GET(
      new Request('http://localhost/api/cron/maintenance', {
        headers: { authorization: 'Bearer wrong-token' },
      })
    );
    expect(resWrong.status).toBe(401);
    expect(RunLogsMaintenanceUseCase.execute).not.toHaveBeenCalled();
  });

  it('executes audit retention, purges expired reset tokens, and expires stale sessions on valid Bearer auth', async () => {
    vi.mocked(RunLogsMaintenanceUseCase.execute).mockResolvedValueOnce({
      success: true,
      message: 'Maintenance executed successfully',
    });
    vi.mocked(prisma.passwordResetToken.deleteMany).mockResolvedValueOnce({ count: 4 });
    vi.mocked(prisma.sessionLog.updateMany).mockResolvedValueOnce({ count: 7 });

    const res = await GET(
      new Request('http://localhost/api/cron/maintenance', {
        headers: { authorization: 'Bearer super-secret-cron-token-123' },
      })
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual(
      expect.objectContaining({
        success: true,
        auditPurge: true,
        deletedExpiredResetTokens: 4,
        expiredStaleSessions: 7,
      })
    );
    expect(RunLogsMaintenanceUseCase.execute).toHaveBeenCalledTimes(1);
    expect(prisma.passwordResetToken.deleteMany).toHaveBeenCalledWith({
      where: { expires: { lt: expect.any(Date) } },
    });
    expect(prisma.sessionLog.updateMany).toHaveBeenCalledWith({
      where: {
        status: 'ACTIVE',
        lastActivityAt: { lt: expect.any(Date) },
      },
      data: {
        status: 'EXPIRED',
        logoutAt: expect.any(Date),
      },
    });
  });

  it('returns 500 when a maintenance step fails', async () => {
    vi.mocked(RunLogsMaintenanceUseCase.execute).mockRejectedValueOnce(new Error('db down'));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await GET(
      new Request('http://localhost/api/cron/maintenance', {
        headers: { authorization: 'Bearer super-secret-cron-token-123' },
      })
    );

    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toEqual({ error: 'Internal Server Error' });
    consoleError.mockRestore();
  });
});
