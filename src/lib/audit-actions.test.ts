import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ZodError } from 'zod';
import { AuditAction, AuditModule } from '@prisma/client';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { prisma } from '@/lib/prisma';
import { getAuditLogs, runLogsMaintenance } from './audit-actions';
import { GetAuditLogsUseCase } from '@/use-cases/audit/AuditUseCases';

vi.mock('@/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/tenant-prisma', () => ({ getTenantPrisma: vi.fn() }));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    $executeRaw: vi.fn(),
  },
}));

describe('audit-actions (#92)', () => {
  const mockDb = {
    auditLog: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getTenantPrisma).mockReturnValue(mockDb as unknown as ReturnType<typeof getTenantPrisma>);
    mockDb.auditLog.findMany.mockResolvedValue([]);
    mockDb.auditLog.count.mockResolvedValue(0);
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
});
