import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createCreditNote,
  getCreditNotes,
  getCreditNoteById,
  getCreditNoteForPrint,
  processRefund,
  cancelCreditNote,
  getCreditNoteStats,
  getPOSSaleForReturn,
  searchSalesForReturn,
} from './actions/credit-note-actions';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { AuthorizationError } from '@/lib/auth-utils';

vi.mock('@/auth');
vi.mock('@/lib/tenant-prisma');
vi.mock('next/cache');
vi.mock('./actions/tenant-settings-actions', () => ({
  getTenantSettingsForDocuments: vi.fn().mockResolvedValue({
    businessName: 'FIX-AI',
    address: 'GT',
    taxId: 'CF',
  }),
}));

const USER_ID = '550e8400-e29b-41d4-a716-446655440001';
const TENANT_ID = '550e8400-e29b-41d4-a716-446655440002';
const SALE_ID = '550e8400-e29b-41d4-a716-446655440010';
const CUSTOMER_ID = '550e8400-e29b-41d4-a716-446655440020';
const PART_1_ID = '550e8400-e29b-41d4-a716-446655440031';
const PART_2_ID = '550e8400-e29b-41d4-a716-446655440032';
const NONEXISTENT_PART_ID = '550e8400-e29b-41d4-a716-446655440099';
const SALE_ITEM_1_ID = '550e8400-e29b-41d4-a716-446655440041';
const SALE_ITEM_2_ID = '550e8400-e29b-41d4-a716-446655440042';

const mockSession = {
  user: { id: USER_ID, tenantId: TENANT_ID, role: 'ADMIN', name: 'Admin' },
};

let state: {
  creditNotes: Map<string, any>;
  sales: Map<string, any>;
  parts: Map<string, any>;
  lastCreditNoteNumber: string | null;
  cnSeq: number;
};

let currentDb: any;

