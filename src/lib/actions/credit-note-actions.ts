'use server';

/**
 * Credit Note Server Actions (Thin Controller)
 * Delegating domain operations to CreditNoteUseCases.
 */

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { CreditNoteStatus } from '@prisma/client';

import { requireTenantSession, assertPermission } from '@/lib/auth-context';
import { AuthorizationError, hasPermission } from '@/lib/auth-utils';
import { serializeDecimal } from '@/lib/utils';
import { getTenantSettingsForDocuments } from './tenant-settings-actions';
import {
    CreateCreditNoteSchema,
    ProcessRefundSchema,
    GetPOSSaleForReturnSchema,
    GetCreditNoteByIdSchema,
    GetCreditNoteForPrintSchema,
    CancelCreditNoteSchema,
    CreditNoteListItem,
    PaginatedCreditNotesResult,
    GetPOSSaleForReturnUseCase,
    CreateCreditNoteUseCase,
    GetCreditNotesUseCase,
    GetCreditNotesPaginatedUseCase,
    GetCreditNoteByIdUseCase,
    ProcessRefundUseCase,
    CancelCreditNoteUseCase,
    GetCreditNoteStatsUseCase,
    SearchSalesForReturnUseCase,
} from '@/use-cases/credit-notes';

export type { CreditNoteListItem, PaginatedCreditNotesResult };

function assertCreditNoteReadAccess(userRole: string): void {
    if (
        !hasPermission(userRole, 'canCreateCreditNotes') &&
        !hasPermission(userRole, 'canProcessRefunds') &&
        !hasPermission(userRole, 'canCancelCreditNotes')
    ) {
        throw new AuthorizationError('No tienes permiso para consultar notas de crédito');
    }
}

/**
 * Get a POS sale with its items for creating a credit note
 */
export async function getPOSSaleForReturn(saleId: string) {
    const { userRole, db } = await requireTenantSession();
    assertCreditNoteReadAccess(userRole);

    const validated = GetPOSSaleForReturnSchema.safeParse({ saleId });
    if (!validated.success) {
        throw new Error(`Datos inválidos: ${validated.error.issues[0]?.message ?? 'Datos inválidos'}`);
    }
    return serializeDecimal(await GetPOSSaleForReturnUseCase.execute(validated.data.saleId, db));
}

/**
 * Create a new credit note (return/refund)
 */
export async function createCreditNote(data: z.infer<typeof CreateCreditNoteSchema>) {
    const { tenantId, userId, userRole, db } = await requireTenantSession();

    await assertPermission(userRole, 'canCreateCreditNotes', 'No tienes permiso para crear notas de crédito');

    const validated = CreateCreditNoteSchema.safeParse(data);
    if (!validated.success) {
        throw new Error(`Datos inválidos: ${validated.error.issues[0]?.message ?? 'Datos inválidos'}`);
    }

    const creditNote = await CreateCreditNoteUseCase.execute(
        validated.data,
        tenantId,
        userId,
        db
    );

    revalidatePath('/dashboard/pos/returns');
    revalidatePath('/dashboard/pos/history');
    revalidatePath('/dashboard/parts');
    return { success: true, data: serializeDecimal(creditNote) };
}

/**
 * Get all credit notes with filters
 */
export async function getCreditNotes(filters?: {
    status?: CreditNoteStatus;
    search?: string;
    startDate?: Date;
    endDate?: Date;
}) {
    const { userRole, db } = await requireTenantSession();
    assertCreditNoteReadAccess(userRole);
    return await GetCreditNotesUseCase.execute(filters, db);
}

/**
 * Get credit notes with server-side pagination and filters
 */
export async function getCreditNotesPaginated(filters?: {
    status?: CreditNoteStatus;
    search?: string;
    startDate?: Date;
    endDate?: Date;
    page?: number;
    pageSize?: number;
}) {
    const { userRole, db } = await requireTenantSession();
    assertCreditNoteReadAccess(userRole);
    return await GetCreditNotesPaginatedUseCase.execute(filters, db);
}

/**
 * Get a single credit note by ID with all details
 */
export async function getCreditNoteById(id: string) {
    const { userRole, db } = await requireTenantSession();
    assertCreditNoteReadAccess(userRole);

    const validated = GetCreditNoteByIdSchema.safeParse({ id });
    if (!validated.success) {
        throw new Error(`Datos inválidos: ${validated.error.issues[0]?.message ?? 'Datos inválidos'}`);
    }
    return serializeDecimal(await GetCreditNoteByIdUseCase.execute(validated.data.id, db));
}

/**
 * Process refund for a credit note
 */
export async function processRefund(data: z.infer<typeof ProcessRefundSchema>) {
    const { userId, userRole, db } = await requireTenantSession();

    await assertPermission(userRole, 'canProcessRefunds', 'No tienes permiso para procesar reembolsos');

    const validated = ProcessRefundSchema.safeParse(data);
    if (!validated.success) {
        throw new Error(`Datos inválidos: ${validated.error.issues[0]?.message ?? 'Datos inválidos'}`);
    }

    const updated = await ProcessRefundUseCase.execute(validated.data, userId, db);

    revalidatePath('/dashboard/pos/returns');
    if (validated.data.refundMethod === 'CASH') {
        revalidatePath('/dashboard/cash-register');
    }
    return { success: true, data: serializeDecimal(updated) };
}

/**
 * Cancel a credit note (only pending ones)
 */
export async function cancelCreditNote(id: string, reason: string) {

    const { tenantId, userRole, db } = await requireTenantSession();
    await assertPermission(userRole, 'canCancelCreditNotes', 'No tienes permiso para cancelar notas de crédito');

    const validated = CancelCreditNoteSchema.safeParse({ id, reason });
    if (!validated.success) {
        throw new Error(`Datos inválidos: ${validated.error.issues[0]?.message ?? 'Datos inválidos'}`);
    }

    const result = await CancelCreditNoteUseCase.execute(
        validated.data.id,
        validated.data.reason,
        tenantId,
        db
    );

    revalidatePath('/dashboard/pos/returns');
    revalidatePath('/dashboard/pos/history');
    return result;
}

/**
 * Get credit note stats
 */
export async function getCreditNoteStats() {
    const { userRole, db } = await requireTenantSession();
    assertCreditNoteReadAccess(userRole);
    return await GetCreditNoteStatsUseCase.execute(db);
}

/**
 * Search POS sales for returns
 */
export async function searchSalesForReturn(search: string) {
    const { userRole, db } = await requireTenantSession();
    assertCreditNoteReadAccess(userRole);

    try {
        return await SearchSalesForReturnUseCase.execute(search, db);
    } catch {
        return [];
    }
}

/**
 * Get data for credit note PDF/print
 */
export async function getCreditNoteForPrint(id: string) {
    const { userRole } = await requireTenantSession();
    assertCreditNoteReadAccess(userRole);

    const validated = GetCreditNoteForPrintSchema.safeParse({ id });
    if (!validated.success) {
        throw new Error(`Datos inválidos: ${validated.error.issues[0]?.message ?? 'Datos inválidos'}`);
    }

    const creditNote = await getCreditNoteById(validated.data.id);
    const settings = await getTenantSettingsForDocuments();

    return {
        creditNote,
        business: settings,
    };
}
