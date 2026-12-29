'use server';

/**
 * POS Server Actions (Thin Controller)
 * Delegating domain transactions and calculations to POSUseCases.
 */

import { requireTenantSession, assertPermission } from '@/lib/auth-context';
import { AuthorizationError, hasPermission } from '@/lib/auth-utils';
import { serializeDecimal } from '@/lib/utils';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getTaxRate } from './tenant-settings-actions';
import { CreatePOSSaleSchema, uuidField } from '@/lib/schemas';
import {
  POSCartItem,
  POSPaymentItem,
  CreatePOSSaleData,
  POSSaleFilters,
  POSSalePaginatedFilters,
  CreatePOSSaleUseCase,
  VoidPOSSaleUseCase,
  GetPOSSalesUseCase,
  GetPOSSalesPaginatedUseCase,
  GetPartsForPOSUseCase,
  GetCustomersForPOSUseCase,
  GetPOSSalesStatsUseCase,
} from '@/use-cases/pos';

export type { POSCartItem, POSPaymentItem, CreatePOSSaleData, POSSaleFilters, POSSalePaginatedFilters };

function revalidatePOSPaths() {
  revalidatePath('/dashboard/pos');
  revalidatePath('/dashboard/pos/history');
  revalidatePath('/dashboard/parts');
}

function assertPOSReadAccess(userRole: string): void {
  if (
    !hasPermission(userRole, 'canCreatePOSSale') &&
    !hasPermission(userRole, 'canVoidPOSSale') &&
    !hasPermission(userRole, 'canManageQuotations')
  ) {
    throw new AuthorizationError('No tienes permiso para consultar información de punto de venta');
  }
}

/**
 * Returns parts with available stock for the POS product picker.
 */
export async function getPartsForPOS(search?: string) {
  const { userRole, db } = await requireTenantSession();
  assertPOSReadAccess(userRole);
  return await GetPartsForPOSUseCase.execute(search, db);
}

const VoidPOSSaleSchema = z.object({
  saleId: uuidField('ID de venta inválido'),
  reason: z.string({ error: 'Debe proporcionar una razón para anular la venta' })
    .trim()
    .min(1, 'Debe proporcionar una razón para anular la venta')
    .max(500, 'La razón es demasiado larga'),
});

/**
 * Creates a POS sale with atomically validated stock and mixed-payment support.
 */
export async function createPOSSale(rawData: CreatePOSSaleData) {
  const { tenantId, userId, userRole, db } = await requireTenantSession();
  await assertPermission(userRole, 'canCreatePOSSale', 'No tienes permiso para realizar ventas');

  const validatedFields = CreatePOSSaleSchema.safeParse(rawData);
  if (!validatedFields.success) {
    throw new Error(`Datos inválidos: ${validatedFields.error.issues[0]?.message ?? 'Datos inválidos'}`);
  }

  const taxRate = await getTaxRate();
  const sale = await CreatePOSSaleUseCase.execute(
    validatedFields.data,
    taxRate,
    tenantId,
    userId,
    db
  );

  revalidatePOSPaths();
  revalidatePath('/dashboard/cash-register');
  return serializeDecimal(sale);
}

/**
 * Voids a completed POS sale. Stock is restored by the DB trigger
 * `trg_restore_stock_on_void`. Cash refunds are recorded in the cash register.
 */
export async function voidPOSSale(saleId: string, reason: string) {
  const { tenantId, userId, userRole, db } = await requireTenantSession();
  await assertPermission(userRole, 'canVoidPOSSale', 'No tienes permiso para anular ventas');

  const validatedFields = VoidPOSSaleSchema.safeParse({ saleId, reason });
  if (!validatedFields.success) {
    throw new Error(`Datos inválidos: ${validatedFields.error.issues[0]?.message ?? 'Datos inválidos'}`);
  }

  const result = await VoidPOSSaleUseCase.execute(
    validatedFields.data.saleId,
    validatedFields.data.reason,
    tenantId,
    userId,
    db
  );

  revalidatePOSPaths();
  revalidatePath('/dashboard/cash-register');
  return serializeDecimal(result);
}

/**
 * Returns POS sales with optional filters applied.
 */
export async function getPOSSales(filters?: POSSaleFilters) {
  const { tenantId, userRole, db } = await requireTenantSession();
  assertPOSReadAccess(userRole);
  return serializeDecimal(await GetPOSSalesUseCase.execute(filters, tenantId, db));
}

/**
 * Returns paginated and server-sorted POS sales with optional filters applied.
 */
export async function getPOSSalesPaginated(filters?: POSSalePaginatedFilters) {
  const { tenantId, userRole, db } = await requireTenantSession();
  assertPOSReadAccess(userRole);
  return serializeDecimal(await GetPOSSalesPaginatedUseCase.execute(filters, tenantId, db));
}

/**
 * Returns customers for the POS customer selector (max 20 results).
 */
export async function getCustomersForPOS(search?: string) {
  const { tenantId, userRole, db } = await requireTenantSession();
  assertPOSReadAccess(userRole);
  return await GetCustomersForPOSUseCase.execute(search, tenantId, db);
}

/**
 * Returns aggregated POS sales statistics for a time range.
 */
export async function getPOSSalesStats(from?: Date, to?: Date) {
  const { tenantId, userRole, db } = await requireTenantSession();
  assertPOSReadAccess(userRole);
  return await GetPOSSalesStatsUseCase.execute(from, to, tenantId, db);
}