function makeDb() {
  const db: any = {
    pOSSale: {
      findFirst: vi.fn(({ where, include }: any) => {
        const sale = state.sales.get(where.id);
        if (!sale) return null;
        if (where?.tenantId && sale.tenantId !== where.tenantId) return null;
        let creditNotes = Array.from(state.creditNotes.values()).filter(
          (cn) => cn.posSaleId === sale.id
        );
        if (include?.creditNotes?.where?.status?.not) {
          creditNotes = creditNotes.filter(
            (cn) => cn.status !== include.creditNotes.where.status.not
          );
        }
        return {
          ...sale,
          creditNotes,
        };
      }),
      findUnique: vi.fn(({ where }: any) => {
        const sale = state.sales.get(where.id);
        if (!sale) return null;
        return {
          ...sale,
          creditNotes: Array.from(state.creditNotes.values()).filter(
            (cn) => cn.posSaleId === sale.id
          ),
        };
      }),
      findMany: vi.fn(({ where }: any) => {
        let arr = Array.from(state.sales.values());
        if (where?.status?.in) arr = arr.filter((s) => where.status.in.includes(s.status));
        if (where?.OR) {
          arr = arr.filter((s) =>
            where.OR.some((c: any) =>
              (c.saleNumber?.contains && s.saleNumber?.includes(c.saleNumber.contains)) ||
              (c.customerName?.contains && s.customerName?.includes(c.customerName.contains))
            )
          );
        }
        return arr.map((s) => ({
          id: s.id,
          saleNumber: s.saleNumber,
          customerName: s.customerName,
          total: s.total,
          status: s.status,
          createdAt: s.createdAt,
        }));
      }),
      update: vi.fn(({ where, data }: any) => {
        const s = state.sales.get(where.id);
        if (s) {
          Object.assign(s, data);
          state.sales.set(where.id, s);
        }
        return s;
      }),
      updateMany: vi.fn(({ where, data }: any) => {
        const s = state.sales.get(where.id);
        if (!s) return { count: 0 };
        if (where?.tenantId && s.tenantId !== where.tenantId) return { count: 0 };
        Object.assign(s, data);
        state.sales.set(where.id, s);
        return { count: 1 };
      }),
    },
    creditNote: {
      findFirst: vi.fn(({ where }: any) => {
        if (where?.creditNoteNumber?.startsWith) {
          return state.lastCreditNoteNumber
            ? { creditNoteNumber: state.lastCreditNoteNumber }
            : null;
        }
        if (where?.id) {
          const cn = state.creditNotes.get(where.id) || null;
          if (!cn) return null;
          if (where.tenantId && cn.tenantId !== where.tenantId) return null;
          return cn;
        }
        return null;
      }),
      findUnique: vi.fn(({ where }: any) => state.creditNotes.get(where.id) || null),
      findMany: vi.fn(({ where }: any) => {
        let arr = Array.from(state.creditNotes.values());
        if (where?.tenantId) arr = arr.filter((cn) => cn.tenantId === where.tenantId);
        if (where?.status?.not) arr = arr.filter((cn) => cn.status !== where.status.not);
        if (where?.posSaleId) arr = arr.filter((cn) => cn.posSaleId === where.posSaleId);
        return arr;
      }),
      create: vi.fn(({ data }: any) => {
        state.cnSeq += 1;
        const id = `550e8400-e29b-41d4-a716-446655441${String(state.cnSeq).padStart(3, '0')}`;
        const cn = {
          id,
          ...data,
          creditNoteNumber: data.creditNoteNumber,
          status: 'PENDING',
          createdAt: new Date(),
          items: (data.items?.create || []).map((item: any, i: number) => ({
            id: `550e8400-e29b-41d4-a716-446655442${String(i).padStart(3, '0')}`,
            ...item,
            part: state.parts.get(item.partId) || { id: item.partId, name: 'Part', sku: 'SKU' },
          })),
          posSale: state.sales.get(data.posSaleId)
            ? { id: data.posSaleId, saleNumber: state.sales.get(data.posSaleId)?.saleNumber }
            : { id: data.posSaleId, saleNumber: 'POS-0000' },
          createdBy: { id: data.createdById, name: 'Admin' },
          processedBy: null,
        };
        state.creditNotes.set(id, cn);
        state.lastCreditNoteNumber = data.creditNoteNumber;
        return cn;
      }),
      update: vi.fn(({ where, data }: any) => {
        const cn = state.creditNotes.get(where.id);
        if (cn) {
          Object.assign(cn, data);
          state.creditNotes.set(where.id, cn);
        }
        return cn;
      }),
      updateMany: vi.fn(({ where, data }: any) => {
        const cn = where?.id ? state.creditNotes.get(where.id) : null;
        if (!cn) return { count: 0 };
        if (where?.tenantId && cn.tenantId !== where.tenantId) return { count: 0 };
        if (where?.status && cn.status !== where.status) return { count: 0 };
        Object.assign(cn, data);
        state.creditNotes.set(cn.id, cn);
        return { count: 1 };
      }),
      count: vi.fn((args?: any) => {
        const where = args?.where;
        let arr = Array.from(state.creditNotes.values());
        if (where?.status) arr = arr.filter((cn) => cn.status === where.status);
        if (where?.createdAt?.gte) arr = arr.filter((cn) => cn.createdAt >= where.createdAt.gte);
        if (where?.status?.not) arr = arr.filter((cn) => cn.status !== where.status.not);
        return arr.length;
      }),
      aggregate: vi.fn(({ where }: any) => {
        let arr = Array.from(state.creditNotes.values());
        if (where?.status) arr = arr.filter((cn) => cn.status === where.status);
        return { _sum: { total: arr.reduce((s, cn) => s + cn.total, 0) } };
      }),
    },
    part: {
      update: vi.fn(({ where, data }: any) => {
        const p = state.parts.get(where.id);
        if (p) {
          const newQty = data.quantity?.increment
            ? p.quantity + data.quantity.increment
            : data.quantity?.decrement
              ? p.quantity - data.quantity.decrement
              : p.quantity;
          Object.assign(p, { quantity: newQty });
          state.parts.set(where.id, p);
        }
        return p;
      }),
      updateMany: vi.fn(({ where, data }: any) => {
        const p = state.parts.get(where.id);
        if (!p) return { count: 0 };
        if (where?.tenantId && p.tenantId && p.tenantId !== where.tenantId) {
          return { count: 0 };
        }
        const newQty = data.quantity?.increment
          ? p.quantity + data.quantity.increment
          : data.quantity?.decrement
            ? p.quantity - data.quantity.decrement
            : p.quantity;
        Object.assign(p, { quantity: newQty });
        state.parts.set(where.id, p);
        return { count: 1 };
      }),
    },
  };
  db.$transaction = vi.fn(async (fn: any) => fn(db));
  return db;
}

