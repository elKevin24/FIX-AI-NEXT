'use server';

/**
 * Cash Register Server Actions (Thin Controller)
 * Delegating domain transactions, audits and cuts to CashRegister use cases.
 */

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireTenantSession, assertPermission } from '@/lib/auth-context';
import { AuthorizationError, hasPermission } from '@/lib/auth-utils';
import { serializeDecimal } from '@/lib/utils';
import {
  OpenCashRegisterSchema,
  CashTransactionSchema,
  CloseCashRegisterSchema,
  GetCashRegisterStatsSchema,
  RegisterInvoicePaymentInCashSchema,
  GenerateCashCutSchema,
} from '@/lib/schemas';
import {
  GenerateCashCutUseCase,
  CutType,
  OpenCashRegisterActionUseCase,
  GetOpenCashRegisterUseCase,
  GetCashRegistersUseCase,
  RegisterCashTransactionUseCase,
  CloseCashRegisterActionUseCase,
  GetCashRegisterStatsUseCase,
  RegisterInvoicePaymentInCashUseCase,
} from '@/use-cases/cash-register';

// ============================================================================
// TYPES
// ============================================================================

export interface CashRegisterData {
  name: string;
  openingBalance: number;
}

export interface CashTransactionData {
  cashRegisterId: string;
  type: 'INCOME' | 'EXPENSE' | 'WITHDRAWAL';
  amount: number;
  description: string;
  reference?: string;
}

export interface CloseCashRegisterData {
  cashRegisterId: string;
  closingBalance: number;
  notes?: string;
}

// ============================================================================
// CASH REGISTER MANAGEMENT
// ============================================================================

/**
 * Abre una caja registradora con un saldo inicial
 */
export async function openCashRegister(data: CashRegisterData) {
  const { tenantId, userId, userRole, db } = await requireTenantSession();
  await assertPermission(userRole, 'canManageCashRegister', 'No tienes permiso para abrir cajas');

  const validatedFields = OpenCashRegisterSchema.safeParse(data);
  if (!validatedFields.success) {
    throw new Error(`Datos inválidos: ${validatedFields.error.issues[0]?.message ?? 'Datos inválidos'}`);
  }

  const cashRegister = await OpenCashRegisterActionUseCase.execute(
    validatedFields.data,
    tenantId,
    userId,
    db
  );

  revalidatePath('/dashboard/cash-register');
  return serializeDecimal(cashRegister);
}

function assertCashRegisterReadAccess(userRole: string): void {
  if (
    !hasPermission(userRole, 'canManageCashRegister') &&
    !hasPermission(userRole, 'canCloseCashRegister') &&
    !hasPermission(userRole, 'canGenerateCashCut')
  ) {
    throw new AuthorizationError('No tienes permiso para consultar cajas registradoras');
  }
}

/**
 * Obtiene la caja abierta actualmente
 */
export async function getOpenCashRegister() {
  const { tenantId, userRole, db } = await requireTenantSession();
  assertCashRegisterReadAccess(userRole);

  try {
    const register = await GetOpenCashRegisterUseCase.execute(tenantId, db);
    return serializeDecimal(register);
  } catch {
    return null;
  }
}

/**
 * Obtiene todas las cajas (historial)
 */
export async function getCashRegisters(filters?: { from?: Date; to?: Date }) {
  const { tenantId, userRole, db } = await requireTenantSession();
  assertCashRegisterReadAccess(userRole);

  try {
    const registers = await GetCashRegistersUseCase.execute(filters, tenantId, db);
    return serializeDecimal(registers);
  } catch {
    return [];
  }
}

/**
 * Registra una transacción de caja
 */
export async function registerCashTransaction(data: CashTransactionData) {
  const { tenantId, userId, userRole, db } = await requireTenantSession();
  await assertPermission(userRole, 'canManageCashRegister', 'No tienes permiso para registrar transacciones de caja');

  const validatedFields = CashTransactionSchema.safeParse(data);
  if (!validatedFields.success) {
    throw new Error(`Datos inválidos: ${validatedFields.error.issues[0]?.message ?? 'Datos inválidos'}`);
  }

  const transaction = await RegisterCashTransactionUseCase.execute(
    validatedFields.data,
    tenantId,
    userId,
    db
  );

  revalidatePath('/dashboard/cash-register');
  return serializeDecimal(transaction);
}

