import 'server-only';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { CreditNoteStatus, Prisma } from '@prisma/client';
import { z } from 'zod';
import { reserveInventoryForTenant, restoreInventoryForTenant } from '@/lib/inventory-atomic';
import { getNextAtomicSequence } from '@/lib/document-sequences';
import {
    CreateCreditNoteSchema,
    ProcessRefundSchema,
    CreditNoteListItem,
} from './types';

type TenantDb = ReturnType<typeof getTenantPrisma>;

const round2 = (value: number): number => Math.round((value + 1e-9) * 100) / 100;

export async function generateCreditNoteNumber(db: TenantDb, tenantId?: string): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `NC-${year}-`;

    const fallback = async () => {
        const lastNote = await db.creditNote.findFirst({
            where: {
                creditNoteNumber: { startsWith: prefix }
            },
            orderBy: { creditNoteNumber: 'desc' },
            select: { creditNoteNumber: true }
        });

        let nextNumber = 1;
        if (lastNote?.creditNoteNumber) {
            const lastNum = parseInt(lastNote.creditNoteNumber.replace(prefix, ''), 10);
            if (!isNaN(lastNum)) {
                nextNumber = lastNum + 1;
            }
        }
        return nextNumber;
    };

    const nextNumber = tenantId
        ? await getNextAtomicSequence(db, 'credit_note', tenantId, year, fallback)
        : await fallback();

    return `${prefix}${nextNumber.toString().padStart(5, '0')}`;
}

export class GetPOSSaleForReturnUseCase {
    static async execute(saleId: string, db: TenantDb) {
        const sale = await db.pOSSale.findUnique({
            where: { id: saleId },
            include: {
                customer: { select: { id: true, name: true, email: true, phone: true } },
                items: {
                    include: {
                        part: { select: { id: true, name: true, sku: true, price: true } },
                    },
                },
                payments: true,
                creditNotes: {
                    include: {
                        items: true,
                    },
                },
            },
        });

        if (!sale) {
            throw new Error('Venta no encontrada');
        }

        if (sale.status === 'VOIDED') {
            throw new Error('No se puede crear una nota de crédito para una venta anulada');
        }

        // Calculate already returned quantities
        const returnedQuantities = new Map<string, number>();
        for (const creditNote of sale.creditNotes) {
            if (creditNote.status !== 'CANCELLED') {
                for (const item of creditNote.items) {
                    returnedQuantities.set(item.partId, (returnedQuantities.get(item.partId) ?? 0) + item.quantity);
                }
            }
        }

        return {
            ...sale,
            subtotal: Number(sale.subtotal),
            discountAmount: Number(sale.discountAmount),
            taxRate: Number(sale.taxRate),
            taxAmount: Number(sale.taxAmount),
            total: Number(sale.total),
            items: sale.items.map((item: typeof sale.items[number]) => {
                const returnedQty = returnedQuantities.get(item.partId) ?? 0;
                return {
                    ...item,
                    unitPrice: Number(item.unitPrice),
                    discount: Number(item.discount),
                    returnedQuantity: returnedQty,
                    availableForReturn: item.quantity - returnedQty,
                    part: {
                        ...item.part,
                        price: Number(item.part.price),
                    },
                };
            }),
            payments: sale.payments.map((p: typeof sale.payments[number]) => ({
                ...p,
                amount: Number(p.amount),
            })),
        };
    }
}