function seedSale(overrides = {}) {
  const sale = {
    id: SALE_ID,
    saleNumber: 'POS-2025-00001',
    customerId: CUSTOMER_ID,
    customerName: 'Lucía Méndez',
    customerPhone: '5555-6789',
    customerEmail: 'lucia@example.com',
    subtotal: 200,
    discountAmount: 0,
    taxRate: 12,
    taxAmount: 24,
    total: 224,
    status: 'COMPLETED',
    createdById: USER_ID,
    tenantId: TENANT_ID,
    items: [
      {
        id: SALE_ITEM_1_ID,
        partId: PART_1_ID,
        quantity: 3,
        unitPrice: 50,
        discount: 0,
        part: { id: PART_1_ID, name: 'Keyboard', price: 50, sku: 'KB-001' },
      },
      {
        id: SALE_ITEM_2_ID,
        partId: PART_2_ID,
        quantity: 1,
        unitPrice: 50,
        discount: 0,
        part: { id: PART_2_ID, name: 'Mouse', price: 50, sku: 'MS-001' },
      },
    ],
    payments: [{ method: 'CASH', amount: 224 }],
    customer: { id: CUSTOMER_ID, name: 'Lucía Méndez', email: 'lucia@example.com', phone: '5555-6789' },
    ...overrides,
  };
  state.sales.set(sale.id, sale);
  return sale;
}

