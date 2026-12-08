import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createQuotation,
  getQuotations,
  getQuotationsPaginated,
  getQuotationById,
  updateQuotationStatus,
  convertQuotationToSale,
  duplicateQuotation,
  deleteQuotation,
  getQuotationStats,
  markExpiredQuotations,
} from './quotation-actions';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { AuthorizationError } from '@/lib/auth-utils';

vi.mock('@/auth');
vi.mock('@/lib/tenant-prisma');
vi.mock('next/cache');

const USER_ID = '550e8400-e29b-41d4-a716-446655440001';
const TENANT_ID = '550e8400-e29b-41d4-a716-446655440002';
const QUOTATION_ID = '550e8400-e29b-41d4-a716-446655440010';
const QUOTATION_DUP_ID = '550e8400-e29b-41d4-a716-446655440011';
const CUSTOMER_ID = '550e8400-e29b-41d4-a716-446655440020';
const FOREIGN_CUSTOMER_ID = '550e8400-e29b-41d4-a716-446655440029';
const PART_ID = '550e8400-e29b-41d4-a716-446655440030';
const REGISTER_ID = '550e8400-e29b-41d4-a716-446655440040';
const FOREIGN_REGISTER_ID = '550e8400-e29b-41d4-a716-446655440049';
const SALE_1_ID = '550e8400-e29b-41d4-a716-446655440050';
const SALE_2_ID = '550e8400-e29b-41d4-a716-446655440051';
const NONEXISTENT_ID = '550e8400-e29b-41d4-a716-446655440099';
const ITEM_ID = '550e8400-e29b-41d4-a716-446655440060';

const mockSession = {
  user: { id: USER_ID, tenantId: TENANT_ID, role: 'ADMIN', name: 'Admin' },
};

const mockDb: any = {
  pOSQuotation: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    count: vi.fn(),
    updateMany: vi.fn(),
  },
  pOSSale: { findFirst: vi.fn(), create: vi.fn() },
  customer: { findFirst: vi.fn() },
  cashRegister: { findFirst: vi.fn() },
  cashTransaction: { create: vi.fn() },
  part: { findMany: vi.fn(), update: vi.fn() },
  tenantSettings: { findUnique: vi.fn().mockResolvedValue({ taxRate: 13 }) },
  $transaction: vi.fn(),
};
mockDb.$transaction.mockImplementation(async (fn: any) => fn(mockDb));

const mockQuotation = {
  id: QUOTATION_ID,
  quotationNumber: 'COT-2025-00001',
  customerId: CUSTOMER_ID,
  customerName: 'Juan Pérez',
  customerPhone: '5555-1234',
  customerEmail: 'juan@example.com',
  subtotal: 100,
  discountAmount: 10,
  taxRate: 12,
  taxAmount: 10.8,
  total: 100.8,
  notes: null,
  validUntil: new Date('2025-02-15'),
  status: 'DRAFT',
  createdById: USER_ID,
  tenantId: TENANT_ID,
  createdAt: new Date('2025-01-15'),
  items: [
    { id: ITEM_ID, partId: PART_ID, quantity: 2, unitPrice: 50, discount: 0, part: { id: PART_ID, name: 'Part A', price: 50, quantity: 10 } },
  ],
  customer: { id: CUSTOMER_ID, name: 'Juan Pérez', email: 'juan@example.com' },
  createdBy: { id: USER_ID, name: 'Admin' },
  convertedToSale: null,
};

