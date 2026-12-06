'use server';

/**
 * Quotation Server Actions (Thin Controller)
 * Delegating domain logic and workflows to QuotationUseCases.
 */

import { requireTenantSession, assertNotViewer } from '@/lib/auth-context';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { QuotationStatus } from '@prisma/client';
import { getTaxRate } from './tenant-settings-actions';
import {
    CreateQuotationSchema,
    ConvertToSaleSchema,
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

/**
 * Create a new quotation
 */
export async function createQuotation(data: z.infer<typeof CreateQuotationSchema>) {
    const { tenantId, userId, userRole, db } = await requireTenantSession();
    await assertNotViewer(userRole, 'crear cotizaciones');

    const validated = CreateQuotationSchema.parse(data);
    const taxRate = validated.taxRate ?? await getTaxRate();

    const quotation = await CreateQuotationUseCase.execute(
        validated,
        taxRate,
        tenantId,
        userId,
        db
    );

    revalidatePath('/dashboard/pos/quotations');
    return { success: true, data: quotation };
}

/**
 * Get all quotations with filters
 */
export async function getQuotations(filters?: QuotationListFilters) {
    const { db } = await requireTenantSession();
    return await GetQuotationsUseCase.execute(filters, db);
}

/**
 * Get paginated and server-sorted quotations with filters
 */
export async function getQuotationsPaginated(filters?: QuotationPaginatedFilters) {
    const { db } = await requireTenantSession();
    return await GetQuotationsPaginatedUseCase.execute(filters, db);
}

/**
 * Get a single quotation by ID with all details
 */
export async function getQuotationById(id: string) {
    const { db } = await requireTenantSession();
    return await GetQuotationByIdUseCase.execute(id, db);
}

/**
 * Update quotation status
 */
export async function updateQuotationStatus(id: string, status: QuotationStatus) {
    const { userRole, db } = await requireTenantSession();
    await assertNotViewer(userRole, 'actualizar cotizaciones');
    const validId = z.string().trim().min(1, 'ID requerido').parse(id);
    const validStatus = z.nativeEnum(QuotationStatus).parse(status);
    const updated = await UpdateQuotationStatusUseCase.execute(validId, validStatus, db);

    revalidatePath('/dashboard/pos/quotations');
    return { success: true, data: updated };
}

/**
 * Convert quotation to POS sale
 */
export async function convertQuotationToSale(data: z.infer<typeof ConvertToSaleSchema>) {
    const { tenantId, userId, userRole, db } = await requireTenantSession();
    await assertNotViewer(userRole, 'convertir cotizaciones en ventas');
    const validated = ConvertToSaleSchema.parse(data);

    const sale = await ConvertQuotationToSaleUseCase.execute(
        validated,
        tenantId,
        userId,
        db
    );

    revalidatePath('/dashboard/pos/quotations');
    revalidatePath('/dashboard/pos/history');
    return { success: true, data: sale };
}

/**
 * Duplicate a quotation
 */
export async function duplicateQuotation(id: string) {
    const { tenantId, userId, userRole, db } = await requireTenantSession();
    await assertNotViewer(userRole, 'duplicar cotizaciones');
    const validId = z.string().trim().min(1, 'ID requerido').parse(id);
    const duplicate = await DuplicateQuotationUseCase.execute(validId, tenantId, userId, db);

    revalidatePath('/dashboard/pos/quotations');
    return { success: true, data: duplicate };
}

/**
 * Delete a quotation (only drafts)
 */
export async function deleteQuotation(id: string) {
    const { userRole, db } = await requireTenantSession();
    await assertNotViewer(userRole, 'eliminar cotizaciones');
    const validId = z.string().trim().min(1, 'ID requerido').parse(id);
    const result = await DeleteQuotationUseCase.execute(validId, db);

    revalidatePath('/dashboard/pos/quotations');
    return result;
}

/**
 * Get quotation stats
 */
export async function getQuotationStats() {
    const { db } = await requireTenantSession();
    return await GetQuotationStatsUseCase.execute(db);
}

/**
 * Mark expired quotations
 */
export async function markExpiredQuotations() {
    const { userRole, db } = await requireTenantSession();
    await assertNotViewer(userRole, 'actualizar cotizaciones expiradas');
    const result = await MarkExpiredQuotationsUseCase.execute(db);

    if (result.expiredCount > 0) {
        revalidatePath('/dashboard/pos/quotations');
    }

    return result;
}