export class CreateCreditNoteUseCase {
    static async execute(
        validated: z.infer<typeof CreateCreditNoteSchema>,
        tenantId: string,
        userId: string,
        db: TenantDb
    ) {
        // Everything runs in ONE serializable transaction: validation of returnable quantities,
        // credit note creation, stock restoration and sale status. This prevents partial writes
        // and concurrent over-returns of the same sale.
        // NOTE: use findFirst (not findUnique) inside tx — the tenant extension's findUnique
        // override queries the global client and would escape the transaction.
        return await db.$transaction(
            async (tx: Prisma.TransactionClient) => {
                const sale = await tx.pOSSale.findFirst({
                    where: { id: validated.posSaleId, tenantId },
                    include: {
                        items: true,
                        creditNotes: {
                            where: { status: { not: 'CANCELLED' } },
                            include: { items: true },
                        },
                    },
                });

                if (!sale) {
                    throw new Error('Venta original no encontrada');
                }

                if (sale.status === 'VOIDED') {
                    throw new Error('No se puede crear una nota de crédito para una venta anulada');
                }

                // Calculate already returned quantities
                const returnedQuantities = new Map<string, number>();
                for (const creditNote of sale.creditNotes) {
                    for (const item of creditNote.items) {
                        returnedQuantities.set(item.partId, (returnedQuantities.get(item.partId) ?? 0) + item.quantity);
                    }
                }

                // Calculate totals using DB unit prices (ignoring client-supplied unitPrice)
                const taxRate = Number(sale.taxRate);
                let grossSubtotal = 0;

                const itemsWithCalcs: Array<{
                    partId: string;
                    quantity: number;
                    unitPrice: number;
                    reason: string | null;
                }> = [];

                for (const item of validated.items) {
                    const saleItem = sale.items.find((si: typeof sale.items[number]) => si.partId === item.partId);
                    if (!saleItem) {
                        throw new Error(`El producto ${item.partId} no está en la venta original`);
                    }

                    const alreadyReturned = returnedQuantities.get(item.partId) ?? 0;
                    const availableForReturn = saleItem.quantity - alreadyReturned;

                    if (item.quantity > availableForReturn) {
                        throw new Error(`Cantidad a devolver excede lo disponible. Disponible: ${availableForReturn}`);
                    }

                    returnedQuantities.set(item.partId, alreadyReturned + item.quantity);

                    const dbUnitPrice = Number(saleItem.unitPrice);
                    const itemSubtotal = dbUnitPrice * item.quantity;
                    grossSubtotal += itemSubtotal;

                    itemsWithCalcs.push({
                        partId: item.partId,
                        quantity: item.quantity,
                        unitPrice: dbUnitPrice,
                        reason: item.reason || null,
                    });
                }

                // Prorate sale-level discount proportionally to match POS subtotal/discount/tax/total
                const saleSubtotal = Number(sale.subtotal);
                const saleDiscount = Math.max(0, Number(sale.discountAmount));
                const discountRatio = saleSubtotal > 0 && saleDiscount > 0
                    ? Math.min(1, saleDiscount / saleSubtotal)
                    : 0;
                const proratedDiscount = grossSubtotal * discountRatio;

                let subtotal = round2(Math.max(0, grossSubtotal - proratedDiscount));
                let taxAmount = round2(subtotal * (taxRate / 100));
                let total = round2(subtotal + taxAmount);

                // Validate/cap against remaining refundable amount so total refunded never exceeds sale.total
                const alreadyRefundedTotal = sale.creditNotes.reduce(
                    (sum: number, cn: { total: unknown }) => sum + Number(cn.total),
                    0,
                );
                const saleTotal = Number(sale.total);
                const remainingRefundable = round2(Math.max(0, saleTotal - alreadyRefundedTotal));
                const allItemsReturned = sale.items.every(
                    (si: typeof sale.items[number]) => (returnedQuantities.get(si.partId) ?? 0) >= si.quantity,
                );

                if (allItemsReturned && remainingRefundable > 0) {
                    if (total !== remainingRefundable) {
                        total = remainingRefundable;
                        subtotal = taxRate > 0 ? round2(total / (1 + taxRate / 100)) : total;
                        taxAmount = round2(total - subtotal);
                    }
                } else if (total > remainingRefundable) {
                    throw new Error(
                        `El monto de la nota de crédito (${total.toFixed(2)}) excede el saldo reembolsable de la venta (${remainingRefundable.toFixed(2)})`,
                    );
                }

                const creditNoteNumber = await generateCreditNoteNumber(tx as unknown as TenantDb, tenantId);

                const creditNote = await tx.creditNote.create({
                    data: {
                        creditNoteNumber,
                        posSaleId: validated.posSaleId,
                        reason: validated.reason,
                        subtotal,
                        taxRate,
                        taxAmount,
                        total,
                        notes: validated.notes || null,
                        status: 'PENDING',
                        refundMethod: validated.refundMethod || null,
                        createdById: userId,
                        tenantId,
                        items: {
                            create: itemsWithCalcs,
                        },
                    },
                    include: {
                        items: { include: { part: true } },
                        posSale: { select: { id: true, saleNumber: true } },
                    },
                });

                // Restore stock for returned items atomically
                for (const item of itemsWithCalcs) {
                    await restoreInventoryForTenant(tx, tenantId, item.partId, item.quantity);
                }

                // Update sale status based on total returns
                const allCreditNotes = await tx.creditNote.findMany({
                    where: {
                        posSaleId: validated.posSaleId,
                        tenantId,
                        status: { not: 'CANCELLED' },
                    },
                    select: { total: true },
                });

                const totalReturned = round2(
                    allCreditNotes.reduce((sum: number, cn: { total: unknown }) => sum + Number(cn.total), 0),
                );
                const roundedSaleTotal = round2(saleTotal);

                let newSaleStatus = sale.status;
                if (Math.abs(totalReturned - roundedSaleTotal) < 0.01) {
                    newSaleStatus = 'FULLY_REFUNDED';
                } else if (totalReturned > 0) {
                    newSaleStatus = 'PARTIALLY_REFUNDED';
                }

                if (newSaleStatus !== sale.status) {
                    await tx.pOSSale.updateMany({
                        where: { id: validated.posSaleId, tenantId },
                        data: { status: newSaleStatus },
                    });
                }

                return creditNote;
            },
            { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
    }
}

export class GetCreditNotesUseCase {
    static async execute(
        filters: {
            status?: CreditNoteStatus;
            search?: string;
            startDate?: Date;
            endDate?: Date;
        } | undefined,
        db: TenantDb
    ): Promise<CreditNoteListItem[]> {
        const where: Record<string, unknown> = {};

        if (filters?.status) {
            where['status'] = filters.status;
        }

        if (filters?.search) {
            where['OR'] = [
                { creditNoteNumber: { contains: filters.search, mode: 'insensitive' } },
            ];
        }

        if (filters?.startDate || filters?.endDate) {
            where['createdAt'] = {} as Record<string, Date>;
            if (filters.startDate) (where['createdAt'] as Record<string, Date>)['gte'] = filters.startDate;
            if (filters.endDate) (where['createdAt'] as Record<string, Date>)['lte'] = filters.endDate;
        }

        const creditNotes = await db.creditNote.findMany({
            where,
            include: {
                posSale: { select: { id: true, saleNumber: true, customerName: true } },
                createdBy: { select: { id: true, name: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 200,
        });

        return creditNotes.map((cn: typeof creditNotes[number]) => ({
            id: cn.id,
            creditNoteNumber: cn.creditNoteNumber,
            posSale: cn.posSale,
            reason: cn.reason,
            status: cn.status,
            subtotal: Number(cn.subtotal),
            taxAmount: Number(cn.taxAmount),
            total: Number(cn.total),
            refundMethod: cn.refundMethod,
            createdAt: cn.createdAt,
            createdBy: cn.createdBy,
        })) as CreditNoteListItem[];
    }
}

export interface PaginatedCreditNotesResult {
    items: CreditNoteListItem[];
    currentPage: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
    totalItems: number;
}

export class GetCreditNotesPaginatedUseCase {
    static async execute(
        filters: {
            status?: CreditNoteStatus;
            search?: string;
            startDate?: Date;
            endDate?: Date;
            page?: number;
            pageSize?: number;
        } | undefined,
        db: TenantDb
    ): Promise<PaginatedCreditNotesResult> {
        const safePage = Number.isFinite(filters?.page) ? Math.max(1, Math.floor(filters?.page ?? 1)) : 1;
        const safePageSize = Number.isFinite(filters?.pageSize)
            ? Math.min(Math.max(1, Math.floor(filters?.pageSize ?? 20)), 100)
            : 20;

        const where: Record<string, unknown> = {};

        if (filters?.status) {
            where['status'] = filters.status;
        }

        const trimmedSearch = filters?.search?.trim();
        if (trimmedSearch) {
            where['OR'] = [
                { creditNoteNumber: { contains: trimmedSearch, mode: 'insensitive' } },
                { posSale: { saleNumber: { contains: trimmedSearch, mode: 'insensitive' } } },
                { posSale: { customerName: { contains: trimmedSearch, mode: 'insensitive' } } },
            ];
        }

        if (filters?.startDate || filters?.endDate) {
            where['createdAt'] = {} as Record<string, Date>;
            if (filters.startDate) (where['createdAt'] as Record<string, Date>)['gte'] = filters.startDate;
            if (filters.endDate) (where['createdAt'] as Record<string, Date>)['lte'] = filters.endDate;
        }

        const skip = (safePage - 1) * safePageSize;

        const [creditNotes, totalItems] = await Promise.all([
            db.creditNote.findMany({
                where,
                include: {
                    posSale: { select: { id: true, saleNumber: true, customerName: true } },
                    createdBy: { select: { id: true, name: true } },
                },
                orderBy: { createdAt: 'desc' },
                skip,
                take: safePageSize,
            }),
            db.creditNote.count({ where }),
        ]);

        const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));

        const items = creditNotes.map((cn: typeof creditNotes[number]) => ({
            id: cn.id,
            creditNoteNumber: cn.creditNoteNumber,
            posSale: cn.posSale,
            reason: cn.reason,
            status: cn.status,
            subtotal: Number(cn.subtotal),
            taxAmount: Number(cn.taxAmount),
            total: Number(cn.total),
            refundMethod: cn.refundMethod,
            createdAt: cn.createdAt,
            createdBy: cn.createdBy,
        })) as CreditNoteListItem[];

        return {
            items,
            currentPage: safePage,
            totalPages,
            hasNextPage: safePage < totalPages,
            hasPrevPage: safePage > 1,
            totalItems,
        };
    }
}

export class GetCreditNoteByIdUseCase {
    static async execute(id: string, db: TenantDb) {
        const creditNote = await db.creditNote.findUnique({
            where: { id },
            include: {
                posSale: {
                    select: {
                        id: true,
                        saleNumber: true,
                        customerName: true,
                        customerEmail: true,
                        customerPhone: true,
                        customer: { select: { id: true, name: true, email: true } },
                        createdAt: true,
                    },
                },
                items: {
                    include: {
                        part: { select: { id: true, name: true, sku: true } },
                    },
                },
                createdBy: { select: { id: true, name: true, email: true } },
                processedBy: { select: { id: true, name: true, email: true } },
            },
        });

        if (!creditNote) {
            throw new Error('Nota de crédito no encontrada');
        }

        return {
            ...creditNote,
            subtotal: Number(creditNote.subtotal),
            taxRate: Number(creditNote.taxRate),
            taxAmount: Number(creditNote.taxAmount),
            total: Number(creditNote.total),
            items: creditNote.items.map((item: typeof creditNote.items[number]) => ({
                ...item,
                unitPrice: Number(item.unitPrice),
            })),
        };
    }
}

export class ProcessRefundUseCase {
    static async execute(
        validated: z.infer<typeof ProcessRefundSchema>,
        userId: string,
        db: TenantDb
    ) {
        const run = async (tx: Prisma.TransactionClient | TenantDb) => {
            const creditNote = await tx.creditNote.findUnique({
                where: { id: validated.creditNoteId },
                select: {
                    id: true,
                    creditNoteNumber: true,
                    status: true,
                    total: true,
                    tenantId: true,
                },
            });

            if (!creditNote) {
                throw new Error('Nota de crédito no encontrada');
            }

            if (creditNote.status !== 'PENDING') {
                throw new Error('Solo se pueden procesar notas de crédito pendientes');
            }

            const updated = await tx.creditNote.update({
                where: { id: validated.creditNoteId },
                data: {
                    status: 'PROCESSED',
                    refundMethod: validated.refundMethod,
                    refundReference: validated.refundReference || null,
                    processedAt: new Date(),
                    processedById: userId,
                },
            });

            // Si el reembolso es en efectivo y hay una caja abierta, registrar el egreso en caja
            if (
                validated.refundMethod === 'CASH' &&
                tx.cashRegister &&
                typeof tx.cashRegister.findFirst === 'function' &&
                tx.cashTransaction &&
                typeof tx.cashTransaction.create === 'function'
            ) {
                const openRegister = await tx.cashRegister.findFirst({
                    where: { tenantId: creditNote.tenantId, isOpen: true },
                    select: { id: true },
                });

                if (openRegister) {
                    await tx.cashTransaction.create({
                        data: {
                            type: 'EXPENSE',
                            amount: creditNote.total,
                            description: `Reembolso Nota de Crédito ${creditNote.creditNoteNumber}`,
                            reference: creditNote.creditNoteNumber,
                            cashRegisterId: openRegister.id,
                            tenantId: creditNote.tenantId,
                            createdById: userId,
                        },
                    });
                }
            }

            return updated;
        };

        if (typeof db.$transaction === 'function') {
            return await db.$transaction(async (tx: Prisma.TransactionClient) => run(tx));
        }
        return await run(db);
    }
}

export class CancelCreditNoteUseCase {
    static async execute(id: string, reason: string, tenantId: string, db: TenantDb) {
        return await db.$transaction(
            async (tx: Prisma.TransactionClient) => {
                const creditNote = await tx.creditNote.findFirst({
                    where: { id, tenantId },
                    include: {
                        items: true,
                        posSale: { select: { id: true, status: true } },
                    },
                });

                if (!creditNote) {
                    throw new Error('Nota de crédito no encontrada');
                }

                if (creditNote.status !== 'PENDING') {
                    throw new Error('Solo se pueden cancelar notas de crédito pendientes');
                }

                // Atomic claim to prevent concurrent double-cancellation
                const claimed = await tx.creditNote.updateMany({
                    where: { id, tenantId, status: 'PENDING' },
                    data: {
                        status: 'CANCELLED',
                        notes: creditNote.notes
                            ? `${creditNote.notes}\n\nCancelada: ${reason}`
                            : `Cancelada: ${reason}`,
                    },
                });

                if (claimed.count !== 1) {
                    throw new Error('Solo se pueden cancelar notas de crédito pendientes');
                }

                // Reverse stock changes atomically
                for (const item of creditNote.items) {
                    await reserveInventoryForTenant(tx, creditNote.tenantId, item.partId, item.quantity);
                }

                // Recalculate sale status
                const remainingCreditNotes = await tx.creditNote.findMany({
                    where: {
                        posSaleId: creditNote.posSaleId,
                        tenantId,
                        status: { not: 'CANCELLED' },
                    },
                    select: { total: true },
                });

                const totalReturned = remainingCreditNotes.reduce((sum: number, cn: { total: unknown }) => sum + Number(cn.total), 0);

                let newSaleStatus: 'COMPLETED' | 'PARTIALLY_REFUNDED' = 'COMPLETED';
                if (totalReturned > 0) {
                    newSaleStatus = 'PARTIALLY_REFUNDED';
                }

                await tx.pOSSale.updateMany({
                    where: { id: creditNote.posSaleId, tenantId },
                    data: { status: newSaleStatus },
                });

                return { success: true };
            },
            { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
    }
}

export class GetCreditNoteStatsUseCase {
    static async execute(db: TenantDb) {
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

        const [
            totalCreditNotes,
            thisMonthCreditNotes,
            pendingCreditNotes,
            processedThisMonth,
            totalRefundedAmount,
        ] = await Promise.all([
            db.creditNote.count(),
            db.creditNote.count({
                where: { createdAt: { gte: startOfMonth } },
            }),
            db.creditNote.count({
                where: { status: 'PENDING' },
            }),
            db.creditNote.count({
                where: { status: 'PROCESSED', processedAt: { gte: startOfMonth } },
            }),
            db.creditNote.aggregate({
                where: { status: 'PROCESSED' },
                _sum: { total: true },
            }),
        ]);

        return {
            totalCreditNotes,
            thisMonthCreditNotes,
            pendingCreditNotes,
            processedThisMonth,
            totalRefundedAmount: Number(totalRefundedAmount._sum.total || 0),
        };
    }
}

export class SearchSalesForReturnUseCase {
    static async execute(search: string, db: TenantDb) {
        if (!search || search.length < 2) return [];

        const sales = await db.pOSSale.findMany({
            where: {
                status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
                OR: [
                    { saleNumber: { contains: search, mode: 'insensitive' } },
                    { customerName: { contains: search, mode: 'insensitive' } },
                    { customer: { name: { contains: search, mode: 'insensitive' } } },
                ],
            },
            include: {
                customer: { select: { name: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 10,
        });

        return sales.map((s: typeof sales[number]) => ({
            id: s.id,
            saleNumber: s.saleNumber,
            customerName: s.customer?.name || s.customerName,
            total: Number(s.total),
            status: s.status,
            createdAt: s.createdAt,
        }));
    }
}
