import 'server-only';
import { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from './prisma';

function shouldEnforcePhysicalRls(explicit?: boolean): boolean {
  if (explicit) return true;
  if (process.env['ENABLE_PHYSICAL_RLS'] === 'true') return true;
  return process.env['NODE_ENV'] !== 'test' && process.env['VITEST'] !== 'true';
}

/**
 * Executes an explicit system-level operation (auth, crons, health/ready, SUPER_ADMIN,
 * or verified public lookup) using the base PrismaClient.
 *
 * Sets `SET LOCAL app.bypass_rls = 'on'` inside a transaction for non-owner `app_user` roles
 * in production/staging or when `ENABLE_PHYSICAL_RLS=true` / `options.enforceRlsBypass` is set.
 */
export async function runWithSystemContext<T>(
  operation: (db: PrismaClient) => Promise<T>,
  options?: { enforceRlsBypass?: boolean }
): Promise<T> {
  if (!shouldEnforcePhysicalRls(options?.enforceRlsBypass)) {
    return operation(prisma);
  }

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.bypass_rls', 'on', true), set_config('app.current_tenant_id', '', true)`;
    return operation(tx as unknown as PrismaClient);
  });
}

/**
 * Executes a tenant-scoped transaction with physical PostgreSQL/Neon RLS GUC
 * (`app.current_tenant_id`) bound to the local transaction scope (#88).
 */
export async function runWithTenantRlsContext<T>(
  tenantId: string,
  operation: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  if (!tenantId || !/^[0-9a-fA-F-]{36}$/.test(tenantId)) {
    throw new Error('Invalid tenantId for physical RLS context');
  }

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantId}, true), set_config('app.bypass_rls', 'off', true)`;
    return operation(tx);
  });
}
