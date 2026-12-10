'use server';

/**
 * Audit Server Actions (Thin Controller)
 * Strictly session-authenticated and tenant/role-isolated.
 */

import { auth } from '@/auth';
import { isAdmin, isManager } from '@/lib/auth-utils';
import { isSuperAdmin } from '@/lib/authz';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { AuditAction, AuditModule, type UserRole } from '@prisma/client';
import { z } from 'zod';
import { checkActionRateLimit } from '@/lib/rate-limit';
import { logAction } from '@/lib/audit-service';
import { GetAuditLogsSchema, RevokeSessionLogSchema } from '@/lib/schemas';
import { GetAuditLogsUseCase, RunLogsMaintenanceUseCase } from '@/use-cases/audit';
import { revalidatePath } from 'next/cache';

const LogPageAccessSchema = z.string().trim().min(1).max(500);

export async function logPageAccess(pathname: string) {
  const session = await auth();
  if (!session?.user?.id || !session.user.tenantId) {
    return;
  }

  const parsed = LogPageAccessSchema.safeParse(pathname);
  if (!parsed.success) return;

  const cleanPath = parsed.data;
  let auditModule: AuditModule = 'DASHBOARD';
  if (cleanPath.includes('/tickets')) auditModule = 'TICKETS';
  else if (cleanPath.includes('/users') || cleanPath.includes('/technicians')) auditModule = 'USERS';
  else if (cleanPath.includes('/settings')) auditModule = 'SETTINGS';
  else if (cleanPath.includes('/reports')) auditModule = 'REPORTS';
  else if (cleanPath.includes('/inventory') || cleanPath.includes('/parts')) auditModule = 'INVENTORY';
  else if (cleanPath.includes('/pos') || cleanPath.includes('/sales')) auditModule = 'POS';
  else if (cleanPath.includes('/billing') || cleanPath.includes('/invoices')) auditModule = 'BILLING';

  await logAction('MODULE_ACCESSED', auditModule, {
    tenantId: session.user.tenantId,
    userId: session.user.id,
    metadata: { path: cleanPath },
  });

  try {
    const db = getTenantPrisma(session.user.tenantId, session.user.id);
    if (db?.userPresence?.upsert) {
      await db.userPresence.upsert({
        where: { userId: session.user.id },
        create: {
          userId: session.user.id,
          tenantId: session.user.tenantId,
          status: 'ONLINE',
          currentRoute: cleanPath,
          currentPage: auditModule,
          lastSeenAt: new Date(),
        },
        update: {
          status: 'ONLINE',
          currentRoute: cleanPath,
          currentPage: auditModule,
          lastSeenAt: new Date(),
        },
      });
    }
  } catch {
    // Presence update is best-effort
  }
}

export async function getAuditLogs(
  requestedTenantId?: string,
  limit = 50,
  offset = 0,
  filters?: {
    userId?: string;
    action?: AuditAction;
    module?: AuditModule;
    startDate?: Date;
    endDate?: Date;
  }
) {
  const session = await auth();
  if (!session?.user?.id || !session.user.tenantId) {
    throw new Error('Unauthorized');
  }

  const role = session.user.role as UserRole | undefined;
  const superAdmin = isSuperAdmin(session.user);
  const canReadAudit = Boolean(role && (isAdmin(role) || isManager(role))) || superAdmin;
  if (!canReadAudit) {
    throw new Error('Unauthorized');
  }

  // Only SUPER_ADMIN can inspect logs across tenants; tenant ADMIN/MANAGER are
  // always forced to their own session tenantId regardless of what they request.
  const tenantId = superAdmin
    ? requestedTenantId ?? session.user.tenantId
    : session.user.tenantId;

  const parsed = GetAuditLogsSchema.parse({ tenantId, limit, offset });

  try {
    return await GetAuditLogsUseCase.execute(
      parsed.tenantId ?? tenantId,
      parsed.limit,
      parsed.offset,
      filters
    );
  } catch (error) {
    console.error('Failed to fetch audit logs:', error);
    return { logs: [], total: 0 };
  }
}

