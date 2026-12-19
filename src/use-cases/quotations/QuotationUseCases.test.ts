import { describe, expect, it, vi } from 'vitest';
import type { getTenantPrisma } from '@/lib/tenant-prisma';
import { NotFoundError } from '@/lib/errors';
import {
  CreateQuotationUseCase,
  generateQuotationNumber,
} from './QuotationUseCases';

type TenantDb = ReturnType<typeof getTenantPrisma>;

describe('QuotationUseCases', () => {
  const tenantId = '11111111-1111-4111-8111-111111111111';
  const userId = '22222222-2222-4222-8222-222222222222';
  const partId = '33333333-3333-4333-8333-333333333333';
  const customerId = '44444444-4444-4444-8444-444444444444';

  it('generateQuotationNumber computes sequential COT-YYYY-NNNNN via fallback', async () => {
    const year = new Date().getFullYear();
    const prefix = `COT-${year}-`;
    const db = {
      pOSQuotation: {
        findFirst: vi.fn().mockResolvedValueOnce({ quotationNumber: `${prefix}00009` }),
      },
    } as unknown as TenantDb;

    await expect(generateQuotationNumber(db, tenantId)).resolves.toBe(`${prefix}00010`);
  });

  it('CreateQuotationUseCase rejects when a referenced part does not exist', async () => {
    const db = {
      part: { findMany: vi.fn().mockResolvedValueOnce([]) },
    } as unknown as TenantDb;

    await expect(
      CreateQuotationUseCase.execute(
        {
          items: [{ partId, quantity: 2, unitPrice: 100, discount: 0 }],
          validDays: 15,
          globalDiscount: 0,
        },
        12,
        tenantId,
        userId,
        db
      )
    ).rejects.toThrow('Uno o más productos no fueron encontrados');
  });

  it('CreateQuotationUseCase throws NotFoundError when customerId belongs to another tenant', async () => {
    const db = {
      part: { findMany: vi.fn().mockResolvedValueOnce([{ id: partId, name: 'RAM', price: 100, quantity: 5 }]) },
      customer: { findFirst: vi.fn().mockResolvedValueOnce(null) },
    } as unknown as TenantDb;

    await expect(
      CreateQuotationUseCase.execute(
        {
          customerId,
          items: [{ partId, quantity: 1, unitPrice: 100, discount: 0 }],
          validDays: 15,
          globalDiscount: 0,
        },
        12,
        tenantId,
        userId,
        db
      )
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('CreateQuotationUseCase computes line discount, global discount, and tax accurately', async () => {
    const create = vi.fn().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 'q-1',
      ...data,
      items: [],
      createdBy: { id: userId, name: 'Admin', email: 'a@b.com' },
      customer: null,
    }));

    const db = {
      part: { findMany: vi.fn().mockResolvedValueOnce([{ id: partId, name: 'RAM', price: 100, quantity: 10 }]) },
      pOSQuotation: {
        findFirst: vi.fn().mockResolvedValueOnce(null),
        create,
      },
    } as unknown as TenantDb;

    // 2 * 100 = 200, 10% item discount -> subtotal 180
    // 5% global discount -> discountAmount 9, discountedSubtotal 171
    // 12% tax -> taxAmount 20.52, total 191.52
    await CreateQuotationUseCase.execute(
      {
        items: [{ partId, quantity: 2, unitPrice: 100, discount: 10 }],
        validDays: 7,
        globalDiscount: 5,
      },
      12,
      tenantId,
      userId,
      db
    );

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          subtotal: 180,
          discountAmount: 9,
          taxRate: 12,
          taxAmount: 20.52,
          total: 191.52,
          status: 'DRAFT',
        }),
      })
    );
  });
});
