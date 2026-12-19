import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ZodError } from 'zod';
import { AuditAction, AuditModule } from '@prisma/client';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { prisma } from '@/lib/prisma';
import {
  getAuditLogs,
  runLogsMaintenance,
  getActiveSessionsAndPresence,
  revokeUserSession,
} from './audit-actions';
import { GetAuditLogsUseCase } from '@/use-cases/audit/AuditUseCases';

vi.mock('@/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/tenant-prisma', () => ({ getTenantPrisma: vi.fn() }));
vi.mock('@/lib/audit-service', () => ({ logAction: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    $executeRaw: vi.fn(),
  },
}));

describe('audit-actions (#92 & #108)', () => {
  const SESSION_UUID = '123e4567-e89b-12d3-a456-426614174099';
  const mockDb = {
    auditLog: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
    sessionLog: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    userPresence: {
      findMany: vi.fn(),
      upsert: vi.fn(),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getTenantPrisma).mockReturnValue(mockDb as unknown as ReturnType<typeof getTenantPrisma>);
    mockDb.auditLog.findMany.mockResolvedValue([]);
    mockDb.auditLog.count.mockResolvedValue(0);
    mockDb.sessionLog.findMany.mockResolvedValue([]);
    mockDb.userPresence.findMany.mockResolvedValue([]);
    vi.mocked(prisma.$executeRaw).mockResolvedValue(1 as never);
  });

  describe('getAuditLogs', () => {
    it('rejects unauthenticated callers', async () => {
      vi.mocked(auth).mockResolvedValue(null as never);
      await expect(getAuditLogs()).rejects.toThrow('Unauthorized');
      expect(getTenantPrisma).not.toHaveBeenCalled();
    });

    it.each(['VIEWER', 'TECHNICIAN', 'RECEPTIONIST'] as const)(
      'rejects unauthorized role %s',
      async (role) => {
        vi.mocked(auth).mockResolvedValue({
          user: { id: 'user-1', tenantId: 'tenant-A', role },
        } as never);

        await expect(getAuditLogs()).rejects.toThrow('Unauthorized');
        expect(getTenantPrisma).not.toHaveBeenCalled();
      }
    );

    it('forces session.user.tenantId even when Tenant A ADMIN passes tenant-B', async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: 'admin-A', tenantId: 'tenant-A', role: 'ADMIN', email: 'admin@a.com' },
      } as never);

      await getAuditLogs('tenant-B', 25, 0);

      expect(getTenantPrisma).toHaveBeenCalledWith('tenant-A');
      expect(mockDb.auditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { tenantId: 'tenant-A' },
          take: 25,
          skip: 0,
        })
      );
      expect(mockDb.auditLog.count).toHaveBeenCalledWith({
        where: { tenantId: 'tenant-A' },
      });
    });

    it('allows MANAGER on own tenant while overriding requested tenantId', async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: 'mgr-A', tenantId: 'tenant-A', role: 'MANAGER', email: 'mgr@a.com' },
      } as never);

      await getAuditLogs('tenant-B');

      expect(getTenantPrisma).toHaveBeenCalledWith('tenant-A');
    });

    it('allows SUPER_ADMIN to query requested tenantId', async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: 'super-1', tenantId: 'tenant-A', role: 'SUPER_ADMIN', email: 'super@sys.com' },
      } as never);

      await getAuditLogs('tenant-B', 10, 5, {
        action: AuditAction.LOGIN_SUCCESS,
        module: AuditModule.AUTH,
      });

      expect(getTenantPrisma).toHaveBeenCalledWith('tenant-B');
      expect(mockDb.auditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tenantId: 'tenant-B',
            action: AuditAction.LOGIN_SUCCESS,
            module: AuditModule.AUTH,
          }),
          take: 10,
          skip: 5,
        })
      );
    });

    it('rejects limit > 100 and limit < 1 via GetAuditLogsSchema', async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: 'admin-A', tenantId: 'tenant-A', role: 'ADMIN', email: 'admin@a.com' },
      } as never);

      await expect(getAuditLogs(undefined, 101)).rejects.toThrow(ZodError);
      await expect(getAuditLogs(undefined, 0)).rejects.toThrow(ZodError);
      expect(getTenantPrisma).not.toHaveBeenCalled();
    });

    it('GetAuditLogsUseCase uses getTenantPrisma and clamps limit/offset', async () => {
      await GetAuditLogsUseCase.execute('tenant-scope-1', 500, -10);

      expect(getTenantPrisma).toHaveBeenCalledWith('tenant-scope-1');
      expect(mockDb.auditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { tenantId: 'tenant-scope-1' },
          take: 100,
          skip: 0,
        })
      );
    });
  });

  describe('runLogsMaintenance', () => {
    it('rejects unauthenticated caller', async () => {
      vi.mocked(auth).mockResolvedValue(null as never);

      const res = await runLogsMaintenance();

      expect(res).toEqual({ success: false, message: 'Unauthorized' });
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
    });

    it.each(['ADMIN', 'MANAGER', 'VIEWER'] as const)(
      'rejects non-SUPER_ADMIN role %s',
      async (role) => {
        vi.mocked(auth).mockResolvedValue({
          user: { id: 'user-1', tenantId: 'tenant-A', role, email: 'user@a.com' },
        } as never);

        const res = await runLogsMaintenance();

        expect(res).toEqual({ success: false, message: 'Unauthorized' });
        expect(prisma.$executeRaw).not.toHaveBeenCalled();
      }
    );

    it('allows SUPER_ADMIN to execute maintenance', async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: 'super-1', tenantId: 'tenant-A', role: 'SUPER_ADMIN', email: 'super@sys.com' },
      } as never);

      const res = await runLogsMaintenance();

      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
      expect(res).toEqual({ success: true, message: 'Maintenance executed successfully' });
    });
  });

  describe('getActiveSessionsAndPresence & revokeUserSession (#108)', () => {
    it('returns serialized active sessions and presence scoped to session tenant', async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: 'admin-A', tenantId: 'tenant-A', role: 'ADMIN' },
      } as never);
      mockDb.sessionLog.findMany.mockResolvedValueOnce([
        {
          id: SESSION_UUID,
          userId: 'u-1',
          ipAddress: '10.0.0.1',
          lastActivityAt: new Date('2026-12-08T12:00:00Z'),
          status: 'ACTIVE',
          user: { id: 'u-1', name: 'Ana', email: 'ana@a.com', role: 'TECHNICIAN' },
        },
      ]);
      mockDb.userPresence.findMany.mockResolvedValueOnce([
        {
          id: 'p-1',
          userId: 'u-1',
          status: 'ONLINE',
          currentRoute: '/dashboard/tickets',
          lastSeenAt: new Date('2026-12-08T12:00:00Z'),
          user: { id: 'u-1', name: 'Ana', email: 'ana@a.com', role: 'TECHNICIAN' },
        },
      ]);

      const data = await getActiveSessionsAndPresence();
      expect(data.sessions).toHaveLength(1);
      expect(data.sessions[0]?.userName).toBe('Ana');
      expect(data.presence).toHaveLength(1);
      expect(data.presence[0]?.currentRoute).toBe('/dashboard/tickets');
    });

    it('revokes an active session within the caller tenant as ADMIN', async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: 'admin-A', tenantId: 'tenant-A', role: 'ADMIN' },
      } as never);
      mockDb.sessionLog.findFirst.mockResolvedValueOnce({
        id: SESSION_UUID,
        userId: 'u-1',
        tenantId: 'tenant-A',
      });
      mockDb.sessionLog.update.mockResolvedValueOnce({ id: SESSION_UUID });

      const res = await revokeUserSession(SESSION_UUID);
      expect(res.success).toBe(true);
      expect(mockDb.sessionLog.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: SESSION_UUID },
          data: expect.objectContaining({ status: 'LOGGED_OUT' }),
        })
      );
    });
  });
});
