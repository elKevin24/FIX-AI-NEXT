import 'server-only';
import { PrismaClient } from '@prisma/client';
import { prisma } from './prisma';

/**
 * Executes an explicit system-level operation (auth, crons, health/ready, SUPER_ADMIN,
 * or verified public lookup) using the base PrismaClient.
 *
 * Prepared for Phase 5 RLS enforcement with a dedicated non-owner `app_user` role:
 * enabling `SET LOCAL app.bypass_rls = 'on'` only inside this audited boundary.
 */
export async function runWithSystemContext<T>(
  operation: (db: PrismaClient) => Promise<T>
): Promise<T> {
  return operation(prisma);
}
