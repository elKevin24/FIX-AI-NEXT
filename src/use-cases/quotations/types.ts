import { QuotationStatus, PaymentMethod } from '@prisma/client';
import { z } from 'zod';

export const QuotationItemSchema = z.object({
    partId: z.guid({ error: 'ID de producto inválido' }),
    quantity: z.number().int('La cantidad debe ser un entero').min(1, 'La cantidad mínima es 1').max(10000, 'La cantidad excede el límite permitido'),
    unitPrice: z.number().min(0, 'El precio no puede ser negativo').max(10000000, 'El precio excede el límite permitido'),
    discount: z.number().min(0, 'El descuento mínimo es 0%').max(100, 'El descuento máximo es 100%').default(0),
});

export const CreateQuotationSchema = z.object({
    customerId: z.guid({ error: 'ID de cliente inválido' }).optional().or(z.literal('')),
    customerName: z.string().trim().max(120, 'El nombre del cliente es demasiado largo').optional(),
    customerPhone: z.string().trim().max(30, 'El teléfono es demasiado largo').optional(),
    customerEmail: z.string().trim().email('Formato de email inválido').max(255, 'El email es demasiado largo').optional().or(z.literal('')),
    items: z.array(QuotationItemSchema).min(1, 'Debe incluir al menos un producto').max(200, 'Demasiados productos en la cotización'),
    notes: z.string().trim().max(1000, 'Las notas son demasiado largas').optional(),
    validDays: z.number().int('Los días de validez deben ser un entero').min(1, 'Mínimo 1 día de validez').max(365, 'Máximo 365 días de validez').default(15),
    globalDiscount: z.number().min(0, 'El descuento mínimo es 0%').max(100, 'El descuento máximo es 100%').default(0),
    taxRate: z.number().min(0, 'La tasa de impuesto no puede ser negativa').max(100, 'La tasa de impuesto no puede exceder 100%').optional(),
});

export const ConvertToSaleSchema = z.object({
    quotationId: z.guid({ error: 'ID de cotización inválido' }),
    payments: z.array(z.object({
        method: z.nativeEnum(PaymentMethod),
        amount: z.number().min(0, 'El monto no puede ser negativo').max(100000000, 'El monto excede el límite permitido'),
        reference: z.string().trim().max(100, 'La referencia es demasiado larga').optional(),
    })).min(1, 'Debe incluir al menos un método de pago').max(20),
    cashRegisterId: z.guid({ error: 'ID de caja inválido' }).optional().or(z.literal('')),
});

export const QuotationIdSchema = z.object({
    id: z.guid({ error: 'ID de cotización inválido' }),
});

export const GetQuotationByIdSchema = QuotationIdSchema;
export const DuplicateQuotationSchema = QuotationIdSchema;
export const DeleteQuotationSchema = QuotationIdSchema;

export const UpdateQuotationStatusSchema = z.object({
    id: z.guid({ error: 'ID de cotización inválido' }),
    status: z.nativeEnum(QuotationStatus, { error: 'Estado de cotización inválido' }),
});

export type QuotationListItem = {
    id: string;
    quotationNumber: string;
    customerName: string | null;
    customerEmail: string | null;
    customerPhone: string | null;
    customer: { id: string; name: string; email: string | null } | null;
    status: QuotationStatus;
    subtotal: number;
    taxAmount: number;
    total: number;
    validUntil: Date;
    createdAt: Date;
    createdBy: { id: string; name: string | null };
    convertedToSale: { id: string; saleNumber: string } | null;
};

export interface QuotationListFilters {
    status?: QuotationStatus;
    customerId?: string;
    search?: string;
    startDate?: Date;
    endDate?: Date;
}

export type QuotationSortField =
    | 'quotationNumber'
    | 'createdAt'
    | 'customerName'
    | 'total'
    | 'status'
    | 'validUntil';

export interface QuotationPaginatedFilters extends QuotationListFilters {
    page?: number;
    pageSize?: number;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
}

export interface PaginatedQuotationsResult {
    items: QuotationListItem[];
    totalItems: number;
    currentPage: number;
    pageSize: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
}
