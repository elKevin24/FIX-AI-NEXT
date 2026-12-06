'use server';

/**
 * Audit Server Actions (Thin Controller)
 * Delegating audit log queries and maintenance to AuditUseCases.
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
  if (!session?.user?.id || !session?.user?.tenantId) {
    throw new Error("Unauthorized");
  }

  const role = session.user.role as UserRole | undefined;
  const superAdmin = isSuperAdmin(session.user);
  if (!superAdmin && (!role || (!isAdmin(role) && !isManager(role)))) {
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
    console.error("Failed to fetch audit logs:", error);
    return { logs: [], total: 0 };
  }
}

export async function runLogsMaintenance() {
  const session = await auth();
  if (!session?.user || !isSuperAdmin(session.user)) {
    return { success: false, message: 'Unauthorized' };
  }

  try {
    return await RunLogsMaintenanceUseCase.execute();
  } catch {
    return { success: false, message: 'Failed to run maintenance' };
  }
}
