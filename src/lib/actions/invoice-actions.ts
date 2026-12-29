'use server';

/**
 * Invoice Server Actions (Thin Controller)
 * Delegating domain operations to BillingUseCases.
 */

import { requireTenantSession, assertPermission } from '@/lib/auth-context';
import { AuthorizationError, hasPermission } from '@/lib/auth-utils';
import { serializeDecimal } from '@/lib/utils';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { InvoiceStatus, PaymentMethod } from '@prisma/client';
import { getTaxRate } from './tenant-settings-actions';
import { GenerateInvoiceSchema, RegisterPaymentSchema, uuidField } from '@/lib/schemas';
import {
  GenerateInvoiceFromTicketUseCase,
  GetInvoicesUseCase,
  GetInvoicesPaginatedUseCase,
  GetInvoiceSummaryStatsUseCase,
  GetInvoiceByIdUseCase,
  RegisterInvoicePaymentUseCase,
  CancelInvoiceActionUseCase,
  GetFinancialStatsUseCase,
  InvoiceListFilters,
  InvoicePaginatedFilters,
  InvoiceSummaryStats,
} from '@/use-cases/invoices';

export type { InvoiceListFilters, InvoicePaginatedFilters, InvoiceSummaryStats };

// ============================================================================
// TYPES
// ============================================================================

export interface InvoiceData {
  ticketId: string;
  taxRate?: number; // Default: 12% (IVA Guatemala)
  discountAmount?: number;
  notes?: string;
  paymentTerms?: string;
}

export interface PaymentData {
  invoiceId: string;
  amount: number;
  paymentMethod: PaymentMethod;
  transactionRef?: string;
  notes?: string;
}

// ============================================================================
// INVOICE GENERATION
// ============================================================================

const CancelInvoiceSchema = z.object({
  invoiceId: uuidField('ID de factura inválido'),
  reason: z.string({ error: 'Debe proporcionar un motivo de cancelación' })
    .trim()
    .min(1, 'Debe proporcionar un motivo de cancelación')
    .max(500, 'El motivo es demasiado largo'),
});

function assertInvoiceReadAccess(userRole: string): void {
  if (
    !hasPermission(userRole, 'canGenerateInvoices') &&
    !hasPermission(userRole, 'canRegisterPayments') &&
    !hasPermission(userRole, 'canCancelInvoices')
  ) {
    throw new AuthorizationError('No tienes permiso para consultar facturación e información financiera');
  }
}

/**
 * Genera una factura automática para un ticket cerrado
 * Calcula automáticamente los costos de partes y mano de obra
 */
export async function generateInvoiceFromTicket(rawData: InvoiceData) {
  const { tenantId, userId, userRole, db } = await requireTenantSession();
  await assertPermission(userRole, 'canGenerateInvoices', 'No tienes permiso para generar facturas');

  const validatedFields = GenerateInvoiceSchema.safeParse(rawData);
  if (!validatedFields.success) {
    throw new Error(`Datos inválidos: ${validatedFields.error.issues[0]?.message ?? 'Datos inválidos'}`);
  }

  const defaultTaxRate = await getTaxRate();
  const invoice = await GenerateInvoiceFromTicketUseCase.execute(
    validatedFields.data,
    defaultTaxRate,
    tenantId,
    userId,
    db
  );

  revalidatePath('/dashboard/invoices');
  revalidatePath(`/dashboard/tickets/${invoice.ticketId}`);

  return serializeDecimal(invoice);
}

/**
 * Obtiene todas las facturas del tenant
 */
export async function getInvoices(filters?: {
  status?: InvoiceStatus;
  customerId?: string;
  from?: Date;
  to?: Date;
}) {
  const { tenantId, userRole, db } = await requireTenantSession();
  assertInvoiceReadAccess(userRole);
  return await GetInvoicesUseCase.execute(filters, tenantId, db);
}

/**
 * Obtiene facturas paginadas, filtradas y ordenadas desde SQL
 */
export async function getInvoicesPaginated(filters?: InvoicePaginatedFilters) {
  const { tenantId, userRole, db } = await requireTenantSession();
  assertInvoiceReadAccess(userRole);
  return await GetInvoicesPaginatedUseCase.execute(filters, tenantId, db);
}

/**
 * Obtiene el resumen agregado (Total Facturado, Cobrado, Pendiente, Cantidad) del tenant
 */
export async function getInvoiceSummaryStats(): Promise<InvoiceSummaryStats> {
  const { tenantId, userRole, db } = await requireTenantSession();
  assertInvoiceReadAccess(userRole);
  return await GetInvoiceSummaryStatsUseCase.execute(tenantId, db);
}

/**
 * Obtiene una factura por ID
 */
export async function getInvoiceById(id: string) {
  const { tenantId, userRole, db } = await requireTenantSession();
  assertInvoiceReadAccess(userRole);
  return await GetInvoiceByIdUseCase.execute(id, tenantId, db);
}

// ============================================================================
// PAYMENT REGISTRATION
// ============================================================================

/**
 * Registra un pago para una factura
 */
export async function registerPayment(rawData: PaymentData) {
  const { tenantId, userId, userRole, db } = await requireTenantSession();
  await assertPermission(userRole, 'canRegisterPayments', 'No tienes permiso para registrar pagos');

  const validatedFields = RegisterPaymentSchema.safeParse(rawData);
  if (!validatedFields.success) {
    throw new Error(`Datos inválidos: ${validatedFields.error.issues[0]?.message ?? 'Datos inválidos'}`);
  }

  const result = await RegisterInvoicePaymentUseCase.execute(
    validatedFields.data,
    tenantId,
    userId,
    db
  );

  revalidatePath('/dashboard/invoices');
  revalidatePath(`/dashboard/invoices/${result.invoice.id}`);
  if (validatedFields.data.paymentMethod === PaymentMethod.CASH) {
    revalidatePath('/dashboard/cash-register');
  }

  return serializeDecimal(result);
}

/**
 * Cancela una factura (solo si no tiene pagos)
 */
export async function cancelInvoice(invoiceId: string, reason: string) {
  const { tenantId, userId, userRole, db } = await requireTenantSession();
  await assertPermission(userRole, 'canCancelInvoices', 'No tienes permiso para cancelar facturas');

  const validatedFields = CancelInvoiceSchema.safeParse({ invoiceId, reason });
  if (!validatedFields.success) {
    throw new Error(`Datos inválidos: ${validatedFields.error.issues[0]?.message ?? 'Datos inválidos'}`);
  }

  const validInvoiceId = z.string().trim().min(1, 'ID de factura requerido').parse(invoiceId);
  const validReason = z.string().trim().min(1, 'El motivo es requerido').max(500).parse(reason);

  const updated = await CancelInvoiceActionUseCase.execute(
    validatedFields.data.invoiceId,
    validatedFields.data.reason,
    tenantId,
    userId,
    db
  );

  revalidatePath('/dashboard/invoices');
  revalidatePath(`/dashboard/invoices/${validatedFields.data.invoiceId}`);

  return serializeDecimal(updated);
}

// ============================================================================
// FINANCIAL REPORTS
// ============================================================================

/**
 * Obtiene estadísticas financieras del tenant
 */
export async function getFinancialStats(filters?: { from?: Date; to?: Date }) {
  const { tenantId, userRole, db } = await requireTenantSession();
  assertInvoiceReadAccess(userRole);
  return await GetFinancialStatsUseCase.execute(filters, tenantId, db);
}