export async function runLogsMaintenance() {
  const session = await auth();
  if (!session?.user?.id || !isSuperAdmin(session.user)) {
    return { success: false, message: 'Unauthorized' };
  }

  const rateLimit = await checkActionRateLimit(session.user.id, 'logs-maintenance', 3, 300);
  if (!rateLimit.success) {
    return { success: false, message: 'Demasiadas solicitudes de mantenimiento.' };
  }

  try {
    return await RunLogsMaintenanceUseCase.execute();
  } catch {
    return { success: false, message: 'Failed to run maintenance' };
  }
}

export async function getActiveSessionsAndPresence() {
  const session = await auth();
  if (!session?.user?.id || !session.user.tenantId) {
    throw new Error('Unauthorized');
  }

  const role = session.user.role as UserRole | undefined;
  const canRead = Boolean(role && (isAdmin(role) || isManager(role))) || isSuperAdmin(session.user);
  if (!canRead) {
    throw new Error('Unauthorized');
  }

  const tenantId = session.user.tenantId;
  const db = getTenantPrisma(tenantId, session.user.id);

  try {
    const [sessions, presence] = await Promise.all([
      db.sessionLog.findMany({
        where: { tenantId, status: 'ACTIVE' },
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
        },
        orderBy: { lastActivityAt: 'desc' },
        take: 25,
      }),
      db.userPresence.findMany({
        where: { tenantId },
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
        },
        orderBy: { lastSeenAt: 'desc' },
        take: 25,
      }),
    ]);

    return {
      sessions: sessions.map((s) => ({
        id: s.id,
        userId: s.userId,
        userName: s.user?.name || s.user?.email || 'Usuario',
        userRole: s.user?.role || 'USER',
        ipAddress: s.ipAddress || '-',
        lastActivityAt: s.lastActivityAt.toISOString(),
        status: s.status,
      })),
      presence: presence.map((p) => ({
        id: p.id,
        userId: p.userId,
        userName: p.user?.name || p.user?.email || 'Usuario',
        status: p.status,
        currentRoute: p.currentRoute || '/dashboard',
        lastSeenAt: p.lastSeenAt.toISOString(),
      })),
    };
  } catch (error) {
    console.error('Failed to fetch sessions and presence:', error);
    return { sessions: [], presence: [] };
  }
}

export async function revokeUserSession(sessionId: string) {
  const session = await auth();
  if (!session?.user?.id || !session.user.tenantId) {
    return { success: false, message: 'No autorizado' };
  }

  const role = session.user.role as UserRole | undefined;
  if (!role || !isAdmin(role)) {
    return { success: false, message: 'Solo administradores pueden revocar sesiones.' };
  }

  const parsed = RevokeSessionLogSchema.safeParse({ sessionId });
  if (!parsed.success) {
    return { success: false, message: 'ID de sesión inválido.' };
  }

  const tenantId = session.user.tenantId;
  const db = getTenantPrisma(tenantId, session.user.id);

  try {
    const existing = await db.sessionLog.findFirst({
      where: { id: parsed.data.sessionId, tenantId },
    });

    if (!existing) {
      return { success: false, message: 'Sesión no encontrada.' };
    }

    await db.sessionLog.update({
      where: { id: existing.id },
      data: {
        status: 'LOGGED_OUT',
        logoutAt: new Date(),
      },
    });

    await logAction('LOGOUT', 'AUTH', {
      tenantId,
      userId: session.user.id,
      entityId: existing.id,
      entityType: 'SessionLog',
      metadata: { revokedUserId: existing.userId },
    });

    revalidatePath('/dashboard/admin/audit-logs');
    return { success: true, message: 'Sesión revocada.' };
  } catch (error) {
    console.error('Error revoking session:', error);
    return { success: false, message: 'Error al revocar la sesión.' };
  }
}