describe('Credit Note Integration — Full Workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(auth).mockResolvedValue(mockSession as any);
    currentDb = makeDb();
    vi.mocked(getTenantPrisma).mockReturnValue(currentDb as any);

    state = {
      creditNotes: new Map(),
      sales: new Map(),
      parts: new Map([
        [PART_1_ID, { id: PART_1_ID, name: 'Keyboard', quantity: 10, price: 50, sku: 'KB-001', tenantId: TENANT_ID }],
        [PART_2_ID, { id: PART_2_ID, name: 'Mouse', quantity: 5, price: 50, sku: 'MS-001', tenantId: TENANT_ID }],
      ]),
      lastCreditNoteNumber: null,
      cnSeq: 0,
    };
  });

  it('CN-01: create credit note and restore stock', async () => {
    seedSale();

    const cn = await createCreditNote({
      posSaleId: SALE_ID,
      reason: 'Cliente devolvió 2 teclados',
      items: [{ partId: PART_1_ID, quantity: 2, unitPrice: 50 }],
      notes: 'Devolución parcial',
    });

    expect(cn.success).toBe(true);
    expect(cn.data.status).toBe('PENDING');
    expect(cn.data.items).toHaveLength(1);

    expect(state.parts.get(PART_1_ID)?.quantity).toBe(12);
  });

  it('CN-02: reject creation for VOIDED sale', async () => {
    seedSale({ status: 'VOIDED' });
    await expect(
      createCreditNote({
        posSaleId: SALE_ID,
        reason: 'Test',
        items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 50 }],
      })
    ).rejects.toThrow('No se puede crear una nota de crédito para una venta anulada');
  });

  it('CN-03: reject if item not in original sale', async () => {
    seedSale();
    await expect(
      createCreditNote({
        posSaleId: SALE_ID,
        reason: 'Test',
        items: [{ partId: NONEXISTENT_PART_ID, quantity: 1, unitPrice: 50 }],
      })
    ).rejects.toThrow('no está en la venta original');
  });

  it('CN-04: reject if quantity exceeds available', async () => {
    seedSale();
    await expect(
      createCreditNote({
        posSaleId: SALE_ID,
        reason: 'Test',
        items: [{ partId: PART_1_ID, quantity: 99, unitPrice: 50 }],
      })
    ).rejects.toThrow('Cantidad a devolver excede lo disponible');
  });

  it('CN-05: process refund', async () => {
    seedSale();
    const created = await createCreditNote({
      posSaleId: SALE_ID,
      reason: 'Defecto de fábrica',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 50 }],
    });

    const refund = await processRefund({
      creditNoteId: created.data.id,
      refundMethod: 'CASH' as any,
      refundReference: 'REF-001',
    });

    expect(refund.success).toBe(true);
    const stored = state.creditNotes.get(created.data.id);
    expect(stored.status).toBe('PROCESSED');
    expect(stored.refundReference).toBe('REF-001');
  });

  it('CN-06: reject processing non-PENDING credit note', async () => {
    seedSale();
    const created = await createCreditNote({
      posSaleId: SALE_ID,
      reason: 'Test',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 50 }],
    });
    await processRefund({ creditNoteId: created.data.id, refundMethod: 'CASH' as any });

    await expect(
      processRefund({ creditNoteId: created.data.id, refundMethod: 'CASH' as any })
    ).rejects.toThrow('Solo se pueden procesar notas de crédito pendientes');
  });

  it('CN-07: cancel credit note and reverse stock atomically inside $transaction', async () => {
    seedSale();
    const created = await createCreditNote({
      posSaleId: SALE_ID,
      reason: 'Devolución',
      items: [{ partId: PART_1_ID, quantity: 2, unitPrice: 50 }],
    });
    const stockAfterCreate = state.parts.get(PART_1_ID)?.quantity;
    expect(stockAfterCreate).toBe(12);

    await cancelCreditNote(created.data.id, 'El cliente cambió de opinión');
    const stored = state.creditNotes.get(created.data.id);
    expect(stored.status).toBe('CANCELLED');
    expect(stored.notes).toContain('cambió de opinión');
    expect(state.parts.get(PART_1_ID)?.quantity).toBe(10);
    expect(currentDb.$transaction).toHaveBeenCalledTimes(2);
    expect(currentDb.creditNote.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: created.data.id, tenantId: TENANT_ID, status: 'PENDING' },
      })
    );
  });

  it('CN-08: reject cancel if not PENDING', async () => {
    seedSale();
    const created = await createCreditNote({
      posSaleId: SALE_ID,
      reason: 'Test',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 50 }],
    });
    await processRefund({ creditNoteId: created.data.id, refundMethod: 'CASH' as any });

    await expect(
      cancelCreditNote(created.data.id, 'Late')
    ).rejects.toThrow('Solo se pueden cancelar notas de crédito pendientes');
  });

  it('CN-09: get credit note stats', async () => {
    seedSale();
    await createCreditNote({
      posSaleId: SALE_ID,
      reason: 'Test',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 50 }],
    });

    const stats = await getCreditNoteStats();
    expect(stats.totalCreditNotes).toBe(1);
    expect(stats.pendingCreditNotes).toBe(1);
  });

  it('CN-10: search sales for return', async () => {
    seedSale();
    const results = await searchSalesForReturn('Lucía');
    expect(results).toHaveLength(1);
    expect(results[0]!.saleNumber).toBe('POS-2025-00001');
  });

  it('CN-11: search returns empty for short query', async () => {
    const results = await searchSalesForReturn('L');
    expect(results).toHaveLength(0);
  });

  it('CN-12: getPOSSaleForReturn returns sale with available quantities', async () => {
    seedSale();
    const sale = await getPOSSaleForReturn(SALE_ID);
    expect(sale.status).toBe('COMPLETED');
    expect(sale.items).toHaveLength(2);

    const kbItem = sale.items.find((i: any) => i.partId === PART_1_ID);
    expect(kbItem!.availableForReturn).toBe(3);
    expect(kbItem!.returnedQuantity).toBe(0);
  });

  it('CN-13: getPOSSaleForReturn reflects already returned quantities', async () => {
    seedSale();
    await createCreditNote({
      posSaleId: SALE_ID,
      reason: 'Devolvió 1 teclado',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 50 }],
    });

    const sale = await getPOSSaleForReturn(SALE_ID);
    const kbItem = sale.items.find((i: any) => i.partId === PART_1_ID);
    expect(kbItem!.returnedQuantity).toBe(1);
    expect(kbItem!.availableForReturn).toBe(2);
  });

  it('CN-14: full lifecycle create → process → verify stats', async () => {
    seedSale();

    const created = await createCreditNote({
      posSaleId: SALE_ID,
      reason: 'Producto defectuoso',
      items: [
        { partId: PART_1_ID, quantity: 1, unitPrice: 50 },
        { partId: PART_2_ID, quantity: 1, unitPrice: 50 },
      ],
    });
    expect(created.success).toBe(true);

    const detail = await getCreditNoteById(created.data.id);
    expect(detail.reason).toBe('Producto defectuoso');
    expect(detail.items).toHaveLength(2);

    const list = await getCreditNotes();
    expect(list).toHaveLength(1);
    expect(list[0]!.status).toBe('PENDING');

    await processRefund({ creditNoteId: created.data.id, refundMethod: 'TRANSFER' as any });

    const stats = await getCreditNoteStats();
    expect(stats.pendingCreditNotes).toBe(0);
    expect(stats.processedThisMonth).toBe(1);
    expect(stats.totalRefundedAmount).toBeGreaterThan(0);
  });

  it('CN-15 (#97): ignores client unitPrice tampering and uses DB saleItem.unitPrice', async () => {
    seedSale();

    const created = await createCreditNote({
      posSaleId: SALE_ID,
      reason: 'Intento de manipulación de precio',
      items: [{ partId: PART_1_ID, quantity: 2, unitPrice: 9999 }],
    });

    expect(created.success).toBe(true);
    expect(created.data.subtotal).toBe(100); // 2 * 50 (DB price), not 2 * 9999
    expect(created.data.taxAmount).toBe(12); // 12% of 100
    expect(created.data.total).toBe(112);
    expect(created.data.items[0]!.unitPrice).toBe(50);
  });

  it('CN-16 (#97): prevents double-cancellation atomically when concurrent claim fails', async () => {
    seedSale();
    const created = await createCreditNote({
      posSaleId: SALE_ID,
      reason: 'Devolución',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 50 }],
    });

    await cancelCreditNote(created.data.id, 'Primera cancelación');
    await expect(cancelCreditNote(created.data.id, 'Segunda cancelación')).rejects.toThrow(
      'Solo se pueden cancelar notas de crédito pendientes'
    );

    // Simulate concurrent race where findFirst saw PENDING but updateMany returned count: 0
    const cnId = '550e8400-e29b-41d4-a716-446655449999';
    state.creditNotes.set(cnId, {
      id: cnId,
      posSaleId: SALE_ID,
      tenantId: TENANT_ID,
      status: 'PENDING',
      notes: null,
      items: [{ partId: PART_1_ID, quantity: 1 }],
    });
    currentDb.creditNote.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(cancelCreditNote(cnId, 'Race condition')).rejects.toThrow(
      'Solo se pueden cancelar notas de crédito pendientes'
    );
    expect(state.parts.get(PART_1_ID)?.quantity).toBe(10); // Stock untouched
  });

  it('CN-17 (#97): denies VIEWER and TECHNICIAN on createCreditNote, processRefund, cancelCreditNote', async () => {
    seedSale();
    for (const role of ['VIEWER', 'TECHNICIAN'] as const) {
      vi.mocked(auth).mockResolvedValue({
        user: { id: USER_ID, tenantId: TENANT_ID, role },
      } as any);

      await expect(
        createCreditNote({
          posSaleId: SALE_ID,
          reason: 'Devolución',
          items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 50 }],
        })
      ).rejects.toThrow('No tienes permiso para crear notas de crédito');

      await expect(
        processRefund({
          creditNoteId: SALE_ID,
          refundMethod: 'CASH' as any,
        })
      ).rejects.toThrow('No tienes permiso para procesar reembolsos');

      await expect(cancelCreditNote(SALE_ID, 'Motivo válido')).rejects.toThrow(
        'No tienes permiso para cancelar notas de crédito'
      );
    }
  });

  it('CN-17b (#97): denies VIEWER and TECHNICIAN on all credit note read actions and allows MANAGER', async () => {
    seedSale();
    for (const role of ['VIEWER', 'TECHNICIAN'] as const) {
      vi.mocked(auth).mockResolvedValue({
        user: { id: USER_ID, tenantId: TENANT_ID, role },
      } as any);

      for (const promise of [
        getPOSSaleForReturn(SALE_ID),
        getCreditNotes(),
        getCreditNoteById(SALE_ID),
        getCreditNoteStats(),
        searchSalesForReturn('Lucía'),
        getCreditNoteForPrint(SALE_ID),
      ]) {
        await expect(promise).rejects.toThrow(AuthorizationError);
      }
    }

    vi.mocked(auth).mockResolvedValue({
      user: { id: USER_ID, tenantId: TENANT_ID, role: 'MANAGER' },
    } as any);
    await expect(getCreditNotes()).resolves.toEqual([]);
    await expect(getCreditNoteStats()).resolves.toBeDefined();
  });

  it('CN-18 (#101): rejects invalid UUIDs and oversized reasons cleanly via Zod safeParse', async () => {
    await expect(getPOSSaleForReturn('invalid-sale-id')).rejects.toThrow('Datos inválidos:');
    await expect(getCreditNoteById('invalid-cn-id')).rejects.toThrow('Datos inválidos:');
    await expect(getCreditNoteForPrint('invalid-cn-id')).rejects.toThrow('Datos inválidos:');
    await expect(cancelCreditNote('invalid-cn-id', 'Razón')).rejects.toThrow('Datos inválidos:');
    await expect(cancelCreditNote(SALE_ID, 'x'.repeat(501))).rejects.toThrow('Datos inválidos:');
    await expect(
      createCreditNote({
        posSaleId: 'not-a-uuid',
        reason: 'Razón',
        items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 50 }],
      })
    ).rejects.toThrow('Datos inválidos:');
  });

  it('CN-19 (#97): full return of a discounted POS sale prorates discount, matches sale.total, and sets FULLY_REFUNDED', async () => {
    seedSale({
      subtotal: 100,
      discountAmount: 50,
      taxRate: 12,
      taxAmount: 6,
      total: 56,
      items: [
        {
          id: SALE_ITEM_1_ID,
          partId: PART_1_ID,
          quantity: 1,
          unitPrice: 100,
          discount: 0,
          part: { id: PART_1_ID, name: 'Keyboard', price: 100, sku: 'KB-001' },
        },
      ],
      payments: [{ method: 'CASH', amount: 56 }],
    });

    const created = await createCreditNote({
      posSaleId: SALE_ID,
      reason: 'Devolución total de venta con descuento',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 100 }],
    });

    expect(created.success).toBe(true);
    expect(created.data.subtotal).toBe(50);
    expect(created.data.taxAmount).toBe(6);
    expect(created.data.total).toBe(56);
    expect(state.sales.get(SALE_ID)?.status).toBe('FULLY_REFUNDED');
  });

  it('CN-20 (#97): partial return of a discounted POS sale prorates discount and caps within remaining refundable', async () => {
    seedSale({
      subtotal: 300,
      discountAmount: 60,
      taxRate: 12,
      taxAmount: 28.8,
      total: 268.8,
      items: [
        {
          id: SALE_ITEM_1_ID,
          partId: PART_1_ID,
          quantity: 2,
          unitPrice: 100,
          discount: 0,
          part: { id: PART_1_ID, name: 'Keyboard', price: 100, sku: 'KB-001' },
        },
        {
          id: SALE_ITEM_2_ID,
          partId: PART_2_ID,
          quantity: 1,
          unitPrice: 100,
          discount: 0,
          part: { id: PART_2_ID, name: 'Mouse', price: 100, sku: 'MS-001' },
        },
      ],
      payments: [{ method: 'CASH', amount: 268.8 }],
    });

    const firstReturn = await createCreditNote({
      posSaleId: SALE_ID,
      reason: 'Devolución parcial con descuento',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 100 }],
    });

    expect(firstReturn.success).toBe(true);
    expect(firstReturn.data.subtotal).toBe(80);
    expect(firstReturn.data.taxAmount).toBe(9.6);
    expect(firstReturn.data.total).toBe(89.6);
    expect(firstReturn.data.total).toBeLessThanOrEqual(268.8);
    expect(state.sales.get(SALE_ID)?.status).toBe('PARTIALLY_REFUNDED');

    const secondReturn = await createCreditNote({
      posSaleId: SALE_ID,
      reason: 'Devolución del resto de la venta',
      items: [
        { partId: PART_1_ID, quantity: 1, unitPrice: 100 },
        { partId: PART_2_ID, quantity: 1, unitPrice: 100 },
      ],
    });

    expect(secondReturn.success).toBe(true);
    expect(secondReturn.data.subtotal).toBe(160);
    expect(secondReturn.data.taxAmount).toBe(19.2);
    expect(secondReturn.data.total).toBe(179.2);
    expect(Number(firstReturn.data.total) + Number(secondReturn.data.total)).toBeCloseTo(268.8, 2);
    expect(state.sales.get(SALE_ID)?.status).toBe('FULLY_REFUNDED');
  });

  it('CN-21 (#97): caps 0.01 rounding drift on final return of repeating-discount sale and blocks over-refund', async () => {
    seedSale({
      subtotal: 300,
      discountAmount: 100,
      taxRate: 12,
      taxAmount: 24,
      total: 224,
      items: [
        {
          id: SALE_ITEM_1_ID,
          partId: PART_1_ID,
          quantity: 3,
          unitPrice: 100,
          discount: 0,
          part: { id: PART_1_ID, name: 'Keyboard', price: 100, sku: 'KB-001' },
        },
      ],
      payments: [{ method: 'CASH', amount: 224 }],
    });

    const cn1 = await createCreditNote({
      posSaleId: SALE_ID,
      reason: 'Devolución 1/3',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 100 }],
    });
    expect(cn1.data.total).toBe(74.67);

    const cn2 = await createCreditNote({
      posSaleId: SALE_ID,
      reason: 'Devolución 2/3',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 100 }],
    });
    expect(cn2.data.total).toBe(74.67);

    // 3rd return would be 74.67, exceeding remaining 74.66 by 0.01 -> capped cleanly to 74.66
    const cn3 = await createCreditNote({
      posSaleId: SALE_ID,
      reason: 'Devolución 3/3',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 100 }],
    });
    expect(cn3.data.total).toBe(74.66);
    expect(Number(cn3.data.subtotal) + Number(cn3.data.taxAmount)).toBe(74.66);
    expect(Number(cn1.data.total) + Number(cn2.data.total) + Number(cn3.data.total)).toBe(224);
    expect(state.sales.get(SALE_ID)?.status).toBe('FULLY_REFUNDED');
  });

  it('CN-22 (#97): handles zero-subtotal sale without NaN and rejects when remaining refundable balance is exhausted', async () => {
    seedSale({
      subtotal: 0,
      discountAmount: 0,
      taxRate: 12,
      taxAmount: 0,
      total: 0,
      items: [
        {
          id: SALE_ITEM_1_ID,
          partId: PART_1_ID,
          quantity: 1,
          unitPrice: 0,
          discount: 0,
          part: { id: PART_1_ID, name: 'Keyboard', price: 0, sku: 'KB-001' },
        },
      ],
      payments: [{ method: 'CASH', amount: 0 }],
    });

    const zeroReturn = await createCreditNote({
      posSaleId: SALE_ID,
      reason: 'Devolución monto cero',
      items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 0 }],
    });
    expect(zeroReturn.data.subtotal).toBe(0);
    expect(zeroReturn.data.taxAmount).toBe(0);
    expect(zeroReturn.data.total).toBe(0);
    expect(state.sales.get(SALE_ID)?.status).toBe('FULLY_REFUNDED');

    // Seed a sale whose refundable total was already exhausted by an existing credit note
    const exhaustedSaleId = '550e8400-e29b-41d4-a716-446655440011';
    seedSale({
      id: exhaustedSaleId,
      subtotal: 200,
      discountAmount: 0,
      taxRate: 12,
      taxAmount: 24,
      total: 224,
      items: [
        {
          id: SALE_ITEM_1_ID,
          partId: PART_1_ID,
          quantity: 1,
          unitPrice: 100,
          discount: 0,
          part: { id: PART_1_ID, name: 'Keyboard', price: 100, sku: 'KB-001' },
        },
        {
          id: SALE_ITEM_2_ID,
          partId: PART_2_ID,
          quantity: 1,
          unitPrice: 100,
          discount: 0,
          part: { id: PART_2_ID, name: 'Mouse', price: 100, sku: 'MS-001' },
        },
      ],
    });
    state.creditNotes.set('550e8400-e29b-41d4-a716-446655448888', {
      id: '550e8400-e29b-41d4-a716-446655448888',
      posSaleId: exhaustedSaleId,
      tenantId: TENANT_ID,
      status: 'PROCESSED',
      total: 224,
      items: [{ partId: PART_1_ID, quantity: 1 }],
    });

    const stockBefore = state.parts.get(PART_2_ID)?.quantity;
    await expect(
      createCreditNote({
        posSaleId: exhaustedSaleId,
        reason: 'Intento de sobre-reembolso',
        items: [{ partId: PART_2_ID, quantity: 1, unitPrice: 100 }],
      })
    ).rejects.toThrow('excede el saldo reembolsable');
    expect(state.parts.get(PART_2_ID)?.quantity).toBe(stockBefore);
  });

  it('CN-23 (#97): settles 7-step round-up drift > 0.01 (7x10, discount 1, tax 16%, total 80.04) cleanly', async () => {
    seedSale({
      subtotal: 70,
      discountAmount: 1,
      taxRate: 16,
      taxAmount: 11.04,
      total: 80.04,
      items: [
        {
          id: SALE_ITEM_1_ID,
          partId: PART_1_ID,
          quantity: 7,
          unitPrice: 10,
          discount: 0,
          part: { id: PART_1_ID, name: 'Keyboard', price: 10, sku: 'KB-001' },
        },
      ],
      payments: [{ method: 'CASH', amount: 80.04 }],
    });

    const totals: number[] = [];
    for (let step = 1; step <= 7; step += 1) {
      const cn = await createCreditNote({
        posSaleId: SALE_ID,
        reason: `Devolución ${step}/7`,
        items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 10 }],
      });
      totals.push(Number(cn.data.total));
      expect(Math.round((Number(cn.data.subtotal) + Number(cn.data.taxAmount)) * 100) / 100).toBe(
        Number(cn.data.total),
      );
    }

    expect(totals.slice(0, 6)).toEqual([11.44, 11.44, 11.44, 11.44, 11.44, 11.44]);
    expect(totals[6]).toBe(11.4);
    const sumTotals = Math.round(totals.reduce((s, t) => s + t, 0) * 100) / 100;
    expect(sumTotals).toBe(80.04);
    expect(state.sales.get(SALE_ID)?.status).toBe('FULLY_REFUNDED');
  });

  it('CN-24 (#97): settles 7-step round-down drift > 0.01 (7x10, discount 2, tax 13%, total 76.84) to FULLY_REFUNDED', async () => {
    seedSale({
      subtotal: 70,
      discountAmount: 2,
      taxRate: 13,
      taxAmount: 8.84,
      total: 76.84,
      items: [
        {
          id: SALE_ITEM_1_ID,
          partId: PART_1_ID,
          quantity: 7,
          unitPrice: 10,
          discount: 0,
          part: { id: PART_1_ID, name: 'Keyboard', price: 10, sku: 'KB-001' },
        },
      ],
      payments: [{ method: 'CASH', amount: 76.84 }],
    });

    const totals: number[] = [];
    for (let step = 1; step <= 7; step += 1) {
      const cn = await createCreditNote({
        posSaleId: SALE_ID,
        reason: `Devolución ${step}/7`,
        items: [{ partId: PART_1_ID, quantity: 1, unitPrice: 10 }],
      });
      totals.push(Number(cn.data.total));
      expect(Math.round((Number(cn.data.subtotal) + Number(cn.data.taxAmount)) * 100) / 100).toBe(
        Number(cn.data.total),
      );
    }

    expect(totals.slice(0, 6)).toEqual([10.97, 10.97, 10.97, 10.97, 10.97, 10.97]);
    expect(totals[6]).toBe(11.02);
    const sumTotals = Math.round(totals.reduce((s, t) => s + t, 0) * 100) / 100;
    expect(sumTotals).toBe(76.84);
    expect(state.sales.get(SALE_ID)?.status).toBe('FULLY_REFUNDED');
  });
});