describe('quotation-actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(auth).mockResolvedValue(mockSession as any);
    vi.mocked(getTenantPrisma).mockReturnValue(mockDb as any);
    mockDb.$transaction.mockImplementation(async (fn: any) => fn(mockDb));
    mockDb.customer.findFirst.mockResolvedValue({ id: CUSTOMER_ID });
  });

  describe('createQuotation', () => {
    it('creates a quotation with valid data', async () => {
      mockDb.pOSQuotation.findFirst.mockResolvedValue(null);
      mockDb.part.findMany.mockResolvedValue([
        { id: PART_ID, name: 'Part A', price: 50, quantity: 10 },
      ]);
      mockDb.pOSQuotation.create.mockResolvedValue(mockQuotation);

      const result = await createQuotation({
        customerId: CUSTOMER_ID,
        items: [{ partId: PART_ID, quantity: 2, unitPrice: 50, discount: 0 }],
        notes: 'Test',
        validDays: 15,
        globalDiscount: 10,
      });

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
    });

    it('throws when unauthorized', async () => {
      vi.mocked(auth).mockResolvedValue(null as any);
      await expect(createQuotation({ items: [{ partId: PART_ID, quantity: 1, unitPrice: 10, discount: 0 }], validDays: 15, globalDiscount: 0 }))
        .rejects.toThrow('No autorizado');
    });

    it('throws when parts not found', async () => {
      mockDb.part.findMany.mockResolvedValue([]);
      await expect(createQuotation({
        items: [{ partId: NONEXISTENT_ID, quantity: 1, unitPrice: 10, discount: 0 }],
        validDays: 15,
        globalDiscount: 0,
      })).rejects.toThrow('Uno o más productos no fueron encontrados');
    });

    it('uses default tax rate when not provided', async () => {
      mockDb.pOSQuotation.findFirst.mockResolvedValue(null);
      mockDb.part.findMany.mockResolvedValue([{ id: PART_ID, name: 'Part A', price: 50, quantity: 10 }]);
      mockDb.pOSQuotation.create.mockResolvedValue(mockQuotation);

      const result = await createQuotation({
        items: [{ partId: PART_ID, quantity: 1, unitPrice: 100, discount: 0 }],
        validDays: 15,
        globalDiscount: 0,
      });
      expect(result.success).toBe(true);
    });

    it('rejects cross-tenant customerId (#95)', async () => {
      mockDb.part.findMany.mockResolvedValue([{ id: PART_ID, name: 'Part A', price: 50, quantity: 10 }]);
      mockDb.customer.findFirst.mockResolvedValueOnce(null);

      await expect(createQuotation({
        customerId: FOREIGN_CUSTOMER_ID,
        items: [{ partId: PART_ID, quantity: 1, unitPrice: 50, discount: 0 }],
        validDays: 15,
        globalDiscount: 0,
      })).rejects.toThrow(`Cliente no encontrado (${FOREIGN_CUSTOMER_ID})`);

      expect(mockDb.customer.findFirst).toHaveBeenCalledWith({
        where: { id: FOREIGN_CUSTOMER_ID, tenantId: TENANT_ID },
        select: { id: true },
      });
      expect(mockDb.pOSQuotation.create).not.toHaveBeenCalled();
    });
  });

  describe('getQuotations', () => {
    it('returns quotations list', async () => {
      mockDb.pOSQuotation.findMany.mockResolvedValue([mockQuotation]);
      const result = await getQuotations();
      expect(result).toHaveLength(1);
      expect(result[0]!.quotationNumber).toBe('COT-2025-00001');
    });

    it('filters by status', async () => {
      await getQuotations({ status: 'DRAFT' as any });
      expect(mockDb.pOSQuotation.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ status: 'DRAFT' }) })
      );
    });

    it('filters by search', async () => {
      await getQuotations({ search: 'Juan' });
      const call = mockDb.pOSQuotation.findMany.mock.calls[0]![0];
      expect(call.where.OR).toBeDefined();
    });

    it('filters by date range', async () => {
      const start = new Date('2025-01-01');
      const end = new Date('2025-01-31');
      await getQuotations({ startDate: start, endDate: end });
      const call = mockDb.pOSQuotation.findMany.mock.calls[0]![0];
      expect(call.where.createdAt).toBeDefined();
    });

    it('throws when unauthorized', async () => {
      vi.mocked(auth).mockResolvedValue(null as any);
      await expect(getQuotations()).rejects.toThrow('No autorizado');
    });
  });

  describe('getQuotationById', () => {
    it('returns quotation details', async () => {
      mockDb.pOSQuotation.findUnique.mockResolvedValue(mockQuotation);
      const result = await getQuotationById(QUOTATION_ID);
      expect(result.id).toBe(QUOTATION_ID);
      expect(result.subtotal).toBe(100);
    });

    it('throws when not found', async () => {
      mockDb.pOSQuotation.findUnique.mockResolvedValue(null);
      await expect(getQuotationById(NONEXISTENT_ID)).rejects.toThrow('Cotización no encontrada');
    });
  });

  describe('updateQuotationStatus', () => {
    it('updates status with valid transition', async () => {
      mockDb.pOSQuotation.findUnique.mockResolvedValue({ status: 'DRAFT' });
      mockDb.pOSQuotation.update.mockResolvedValue({ ...mockQuotation, status: 'SENT' });
      const result = await updateQuotationStatus(QUOTATION_ID, 'SENT' as any);
      expect(result.success).toBe(true);
    });

    it('throws for invalid transition', async () => {
      mockDb.pOSQuotation.findUnique.mockResolvedValue({ status: 'DRAFT' });
      await expect(updateQuotationStatus(QUOTATION_ID, 'CONVERTED' as any)).rejects.toThrow(
        'No se puede cambiar el estado'
      );
    });

    it('throws when quotation not found', async () => {
      mockDb.pOSQuotation.findUnique.mockResolvedValue(null);
      await expect(updateQuotationStatus(NONEXISTENT_ID, 'SENT' as any)).rejects.toThrow('Cotización no encontrada');
    });

    it('blocks transition from ACCEPTED to DRAFT', async () => {
      mockDb.pOSQuotation.findUnique.mockResolvedValue({ status: 'ACCEPTED' });
      await expect(updateQuotationStatus(QUOTATION_ID, 'DRAFT' as any)).rejects.toThrow(Error);
    });
  });

  describe('convertQuotationToSale', () => {
    it('converts ACCEPTED quotation to sale', async () => {
      mockDb.pOSQuotation.findUnique.mockResolvedValue({
        ...mockQuotation,
        status: 'ACCEPTED',
        items: [{ partId: PART_ID, quantity: 1, unitPrice: 100, discount: 0, part: { name: 'Part A', quantity: 10, price: 100 } }],
      });
      mockDb.cashRegister.findFirst.mockResolvedValue({ id: REGISTER_ID, tenantId: TENANT_ID, isOpen: true });
      mockDb.pOSQuotation.updateMany.mockResolvedValue({ count: 1 });
      mockDb.pOSSale.findFirst.mockResolvedValue(null);
      mockDb.pOSSale.create.mockResolvedValue({ id: SALE_1_ID, saleNumber: 'POS-2025-00001' });

      const result = await convertQuotationToSale({
        quotationId: QUOTATION_ID,
        payments: [{ method: 'CASH' as any, amount: 100.8 }],
      });
      expect(result.success).toBe(true);
      expect(mockDb.cashRegister.findFirst).toHaveBeenCalledWith({
        where: { tenantId: TENANT_ID, isOpen: true },
      });
      expect(mockDb.cashTransaction.create).toHaveBeenCalledTimes(1);
    });

    it('throws when cash payment is used without an open cash register', async () => {
      mockDb.pOSQuotation.findUnique.mockResolvedValue({
        ...mockQuotation,
        status: 'ACCEPTED',
        items: [{ partId: PART_ID, quantity: 1, unitPrice: 100, discount: 0, part: { name: 'Part A', quantity: 10, price: 100 } }],
      });
      mockDb.cashRegister.findFirst.mockResolvedValue(null);

      await expect(convertQuotationToSale({
        quotationId: QUOTATION_ID,
        payments: [{ method: 'CASH' as any, amount: 100.8 }],
      })).rejects.toThrow('No hay una caja abierta');
    });

    it('converts ACCEPTED quotation with CARD payment without an open cash register', async () => {
      mockDb.pOSQuotation.findUnique.mockResolvedValue({
        ...mockQuotation,
        status: 'ACCEPTED',
        items: [{ partId: PART_ID, quantity: 1, unitPrice: 100, discount: 0, part: { name: 'Part A', quantity: 10, price: 100 } }],
      });
      mockDb.cashRegister.findFirst.mockResolvedValue(null);
      mockDb.pOSQuotation.updateMany.mockResolvedValue({ count: 1 });
      mockDb.pOSSale.create.mockResolvedValue({ id: SALE_2_ID, saleNumber: 'POS-2025-00002' });

      const result = await convertQuotationToSale({
        quotationId: QUOTATION_ID,
        payments: [{ method: 'CARD' as any, amount: 100.8 }],
      });
      expect(result.success).toBe(true);
      expect(mockDb.cashRegister.findFirst).not.toHaveBeenCalled();
      expect(mockDb.cashTransaction.create).not.toHaveBeenCalled();
    });

    it('throws when quotation was already claimed concurrently', async () => {
      mockDb.pOSQuotation.findUnique.mockResolvedValue({
        ...mockQuotation,
        status: 'ACCEPTED',
        items: [{ partId: PART_ID, quantity: 1, unitPrice: 100, discount: 0, part: { name: 'Part A', quantity: 10, price: 100 } }],
      });
      mockDb.cashRegister.findFirst.mockResolvedValue({ id: REGISTER_ID, tenantId: TENANT_ID, isOpen: true });
      mockDb.pOSQuotation.updateMany.mockResolvedValue({ count: 0 });

      await expect(convertQuotationToSale({
        quotationId: QUOTATION_ID,
        payments: [{ method: 'CASH' as any, amount: 100.8 }],
      })).rejects.toThrow('ya fue convertida o cambió de estado');
    });

    it('throws when quotation is not ACCEPTED', async () => {
      mockDb.pOSQuotation.findUnique.mockResolvedValue({ ...mockQuotation, status: 'DRAFT' });
      await expect(convertQuotationToSale({
        quotationId: QUOTATION_ID,
        payments: [{ method: 'CASH' as any, amount: 100 }],
      })).rejects.toThrow('Solo se pueden convertir cotizaciones aceptadas');
    });

    it('throws on insufficient stock', async () => {
      mockDb.pOSQuotation.findUnique.mockResolvedValue({
        ...mockQuotation,
        status: 'ACCEPTED',
        items: [{ partId: PART_ID, quantity: 99, unitPrice: 50, discount: 0, part: { name: 'Part A', quantity: 1, price: 50 } }],
      });
      await expect(convertQuotationToSale({
        quotationId: QUOTATION_ID,
        payments: [{ method: 'CASH' as any, amount: 100 }],
      })).rejects.toThrow('Stock insuficiente');
    });

    it('throws on payment mismatch', async () => {
      mockDb.pOSQuotation.findUnique.mockResolvedValue({
        ...mockQuotation,
        status: 'ACCEPTED',
        items: [{ partId: PART_ID, quantity: 1, unitPrice: 50, discount: 0, part: { name: 'Part A', quantity: 10, price: 50 } }],
      });
      await expect(convertQuotationToSale({
        quotationId: QUOTATION_ID,
        payments: [{ method: 'CASH' as any, amount: 1 }],
      })).rejects.toThrow('no coincide con el total');
    });

    it('rejects cross-tenant cashRegisterId (#95)', async () => {
      mockDb.pOSQuotation.findUnique.mockResolvedValue({
        ...mockQuotation,
        status: 'ACCEPTED',
        items: [{ partId: PART_ID, quantity: 1, unitPrice: 100, discount: 0, part: { name: 'Part A', quantity: 10, price: 100 } }],
      });
      mockDb.cashRegister.findFirst.mockResolvedValueOnce(null);

      await expect(convertQuotationToSale({
        quotationId: QUOTATION_ID,
        cashRegisterId: FOREIGN_REGISTER_ID,
        payments: [{ method: 'CARD' as any, amount: 100.8 }],
      })).rejects.toThrow(`Caja registradora no encontrado (${FOREIGN_REGISTER_ID})`);

      expect(mockDb.cashRegister.findFirst).toHaveBeenCalledWith({
        where: { id: FOREIGN_REGISTER_ID, tenantId: TENANT_ID },
        select: { id: true },
      });
      expect(mockDb.$transaction).not.toHaveBeenCalled();
      expect(mockDb.pOSSale.create).not.toHaveBeenCalled();
    });

    it('rejects cross-tenant customerId on quotation conversion (#95)', async () => {
      mockDb.pOSQuotation.findUnique.mockResolvedValue({
        ...mockQuotation,
        customerId: FOREIGN_CUSTOMER_ID,
        status: 'ACCEPTED',
        items: [{ partId: PART_ID, quantity: 1, unitPrice: 100, discount: 0, part: { name: 'Part A', quantity: 10, price: 100 } }],
      });
      mockDb.customer.findFirst.mockResolvedValueOnce(null);

      await expect(convertQuotationToSale({
        quotationId: QUOTATION_ID,
        payments: [{ method: 'CARD' as any, amount: 100.8 }],
      })).rejects.toThrow(`Cliente no encontrado (${FOREIGN_CUSTOMER_ID})`);

      expect(mockDb.customer.findFirst).toHaveBeenCalledWith({
        where: { id: FOREIGN_CUSTOMER_ID, tenantId: TENANT_ID },
        select: { id: true },
      });
      expect(mockDb.pOSQuotation.updateMany).not.toHaveBeenCalled();
      expect(mockDb.pOSSale.create).not.toHaveBeenCalled();
    });
  });

  describe('duplicateQuotation', () => {
    it('duplicates a quotation as DRAFT', async () => {
      mockDb.pOSQuotation.findFirst.mockResolvedValue(null);
      mockDb.pOSQuotation.findUnique.mockResolvedValue(mockQuotation);
      mockDb.pOSQuotation.create.mockResolvedValue({ ...mockQuotation, id: QUOTATION_DUP_ID, quotationNumber: 'COT-2025-00002' });
      const result = await duplicateQuotation(QUOTATION_ID);
      expect(result.success).toBe(true);
    });

    it('throws when original not found', async () => {
      mockDb.pOSQuotation.findUnique.mockResolvedValue(null);
      await expect(duplicateQuotation(NONEXISTENT_ID)).rejects.toThrow('Cotización no encontrada');
    });
  });

  describe('deleteQuotation', () => {
    it('deletes DRAFT quotation', async () => {
      mockDb.pOSQuotation.findUnique.mockResolvedValue({ status: 'DRAFT' });
      const result = await deleteQuotation(QUOTATION_ID);
      expect(result.success).toBe(true);
    });

    it('throws when deleting non-DRAFT', async () => {
      mockDb.pOSQuotation.findUnique.mockResolvedValue({ status: 'SENT' });
      await expect(deleteQuotation(QUOTATION_ID)).rejects.toThrow('Solo se pueden eliminar cotizaciones en borrador');
    });

    it('throws when not found', async () => {
      mockDb.pOSQuotation.findUnique.mockResolvedValue(null);
      await expect(deleteQuotation(NONEXISTENT_ID)).rejects.toThrow('Cotización no encontrada');
    });
  });

  describe('getQuotationStats', () => {
    it('returns statistics', async () => {
      mockDb.pOSQuotation.count.mockResolvedValue(10);
      const result = await getQuotationStats();
      expect(result.totalQuotations).toBe(10);
      expect(result.conversionRate).toBeGreaterThanOrEqual(0);
    });
  });

  describe('markExpiredQuotations', () => {
    it('marks expired quotations', async () => {
      mockDb.pOSQuotation.updateMany.mockResolvedValue({ count: 3 });
      const result = await markExpiredQuotations();
      expect(result.expiredCount).toBe(3);
    });

    it('throws when there is no session', async () => {
      vi.mocked(auth).mockResolvedValue(null as any);
      await expect(markExpiredQuotations()).rejects.toThrow('No autorizado');
    });
  });

  describe('getQuotationsPaginated', () => {
    it('returns SQL-paginated quotations with search, clamped page, and whitelisted sort', async () => {
      mockDb.pOSQuotation.count.mockResolvedValue(21);
      mockDb.pOSQuotation.findMany.mockResolvedValue([mockQuotation]);

      const result = await getQuotationsPaginated({
        search: 'Juan',
        sortBy: 'validUntil',
        sortOrder: 'asc',
        page: 4,
        pageSize: 20,
      });

      expect(result.currentPage).toBe(2);
      expect(result.totalPages).toBe(2);
      expect(result.totalItems).toBe(21);
      expect(result.items).toHaveLength(1);
      expect(mockDb.pOSQuotation.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 20,
          take: 20,
          orderBy: [{ validUntil: 'asc' }, { id: 'desc' }],
        })
      );
    });
  });

  describe('RBAC & Zod validation (#97, #101)', () => {
    it('denies VIEWER and TECHNICIAN on all quotation mutations', async () => {
      for (const role of ['VIEWER', 'TECHNICIAN'] as const) {
        vi.mocked(auth).mockResolvedValue({
          user: { id: USER_ID, tenantId: TENANT_ID, role },
        } as any);

        await expect(
          createQuotation({
            items: [{ partId: PART_ID, quantity: 1, unitPrice: 10, discount: 0 }],
            validDays: 15,
            globalDiscount: 0,
          })
        ).rejects.toThrow('No tienes permiso para crear cotizaciones');

        await expect(updateQuotationStatus(QUOTATION_ID, 'SENT' as any)).rejects.toThrow(
          'No tienes permiso para actualizar cotizaciones'
        );

        await expect(
          convertQuotationToSale({
            quotationId: QUOTATION_ID,
            payments: [{ method: 'CASH' as any, amount: 100 }],
          })
        ).rejects.toThrow('No tienes permiso para convertir cotizaciones en ventas');

        await expect(duplicateQuotation(QUOTATION_ID)).rejects.toThrow(
          'No tienes permiso para duplicar cotizaciones'
        );

        await expect(deleteQuotation(QUOTATION_ID)).rejects.toThrow(
          'No tienes permiso para eliminar cotizaciones'
        );

        await expect(markExpiredQuotations()).rejects.toThrow(
          'No tienes permiso para actualizar cotizaciones expiradas'
        );
      }
    });

    it('denies VIEWER and TECHNICIAN on quotation read actions and allows MANAGER', async () => {
      for (const role of ['VIEWER', 'TECHNICIAN'] as const) {
        vi.mocked(auth).mockResolvedValue({
          user: { id: USER_ID, tenantId: TENANT_ID, role },
        } as any);

        await expect(getQuotations()).rejects.toThrow(AuthorizationError);
        await expect(getQuotationById(QUOTATION_ID)).rejects.toThrow(AuthorizationError);
        await expect(getQuotationStats()).rejects.toThrow(AuthorizationError);
      }

      vi.mocked(auth).mockResolvedValue({
        user: { id: USER_ID, tenantId: TENANT_ID, role: 'MANAGER' },
      } as any);
      mockDb.pOSQuotation.findMany.mockResolvedValue([mockQuotation]);
      mockDb.pOSQuotation.count.mockResolvedValue(2);
      await expect(getQuotations()).resolves.toHaveLength(1);
      await expect(getQuotationStats()).resolves.toBeDefined();
    });

    it('rejects invalid UUIDs and invalid statuses cleanly via safeParse', async () => {
      await expect(getQuotationById('not-a-uuid')).rejects.toThrow('Datos inválidos:');
      await expect(updateQuotationStatus('not-a-uuid', 'SENT' as any)).rejects.toThrow('Datos inválidos:');
      await expect(updateQuotationStatus(QUOTATION_ID, 'INVALID_STATUS' as any)).rejects.toThrow('Datos inválidos:');
      await expect(duplicateQuotation('not-a-uuid')).rejects.toThrow('Datos inválidos:');
      await expect(deleteQuotation('not-a-uuid')).rejects.toThrow('Datos inválidos:');
      await expect(
        createQuotation({
          items: [{ partId: 'bad-id', quantity: 1, unitPrice: 10, discount: 0 }],
          validDays: 15,
          globalDiscount: 0,
        })
      ).rejects.toThrow('Datos inválidos:');
      await expect(
        convertQuotationToSale({
          quotationId: 'bad-id',
          payments: [{ method: 'CASH' as any, amount: 10 }],
        })
      ).rejects.toThrow('Datos inválidos:');
    });
  });
});
