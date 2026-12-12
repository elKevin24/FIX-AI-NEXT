import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuditAction, AuditModule } from '@prisma/client';
import {
  LogActionUseCase,
  CreateSessionLogUseCase,
  EndSessionLogUseCase,
  UpdateSessionActivityUseCase,
  GetAuditLogsUseCase,
  CheckSuspiciousActivityUseCase,
  RunLogsMaintenanceUseCase,
} from './AuditUseCases';

const mocks = vi.hoisted(() => ({
  prisma: {
    auditLog: { count: vi.fn() },
    sessionLog: { update: vi.fn() },
    $executeRaw: vi.fn(),
  },
  getTenantPrisma: vi.fn(),
  auditRepoLogAction: vi.fn(),
  auditRepoCtor: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({ prisma: mocks.prisma }));

vi.mock('@/lib/tenant-prisma', () => ({ getTenantPrisma: mocks.getTenantPrisma }));

vi.mock('@/lib/repositories', () => ({
  PrismaAuditLogRepository: class {
    constructor(...args: unknown[]) {
      mocks.auditRepoCtor(...args);
    }
    logAction(...args: unknown[]) {
      return mocks.auditRepoLogAction(...args);
    }
  },
}));

describe('AuditUseCases', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auditRepoLogAction.mockResolvedValue({ id: 'audit-log-1' });
  });

  describe('LogActionUseCase', () => {
    it('maps defaults and forwards to an injected audit repository', async () => {
      const repo = {
        logAction: vi.fn().mockResolvedValue({ id: 'injected-log' }),
        findByTenant: vi.fn(),
        findById: vi.fn(),
      };

      const result = await LogActionUseCase.execute(
        AuditAction.TICKET_CREATED,
        AuditModule.TICKETS,
        {
          tenantId: 'tenant-1',
          entityType: 'Ticket',
          entityId: 'ticket-1',
          metadata: { status: 'OPEN' },
        },
        repo
      );

      expect(repo.logAction).toHaveBeenCalledWith({
        action: 'TICKET_CREATED',
        module: 'TICKETS',
        tenantId: 'tenant-1',
        entityType: 'Ticket',
        entityId: 'ticket-1',
        metadata: { status: 'OPEN' },
        ipAddress: '127.0.0.1',
        userAgent: 'Unknown',
        success: true,
        userId: undefined,
      });
      expect(result).toEqual({ id: 'injected-log' });
    });

    it('builds the default Prisma repository with tenant and user context', async () => {
      await LogActionUseCase.execute(AuditAction.LOGIN_FAILED, AuditModule.AUTH, {
        tenantId: 'tenant-2',
        userId: 'user-2',
        ipAddress: '198.51.100.7',
        userAgent: 'vitest',
        success: false,
      });

      expect(mocks.auditRepoCtor).toHaveBeenCalledWith('tenant-2', 'user-2');
      expect(mocks.auditRepoLogAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'LOGIN_FAILED',
          module: 'AUTH',
          ipAddress: '198.51.100.7',
          userAgent: 'vitest',
          success: false,
          userId: 'user-2',
          metadata: {},
        })
      );
    });
  });

  describe('session log use cases', () => {
    it('creates an ACTIVE session log through the tenant-scoped client', async () => {
      const create = vi.fn().mockResolvedValue({ id: 'session-1' });
      mocks.getTenantPrisma.mockReturnValue({ sessionLog: { create } });

      const result = await CreateSessionLogUseCase.execute({
        userId: 'user-1',
        tenantId: 'tenant-1',
        sessionToken: 'token-1',
        ipAddress: '203.0.113.4',
        userAgent: 'agent',
      });

      expect(mocks.getTenantPrisma).toHaveBeenCalledWith('tenant-1', 'user-1');
      expect(create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: 'user-1',
          tenantId: 'tenant-1',
          sessionToken: 'token-1',
          status: 'ACTIVE',
          loginAt: expect.any(Date),
          lastActivityAt: expect.any(Date),
        }),
      });
      expect(result).toEqual({ id: 'session-1' });
    });

    it('marks a session as LOGGED_OUT with a reason', async () => {
      mocks.prisma.sessionLog.update.mockResolvedValue({ id: 'session-1' });

      await EndSessionLogUseCase.execute('token-1', 'SESSION_EXPIRED');

      expect(mocks.prisma.sessionLog.update).toHaveBeenCalledWith({
        where: { sessionToken: 'token-1' },
        data: {
          status: 'LOGGED_OUT',
          logoutAt: expect.any(Date),
          metadata: { reason: 'SESSION_EXPIRED' },
        },
      });
    });

    it('updates last activity for a session token', async () => {
      mocks.prisma.sessionLog.update.mockResolvedValue({ id: 'session-1' });

      await UpdateSessionActivityUseCase.execute('token-1');

      expect(mocks.prisma.sessionLog.update).toHaveBeenCalledWith({
        where: { sessionToken: 'token-1' },
        data: { lastActivityAt: expect.any(Date) },
      });
    });
  });

  describe('GetAuditLogsUseCase', () => {
    it('clamps limit/offset and forwards every filter to the tenant-scoped query', async () => {
      const findMany = vi.fn().mockResolvedValue([{ id: 'log-1' }]);
      const count = vi.fn().mockResolvedValue(1);
      mocks.getTenantPrisma.mockReturnValue({ auditLog: { findMany, count } });
      const startDate = new Date('2026-01-01T00:00:00Z');
      const endDate = new Date('2026-02-01T00:00:00Z');

      const result = await GetAuditLogsUseCase.execute('tenant-1', 500, -3, {
        userId: 'user-1',
        action: AuditAction.LOGIN_FAILED,
        module: AuditModule.AUTH,
        startDate,
        endDate,
      });

      expect(mocks.getTenantPrisma).toHaveBeenCalledWith('tenant-1');
      expect(findMany).toHaveBeenCalledWith({
        where: {
          tenantId: 'tenant-1',
          userId: 'user-1',
          action: 'LOGIN_FAILED',
          module: 'AUTH',
          createdAt: { gte: startDate, lte: endDate },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
        skip: 0,
        include: { user: { select: { name: true, email: true } } },
      });
      expect(count).toHaveBeenCalledWith({ where: expect.objectContaining({ tenantId: 'tenant-1' }) });
      expect(result).toEqual({ logs: [{ id: 'log-1' }], total: 1 });
    });

    it('falls back to defaults for non-finite pagination values', async () => {
      const findMany = vi.fn().mockResolvedValue([]);
      const count = vi.fn().mockResolvedValue(0);
      mocks.getTenantPrisma.mockReturnValue({ auditLog: { findMany, count } });

      await GetAuditLogsUseCase.execute('tenant-1', Number.NaN, Number.POSITIVE_INFINITY);

      expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 50, skip: 0 }));
    });
  });

  describe('CheckSuspiciousActivityUseCase', () => {
    it('flags an IP after 10 failed logins in 15 minutes', async () => {
      mocks.prisma.auditLog.count.mockResolvedValueOnce(10);

      const result = await CheckSuspiciousActivityUseCase.execute('203.0.113.9');

      expect(result).toEqual({ suspicious: true, reason: 'TOO_MANY_FAILED_LOGINS_IP', count: 10 });
    });

    it('flags an email after 5 failed logins when the IP is below its threshold', async () => {
      mocks.prisma.auditLog.count.mockResolvedValueOnce(2).mockResolvedValueOnce(5);

      const result = await CheckSuspiciousActivityUseCase.execute('203.0.113.9', 'admin@example.com');

      expect(mocks.prisma.auditLog.count).toHaveBeenNthCalledWith(2, {
        where: {
          metadata: { path: ['email'], equals: 'admin@example.com' },
          action: 'LOGIN_FAILED',
          createdAt: { gte: expect.any(Date) },
        },
      });
      expect(result).toEqual({ suspicious: true, reason: 'TOO_MANY_FAILED_LOGINS_EMAIL', count: 5 });
    });

    it('returns not suspicious when both counters are below thresholds', async () => {
      mocks.prisma.auditLog.count.mockResolvedValueOnce(1).mockResolvedValueOnce(1);

      await expect(CheckSuspiciousActivityUseCase.execute('203.0.113.9', 'admin@example.com')).resolves.toEqual({
        suspicious: false,
      });
    });
  });

  describe('RunLogsMaintenanceUseCase', () => {
    it('executes the purge_old_audit_data SQL routine', async () => {
      mocks.prisma.$executeRaw.mockResolvedValue(1);

      const result = await RunLogsMaintenanceUseCase.execute();

      expect(mocks.prisma.$executeRaw).toHaveBeenCalledTimes(1);
      expect(result).toEqual({ success: true, message: 'Maintenance executed successfully' });
    });
  });
});
