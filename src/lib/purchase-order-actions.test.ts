import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import {
  getPurchaseOrders,
  getPurchaseOrdersPaginated,
  createPurchaseOrder,
  updatePurchaseOrderStatus,
} from './purchase-order-actions';

vi.mock('@/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/tenant-prisma', () => ({ getTenantPrisma: vi.fn() }));
vi.mock('@/lib/audit-service', () => ({ logAction: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

describe('purchase-order-actions (#108)', () => {
  const TENANT_ID = '123e4567-e89b-12d3-a456-426614174001';
  const ADMIN_ID = '123e4567-e89b-12d3-a456-426614174002';
  const PART_1 = '123e4567-e89b-12d3-a456-426614174003';
  const ORDER_1 = '123e4567-e89b-12d3-a456-426614174004';

  const mockDb = {
    purchaseOrder: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      count: vi.fn(),
      aggregate: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    part: {
      findMany: vi.fn(),
      updateMany: vi.fn(),
    },
    $transaction: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(auth).mockResolvedValue({
      user: { id: ADMIN_ID, tenantId: TENANT_ID, role: 'ADMIN' },
    } as never);
    vi.mocked(getTenantPrisma).mockReturnValue(mockDb as never);
    mockDb.$transaction.mockImplementation(
      async (cb: (tx: typeof mockDb) => Promise<unknown>) => cb(mockDb)
    );
  });

  it('lists purchase orders with serialized numbers and dates', async () => {
    mockDb.purchaseOrder.findMany.mockResolvedValue([
      {
        id: ORDER_1,
        supplier: 'Electronic Parts Co',
        status: 'PENDING',
        orderDate: new Date('2026-12-01T10:00:00Z'),
        receivedDate: null,
        totalCost: 250.5,
        items: [
          {
            id: 'item-1',
            partId: PART_1,
            quantity: 5,
            unitCost: 50.1,
            part: { id: PART_1, name: 'SSD 512GB', sku: 'SSD-512' },
          },
        ],
      },
    ]);

    const orders = await getPurchaseOrders();
    expect(orders).toHaveLength(1);
    expect(orders[0]?.totalCost).toBe(250.5);
    expect(orders[0]?.items[0]?.partName).toBe('SSD 512GB');
  });

  it('blocks VIEWER from creating a purchase order', async () => {
    vi.mocked(auth).mockResolvedValueOnce({
      user: { id: ADMIN_ID, tenantId: TENANT_ID, role: 'VIEWER' },
    } as never);

    const res = await createPurchaseOrder({
      supplier: 'DistTech',
      items: [{ partId: PART_1, quantity: 2, unitCost: 100 }],
    });

    expect(res.success).toBe(false);
    expect(res.message).toContain('observadores');
    expect(mockDb.purchaseOrder.create).not.toHaveBeenCalled();
  });

  it('rejects createPurchaseOrder if any partId does not belong to tenant', async () => {
    mockDb.part.findMany.mockResolvedValue([]);

    const res = await createPurchaseOrder({
      supplier: 'DistTech',
      items: [{ partId: PART_1, quantity: 2, unitCost: 100 }],
    });

    expect(res.success).toBe(false);
    expect(res.message).toContain('no pertenecen a tu taller');
    expect(mockDb.purchaseOrder.create).not.toHaveBeenCalled();
  });

  it('creates a purchase order with calculated totalCost', async () => {
    mockDb.part.findMany.mockResolvedValue([{ id: PART_1 }]);
    mockDb.purchaseOrder.create.mockResolvedValue({ id: ORDER_1 });

    const res = await createPurchaseOrder({
      supplier: 'DistTech',
      items: [{ partId: PART_1, quantity: 3, unitCost: 40 }],
    });

    expect(res.success).toBe(true);
    expect(mockDb.purchaseOrder.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          supplier: 'DistTech',
          totalCost: 120,
          tenantId: TENANT_ID,
        }),
      })
    );
  });

  it('atomically increments part stock and updates cost when status becomes RECEIVED', async () => {
    mockDb.purchaseOrder.findFirst.mockResolvedValue({
      id: ORDER_1,
      supplier: 'DistTech',
      status: 'PENDING',
      items: [{ id: 'item-1', partId: PART_1, quantity: 4, unitCost: 45 }],
    });
    mockDb.part.updateMany.mockResolvedValue({ count: 1 });
    mockDb.purchaseOrder.update.mockResolvedValue({ id: ORDER_1, status: 'RECEIVED' });

    const res = await updatePurchaseOrderStatus(ORDER_1, 'RECEIVED');

    expect(res.success).toBe(true);
    expect(mockDb.part.updateMany).toHaveBeenCalledWith({
      where: { id: PART_1, tenantId: TENANT_ID },
      data: {
        quantity: { increment: 4 },
        cost: 45,
        updatedById: ADMIN_ID,
      },
    });
    expect(mockDb.purchaseOrder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: ORDER_1 },
        data: expect.objectContaining({ status: 'RECEIVED' }),
      })
    );
  });

  it('returns paginated purchase orders with accurate tenant-wide stats (#111)', async () => {
    mockDb.purchaseOrder.findMany.mockResolvedValue([
      {
        id: ORDER_1,
        supplier: 'Electronic Parts Co',
        status: 'PENDING',
        orderDate: new Date('2026-12-01T10:00:00Z'),
        receivedDate: null,
        totalCost: 250.5,
        items: [],
      },
    ]);
    mockDb.purchaseOrder.count
      .mockResolvedValueOnce(25) // findPaginated total count
      .mockResolvedValueOnce(25) // getSummaryStats totalOrders
      .mockResolvedValueOnce(4); // getSummaryStats pendingCount
    mockDb.purchaseOrder.aggregate.mockResolvedValue({
      _sum: { totalCost: 4820.75 },
    });

    const res = await getPurchaseOrdersPaginated(2, 10);

    expect(res.items).toHaveLength(1);
    expect(res.currentPage).toBe(2);
    expect(res.totalPages).toBe(3);
    expect(res.hasNextPage).toBe(true);
    expect(res.hasPrevPage).toBe(true);
    expect(res.totalItems).toBe(25);
    expect(res.stats).toEqual({
      totalOrders: 25,
      pendingCount: 4,
      receivedTotal: 4820.75,
    });
  });
});
