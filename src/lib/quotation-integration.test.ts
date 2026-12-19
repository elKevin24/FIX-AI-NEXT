import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createQuotation,
  getQuotations,
  getQuotationById,
  updateQuotationStatus,
  convertQuotationToSale,
  duplicateQuotation,
  deleteQuotation,
} from './actions/quotation-actions';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';

vi.mock('@/auth');
vi.mock('@/lib/tenant-prisma');
vi.mock('next/cache');
vi.mock('./actions/tenant-settings-actions', () => ({
  getTaxRate: () => Promise.resolve(12),
  getTenantSettingsForDocuments: () => Promise.resolve({ businessName: 'FIX-AI', address: 'GT', taxId: 'CF' }),
}));

const USER_ID = '550e8400-e29b-41d4-a716-446655440001';
const TENANT_ID = '550e8400-e29b-41d4-a716-446655440002';
const FOREIGN_TENANT_ID = '550e8400-e29b-41d4-a716-446655440009';
const PART_1_ID = '550e8400-e29b-41d4-a716-446655440031';
const CUSTOMER_1_ID = '550e8400-e29b-41d4-a716-446655440021';
const FOREIGN_CUSTOMER_ID = '550e8400-e29b-41d4-a716-446655440029';
const REGISTER_1_ID = '550e8400-e29b-41d4-a716-446655440041';
const FOREIGN_REGISTER_ID = '550e8400-e29b-41d4-a716-446655440049';

const mockSession = {
  user: { id: USER_ID, tenantId: TENANT_ID, role: 'ADMIN', name: 'Admin' },
};

let state: {
  quotations: Map<string, any>;
  sales: Map<string, any>;
  parts: Map<string, any>;
  customers: Map<string, any>;
  cashTransactions: any[];
  openCashRegister: { id: string; tenantId: string; isOpen: boolean } | null;
  lastQuotationNumber: string | null;
  lastSaleNumber: string | null;
  qtSeq: number;
  saleSeq: number;
};

const makeDb = () => {
  const db: any = {
    pOSQuotation: {
      findFirst: vi.fn(({ where }: any) => {
        if (where?.quotationNumber?.startsWith) {
          if (!state.lastQuotationNumber) return null;
          return { quotationNumber: state.lastQuotationNumber };
        }
        if (where?.status) {
          return Array.from(state.quotations.values()).find(q =>
            q.status === where.status
          ) || null;
        }
        return null;
      }),
      findUnique: vi.fn(({ where }: any) => state.quotations.get(where.id) || null),
      findMany: vi.fn(({ where }: any) => {
        let arr = Array.from(state.quotations.values());
        if (where?.status) arr = arr.filter(q => q.status === where.status);
        if (where?.customerId) arr = arr.filter(q => q.customerId === where.customerId);
        if (where?.OR) arr = arr.filter(q =>
          where.OR.some((c: any) =>
            (c.quotationNumber?.contains && q.quotationNumber?.includes(c.quotationNumber.contains)) ||
            (c.customerName?.contains && q.customerName?.includes(c.customerName.contains))
          )
        );
        return arr;
      }),
      create: vi.fn(({ data }: any) => {
        state.qtSeq += 1;
        const id = `550e8400-e29b-41d4-a716-446655443${String(state.qtSeq).padStart(3, '0')}`;
        const q = {
          id, ...data,
          quotationNumber: data.quotationNumber,
          status: 'DRAFT',
          createdAt: new Date(),
          items: (data.items?.create || []).map((item: any, i: number) => ({
            id: `550e8400-e29b-41d4-a716-446655444${String(i).padStart(3, '0')}`,
            ...item,
            part: state.parts.get(item.partId) || { id: item.partId, name: 'Part', price: item.unitPrice, quantity: 10 }
          })),
          customer: data.customerId ? { id: data.customerId, name: data.customerName || '', email: null } : null,
          createdBy: { id: data.createdById, name: 'Admin' },
          convertedToSale: null,
        };
        state.quotations.set(id, q);
        state.lastQuotationNumber = data.quotationNumber;
        return q;
      }),
      update: vi.fn(({ where, data }: any) => {
        const q = state.quotations.get(where.id);
        if (q) { Object.assign(q, data); state.quotations.set(where.id, q); }
        return q;
      }),
      delete: vi.fn(({ where }: any) => state.quotations.delete(where.id)),
      count: vi.fn(({ where }: any) => {
        let arr = Array.from(state.quotations.values());
        if (where?.status?.in) arr = arr.filter(q => where.status.in.includes(q.status));
        if (where?.createdAt?.gte) arr = arr.filter(q => q.createdAt >= where.createdAt.gte);
        return arr.length;
      }),
      updateMany: vi.fn(({ where, data }: any) => {
        let count = 0;
        state.quotations.forEach((q, id) => {
          if (where?.id && q.id !== where.id) return;
          if (typeof where?.status === 'string' && q.status !== where.status) return;
          if (where?.status?.in && !where.status.in.includes(q.status)) return;
          if (where?.validUntil?.lt && !(new Date(q.validUntil) < where.validUntil.lt)) return;
          Object.assign(q, data);
          state.quotations.set(id, q);
          count++;
        });
        return { count };
      }),
    },
    pOSSale: {
      findFirst: vi.fn(({ where }: any) => {
        if (where?.saleNumber?.startsWith) {
          if (!state.lastSaleNumber) return null;
          return { saleNumber: state.lastSaleNumber };
        }
        return null;
      }),
      create: vi.fn(({ data }: any) => {
        state.saleSeq += 1;
        const id = `550e8400-e29b-41d4-a716-446655445${String(state.saleSeq).padStart(3, '0')}`;
        const sale = { id, ...data, saleNumber: data.saleNumber || `POS-2025-${String(state.saleSeq).padStart(5, '0')}`, createdAt: new Date() };
        state.sales.set(id, sale);
        state.lastSaleNumber = sale.saleNumber;
        return sale;
      }),
    },
    customer: {
      findFirst: vi.fn(({ where }: any) => {
        const c = where?.id ? state.customers.get(where.id) : null;
        if (!c) return null;
        if (where?.tenantId && c.tenantId !== where.tenantId) return null;
        return c;
      }),
    },
    cashRegister: {
      findFirst: vi.fn(({ where }: any) => {
        if (
          state.openCashRegister &&
          state.openCashRegister.isOpen &&
          (!where?.id || state.openCashRegister.id === where.id) &&
          (!where?.tenantId || state.openCashRegister.tenantId === where.tenantId)
        ) {
          return state.openCashRegister;
        }
        return null;
      }),
    },
    cashTransaction: {
      create: vi.fn(({ data }: any) => {
        const tx = { id: `ct-${state.cashTransactions.length + 1}`, ...data };
        state.cashTransactions.push(tx);
        return tx;
      }),
    },
    part: {
      findMany: vi.fn(({ where }: any) => {
        if (where?.id?.in) return where.id.in.map((id: string) => state.parts.get(id)).filter(Boolean);
        return Array.from(state.parts.values());
      }),
      update: vi.fn(({ where, data }: any) => {
        const p = state.parts.get(where.id);
        if (p) { Object.assign(p, data); state.parts.set(where.id, p); }
        return p;
      }),
    },
  };
  db.$transaction = vi.fn(async (fn: any) => fn(db));
  return db;
};

