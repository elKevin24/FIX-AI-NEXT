'use server';

/**
 * Audit Server Actions (Thin Controller)
 * Strictly session-authenticated and tenant/role-isolated.
 */

import { auth } from '@/auth';
import { isAdmin, isManager } from '@/lib/auth-utils';
import { isSuperAdmin } from '@/lib/authz';
import { AuditAction, AuditModule, type UserRole } from '@prisma/client';
import { z } from 'zod';
import { checkActionRateLimit } from '@/lib/rate-limit';
import { logAction } from '@/lib/audit-service';
import { GetAuditLogsUseCase, RunLogsMaintenanceUseCase } from '@/use-cases/audit';

const LogPageAccessSchema = z.string().trim().min(1).max(500);
const AuditPaginationSchema = z.object({
  limit: z.number().int().min(1).max(200).default(50),
  offset: z.number().int().min(0).default(0),
});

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
} * Delegating audit log queries and maintenance to AuditUseCases.
 */

import { auth } from "@/auth";
import { isAdmin, isManager } from "@/lib/auth-utils";
import { isSuperAdmin } from "@/lib/authz";
import { GetAuditLogsSchema } from "@/lib/schemas";
import { AuditAction, AuditModule, type UserRole } from "@prisma/client";
import {
  GetAuditLogsUseCase,
  RunLogsMaintenanceUseCase,
} from "@/use-cases/audit";
export async function getAuditLogs(
  tenantId?: string,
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
    throw new Error('Unauthorized');  if (!session?.user?.id || !session?.user?.tenantId) {
    throw new Error("Unauthorized");
  }

  const role = session.user.role as UserRole | undefined;
  const superAdmin = isSuperAdmin(session.user);
  const canReadAudit = Boolean(role && (isAdmin(role) || isManager(role))) || superAdmin;
  if (!canReadAudit) {
    throw new Error('Unauthorized');
  }

  // Only SUPER_ADMIN can inspect logs across tenants; tenant ADMIN/MANAGER are locked to their own tenantId
  if (!superAdmin && session.user.tenantId !== tenantId) {
    throw new Error('Unauthorized');
  }

  const pagination = AuditPaginationSchema.parse({ limit, offset });

  try {
    return await GetAuditLogsUseCase.execute(
      tenantId,
      pagination.limit,
      pagination.offset,
      filters  if (!superAdmin && (!role || (!isAdmin(role) && !isManager(role)))) {
    throw new Error("Unauthorized");
  }

  const parsed = GetAuditLogsSchema.parse({
    tenantId,
    limit,
    offset,
    filters,
  });

  const effectiveTenantId =
    superAdmin && parsed.tenantId ? parsed.tenantId : session.user.tenantId;

  try {
    return await GetAuditLogsUseCase.execute(
      effectiveTenantId,
      parsed.limit,
      parsed.offset,
      parsed.filters
    );
  } catch (error) {
    console.error('Failed to fetch audit logs:', error);
    return { logs: [], total: 0 };
  }
}

export async function runLogsMaintenance() {
  const session = await auth();
  const role = session?.user?.role as UserRole | undefined;
  if (!session?.user?.id || (!isSuperAdmin(session.user) && (!role || !isAdmin(role)))) {
    return { success: false, message: 'Unauthorized' };
  }

  const rateLimit = await checkActionRateLimit(session.user.id, 'logs-maintenance', 3, 300);
  if (!rateLimit.success) {
    return { success: false, message: 'Demasiadas solicitudes de mantenimiento.' };
  }  if (!session?.user || !isSuperAdmin(session.user)) {
    return { success: false, message: 'Unauthorized' };
  }

  try {
    return await RunLogsMaintenanceUseCase.execute();
  } catch {
    return { success: false, message: 'Failed to run maintenance' };
  }
}
