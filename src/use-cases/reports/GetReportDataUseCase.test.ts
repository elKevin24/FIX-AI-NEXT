import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '@prisma/client';
import type { getTenantPrisma } from '@/lib/tenant-prisma';
import { GetReportDataUseCase } from './GetReportDataUseCase';

type TenantDb = ReturnType<typeof getTenantPrisma>;

describe('GetReportDataUseCase', () => {
  const tenantId = 'tenant-1';

  it('aggregates ticket counts, technician workload, daily revenue history, and inventory valuation', async () => {
    const db = {
      ticket: {
        groupBy: vi.fn().mockResolvedValueOnce([
          { status: 'OPEN', _count: { id: 3 } },
          { status: 'CLOSED', _count: { id: 5 } },
        ]),
      },
      user: {
        findMany: vi.fn().mockResolvedValueOnce([
          {
            id: 'tech-1',
            name: 'Carlos',
            email: 'carlos@taller.com',
            assignedTickets: [
              { status: 'OPEN', createdAt: new Date('2026-12-01T10:00:00Z'), updatedAt: new Date('2026-12-01T10:00:00Z') },
              { status: 'IN_PROGRESS', createdAt: new Date('2026-12-02T10:00:00Z'), updatedAt: new Date('2026-12-02T12:00:00Z') },
              { status: 'RESOLVED', createdAt: new Date('2026-12-03T10:00:00Z'), updatedAt: new Date('2026-12-03T15:00:00Z') },
            ],
          },
        ]),
      },
      invoice: {
        aggregate: vi.fn().mockResolvedValueOnce({
          _sum: {
            total: new Prisma.Decimal(1000),
            laborCost: new Prisma.Decimal(600),
            partsCost: new Prisma.Decimal(400),
          },
        }),
        findMany: vi.fn().mockResolvedValueOnce([
          { total: new Prisma.Decimal(400), issuedAt: new Date('2026-12-10T14:00:00Z') },
          { total: new Prisma.Decimal(600), issuedAt: new Date('2026-12-11T09:00:00Z') },
        ]),
      },
      pOSSale: {
        aggregate: vi.fn().mockResolvedValueOnce({
          _sum: { total: new Prisma.Decimal(350) },
        }),
        findMany: vi.fn().mockResolvedValueOnce([
          { total: new Prisma.Decimal(150), createdAt: new Date('2026-12-10T18:00:00Z') },
          { total: new Prisma.Decimal(200), createdAt: new Date('2026-12-12T11:00:00Z') },
        ]),
      },
      part: {
        aggregate: vi.fn().mockResolvedValueOnce({
          _count: { id: 3 },
          _sum: { quantity: 14 },
        }),
        findMany: vi.fn().mockResolvedValueOnce([
          { quantity: 2, minStock: 3, cost: new Prisma.Decimal(50) }, // low stock, value 100
          { quantity: 10, minStock: 2, cost: new Prisma.Decimal(20) }, // ok, value 200
          { quantity: 2, minStock: 2, cost: new Prisma.Decimal(25) }, // low stock (<=), value 50
        ]),
      },
      pOSSaleItem: {
        findMany: vi.fn().mockResolvedValueOnce([
          {
            quantity: 3,
            unitPrice: new Prisma.Decimal(100),
            discount: new Prisma.Decimal(20),
            part: { name: 'SSD NVMe' },
          },
          {
            quantity: 2,
            unitPrice: new Prisma.Decimal(50),
            discount: new Prisma.Decimal(0),
            part: { name: 'Pasta Térmica' },
          },
        ]),
      },
    } as unknown as TenantDb;

    const report = await GetReportDataUseCase.execute(
      {
        startDate: new Date('2026-12-01T00:00:00Z'),
        endDate: new Date('2026-12-15T00:00:00Z'),
      },
      tenantId,
      db
    );

    expect(report.ticketsByStatus).toEqual([
      { status: 'OPEN', count: 3 },
      { status: 'CLOSED', count: 5 },
    ]);
    expect(report.technicianMetrics).toEqual([
      { name: 'Carlos', closed: 1, active: 2, total: 3 },
    ]);
    expect(report.finances).toEqual({
      totalRevenue: 1350,
      invoiceRevenue: 1000,
      posRevenue: 350,
      totalLaborRevenue: 600,
      totalPartsRevenue: 750,
      history: [
        { date: '2026-12-10', invoice: 400, pos: 150 },
        { date: '2026-12-11', invoice: 600, pos: 0 },
        { date: '2026-12-12', invoice: 0, pos: 200 },
      ],
    });
    expect(report.inventory).toEqual({
      totalItems: 3,
      totalQuantity: 14,
      lowStockParts: 2,
      totalStockValue: 350,
      topSelling: [
        { name: 'SSD NVMe', quantity: 3, total: 280 },
        { name: 'Pasta Térmica', quantity: 2, total: 100 },
      ],
    });
  });

  it('subtracts PROCESSED credit notes from POS revenue so partially refunded sales reflect net income (#162)', async () => {
    const db = {
      ticket: { groupBy: vi.fn().mockResolvedValueOnce([]) },
      user: { findMany: vi.fn().mockResolvedValueOnce([]) },
      invoice: {
        aggregate: vi.fn().mockResolvedValueOnce({ _sum: { total: 0, laborCost: 0, partsCost: 0 } }),
        findMany: vi.fn().mockResolvedValueOnce([]),
      },
      pOSSale: {
        aggregate: vi.fn().mockResolvedValueOnce({ _sum: { total: new Prisma.Decimal(672) } }),
        findMany: vi.fn().mockResolvedValueOnce([
          { total: new Prisma.Decimal(168), createdAt: new Date('2026-12-29T10:00:00Z') },
          { total: new Prisma.Decimal(504), createdAt: new Date('2026-12-29T11:00:00Z') },
        ]),
      },
      creditNote: {
        aggregate: vi.fn().mockResolvedValueOnce({ _sum: { total: new Prisma.Decimal(84) } }),
        findMany: vi.fn().mockResolvedValueOnce([
          { total: new Prisma.Decimal(84), processedAt: new Date('2026-12-29T10:30:00Z') },
        ]),
      },
      part: {
        aggregate: vi.fn().mockResolvedValueOnce({ _count: { id: 0 }, _sum: { quantity: 0 } }),
        findMany: vi.fn().mockResolvedValueOnce([]),
      },
      pOSSaleItem: { findMany: vi.fn().mockResolvedValueOnce([]) },
    } as unknown as TenantDb;

    const report = await GetReportDataUseCase.execute(
      { startDate: new Date('2026-12-29T00:00:00Z'), endDate: new Date('2026-12-29T23:59:59Z') },
      tenantId,
      db
    );

    expect(report.finances.posRevenue).toBe(588);
    expect(report.finances.history).toEqual([{ date: '2026-12-29', invoice: 0, pos: 588 }]);
  });
});
