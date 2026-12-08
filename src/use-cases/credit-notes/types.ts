import { CreditNoteStatus, PaymentMethod } from '@prisma/client';
import { z } from 'zod';

export const CreditNoteItemSchema = z.object({
    originalItemId: z.guid({ error: 'ID de item original inválido' }).optional(),
    partId: z.guid({ error: 'ID de repuesto inválido' }),
    quantity: z.number().int('La cantidad debe ser un entero').min(1, 'La cantidad mínima es 1').max(10000, 'La cantidad excede el límite permitido'),
    unitPrice: z.number().min(0, 'El precio no puede ser negativo').max(10000000, 'El precio excede el límite permitido'),
    reason: z.string().trim().max(500, 'El motivo es demasiado largo').optional(),
});

export const CreateCreditNoteSchema = z.object({
    posSaleId: z.guid({ error: 'ID de venta POS inválido' }),
    items: z.array(CreditNoteItemSchema).min(1, 'Debe incluir al menos un producto').max(200, 'Demasiados productos en la nota de crédito'),
    reason: z.string().trim().min(1, 'Debe especificar el motivo de la devolución').max(500, 'El motivo es demasiado largo'),
    refundMethod: z.nativeEnum(PaymentMethod).optional(),
    notes: z.string().trim().max(1000, 'Las notas son demasiado largas').optional(),
});

export const ProcessRefundSchema = z.object({
    creditNoteId: z.guid({ error: 'ID de nota de crédito inválido' }),
    refundMethod: z.nativeEnum(PaymentMethod),
    refundReference: z.string().trim().max(100, 'La referencia es demasiado larga').optional(),
});

export const GetPOSSaleForReturnSchema = z.object({
    saleId: z.guid({ error: 'ID de venta POS inválido' }),
});

export const CreditNoteIdSchema = z.object({
    id: z.guid({ error: 'ID de nota de crédito inválido' }),
});

export const GetCreditNoteByIdSchema = CreditNoteIdSchema;
export const GetCreditNoteForPrintSchema = CreditNoteIdSchema;

export const CancelCreditNoteSchema = z.object({
    id: z.guid({ error: 'ID de nota de crédito inválido' }),
    reason: z.string().trim().min(1, 'Debe especificar el motivo de cancelación').max(500, 'El motivo es demasiado largo'),
});

export type CreditNoteListItem = {
    id: string;
    creditNoteNumber: string;
    posSale: {
        id: string;
        saleNumber: string;
        customerName: string | null;
    };
    reason: string;
    status: CreditNoteStatus;
    subtotal: number;
    taxAmount: number;
    total: number;
    refundMethod: PaymentMethod | null;
    createdAt: Date;
    createdBy: { id: string; name: string | null };
};
