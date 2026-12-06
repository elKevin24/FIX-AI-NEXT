import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createPOSSale, voidPOSSale, getPOSSalesPaginated } from './pos-actions';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { revalidatePath } from 'next/cache';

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
    pOSSale: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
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
                  where: { id: validSaleId },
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
});
