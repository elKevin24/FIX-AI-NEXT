import 'server-only';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { QuotationStatus, PaymentMethod, Prisma } from '@prisma/client';
import { z } from 'zod';
import { requireOpenCashRegister } from '@/use-cases/pos/POSUseCases';
import { NotFoundError } from '@/lib/errors';
import { getNextAtomicSequence } from '@/lib/document-sequences';
import {
    QuotationItemSchema,
    CreateQuotationSchema,
    ConvertToSaleSchema,
    QuotationListItem,
    QuotationListFilters,
    QuotationSortField,
    QuotationPaginatedFilters,
    PaginatedQuotationsResult,
} from './types';

type TenantDb = ReturnType<typeof getTenantPrisma>;

export async function generateQuotationNumber(db: TenantDb, tenantId?: string): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `COT-${year}-`;

    const fallback = async () => {
        const lastQuotation = await db.pOSQuotation.findFirst({
            where: {
                quotationNumber: { startsWith: prefix }
            },
            orderBy: { quotationNumber: 'desc' },
            select: { quotationNumber: true }
        });

        let nextNumber = 1;
        if (lastQuotation?.quotationNumber) {
            const lastNum = parseInt(lastQuotation.quotationNumber.replace(prefix, ''), 10);
            if (!isNaN(lastNum)) {
                nextNumber = lastNum + 1;
            }
        }
        return nextNumber;
    };

    const nextNumber = tenantId
        ? await getNextAtomicSequence(db, 'quotation', tenantId, year, fallback)
        : await fallback();

    return `${prefix}${nextNumber.toString().padStart(5, '0')}`;
}

export class CreateQuotationUseCase {
    static async execute(
        validated: z.infer<typeof CreateQuotationSchema>,
        taxRate: number,
        tenantId: string,
        userId: string,
        db: TenantDb
    ) {
        // Validate parts exist
        const partIds = validated.items.map(item => item.partId);
        const parts = await db.part.findMany({
            where: { id: { in: partIds } },
            select: { id: true, name: true, price: true, quantity: true }
        });

        if (parts.length !== partIds.length) {
            throw new Error('Uno o más productos no fueron encontrados');
        }

        if (validated.customerId) {
            const customer = await db.customer.findFirst({
                where: { id: validated.customerId, tenantId },
                select: { id: true },
            });
            if (!customer) {
                throw new NotFoundError('Cliente', validated.customerId);
            }
        }

        // Calculate totals
        let subtotal = 0;
        const itemsWithCalcs = validated.items.map((item: z.infer<typeof QuotationItemSchema>) => {
            const itemSubtotal = item.unitPrice * item.quantity;
            const itemDiscount = itemSubtotal * (item.discount / 100);
            subtotal += itemSubtotal - itemDiscount;

            return {
                partId: item.partId,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                discount: item.discount,
            };
        });

        const globalDiscountAmount = subtotal * (validated.globalDiscount / 100);
        const discountedSubtotal = subtotal - globalDiscountAmount;
        const taxAmount = discountedSubtotal * (taxRate / 100);
        const total = discountedSubtotal + taxAmount;

        const validUntil = new Date();
        validUntil.setDate(validUntil.getDate() + validated.validDays);

        const quotationNumber = await generateQuotationNumber(db, tenantId);

        const quotation = await db.pOSQuotation.create({
            data: {
                quotationNumber,
                customerId: validated.customerId || null,
                customerName: validated.customerName || 'Consumidor Final',
                customerPhone: validated.customerPhone || null,
                customerEmail: validated.customerEmail || null,
                subtotal,
                discountAmount: globalDiscountAmount,
                taxRate,
                taxAmount,
                total,
                notes: validated.notes || null,
                validUntil,
                status: 'DRAFT',
                createdById: userId,
                tenantId,
                items: {
                    create: itemsWithCalcs,
                },
            },
            include: {
                customer: true,
                items: { include: { part: true } },
                createdBy: { select: { id: true, name: true } },
            },
        });

        return quotation;
    }
}

function buildQuotationOrderBy(
    sortBy: string | undefined,
    sortDir: Prisma.SortOrder
): Prisma.POSQuotationOrderByWithRelationInput[] {
    switch (sortBy) {
        case 'quotationNumber':
            return [{ quotationNumber: sortDir }, { id: 'desc' }];
        case 'createdAt':
            return [{ createdAt: sortDir }, { id: 'desc' }];
        case 'customerName':
            return [{ customerName: sortDir }, { id: 'desc' }];
        case 'total':
            return [{ total: sortDir }, { id: 'desc' }];
        case 'status':
            return [{ status: sortDir }, { id: 'desc' }];
        case 'validUntil':
            return [{ validUntil: sortDir }, { id: 'desc' }];
        default:
            return [{ createdAt: 'desc' }, { id: 'desc' }];
    }
}

