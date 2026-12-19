import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '@prisma/client';
import type { getTenantPrisma } from '@/lib/tenant-prisma';
import {
  GetPOSSaleForReturnUseCase,
  generateCreditNoteNumber,
} from './CreditNoteUseCases';

type TenantDb = ReturnType<typeof getTenantPrisma>;

describe('CreditNoteUseCases', () => {
  it('generateCreditNoteNumber formats sequential number via fallback when $queryRaw is unavailable', async () => {
    const year = new Date().getFullYear();
    const prefix = `NC-${year}-`;
    const db = {
      creditNote: {
        findFirst: vi.fn().mockResolvedValueOnce({ creditNoteNumber: `${prefix}00041` }),
      },
    } as unknown as TenantDb;

    const num = await generateCreditNoteNumber(db, 'tenant-1');
    expect(num).toBe(`${prefix}00042`);
  });

  it('GetPOSSaleForReturnUseCase rejects missing or VOIDED sales', async () => {
    const findUnique = vi.fn().mockResolvedValueOnce(null);
    const db = { pOSSale: { findUnique } } as unknown as TenantDb;

    await expect(GetPOSSaleForReturnUseCase.execute('missing-sale', db)).rejects.toThrow(
      'Venta no encontrada'
    );

    findUnique.mockResolvedValueOnce({ id: 'sale-1', status: 'VOIDED' });
    await expect(GetPOSSaleForReturnUseCase.execute('sale-1', db)).rejects.toThrow(
      'No se puede crear una nota de crédito para una venta anulada'
    );
  });

  it('GetPOSSaleForReturnUseCase normalizes Decimals and excludes CANCELLED credit notes from returned quantities', async () => {
    const db = {
      pOSSale: {
        findUnique: vi.fn().mockResolvedValueOnce({
          id: 'sale-1',
          status: 'PARTIALLY_REFUNDED',
          subtotal: new Prisma.Decimal(200),
          discountAmount: new Prisma.Decimal(20),
          taxRate: new Prisma.Decimal(12),
          taxAmount: new Prisma.Decimal(21.6),
          total: new Prisma.Decimal(201.6),
          customer: { id: 'c-1', name: 'Ana', email: null, phone: null },
          items: [
            {
              id: 'item-1',
              partId: 'part-1',
              quantity: 5,
              unitPrice: new Prisma.Decimal(40),
              discount: new Prisma.Decimal(0),
              part: { id: 'part-1', name: 'SSD', sku: 'SSD-1', price: new Prisma.Decimal(40) },
            },
          ],
          payments: [{ id: 'pay-1', amount: new Prisma.Decimal(201.6), method: 'CASH' }],
          creditNotes: [
            { status: 'PROCESSED', items: [{ partId: 'part-1', quantity: 2 }] },
            { status: 'CANCELLED', items: [{ partId: 'part-1', quantity: 3 }] },
          ],
        }),
      },
    } as unknown as TenantDb;

    const sale = await GetPOSSaleForReturnUseCase.execute('sale-1', db);

    expect(sale.subtotal).toBe(200);
    expect(sale.total).toBe(201.6);
    expect(sale.items[0]?.returnedQuantity).toBe(2);
    expect(sale.items[0]?.availableForReturn).toBe(3);
    expect(sale.items[0]?.part.price).toBe(40);
    expect(sale.payments[0]?.amount).toBe(201.6);
  });
});
