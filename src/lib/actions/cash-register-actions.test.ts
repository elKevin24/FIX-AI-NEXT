import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
    openCashRegister,
    closeCashRegister,
    registerCashTransaction,
    getOpenCashRegister,
    getCashRegisters,
    getCashRegisterStats,
    registerInvoicePaymentInCash,
    generateCashCutAction,
} from './cash-register-actions';
import { AuthorizationError } from '@/lib/auth-utils';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { revalidatePath } from 'next/cache';

vi.mock('@/auth');
vi.mock('@/lib/tenant-prisma');
vi.mock('next/cache');

const USER_ID = '550e8400-e29b-41d4-a716-446655440001';
const TENANT_ID = '550e8400-e29b-41d4-a716-446655440002';
const REGISTER_ID = '123e4567-e89b-12d3-a456-426614174000';
const INVOICE_ID = '550e8400-e29b-41d4-a716-446655440050';

describe('Cash Register Actions', () => {
    const mockSession = {
        user: {
            id: USER_ID,
            tenantId: TENANT_ID,
            role: 'ADMIN',
        },
    };

    const mockDb: any = {
        cashRegister: {
            findFirst: vi.fn(),
            findMany: vi.fn(),
            findUnique: vi.fn(),
            create: vi.fn(),
            update: vi.fn(),
            updateMany: vi.fn(),
        },
        cashTransaction: {
            create: vi.fn(),
        },
        invoice: {
            findUnique: vi.fn(),
        },
        $transaction: vi.fn(),
    };

    beforeEach(() => {
        vi.clearAllMocks();
        (auth as any).mockResolvedValue(mockSession);
        (getTenantPrisma as any).mockReturnValue(mockDb);
        mockDb.$transaction.mockImplementation(async (fn: any) => fn(mockDb));
    });

    describe('openCashRegister', () => {
        it('should open a register successfully and serialize Decimal values', async () => {
            mockDb.cashRegister.findFirst.mockResolvedValue(null);
            mockDb.cashRegister.create.mockResolvedValue({
                id: REGISTER_ID,
                name: 'Main',
                isOpen: true,
                openingBalance: { toNumber: () => 100 },
            });

            const result = await openCashRegister({ name: 'Main', openingBalance: 100 });

            expect(mockDb.cashRegister.create).toHaveBeenCalled();
            expect(revalidatePath).toHaveBeenCalled();
            expect(result.openingBalance).toBe(100);
        });

        it('should fail if already open', async () => {
            mockDb.cashRegister.findFirst.mockResolvedValue({ id: REGISTER_ID });
            await expect(openCashRegister({ name: 'Main', openingBalance: 100 })).rejects.toThrow(/Ya existe una caja abierta/);
        });
    });

    describe('closeCashRegister', () => {
        it('should close register successfully', async () => {
            mockDb.cashRegister.findUnique.mockResolvedValue({
                id: REGISTER_ID,
                tenantId: TENANT_ID,
                isOpen: true,
                openingBalance: 100,
                transactions: [],
            });

            await closeCashRegister({
                cashRegisterId: REGISTER_ID,
                closingBalance: 100,
                notes: 'All good',
            });

            expect(mockDb.cashRegister.update).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { id: REGISTER_ID },
                    data: expect.objectContaining({ isOpen: false }),
                })
            );
        });
    });

    describe('registerCashTransaction', () => {
        it('should register transaction', async () => {
            mockDb.cashRegister.findUnique.mockResolvedValue({ id: REGISTER_ID, tenantId: TENANT_ID, isOpen: true });

            await registerCashTransaction({
                cashRegisterId: REGISTER_ID,
                type: 'EXPENSE',
                amount: 50,
                description: 'Lunch',
            });

            expect(mockDb.cashTransaction.create).toHaveBeenCalled();
        });
    });

    describe('generateCashCutAction', () => {
        it('executes CORTE_Z atomically inside $transaction for ADMIN', async () => {
            mockDb.cashRegister.findFirst.mockResolvedValue({
                id: REGISTER_ID,
                name: 'Main',
                tenantId: TENANT_ID,
                isOpen: true,
                openingBalance: 100,
                openedAt: new Date('2026-01-01T08:00:00Z'),
                openedBy: { id: USER_ID, name: 'Admin', email: 'admin@test.com' },
                transactions: [],
            });
            mockDb.cashRegister.updateMany.mockResolvedValue({ count: 1 });

            const result = await generateCashCutAction(REGISTER_ID, 'CORTE_Z', 100);

            expect(result.isClosed).toBe(true);
            expect(result.expectedCashInDrawer).toBe(100);
            expect(result.difference).toBe(0);
            expect(mockDb.$transaction).toHaveBeenCalledTimes(1);
            expect(mockDb.cashRegister.updateMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { id: REGISTER_ID, tenantId: TENANT_ID, isOpen: true },
                })
            );
        });
    });

    describe('RBAC & Zod validation (#97, #101)', () => {
        it('denies VIEWER and TECHNICIAN on cash register mutations and cuts', async () => {
            for (const role of ['VIEWER', 'TECHNICIAN'] as const) {
                (auth as any).mockResolvedValue({
                    user: { id: USER_ID, tenantId: TENANT_ID, role },
                });

                await expect(openCashRegister({ name: 'Main', openingBalance: 100 })).rejects.toThrow(
                    'No tienes permiso para abrir cajas'
                );
                await expect(
                    registerCashTransaction({
                        cashRegisterId: REGISTER_ID,
                        type: 'EXPENSE',
                        amount: 10,
                        description: 'Test',
                    })
                ).rejects.toThrow('No tienes permiso para registrar transacciones de caja');
                await expect(
                    closeCashRegister({ cashRegisterId: REGISTER_ID, closingBalance: 100 })
                ).rejects.toThrow('No tienes permiso para cerrar cajas');
                await expect(registerInvoicePaymentInCash(INVOICE_ID, 50)).rejects.toThrow(
                    'No tienes permiso para registrar pagos en caja'
                );
                await expect(generateCashCutAction(REGISTER_ID, 'CORTE_X')).rejects.toThrow(
                    'No tienes permiso para generar cortes de caja'
                );
                await expect(generateCashCutAction(REGISTER_ID, 'CORTE_Z', 100)).rejects.toThrow(
                    'No tienes permiso para generar Corte Z y cerrar cajas'
                );
            }
        });

        it('denies VIEWER and TECHNICIAN on cash register read actions and allows MANAGER', async () => {
            for (const role of ['VIEWER', 'TECHNICIAN'] as const) {
                (auth as any).mockResolvedValue({
                    user: { id: USER_ID, tenantId: TENANT_ID, role },
                });

                await expect(getOpenCashRegister()).rejects.toThrow(AuthorizationError);
                await expect(getCashRegisters()).rejects.toThrow(AuthorizationError);
                await expect(getCashRegisterStats(REGISTER_ID)).rejects.toThrow(AuthorizationError);
            }

            (auth as any).mockResolvedValue({
                user: { id: USER_ID, tenantId: TENANT_ID, role: 'MANAGER' },
            });
            mockDb.cashRegister.findFirst.mockResolvedValue(null);
            mockDb.cashRegister.findMany.mockResolvedValue([]);
            await expect(getOpenCashRegister()).resolves.toBeNull();
            await expect(getCashRegisters()).resolves.toEqual([]);
        });

        it('validates inputs via Zod safeParse on stats, invoice payment, and cash cut', async () => {
            await expect(getCashRegisterStats('not-a-uuid')).rejects.toThrow('Datos inválidos:');
            await expect(registerInvoicePaymentInCash('not-a-uuid', 50)).rejects.toThrow('Datos inválidos:');
            await expect(registerInvoicePaymentInCash(INVOICE_ID, -10)).rejects.toThrow('Datos inválidos:');
            await expect(generateCashCutAction('not-a-uuid', 'CORTE_X')).rejects.toThrow('Datos inválidos:');
            await expect(generateCashCutAction(REGISTER_ID, 'INVALID' as any)).rejects.toThrow('Datos inválidos:');
            await expect(generateCashCutAction(REGISTER_ID, 'CORTE_Z', -5)).rejects.toThrow('Datos inválidos:');
        });
    });
});
