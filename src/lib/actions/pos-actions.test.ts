import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createPOSSale,
  voidPOSSale,
  getPOSSalesPaginated,
  getPartsForPOS,
  getPOSSales,
  getCustomersForPOS,
  getPOSSalesStats,
} from './pos-actions';
import { CreatePOSSaleUseCase, buildValidatedSaleTotals } from '@/use-cases/pos';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { revalidatePath } from 'next/cache';
import { NotFoundError } from '@/lib/errors';
import { AuthorizationError } from '@/lib/auth-utils';

vi.mock('@/auth');
vi.mock('@/lib/tenant-prisma');
vi.mock('next/cache');
vi.mock('./tenant-settings-actions', () => ({
  getTaxRate: vi.fn().mockResolvedValue(12),
}));

describe('POS Actions', () => {
  const mockSession = {
    user: {
      id: 'user-1',
      tenantId: 'tenant-1',
      role: 'ADMIN',
    },
  };

  const mockDb: any = {
    part: {
        findMany: vi.fn(),
        update: vi.fn(),
    },
    cashRegister: {
        findFirst: vi.fn(),
    },
    customer: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
    },
    pOSSale: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),        aggregate: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
    },
    pOSSaleItem: { create: vi.fn() },
    pOSSalePayment: { create: vi.fn(), findMany: vi.fn() },
    cashTransaction: { create: vi.fn() },
    $transaction: vi.fn((callback) => callback(mockDb)),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (auth as any).mockResolvedValue(mockSession);
    (getTenantPrisma as any).mockReturnValue(mockDb);
  });

  describe('createPOSSale', () => {
    it('should create sale successfully', async () => {
        const validPartId = '123e4567-e89b-12d3-a456-426614174000';
        // Mock Parts
        mockDb.part.findMany.mockResolvedValue([
            { id: validPartId, name: 'Item 1', quantity: 10, price: 100 }
        ]);
        
        // Mock Cash Register (Open)
        mockDb.cashRegister.findFirst.mockResolvedValue({ id: 'cr-1', isOpen: true });

        // Mock Sale Creation to return an object with an ID
        mockDb.pOSSale.create.mockResolvedValue({ id: 'sale-123', saleNumber: 'POS-0002' });

        const saleData = {
            items: [{ partId: validPartId, quantity: 1 }],
            payments: [{ amount: 112, paymentMethod: 'CASH' as any }], // 100 + 12% tax
        };

        await createPOSSale(saleData);

        expect(mockDb.pOSSale.create).toHaveBeenCalled();
        expect(revalidatePath).toHaveBeenCalledWith('/dashboard/pos');
    });

    it('rechaza una venta en EFECTIVO si no hay caja abierta (#69)', async () => {
        const validPartId = '123e4567-e89b-12d3-a456-426614174000';
        mockDb.part.findMany.mockResolvedValue([
            { id: validPartId, name: 'Item 1', quantity: 10, price: 100 }
        ]);
        mockDb.cashRegister.findFirst.mockResolvedValue(null);

        await expect(
            createPOSSale({
                items: [{ partId: validPartId, quantity: 1 }],
                payments: [{ amount: 112, paymentMethod: 'CASH' as any }],
            })
        ).rejects.toThrow('No hay una caja abierta');

        expect(mockDb.pOSSale.create).not.toHaveBeenCalled();
    });

    it('completa una venta con TRANSFERENCIA aunque no haya caja abierta (#69)', async () => {
        const validPartId = '123e4567-e89b-12d3-a456-426614174000';
        mockDb.part.findMany.mockResolvedValue([
            { id: validPartId, name: 'Item 1', quantity: 10, price: 100 }
        ]);
        mockDb.cashRegister.findFirst.mockResolvedValue(null);
        mockDb.pOSSale.create.mockResolvedValue({ id: 'sale-124', saleNumber: 'POS-0003' });

        const sale = await createPOSSale({
            items: [{ partId: validPartId, quantity: 1 }],
            payments: [{ amount: 112, paymentMethod: 'TRANSFER' as any, transactionRef: 'T-1' }],
        });

        expect(sale).toEqual({ id: 'sale-124', saleNumber: 'POS-0003' });
        expect(mockDb.pOSSale.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ cashRegisterId: null }),
            })
        );
        expect(mockDb.cashTransaction.create).not.toHaveBeenCalled();
    });

    it('acepta un pago con CHEQUE, que la UI del POS ofrece (#69)', async () => {
        const validPartId = '123e4567-e89b-12d3-a456-426614174000';
        mockDb.part.findMany.mockResolvedValue([
            { id: validPartId, name: 'Item 1', quantity: 10, price: 100 }
        ]);
        mockDb.cashRegister.findFirst.mockResolvedValue(null);
        mockDb.pOSSale.create.mockResolvedValue({ id: 'sale-125', saleNumber: 'POS-0004' });

        await expect(
            createPOSSale({
                items: [{ partId: validPartId, quantity: 1 }],
                payments: [{ amount: 112, paymentMethod: 'CHECK' as any }],
            })
        ).resolves.toEqual({ id: 'sale-125', saleNumber: 'POS-0004' });
    });

    it('registra el ingreso en caja cuando hay caja abierta y pago en efectivo (#69)', async () => {
        const validPartId = '123e4567-e89b-12d3-a456-426614174000';
        mockDb.part.findMany.mockResolvedValue([
            { id: validPartId, name: 'Item 1', quantity: 10, price: 100 }
        ]);
        mockDb.cashRegister.findFirst.mockResolvedValue({ id: 'cr-1', isOpen: true });
        mockDb.pOSSale.create.mockResolvedValue({ id: 'sale-126', saleNumber: 'POS-0005' });

        await createPOSSale({
            items: [{ partId: validPartId, quantity: 1 }],
            payments: [{ amount: 112, paymentMethod: 'CASH' as any }],
        });

        expect(mockDb.pOSSale.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ cashRegisterId: 'cr-1' }),
            })
        );
        expect(mockDb.cashTransaction.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    type: 'INCOME',
                    cashRegisterId: 'cr-1',
                    tenantId: 'tenant-1',
                }),
            })
        );
    });

    it('should fail if insuficient stock', async () => {
        const validPartId = '123e4567-e89b-12d3-a456-426614174000';
        mockDb.part.findMany.mockResolvedValue([
            { id: validPartId, name: 'Item 1', quantity: 0, price: 100 }
        ]);

        const saleData = {
            items: [{ partId: validPartId, quantity: 1 }],
            payments: [{ amount: 112, paymentMethod: 'CASH' as any }],
        };

        await expect(createPOSSale(saleData)).rejects.toThrow();
    });

    it('should fail if payment is not enough', async () => {
        const validPartId = '123e4567-e89b-12d3-a456-426614174000';
        mockDb.part.findMany.mockResolvedValue([
            { id: validPartId, name: 'Item 1', quantity: 10, price: 100 }
        ]);

        const saleData = {
            items: [{ partId: validPartId, quantity: 1 }],
            payments: [{ amount: 50, paymentMethod: 'CASH' as any }],
        };

         await expect(createPOSSale(saleData)).rejects.toThrow();
    });

    it('should reject cross-tenant customerId in CreatePOSSaleUseCase (#95)', async () => {
        const validPartId = '123e4567-e89b-12d3-a456-426614174000';
        const foreignCustomerId = '123e4567-e89b-12d3-a456-426614174099';

        mockDb.part.findMany.mockResolvedValue([
            { id: validPartId, name: 'Item 1', quantity: 10, price: 100 }
        ]);
        mockDb.cashRegister.findFirst.mockResolvedValue({ id: 'cr-1', isOpen: true });
        mockDb.customer.findFirst.mockResolvedValueOnce(null);

        await expect(
            CreatePOSSaleUseCase.execute(
                {
                    items: [{ partId: validPartId, quantity: 1 }],
                    payments: [{ amount: 112, paymentMethod: 'CASH' as any }],
                    customerId: foreignCustomerId,
                },
                12,
                'tenant-1',
                'user-1',
                mockDb
            )
        ).rejects.toBeInstanceOf(NotFoundError);

        expect(mockDb.customer.findFirst).toHaveBeenCalledWith({
            where: { id: foreignCustomerId, tenantId: 'tenant-1' },
            select: { id: true },
        });
        expect(mockDb.pOSSale.create).not.toHaveBeenCalled();
    });

    it('should reject cross-tenant cashRegisterId in CreatePOSSaleUseCase (#95)', async () => {
        const validPartId = '123e4567-e89b-12d3-a456-426614174000';
        const foreignRegisterId = '123e4567-e89b-12d3-a456-426614174088';

        mockDb.part.findMany.mockResolvedValue([
            { id: validPartId, name: 'Item 1', quantity: 10, price: 100 }
        ]);
        // First call is requireOpenCashRegister (CARD -> null is ok), second call is tx.cashRegister.findFirst -> null
        mockDb.cashRegister.findFirst.mockResolvedValueOnce(null);

        await expect(
            CreatePOSSaleUseCase.execute(
                {
                    items: [{ partId: validPartId, quantity: 1 }],
                    payments: [{ amount: 112, paymentMethod: 'CARD' as any }],
                    cashRegisterId: foreignRegisterId,
                } as any,
                12,
                'tenant-1',
                'user-1',
                mockDb
            )
        ).rejects.toBeInstanceOf(NotFoundError);

        expect(mockDb.cashRegister.findFirst).toHaveBeenCalledWith({
            where: { id: foreignRegisterId, tenantId: 'tenant-1' },
            select: { id: true },
        });
        expect(mockDb.pOSSale.create).not.toHaveBeenCalled();
    });
  });

  describe('voidPOSSale', () => {
      it('should void sale and restore stock', async () => {
          const validSaleId = '123e4567-e89b-12d3-a456-426614174001';
          const validPartId = '123e4567-e89b-12d3-a456-426614174000';
          
          mockDb.pOSSale.findFirst.mockResolvedValue({
              id: validSaleId,
              status: 'COMPLETED',
              items: [{ partId: validPartId, quantity: 1 }],
              payments: [],
              creditNotes: []
          });

          await voidPOSSale(validSaleId, 'Mistake');

          expect(mockDb.pOSSale.update).toHaveBeenCalledWith(
              expect.objectContaining({ 
                  where: { id: validSaleId, tenantId: 'tenant-1' },
                  data: expect.objectContaining({ status: 'VOIDED' }) 
              })
          );
      });
  });

  describe('getPOSSalesPaginated', () => {
      it('paginates, clamps out-of-range page, and whitelists sort columns', async () => {
          mockDb.pOSSale.count.mockResolvedValue(25);
          mockDb.pOSSale.findMany.mockResolvedValue([
              {
                  id: 'sale-21',
                  saleNumber: 'POS-0021',
                  customerName: 'Ana',
                  subtotal: 100,
                  taxRate: 12,
                  taxAmount: 12,
                  discountAmount: 0,
                  total: 112,
                  amountPaid: 112,
                  changeGiven: 0,
                  status: 'COMPLETED',
                  notes: null,
                  createdAt: new Date('2026-01-10T00:00:00Z'),
                  customer: { id: 'c-1', name: 'Ana', nit: '123456-7' },
                  items: [{ id: 'it-1', quantity: 1, unitPrice: 100, part: { name: 'Pantalla' } }],
                  payments: [{ method: 'CASH', amount: 112 }],
                  createdBy: { name: 'Admin', email: 'admin@test.com' },
              },
          ]);

          const result = await getPOSSalesPaginated({
              search: 'Ana',
              page: 99,
              pageSize: 20,
              sortBy: 'total',
              sortOrder: 'asc',
          });

          expect(result.currentPage).toBe(2);
          expect(result.totalPages).toBe(2);
          expect(result.totalItems).toBe(25);
          expect(result.hasPrevPage).toBe(true);
          expect(result.hasNextPage).toBe(false);
          expect(mockDb.pOSSale.findMany).toHaveBeenCalledWith(
              expect.objectContaining({
                  skip: 20,
                  take: 20,
                  orderBy: [{ total: 'asc' }, { id: 'desc' }],
              })
          );
      });

      it('falls back to createdAt desc when sortBy is not whitelisted', async () => {
          mockDb.pOSSale.count.mockResolvedValue(1);
          mockDb.pOSSale.findMany.mockResolvedValue([]);

          await getPOSSalesPaginated({
              sortBy: 'arbitrarySqlColumn',
              sortOrder: 'asc',
          });

          expect(mockDb.pOSSale.findMany).toHaveBeenCalledWith(
              expect.objectContaining({
                  orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
              })
          );
      });
  });

  describe('RBAC & financial bounds (#97)', () => {
      it('denies VIEWER and TECHNICIAN on createPOSSale and voidPOSSale', async () => {
          const validPartId = '123e4567-e89b-12d3-a456-426614174000';
          const validSaleId = '123e4567-e89b-12d3-a456-426614174001';

          for (const role of ['VIEWER', 'TECHNICIAN'] as const) {
              (auth as any).mockResolvedValue({
                  user: { id: 'user-1', tenantId: 'tenant-1', role },
              });

              await expect(
                  createPOSSale({
                      items: [{ partId: validPartId, quantity: 1 }],
                      payments: [{ amount: 112, paymentMethod: 'CASH' as any }],
                  })
              ).rejects.toThrow('No tienes permiso para realizar ventas');

              await expect(voidPOSSale(validSaleId, 'Razón válida')).rejects.toThrow(
                  'No tienes permiso para anular ventas'
              );
          }
      });

      it('denies VIEWER and TECHNICIAN on POS read actions and allows MANAGER', async () => {
          for (const role of ['VIEWER', 'TECHNICIAN'] as const) {
              (auth as any).mockResolvedValue({
                  user: { id: 'user-1', tenantId: 'tenant-1', role },
              });

              await expect(getPartsForPOS()).rejects.toThrow(AuthorizationError);
              await expect(getPOSSales()).rejects.toThrow(AuthorizationError);
              await expect(getCustomersForPOS()).rejects.toThrow(AuthorizationError);
              await expect(getPOSSalesStats()).rejects.toThrow(AuthorizationError);
              await expect(getPOSSalesPaginated()).rejects.toThrow(AuthorizationError);
          }

          (auth as any).mockResolvedValue({
              user: { id: 'user-1', tenantId: 'tenant-1', role: 'MANAGER' },
          });
          mockDb.part.findMany.mockResolvedValue([]);
          mockDb.pOSSale.findMany.mockResolvedValue([]);
          mockDb.customer.findMany.mockResolvedValue([]);
          mockDb.pOSSale.aggregate.mockResolvedValue({
              _count: { id: 0 },
              _sum: { total: null, taxAmount: null, discountAmount: null },
          });
          mockDb.pOSSalePayment.findMany.mockResolvedValue([]);

          await expect(getPartsForPOS()).resolves.toEqual([]);
          await expect(getPOSSales()).resolves.toEqual([]);
          await expect(getCustomersForPOS()).resolves.toEqual([]);
          await expect(getPOSSalesStats()).resolves.toMatchObject({ salesCount: 0, totalSales: 0 });
      });

      it('rejects invalid UUID and empty/oversized reason on voidPOSSale', async () => {
          const validSaleId = '123e4567-e89b-12d3-a456-426614174001';

          await expect(voidPOSSale('not-a-uuid', 'Razón válida')).rejects.toThrow('Datos inválidos:');
          await expect(voidPOSSale(validSaleId, '   ')).rejects.toThrow('Datos inválidos:');
          await expect(voidPOSSale(validSaleId, 'x'.repeat(501))).rejects.toThrow('Datos inválidos:');
      });

      it('rejects discountAmount exceeding subtotal and negative total', async () => {
          const validPartId = '123e4567-e89b-12d3-a456-426614174000';
          mockDb.part.findMany.mockResolvedValue([
              { id: validPartId, name: 'Item 1', quantity: 10, price: 100 },
          ]);

          await expect(
              createPOSSale({
                  items: [{ partId: validPartId, quantity: 1 }],
                  payments: [{ amount: 10, paymentMethod: 'CASH' as any }],
                  discountAmount: 150,
              })
          ).rejects.toThrow('El descuento no puede superar el subtotal de la venta');

          await expect(
              buildValidatedSaleTotals(mockDb, [{ partId: validPartId, quantity: 1 }], -10, 12)
          ).rejects.toThrow('El descuento no puede superar el subtotal de la venta');

          await expect(
              buildValidatedSaleTotals(mockDb, [{ partId: validPartId, quantity: 1 }], 0, -200)
          ).rejects.toThrow('El total de la venta no puede ser negativo');
      });

      it('rejects NaN and Infinity financial inputs in direct POSUseCases calls (#97)', async () => {
          const validPartId = '123e4567-e89b-12d3-a456-426614174000';
          mockDb.part.findMany.mockResolvedValue([
              { id: validPartId, name: 'Item 1', quantity: 10, price: 100 },
          ]);

          for (const badNum of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
              await expect(
                  buildValidatedSaleTotals(mockDb, [{ partId: validPartId, quantity: 1 }], badNum, 12)
              ).rejects.toThrow('números válidos');

              await expect(
                  buildValidatedSaleTotals(mockDb, [{ partId: validPartId, quantity: 1 }], 0, badNum)
              ).rejects.toThrow('números válidos');

              await expect(
                  buildValidatedSaleTotals(mockDb, [{ partId: validPartId, quantity: badNum }], 0, 12)
              ).rejects.toThrow('número válido');

              await expect(
                  CreatePOSSaleUseCase.execute(
                      {
                          items: [{ partId: validPartId, quantity: 1 }],
                          payments: [{ amount: badNum, paymentMethod: 'CARD' as any }],
                      },
                      12,
                      'tenant-1',
                      'user-1',
                      mockDb
                  )
              ).rejects.toThrow('número válido');
          }

          expect(mockDb.pOSSale.create).not.toHaveBeenCalled();
      });
  });
});
