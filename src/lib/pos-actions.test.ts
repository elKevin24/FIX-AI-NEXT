import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createPOSSale, voidPOSSale } from './pos-actions';
import { CreatePOSSaleUseCase } from '@/use-cases/pos';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { revalidatePath } from 'next/cache';
import { NotFoundError } from '@/lib/errors';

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
    },
    pOSSale: {
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
    },
    pOSSaleItem: { create: vi.fn() },
    pOSSalePayment: { create: vi.fn() },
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
});