describe('Quotation Integration — Full Workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(auth).mockResolvedValue(mockSession as any);
    vi.mocked(getTenantPrisma).mockReturnValue(makeDb() as any);

    state = {
      quotations: new Map(),
      sales: new Map(),
      parts: new Map([[PART_1_ID, { id: PART_1_ID, name: 'Motherboard', price: 350, quantity: 5 }]]),
      customers: new Map([
        [CUSTOMER_1_ID, { id: CUSTOMER_1_ID, name: 'Carlos López', tenantId: TENANT_ID }],
        [FOREIGN_CUSTOMER_ID, { id: FOREIGN_CUSTOMER_ID, name: 'Foreign Customer', tenantId: FOREIGN_TENANT_ID }],
      ]),
      cashTransactions: [],
      openCashRegister: { id: REGISTER_1_ID, tenantId: TENANT_ID, isOpen: true },
      lastQuotationNumber: null,
      lastSaleNumber: null,
      qtSeq: 0,
      saleSeq: 0,
    };
  });

  it('COT-01: create → send → accept → convert to sale', async () => {
    const created = await createQuotation({
      customerId: CUSTOMER_1_ID,
      customerName: 'Carlos López',
      items: [{ partId: PART_1_ID, quantity: 2, unitPrice: 350, discount: 10 }],
      globalDiscount: 5,
      validDays: 30,
    });
    expect(created.success).toBe(true);
    const qId = created.data.id;

    const list = await getQuotations();
    expect(list).toHaveLength(1);
    expect(list[0]!.status).toBe('DRAFT');

    await updateQuotationStatus(qId, 'SENT' as any);
    expect(state.quotations.get(qId)?.status).toBe('SENT');

    await updateQuotationStatus(qId, 'ACCEPTED' as any);
    expect(state.quotations.get(qId)?.status).toBe('ACCEPTED');

    const sale = await convertQuotationToSale({
      quotationId: qId,
      payments: [{ method: 'CASH' as any, amount: 670.32 }],
    });
    expect(sale.success).toBe(true);
    expect(state.quotations.get(qId)?.status).toBe('CONVERTED');
    expect(state.sales.size).toBe(1);
    expect(state.cashTransactions).toHaveLength(1);
    expect(state.cashTransactions[0]?.type).toBe('INCOME');
    expect(state.cashTransactions[0]?.amount).toBe(670.32);
  });

  it('COT-02: reject conversion if not ACCEPTED', async () => {
    const created = await createQuotation({
      customerName: 'Test',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 100, discount: 0 }],
      validDays: 15,
      globalDiscount: 0,
    });
    await expect(convertQuotationToSale({
      quotationId: created.data.id,
      payments: [{ method: 'CASH' as any, amount: 112 }],
    })).rejects.toThrow('Solo se pueden convertir cotizaciones aceptadas');
  });

  it('COT-03: reject invalid transition DRAFT → CONVERTED directly', async () => {
    const created = await createQuotation({
      customerName: 'Test',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 50, discount: 0 }],
      validDays: 15,
      globalDiscount: 0,
    });
    await expect(updateQuotationStatus(created.data.id, 'CONVERTED' as any)).rejects.toThrow(
      'No se puede cambiar el estado'
    );
  });

  it('COT-04: reject invalid transition SENT → DRAFT', async () => {
    const created = await createQuotation({
      customerName: 'Test',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 50, discount: 0 }],
      validDays: 15,
      globalDiscount: 0,
    });
    await updateQuotationStatus(created.data.id, 'SENT' as any);
    await expect(updateQuotationStatus(created.data.id, 'DRAFT' as any)).rejects.toThrow(
      'No se puede cambiar el estado'
    );
  });

  it('COT-05: reject invalid transition ACCEPTED → SENT', async () => {
    const created = await createQuotation({
      customerName: 'Test',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 50, discount: 0 }],
      validDays: 15,
      globalDiscount: 0,
    });
    await updateQuotationStatus(created.data.id, 'SENT' as any);
    await updateQuotationStatus(created.data.id, 'ACCEPTED' as any);
    await expect(updateQuotationStatus(created.data.id, 'SENT' as any)).rejects.toThrow(
      'No se puede cambiar el estado'
    );
  });

  it('COT-06: duplicate a quotation', async () => {
    await createQuotation({
      customerName: 'Original',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 100, discount: 0 }],
      validDays: 15,
      globalDiscount: 0,
    });
    const original = Array.from(state.quotations.values())[0];
    const dup = await duplicateQuotation(original.id);
    expect(dup.success).toBe(true);
    expect(state.quotations.size).toBe(2);
    expect(dup.data.notes).toContain('Duplicado');
  });

  it('COT-07: delete DRAFT only', async () => {
    const created = await createQuotation({
      customerName: 'To Delete',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 50, discount: 0 }],
      validDays: 15,
      globalDiscount: 0,
    });

    const result = await deleteQuotation(created.data.id);
    expect(result.success).toBe(true);
    expect(state.quotations.size).toBe(0);
  });

  it('COT-08: prevent delete non-DRAFT', async () => {
    const created = await createQuotation({
      customerName: 'Sent Quotation',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 50, discount: 0 }],
      validDays: 15,
      globalDiscount: 0,
    });
    await updateQuotationStatus(created.data.id, 'SENT' as any);
    await expect(deleteQuotation(created.data.id)).rejects.toThrow(
      'Solo se pueden eliminar cotizaciones en borrador'
    );
  });

  it('COT-09: sequential numbering', async () => {
    const q1 = await createQuotation({ customerName: 'A', items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 10, discount: 0 }], validDays: 15, globalDiscount: 0 });
    const q2 = await createQuotation({ customerName: 'B', items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 10, discount: 0 }], validDays: 15, globalDiscount: 0 });
    const q3 = await createQuotation({ customerName: 'C', items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 10, discount: 0 }], validDays: 15, globalDiscount: 0 });

    const num1 = parseInt(q1.data.quotationNumber.split('-')[2] as string);
    const num2 = parseInt(q2.data.quotationNumber.split('-')[2] as string);
    const num3 = parseInt(q3.data.quotationNumber.split('-')[2] as string);
    expect(num2).toBe(num1 + 1);
    expect(num3).toBe(num2 + 1);
  });

  it('COT-10: filter quotations by status and search', async () => {
    await createQuotation({ customerName: 'Alpha', items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 10, discount: 0 }], validDays: 15, globalDiscount: 0 });
    const beta = await createQuotation({ customerName: 'Beta', items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 10, discount: 0 }], validDays: 15, globalDiscount: 0 });
    await updateQuotationStatus(beta.data.id, 'SENT' as any);

    const drafts = await getQuotations({ status: 'DRAFT' as any });
    expect(drafts).toHaveLength(1);
    expect(drafts[0]!.customerName).toBe('Alpha');
  });

  it('COT-11: getQuotationById returns full details with items', async () => {
    const created = await createQuotation({
      customerName: 'Detail Test',
      customerEmail: 'test@example.com',
      items: [{ partId: PART_1_ID, quantity: 3, unitPrice: 50, discount: 0 }],
      validDays: 15,
      globalDiscount: 0,
    });
    const detail = await getQuotationById(created.data.id);
    expect(detail.customerName).toBe('Detail Test');
    expect(detail.items).toHaveLength(1);
    expect(detail.items[0]!.quantity).toBe(3);
  });

  it('COT-12: reject CASH conversion when no cash register is open', async () => {
    const created = await createQuotation({
      customerName: 'Cash Closed',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 100, discount: 0 }],
      validDays: 15,
      globalDiscount: 0,
    });
    await updateQuotationStatus(created.data.id, 'SENT' as any);
    await updateQuotationStatus(created.data.id, 'ACCEPTED' as any);
    state.openCashRegister = null;

    await expect(convertQuotationToSale({
      quotationId: created.data.id,
      payments: [{ method: 'CASH' as any, amount: 112 }],
    })).rejects.toThrow('No hay una caja abierta');

    expect(state.quotations.get(created.data.id)?.status).toBe('ACCEPTED');
    expect(state.sales.size).toBe(0);
  });

  it('COT-13: reject cross-tenant customerId on createQuotation (#95)', async () => {
    await expect(createQuotation({
      customerId: FOREIGN_CUSTOMER_ID,
      customerName: 'Foreign Customer',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 100, discount: 0 }],
      validDays: 15,
      globalDiscount: 0,
    })).rejects.toThrow(`Cliente no encontrado (${FOREIGN_CUSTOMER_ID})`);

    expect(state.quotations.size).toBe(0);
  });

  it('COT-14: reject cross-tenant cashRegisterId on convertQuotationToSale (#95)', async () => {
    const created = await createQuotation({
      customerId: CUSTOMER_1_ID,
      customerName: 'Carlos López',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 100, discount: 0 }],
      validDays: 15,
      globalDiscount: 0,
    });
    await updateQuotationStatus(created.data.id, 'SENT' as any);
    await updateQuotationStatus(created.data.id, 'ACCEPTED' as any);

    await expect(convertQuotationToSale({
      quotationId: created.data.id,
      cashRegisterId: FOREIGN_REGISTER_ID,
      payments: [{ method: 'CARD' as any, amount: 112 }],
    })).rejects.toThrow(`Caja registradora no encontrado (${FOREIGN_REGISTER_ID})`);

    expect(state.quotations.get(created.data.id)?.status).toBe('ACCEPTED');
    expect(state.sales.size).toBe(0);
  });

  it('COT-15: reject cross-tenant customerId on convertQuotationToSale (#95)', async () => {
    const created = await createQuotation({
      customerId: CUSTOMER_1_ID,
      customerName: 'Carlos López',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 100, discount: 0 }],
      validDays: 15,
      globalDiscount: 0,
    });
    await updateQuotationStatus(created.data.id, 'SENT' as any);
    await updateQuotationStatus(created.data.id, 'ACCEPTED' as any);

    // Simulate tampered/cross-tenant customerId on stored quotation
    const stored = state.quotations.get(created.data.id);
    stored.customerId = FOREIGN_CUSTOMER_ID;

    await expect(convertQuotationToSale({
      quotationId: created.data.id,
      payments: [{ method: 'CARD' as any, amount: 112 }],
    })).rejects.toThrow(`Cliente no encontrado (${FOREIGN_CUSTOMER_ID})`);

    expect(state.quotations.get(created.data.id)?.status).toBe('ACCEPTED');
    expect(state.sales.size).toBe(0);
  });

  it('COT-16 (#97): denies VIEWER and TECHNICIAN on quotation mutations', async () => {
    const created = await createQuotation({
      customerId: CUSTOMER_1_ID,
      customerName: 'Carlos López',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 100, discount: 0 }],
      validDays: 15,
      globalDiscount: 0,
    });

    for (const role of ['VIEWER', 'TECHNICIAN'] as const) {
      vi.mocked(auth).mockResolvedValue({
        user: { id: USER_ID, tenantId: TENANT_ID, role },
      } as any);

      await expect(updateQuotationStatus(created.data.id, 'SENT' as any)).rejects.toThrow(
        'No tienes permiso para actualizar cotizaciones'
      );
      await expect(duplicateQuotation(created.data.id)).rejects.toThrow(
        'No tienes permiso para duplicar cotizaciones'
      );
      await expect(deleteQuotation(created.data.id)).rejects.toThrow(
        'No tienes permiso para eliminar cotizaciones'
      );
    }
  });
});
