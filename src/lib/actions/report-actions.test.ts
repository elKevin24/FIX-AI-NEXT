import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getReportData } from './report-actions';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';

vi.mock('@/auth');
vi.mock('@/lib/tenant-prisma');

describe('Report Actions', () => {
  const mockSession = {
    user: {
      id: 'user-1',
      tenantId: 'tenant-1',
      role: 'ADMIN',
    },
  };

  const mockDb: any = {
    ticket: {
      groupBy: vi.fn(),
    },
    user: {
      findMany: vi.fn(),
    },
    invoice: {
      aggregate: vi.fn(),
      findMany: vi.fn(),
    },
    pOSSale: {
      aggregate: vi.fn(),
      findMany: vi.fn(),
    },
    part: {
      aggregate: vi.fn(),
      findMany: vi.fn(),
    },
    pOSSaleItem: {
      findMany: vi.fn(),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (auth as any).mockResolvedValue(mockSession);
    (getTenantPrisma as any).mockReturnValue(mockDb);
    mockDb.part.findMany.mockResolvedValue([]);
  });

  it('debería lanzar error si el usuario no tiene sesión', async () => {
    (auth as any).mockResolvedValueOnce(null);
    await expect(getReportData()).rejects.toThrow('No autorizado');
  });

  it('debería lanzar error si el usuario es TECHNICIAN (RBAC)', async () => {
    (auth as any).mockResolvedValueOnce({
      user: { id: 'user-1', tenantId: 'tenant-1', role: 'TECHNICIAN' }
    });
    await expect(getReportData()).rejects.toThrow('No tienes permiso para generar reportes');
  });

  it('debería permitir acceso a MANAGER y VIEWER (canViewReports)', async () => {
    for (const role of ['MANAGER', 'VIEWER']) {
      (auth as any).mockResolvedValueOnce({
        user: { id: 'user-1', tenantId: 'tenant-1', role }
      });
      mockDb.ticket.groupBy.mockResolvedValueOnce([]);
      mockDb.user.findMany.mockResolvedValueOnce([]);
      mockDb.invoice.aggregate.mockResolvedValueOnce({ _sum: { total: 0, laborCost: 0, partsCost: 0 } });
      mockDb.pOSSale.aggregate.mockResolvedValueOnce({ _sum: { total: 0 } });
      mockDb.invoice.findMany.mockResolvedValueOnce([]);
      mockDb.pOSSale.findMany.mockResolvedValueOnce([]);
      mockDb.part.aggregate.mockResolvedValueOnce({ _count: { id: 0 }, _sum: { quantity: 0 } });
      mockDb.part.findMany.mockResolvedValueOnce([]);
      mockDb.pOSSaleItem.findMany.mockResolvedValueOnce([]);

      const res = await getReportData();
      expect(res.finances.totalRevenue).toBe(0);
    }
  });

  it('should return aggregated report data correctly including real inventory metrics and end-of-day range', async () => {
    mockDb.ticket.groupBy.mockResolvedValue([{ status: 'OPEN', _count: { id: 5 } }]);
    mockDb.user.findMany.mockResolvedValue([
      { id: 'tech-1', name: 'Tech 1', assignedTickets: [{ status: 'RESOLVED' }, { status: 'WAITING_APPROVAL' }] }
    ]);
    mockDb.invoice.aggregate.mockResolvedValue({
      _sum: { total: 1000, laborCost: 500, partsCost: 500 }
    });
    mockDb.pOSSale.aggregate.mockResolvedValue({
      _sum: { total: 200 }
    });
    mockDb.invoice.findMany.mockResolvedValue([{ total: 1000, issuedAt: new Date() }]);
    mockDb.pOSSale.findMany.mockResolvedValue([{ total: 200, createdAt: new Date() }]);
    mockDb.part.aggregate.mockResolvedValue({
      _count: { id: 2 }, _sum: { quantity: 12 }
    });
    mockDb.part.findMany.mockResolvedValue([
      { quantity: 2, minStock: 5, cost: 25, price: 40 },
      { quantity: 10, minStock: 5, cost: 15, price: 30 },
    ]);
    mockDb.pOSSaleItem.findMany.mockResolvedValue([
      { part: { name: 'Part A' }, quantity: 2, unitPrice: 10, discount: 0 }
    ]);

    const result = await getReportData(
      new Date('2026-12-01T00:00:00.000Z'),
      new Date('2026-12-08T00:00:00.000Z')
    );

    expect(result.ticketsByStatus).toEqual([{ status: 'OPEN', count: 5 }]);
    expect(result.technicianMetrics).toEqual([
      { name: 'Tech 1', closed: 1, active: 1, total: 2 }
    ]);
    expect(result.finances.totalRevenue).toBe(1200);
    expect(result.inventory.lowStockParts).toBe(1);
    expect(result.inventory.totalStockValue).toBe(200);
    expect(result.inventory.topSelling).toHaveLength(1);
    expect(result.inventory.topSelling[0]!.name).toBe('Part A');
    expect(result.inventory.topSelling[0]!.total).toBe(20);

    // Verify endDate is normalized to inclusive end of day (23:59:59.999Z)
    const ticketQueryArg = mockDb.ticket.groupBy.mock.calls[0]?.[0];
    expect(ticketQueryArg.where.createdAt.lte.toISOString()).toBe('2026-12-08T23:59:59.999Z');
    expect(ticketQueryArg.where.createdAt.gte.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });
});
