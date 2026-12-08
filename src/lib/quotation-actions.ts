'use server';

/**
 * Quotation Server Actions (Thin Controller)
 * Delegating domain logic and workflows to QuotationUseCases.
 */

import { requireTenantSession, assertPermission } from '@/lib/auth-context';
import { AuthorizationError, hasPermission } from '@/lib/auth-utils';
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
    return { success: true, data: quotation };
}

/**
 * Get all quotations with filters
 */
    await assertPermission(userRole, 'canManageQuotations', 'No tienes permiso para actualizar cotizaciones expiradas');

    const result = await MarkExpiredQuotationsUseCase.execute(db);

    if (result.expiredCount > 0) {
        revalidatePath('/dashboard/pos/quotations');
    }

    return result;
}
