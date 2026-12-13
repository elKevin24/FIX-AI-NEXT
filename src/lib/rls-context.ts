import 'server-only';
import type { Prisma, PrismaClient } from '@prisma/client';

/**
 * Contexto transaccional para el RLS físico de PostgreSQL/Neon (#88).
 *
 * Las políticas RLS (migración 20261209063000_ola6_neon_rls_policies) leen
 * `app.current_tenant_id` y `app.bypass_rls` con current_setting(..., true).
 * Para que el aislamiento físico funcione cuando la app se conecta con el rol
 * no-owner `app_user`, cada operación debe ejecutarse dentro de una transacción
 * donde se fije ese contexto con set_config(..., is_local = true) (= SET LOCAL).
 *
 * Patrón de uso en un request autenticado:
 *
 *   const result = await withTenantRlsContext(db, tenantId, async (tx) => {
 *     return tx.ticket.findMany({ ... });
 *   });
 *
 * y en procesos de sistema (cron, seeds, lookups de auth):
 *
 *   const result = await withSystemRlsContext(db, async (tx) => { ... });
 *
 * Con el rol owner actual (Neon `neondb_owner`) las políticas son permisivas,
 * así que estos helpers son inocuos hasta que se aprovisione `app_user`.
 */

interface RlsRawClient {
  $executeRaw(query: TemplateStringsArray, ...values: unknown[]): Promise<number>;
}

type TransactionalClient = Pick<PrismaClient, '$transaction'>;

/** Fija el tenant actual para el resto de la transacción (SET LOCAL). */
export async function setTenantRlsContext(
  tx: RlsRawClient,
  tenantId: string
): Promise<void> {
  await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantId}, true)`;
}

/** Marca la transacción como contexto de sistema (cron, auth, seeds). */
export async function setSystemRlsContext(tx: RlsRawClient): Promise<void> {
  await tx.$executeRaw`SELECT set_config('app.bypass_rls', 'on', true)`;
}

/** Ejecuta `fn` dentro de una transacción con app.current_tenant_id fijado. */
export async function withTenantRlsContext<T>(
  db: TransactionalClient,
  tenantId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  if (!tenantId) {
    throw new Error('tenantId es requerido para el contexto RLS');
  }
  return db.$transaction(async (tx) => {
    await setTenantRlsContext(tx, tenantId);
    return fn(tx);
  });
}

/** Ejecuta `fn` dentro de una transacción con app.bypass_rls habilitado. */
export async function withSystemRlsContext<T>(
  db: TransactionalClient,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  return db.$transaction(async (tx) => {
    await setSystemRlsContext(tx);
    return fn(tx);
  });
}