function buildQuotationWhere(filters: QuotationListFilters | undefined): Prisma.POSQuotationWhereInput {
    const where: Prisma.POSQuotationWhereInput = {};

    if (filters?.status) {
        where.status = filters.status;
    }

    if (filters?.customerId) {
        where.customerId = filters.customerId;
    }

    const trimmedSearch = filters?.search?.trim();
    if (trimmedSearch) {
        where.OR = [
            { quotationNumber: { contains: trimmedSearch, mode: 'insensitive' } },
            { customerName: { contains: trimmedSearch, mode: 'insensitive' } },
            { customer: { name: { contains: trimmedSearch, mode: 'insensitive' } } },
        ];
    }

    if (filters?.startDate || filters?.endDate) {
        where.createdAt = {
            ...(filters.startDate ? { gte: filters.startDate } : {}),
            ...(filters.endDate ? { lte: filters.endDate } : {}),
        };
    }

    return where;
}

const QUOTATION_LIST_INCLUDE = {
    customer: { select: { id: true, name: true, email: true } },
    createdBy: { select: { id: true, name: true } },
    convertedToSale: { select: { id: true, saleNumber: true } },
} satisfies Prisma.POSQuotationInclude;

type RawQuotationListRow = Prisma.POSQuotationGetPayload<{ include: typeof QUOTATION_LIST_INCLUDE }>;

function mapQuotationListRow(q: RawQuotationListRow): QuotationListItem {
    return {
        id: q.id,
        quotationNumber: q.quotationNumber,
        customerName: q.customerName,
        customerEmail: q.customerEmail,
        customerPhone: q.customerPhone,
        customer: q.customer,
        status: q.status,
        subtotal: Number(q.subtotal),
        taxAmount: Number(q.taxAmount),
        total: Number(q.total),
        validUntil: q.validUntil as Date,
        createdAt: q.createdAt,
        createdBy: q.createdBy,
        convertedToSale: q.convertedToSale,
    };
}

export class GetQuotationsUseCase {
    static async execute(
        filters: QuotationListFilters | undefined,
        db: TenantDb
    ): Promise<QuotationListItem[]> {
        const where = buildQuotationWhere(filters);

        const quotations = await db.pOSQuotation.findMany({
            where,
            include: QUOTATION_LIST_INCLUDE,
            orderBy: { createdAt: 'desc' },
        });

        return quotations.map(mapQuotationListRow);
    }
}

export class GetQuotationsPaginatedUseCase {
    static async execute(
        filters: QuotationPaginatedFilters | undefined,
        db: TenantDb
    ): Promise<PaginatedQuotationsResult> {
        const where = buildQuotationWhere(filters);
        const pageSize = Math.min(Math.max(1, Math.floor(filters?.pageSize ?? 20)), 100);
        const rawPage = filters?.page ?? 1;
        const requestedPage = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

        const totalItems = await db.pOSQuotation.count({ where });
        const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
        const currentPage = Math.min(requestedPage, totalPages);

        if (totalItems === 0) {
            return {
                items: [],
                totalItems: 0,
                currentPage: 1,
                pageSize,
                totalPages: 1,
                hasNextPage: false,
                hasPrevPage: false,
            };
        }

        const sortDir: Prisma.SortOrder = filters?.sortOrder === 'asc' ? 'asc' : 'desc';
        const orderBy = buildQuotationOrderBy(filters?.sortBy, sortDir);

        const quotations = await db.pOSQuotation.findMany({
            where,
            include: QUOTATION_LIST_INCLUDE,
            orderBy,
            skip: (currentPage - 1) * pageSize,
            take: pageSize,
        });

        return {
            items: quotations.map(mapQuotationListRow),
            totalItems,
            currentPage,
            pageSize,
            totalPages,
            hasNextPage: currentPage < totalPages,
            hasPrevPage: currentPage > 1,
        };
    }
}

export class GetQuotationByIdUseCase {
    static async execute(id: string, db: TenantDb) {
        const quotation = await db.pOSQuotation.findUnique({
            where: { id },
            include: {
                customer: true,
                items: {
                    include: {
                        part: { select: { id: true, name: true, sku: true, price: true, quantity: true } },
                    },
                },
                createdBy: { select: { id: true, name: true, email: true } },
                convertedToSale: { select: { id: true, saleNumber: true, createdAt: true } },
            },
        });

        if (!quotation) {
            throw new Error('Cotización no encontrada');
        }

        return {
            ...quotation,
            subtotal: Number(quotation.subtotal),
            discountAmount: Number(quotation.discountAmount),
            taxRate: Number(quotation.taxRate),
            taxAmount: Number(quotation.taxAmount),
            total: Number(quotation.total),
            items: quotation.items.map((item: typeof quotation.items[number]) => ({
                ...item,
                unitPrice: Number(item.unitPrice),
                discount: Number(item.discount),
                part: {
                    ...item.part,
                    price: Number(item.part.price),
                },
            })),
        };
    }
}

