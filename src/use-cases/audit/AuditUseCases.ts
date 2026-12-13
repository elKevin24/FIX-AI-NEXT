import 'server-only';
import { runWithSystemContext } from "@/lib/system-prisma";
import { getTenantPrisma } from "@/lib/tenant-prisma";
import { IAuditLogRepository, PrismaAuditLogRepository } from "@/lib/repositories";
import { AuditAction, AuditModule, Prisma } from "@prisma/client";

export class LogActionUseCase {
  static async execute(
    action: AuditAction,
    auditModule: AuditModule,
    details: {
      entityType?: string;
      entityId?: string;
      metadata?: Prisma.InputJsonValue;
      success?: boolean;
      tenantId: string;
      userId?: string;
      ipAddress?: string;
      userAgent?: string;
    },
    repo?: IAuditLogRepository
  ) {
    const auditRepo = repo || new PrismaAuditLogRepository(details.tenantId, details.userId || '');
    return await auditRepo.logAction({
      action,
      module: auditModule,
      tenantId: details.tenantId,
      entityType: details.entityType,
      entityId: details.entityId,
      metadata: details.metadata ?? {},
      ipAddress: details.ipAddress || "127.0.0.1",
      userAgent: details.userAgent || "Unknown",
      success: details.success ?? true,
      userId: details.userId,
    });
  }
}

export class CreateSessionLogUseCase {
  static async execute(data: {
    userId: string;
    tenantId: string;
    sessionToken: string;
    ipAddress: string;
    userAgent: string;
  }) {
    const db = getTenantPrisma(data.tenantId, data.userId);
    return await db.sessionLog.create({
      data: {
        userId: data.userId,
        tenantId: data.tenantId,
        sessionToken: data.sessionToken,
        ipAddress: data.ipAddress,
        userAgent: data.userAgent,
        status: 'ACTIVE',
        loginAt: new Date(),
        lastActivityAt: new Date(),
      },
    });
  }
}

export class EndSessionLogUseCase {
  static async execute(token: string, reason: string = 'LOGOUT') {
    return await runWithSystemContext((db) =>
      db.sessionLog.update({
        where: { sessionToken: token },
        data: {
          status: 'LOGGED_OUT',
          logoutAt: new Date(),
          metadata: { reason },
        },
      })
    );
  }
}

export class UpdateSessionActivityUseCase {
  static async execute(token: string) {
    return await runWithSystemContext((db) =>
      db.sessionLog.update({
        where: { sessionToken: token },
        data: {
          lastActivityAt: new Date(),
        },
      })
    );
  }
}

export class GetAuditLogsUseCase {
  static async execute(
    tenantId: string,
    limit: number = 50,
    offset: number = 0,
    filters?: {
      userId?: string;
      action?: AuditAction;
      module?: AuditModule;
      startDate?: Date;
      endDate?: Date;
    }
  ) {
    const safeLimit = Number.isFinite(limit)
      ? Math.min(Math.max(1, Math.trunc(limit)), 100)
      : 50;
    const safeOffset = Number.isFinite(offset)
      ? Math.max(0, Math.trunc(offset))
      : 0;

    const db = getTenantPrisma(tenantId);
    const whereClause: Prisma.AuditLogWhereInput = { tenantId };
    if (filters?.userId) whereClause.userId = filters.userId;
    if (filters?.action) whereClause.action = filters.action;
    if (filters?.module) whereClause.module = filters.module;
    if (filters?.startDate || filters?.endDate) {
      const createdAtFilter: Prisma.DateTimeFilter = {};
      if (filters.startDate) createdAtFilter.gte = filters.startDate;
      if (filters.endDate) createdAtFilter.lte = filters.endDate;
      whereClause.createdAt = createdAtFilter;
    }

    const [logs, total] = await Promise.all([
      db.auditLog.findMany({
        where: whereClause,
        orderBy: { createdAt: 'desc' },
        take: safeLimit,
        skip: safeOffset,
        include: {
          user: { select: { name: true, email: true } },
        },
      }),
      db.auditLog.count({ where: whereClause }),
    ]);

    return { logs, total };
  }
}

export class CheckSuspiciousActivityUseCase {
  static async execute(ipAddress: string, email?: string) {
    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);

    return runWithSystemContext(async (db) => {
      const failedByIp = await db.auditLog.count({
        where: {
          ipAddress,
          action: 'LOGIN_FAILED',
          createdAt: { gte: fifteenMinutesAgo },
        },
      });

      if (failedByIp >= 10) {
        return { suspicious: true, reason: 'TOO_MANY_FAILED_LOGINS_IP', count: failedByIp };
      }

      if (email) {
        const failedByEmail = await db.auditLog.count({
          where: {
            metadata: { path: ['email'], equals: email },
            action: 'LOGIN_FAILED',
            createdAt: { gte: fifteenMinutesAgo },
          },
        });

        if (failedByEmail >= 5) {
          return { suspicious: true, reason: 'TOO_MANY_FAILED_LOGINS_EMAIL', count: failedByEmail };
        }
      }

      return { suspicious: false };
    });
  }
}

export class RunLogsMaintenanceUseCase {
  static async execute() {
    await runWithSystemContext((db) => db.$executeRaw`SELECT purge_old_audit_data();`);
    return { success: true, message: 'Maintenance executed successfully' };
  }
}
