'use server';

/**
 * Quotation Server Actions (Thin Controller)
 * Delegating domain logic and workflows to QuotationUseCases.
 */

import { requireTenantSession, assertPermission } from '@/lib/auth-context';
import { AuthorizationError, hasPermission } from '@/lib/auth-utils';
import { serializeDecimal } from '@/lib/utils';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { QuotationStatus } from '@prisma/client';
import { getTaxRate } from './tenant-settings-actions';
import {
    CreateQuotationSchema,
    ConvertToSaleSchema,
    GetQuotationByIdSchema,
    UpdateQuotationStatusSchema,
    DuplicateQuotationSchema,
    DeleteQuotationSchema,
    QuotationListItem,
    QuotationListFilters,
    QuotationPaginatedFilters,
    PaginatedQuotationsResult,
    CreateQuotationUseCase,
    GetQuotationsUseCase,
    GetQuotationsPaginatedUseCase,
    GetQuotationByIdUseCase,
    UpdateQuotationStatusUseCase,
    ConvertQuotationToSaleUseCase,
    DuplicateQuotationUseCase,
    DeleteQuotationUseCase,
    GetQuotationStatsUseCase,
    MarkExpiredQuotationsUseCase,
} from '@/use-cases/quotations';

export type {
    QuotationListItem,
    QuotationListFilters,
    QuotationPaginatedFilters,
    PaginatedQuotationsResult,
};

function assertQuotationReadAccess(userRole: string): void {
    if (
        !hasPermission(userRole, 'canManageQuotations') &&
        !hasPermission(userRole, 'canConvertQuotationToSale')
    ) {
        throw new AuthorizationError('No tienes permiso para consultar cotizaciones');
    }
}

/**
 * Create a new quotation
 */
export async function createQuotation(data: z.infer<typeof CreateQuotationSchema>) {
    const { tenantId, userId, userRole, db } = await requireTenantSession();
    await assertPermission(userRole, 'canManageQuotations', 'No tienes permiso para crear cotizaciones');

    const validated = CreateQuotationSchema.safeParse(data);
    if (!validated.success) {
        throw new Error(`Datos inválidos: ${validated.error.issues[0]?.message ?? 'Datos inválidos'}`);
    }

    const taxRate = validated.data.taxRate ?? await getTaxRate();

    const quotation = await CreateQuotationUseCase.execute(
        validated.data,
        taxRate,
        tenantId,
        userId,
        db
    );

    revalidatePath('/dashboard/pos/quotations');
    return { success: true, data: serializeDecimal(quotation) };
}

/**
 * Get all quotations with filters
 */
export async function getQuotations(filters?: QuotationListFilters) {
    const { userRole, db } = await requireTenantSession();
    assertQuotationReadAccess(userRole);
    return await GetQuotationsUseCase.execute(filters, db);
}

/**
 * Get paginated and server-sorted quotations with filters
 */
export async function getQuotationsPaginated(filters?: QuotationPaginatedFilters) {
    const { userRole, db } = await requireTenantSession();
    assertQuotationReadAccess(userRole);
    return await GetQuotationsPaginatedUseCase.execute(filters, db);
}

/**
 * Get a single quotation by ID with all details
 */
export async function getQuotationById(id: string) {
    const { userRole, db } = await requireTenantSession();
    assertQuotationReadAccess(userRole);

    const validated = GetQuotationByIdSchema.safeParse({ id });
    if (!validated.success) {
        throw new Error(`Datos inválidos: ${validated.error.issues[0]?.message ?? 'Datos inválidos'}`);
    }
    return serializeDecimal(await GetQuotationByIdUseCase.execute(validated.data.id, db));
}

/**
 * Update quotation status
 */
export async function updateQuotationStatus(id: string, status: QuotationStatus) {
    const { userRole, db } = await requireTenantSession();
    await assertPermission(userRole, 'canManageQuotations', 'No tienes permiso para actualizar cotizaciones');

    const validated = UpdateQuotationStatusSchema.safeParse({ id, status });
    if (!validated.success) {
        throw new Error(`Datos inválidos: ${validated.error.issues[0]?.message ?? 'Datos inválidos'}`);
    }

    const updated = await UpdateQuotationStatusUseCase.execute(
        validated.data.id,
        validated.data.status,
        db
    );

    revalidatePath('/dashboard/pos/quotations');
    return { success: true, data: serializeDecimal(updated) };
}

/**
 * Convert quotation to POS sale
 */
export async function convertQuotationToSale(data: z.infer<typeof ConvertToSaleSchema>) {
    const { tenantId, userId, userRole, db } = await requireTenantSession();
    await assertPermission(userRole, 'canConvertQuotationToSale', 'No tienes permiso para convertir cotizaciones en ventas');

    const validated = ConvertToSaleSchema.safeParse(data);
    if (!validated.success) {
        throw new Error(`Datos inválidos: ${validated.error.issues[0]?.message ?? 'Datos inválidos'}`);
    }

    const sale = await ConvertQuotationToSaleUseCase.execute(
        validated.data,
        tenantId,
        userId,
        db
    );

    revalidatePath('/dashboard/pos/quotations');
    revalidatePath('/dashboard/pos/history');
    revalidatePath('/dashboard/parts');
    revalidatePath('/dashboard/cash-register');
    return { success: true, data: serializeDecimal(sale) };
}

/**
 * Duplicate a quotation
 */
export async function duplicateQuotation(id: string) {
    const { tenantId, userId, userRole, db } = await requireTenantSession();
    await assertPermission(userRole, 'canManageQuotations', 'No tienes permiso para duplicar cotizaciones');

    const validated = DuplicateQuotationSchema.safeParse({ id });
    if (!validated.success) {
        throw new Error(`Datos inválidos: ${validated.error.issues[0]?.message ?? 'Datos inválidos'}`);
    }

    const duplicate = await DuplicateQuotationUseCase.execute(
        validated.data.id,
        tenantId,
        userId,
        db
    );

    revalidatePath('/dashboard/pos/quotations');
    return { success: true, data: serializeDecimal(duplicate) };
}

/**
 * Delete a quotation (only drafts)
 */
export async function deleteQuotation(id: string) {
    const { userRole, db } = await requireTenantSession();
    await assertPermission(userRole, 'canDeleteQuotations', 'No tienes permiso para eliminar cotizaciones');

    const validated = DeleteQuotationSchema.safeParse({ id });
    if (!validated.success) {
        throw new Error(`Datos inválidos: ${validated.error.issues[0]?.message ?? 'Datos inválidos'}`);
    }

    const result = await DeleteQuotationUseCase.execute(validated.data.id, db);

    revalidatePath('/dashboard/pos/quotations');
    return result;
}

/**
 * Get quotation stats
 */
export async function getQuotationStats() {
    const { userRole, db } = await requireTenantSession();
    assertQuotationReadAccess(userRole);
    return await GetQuotationStatsUseCase.execute(db);
}

/**
 * Mark expired quotations
 */
export async function markExpiredQuotations() {
    const { userRole, db } = await requireTenantSession();
    await assertPermission(userRole, 'canManageQuotations', 'No tienes permiso para actualizar cotizaciones expiradas');

    const result = await MarkExpiredQuotationsUseCase.execute(db);

    if (result.expiredCount > 0) {
        revalidatePath('/dashboard/pos/quotations');
    }

    return result;
}