export class UpdateQuotationStatusUseCase {
    static async execute(id: string, status: QuotationStatus, db: TenantDb) {
        const quotation = await db.pOSQuotation.findUnique({
            where: { id },
            select: { status: true },
        });

        if (!quotation) {
            throw new Error('Cotización no encontrada');
        }

        const validTransitions: Record<QuotationStatus, QuotationStatus[]> = {
            DRAFT: ['SENT', 'CANCELLED'],
            SENT: ['ACCEPTED', 'REJECTED', 'EXPIRED', 'CANCELLED'],
            ACCEPTED: ['CONVERTED', 'CANCELLED'],
            REJECTED: [],
            EXPIRED: [],
            CONVERTED: [],
            CANCELLED: [],
        };

        const currentStatus = quotation.status as QuotationStatus;
        if (!validTransitions[currentStatus].includes(status)) {
            throw new Error(`No se puede cambiar el estado de ${currentStatus} a ${status}`);
        }

        return await db.pOSQuotation.update({
            where: { id },
            data: { status },
        });
    }
}

export class ConvertQuotationToSaleUseCase {
    static async execute(
        validated: z.infer<typeof ConvertToSaleSchema>,
        tenantId: string,
        userId: string,
        db: TenantDb
    ) {
        const quotation = await db.pOSQuotation.findUnique({
            where: { id: validated.quotationId },
            include: {
                items: { include: { part: true } },
            },
        });

        if (!quotation) {
            throw new Error('Cotización no encontrada');
        }

        if (quotation.status !== 'ACCEPTED') {
            throw new Error('Solo se pueden convertir cotizaciones aceptadas');
        }

        // Validate stock
        for (const item of quotation.items) {
            if (item.part.quantity < item.quantity) {
                throw new Error(`Stock insuficiente para ${item.part.name}. Disponible: ${item.part.quantity}, Requerido: ${item.quantity}`);
            }
        }

        // Validate payment total
        const totalPayments = validated.payments.reduce((sum: number, p: { amount: number }) => sum + p.amount, 0);
        const quotationTotal = Number(quotation.total);

        if (Math.abs(totalPayments - quotationTotal) > 0.01) {
            throw new Error(`El total de pagos (Q${totalPayments.toFixed(2)}) no coincide con el total de la cotización (Q${quotationTotal.toFixed(2)})`);
        }

        if (validated.cashRegisterId) {
            const cashRegister = await db.cashRegister.findFirst({
                where: { id: validated.cashRegisterId, tenantId },
                select: { id: true },
            });
            if (!cashRegister) {
                throw new NotFoundError('Caja registradora', validated.cashRegisterId);
            }
        }

        // Cash payments must land in an open cash register (same rule as regular POS sales).
        // The client-supplied cashRegisterId is intentionally NOT trusted.
        const hasCashPayment = validated.payments.some((p: { method: PaymentMethod }) => p.method === PaymentMethod.CASH);
        const openCashRegister = await requireOpenCashRegister(db, tenantId, hasCashPayment);

        return await db.$transaction(
            async (tx: Prisma.TransactionClient) => {
                if (quotation.customerId) {
                    const customer = await tx.customer.findFirst({
                        where: { id: quotation.customerId, tenantId },
                        select: { id: true },
                    });
                    if (!customer) {
                        throw new NotFoundError('Cliente', quotation.customerId);
                    }
                }

                // Atomic claim: only one concurrent request can move ACCEPTED -> CONVERTED.
                const claimed = await tx.pOSQuotation.updateMany({
                    where: { id: quotation.id, tenantId, status: 'ACCEPTED' },
                    data: { status: 'CONVERTED' },
                });
                if (claimed.count !== 1) {
                    throw new Error('La cotización ya fue convertida o cambió de estado');
                }

                // Stock is decremented (and guarded) by DB triggers on pos_sale_items.
                const sale = await tx.pOSSale.create({
                    data: {
                        saleNumber: '', // Assigned by DB trigger trg_assign_sale_number (same series as POS)
                        customerId: quotation.customerId,
                        customerName: quotation.customerName,
                        customerPhone: quotation.customerPhone,
                        customerEmail: quotation.customerEmail,
                        subtotal: quotation.subtotal,
                        discountAmount: quotation.discountAmount,
                        taxRate: quotation.taxRate,
                        taxAmount: quotation.taxAmount,
                        total: quotation.total,
                        amountPaid: totalPayments,
                        changeGiven: 0,
                        notes: `Convertido de cotización ${quotation.quotationNumber}`,
                        status: 'COMPLETED',
                        createdById: userId,
                        tenantId,
                        cashRegisterId: openCashRegister?.id ?? null,
                        quotationId: quotation.id,
                        items: {
                            create: quotation.items.map((item: typeof quotation.items[number]) => ({
                                partId: item.partId,
                                quantity: item.quantity,
                                unitPrice: item.unitPrice,
                                discount: item.discount,
                            })),
                        },
                        payments: {
                            create: validated.payments.map((p: { method: PaymentMethod; amount: number; reference?: string }) => ({
                                method: p.method,
                                amount: p.amount,
                                reference: p.reference || null,
                            })),
                        },
                    },
                });

                // Register cash income so cash cuts (X/Z) reconcile with sales.
                if (openCashRegister) {
                    for (const p of validated.payments) {
                        if (p.method !== PaymentMethod.CASH) continue;
                        await tx.cashTransaction.create({
                            data: {
                                type: 'INCOME',
                                amount: p.amount,
                                description: `Venta POS ${sale.saleNumber} (cotización ${quotation.quotationNumber})`,
                                reference: sale.id,
                                cashRegisterId: openCashRegister.id,
                                tenantId,
                                createdById: userId,
                            },
                        });
                    }
                }

                return sale;
            },
            { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
    }
}

export class DuplicateQuotationUseCase {
    static async execute(id: string, tenantId: string, userId: string, db: TenantDb) {
        const original = await db.pOSQuotation.findUnique({
            where: { id },
            include: { items: true },
        });

        if (!original) {
            throw new Error('Cotización no encontrada');
        }

        const validUntil = new Date();
        validUntil.setDate(validUntil.getDate() + 15);

        const quotationNumber = await generateQuotationNumber(db, tenantId);

        return await db.pOSQuotation.create({
            data: {
                quotationNumber,
                customerId: original.customerId,
                customerName: original.customerName,
                customerPhone: original.customerPhone,
                customerEmail: original.customerEmail,
                subtotal: original.subtotal,
                discountAmount: original.discountAmount,
                taxRate: original.taxRate,
                taxAmount: original.taxAmount,
                total: original.total,
                notes: `Duplicado de ${original.quotationNumber}`,
                validUntil,
                status: 'DRAFT',
                createdById: userId,
                tenantId,
                items: {
                    create: original.items.map((item: typeof original.items[number]) => ({
                        partId: item.partId,
                        quantity: item.quantity,
                        unitPrice: item.unitPrice,
                        discount: item.discount,
                    })),
                },
            },
            include: {
                items: { include: { part: true } },
            },
        });
    }
}

export class DeleteQuotationUseCase {
    static async execute(id: string, db: TenantDb) {
        const quotation = await db.pOSQuotation.findUnique({
            where: { id },
            select: { status: true },
        });

        if (!quotation) {
            throw new Error('Cotización no encontrada');
        }

        if (quotation.status !== 'DRAFT') {
            throw new Error('Solo se pueden eliminar cotizaciones en borrador');
        }

        await db.pOSQuotation.delete({
            where: { id },
        });

        return { success: true };
    }
}

export class GetQuotationStatsUseCase {
    static async execute(db: TenantDb) {
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

        const [
            totalQuotations,
            thisMonthQuotations,
            pendingQuotations,
            convertedThisMonth,
            expiredCount,
        ] = await Promise.all([
            db.pOSQuotation.count(),
            db.pOSQuotation.count({
                where: { createdAt: { gte: startOfMonth } },
            }),
            db.pOSQuotation.count({
                where: { status: { in: ['DRAFT', 'SENT', 'ACCEPTED'] } },
            }),
            db.pOSQuotation.count({
                where: { status: 'CONVERTED', createdAt: { gte: startOfMonth } },
            }),
            db.pOSQuotation.count({
                where: { status: 'EXPIRED' },
            }),
        ]);

        const sentOrBetter = await db.pOSQuotation.count({
            where: { status: { in: ['SENT', 'ACCEPTED', 'REJECTED', 'CONVERTED', 'EXPIRED'] } },
        });
        const converted = await db.pOSQuotation.count({
            where: { status: 'CONVERTED' },
        });
        const conversionRate = sentOrBetter > 0 ? (converted / sentOrBetter) * 100 : 0;

        return {
            totalQuotations,
            thisMonthQuotations,
            pendingQuotations,
            convertedThisMonth,
            expiredCount,
            conversionRate: Math.round(conversionRate * 10) / 10,
        };
    }
}

export class MarkExpiredQuotationsUseCase {
    static async execute(db: TenantDb) {
        const result = await db.pOSQuotation.updateMany({
            where: {
                status: { in: ['DRAFT', 'SENT'] },
                validUntil: { lt: new Date() },
            },
            data: { status: 'EXPIRED' },
        });

        return { success: true, expiredCount: result.count };
    }
}