/**
 * Cierra una caja registradora
 */
export async function closeCashRegister(data: CloseCashRegisterData) {
  const { tenantId, userId, userRole, db } = await requireTenantSession();
  await assertPermission(userRole, 'canCloseCashRegister', 'No tienes permiso para cerrar cajas');

  const validatedFields = CloseCashRegisterSchema.safeParse(data);
  if (!validatedFields.success) {
    throw new Error(`Datos inválidos: ${validatedFields.error.issues[0]?.message ?? 'Datos inválidos'}`);
  }

  const updated = await CloseCashRegisterActionUseCase.execute(
    validatedFields.data,
    tenantId,
    userId,
    db
  );

  revalidatePath('/dashboard/cash-register');
  return serializeDecimal(updated);
}

/**
 * Obtiene estadísticas de caja
 */
export async function getCashRegisterStats(cashRegisterId: string) {
  const { tenantId, userRole, db } = await requireTenantSession();
  assertCashRegisterReadAccess(userRole);

  const validatedFields = GetCashRegisterStatsSchema.safeParse({ cashRegisterId });
  if (!validatedFields.success) {
    throw new Error(`Datos inválidos: ${validatedFields.error.issues[0]?.message ?? 'Datos inválidos'}`);
  }

  try {
    const stats = await GetCashRegisterStatsUseCase.execute(validatedFields.data.cashRegisterId, tenantId, db);
    return serializeDecimal(stats);
  } catch {
    return null;
  }
}

/**
 * Registra un ingreso de efectivo desde un pago de factura
 */
export async function registerInvoicePaymentInCash(
  invoiceId: string,
  amount: number
) {
  const { tenantId, userId, userRole, db } = await requireTenantSession();
  await assertPermission(userRole, 'canRegisterPayments', 'No tienes permiso para registrar pagos en caja');

  const validatedFields = RegisterInvoicePaymentInCashSchema.safeParse({ invoiceId, amount });
  if (!validatedFields.success) {
    throw new Error(`Datos inválidos: ${validatedFields.error.issues[0]?.message ?? 'Datos inválidos'}`);
  }

  const transaction = await RegisterInvoicePaymentInCashUseCase.execute(
    validatedFields.data.invoiceId,
    validatedFields.data.amount,
    tenantId,
    userId,
    db
  );

  revalidatePath('/dashboard/cash-register');
  return serializeDecimal(transaction);
}

/**
 * Server Action para generar arqueos y cortes de caja (Corte X y Corte Z).
 */
export async function generateCashCutAction(
  cashRegisterId: string,
  cutType: CutType,
  physicalCashReported?: number,
) {
  const { tenantId, userId, userRole } = await requireTenantSession();
  await assertNotViewer(userRole, 'generar cortes de caja');
  z.string().trim().min(1, 'ID de caja requerido').parse(cashRegisterId);
  if (physicalCashReported !== undefined) {
    z.number().min(0, 'El efectivo reportado no puede ser negativo').parse(physicalCashReported);
  }

  const validatedFields = GenerateCashCutSchema.safeParse({
    cashRegisterId,
    cutType,
    physicalCashReported,
  });
  if (!validatedFields.success) {
    throw new Error(`Datos inválidos: ${validatedFields.error.issues[0]?.message ?? 'Datos inválidos'}`);
  }

  const requiredPermission =
    validatedFields.data.cutType === 'CORTE_Z' ? 'canCloseCashRegister' : 'canGenerateCashCut';
  await assertPermission(
    userRole,
    requiredPermission,
    validatedFields.data.cutType === 'CORTE_Z'
      ? 'No tienes permiso para generar Corte Z y cerrar cajas'
      : 'No tienes permiso para generar cortes de caja'
  );

  const result = await GenerateCashCutUseCase.execute({
    cashRegisterId: validatedFields.data.cashRegisterId,
    cutType: validatedFields.data.cutType,
    physicalCashReported: validatedFields.data.physicalCashReported,
    tenantId,
    userId,
  });

  revalidatePath('/dashboard/cash-register');
  return result;
}
