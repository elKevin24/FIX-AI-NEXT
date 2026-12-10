import 'server-only';
import { InvoiceStatus, POSSaleStatus } from '@prisma/client';
import { getTenantPrisma } from '@/lib/tenant-prisma';

type TenantDb = ReturnType<typeof getTenantPrisma>;

export interface DateRange {
  startDate?: Date;
  endDate?: Date;
}

export class GetReportDataUseCase {
  static async execute(
    dates: DateRange,
    tenantId: string,
    db: TenantDb
  ) {
    const end = dates.endDate ? new Date(dates.endDate) : new Date();
    end.setUTCHours(23, 59, 59, 999);

    const start = dates.startDate
      ? new Date(dates.startDate)
      : new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);
    start.setUTCHours(0, 0, 0, 0);

    const dateFilter = {
      gte: start,
      lte: end,
    };

    const [
      ticketsByStatus,
      technicianStats,
      invoiceAgg,
      posAgg,
      invoiceHistory,
      posHistory,
      inventoryStats,
      inventoryParts,
      topParts
    ] = await Promise.all([
      // 1. Tickets by Status
      db.ticket.groupBy({
        by: ['status'],
        _count: { id: true },
        where: { createdAt: dateFilter }
      }),

      // 2. Technician Performance
      db.user.findMany({
        where: {
          tenantId,
          role: { in: ['TECHNICIAN', 'ADMIN'] },
        },
        select: {
          id: true,
          name: true,
          email: true,
          assignedTickets: {
            where: { createdAt: dateFilter },
            select: {
              status: true,
              createdAt: true,
              updatedAt: true,
            }
          }
        }
      }),

      // 3. Financials: Invoices Aggregation
      db.invoice.aggregate({
        _sum: { total: true, laborCost: true, partsCost: true },
        where: {
          tenantId,
          status: { not: InvoiceStatus.CANCELLED },
          issuedAt: dateFilter
        }
      }),

      // 4. Financials: POS Sales Aggregation
      db.pOSSale.aggregate({
        _sum: { total: true },
        where: {
          tenantId,
          status: POSSaleStatus.COMPLETED,
          createdAt: dateFilter
        }
      }),

      // 5. Invoice History (Optimized)
      db.invoice.findMany({
        where: {
          tenantId,
          status: { not: InvoiceStatus.CANCELLED },
          issuedAt: dateFilter
        },
        select: { total: true, issuedAt: true }
      }),

      // 6. POS History (Optimized)
      db.pOSSale.findMany({
        where: {
          tenantId,
          status: POSSaleStatus.COMPLETED,
          createdAt: dateFilter
        },
        select: { total: true, createdAt: true }
      }),

      // 7. Inventory Stats
      db.part.aggregate({
        _count: { id: true },
        _sum: { quantity: true },
        where: { tenantId }
      }),

      // 7b. Inventory Valuation & Low Stock
      typeof db.part.findMany === 'function'
        ? db.part.findMany({
            where: { tenantId },
            select: { quantity: true, minStock: true, cost: true },
          })
        : Promise.resolve([]),

      // 8. Top Selling Parts
      db.pOSSaleItem.findMany({
        where: {
          sale: {
            tenantId,
            status: POSSaleStatus.COMPLETED,
            createdAt: dateFilter
          }
        },
        include: { part: true }
      })
    ]);

    // Transform Data
    const technicianMetrics = technicianStats.map((tech) => {
      const closed = tech.assignedTickets.filter((t) => 
        t.status === 'RESOLVED' || t.status === 'CLOSED'
      ).length;
      
      const active = tech.assignedTickets.filter((t) => 
        t.status === 'OPEN' || t.status === 'IN_PROGRESS' || t.status === 'WAITING_FOR_PARTS' || t.status === 'WAITING_APPROVAL'
      ).length;

      return {
        name: tech.name || tech.email,
        closed,
        active,
        total: tech.assignedTickets.length
      };
    });

    // Calculate Revenue from Aggregations
    const totalInvoiceRevenue = Number(invoiceAgg._sum.total || 0);
    const totalPOSRevenue = Number(posAgg._sum.total || 0);
    const totalLaborRevenue = Number(invoiceAgg._sum.laborCost || 0);
    const totalPartsRevenue = Number(invoiceAgg._sum.partsCost || 0) + totalPOSRevenue; 
    
    // Historical Data for Charts (Group by Day)
    const historyMap = new Map<string, { date: string, invoice: number, pos: number }>();
    
    const addToHistory = (date: Date, type: 'invoice' | 'pos', amount: number) => {
      const key = date.toISOString().split('T')[0] as string;
      if (!historyMap.has(key)) {
        historyMap.set(key, { date: key, invoice: 0, pos: 0 });
      }
      const entry = historyMap.get(key)!;
      entry[type] += amount;
    };

    invoiceHistory.forEach((inv) => addToHistory(inv.issuedAt, 'invoice', Number(inv.total)));
    posHistory.forEach((sale) => addToHistory(sale.createdAt, 'pos', Number(sale.total)));

    const revenueHistory = Array.from(historyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    return {
      ticketsByStatus: ticketsByStatus.map((s) => ({
        status: s.status,
        count: s._count.id
      })),
      technicianMetrics,
      finances: {
        totalRevenue: totalInvoiceRevenue + totalPOSRevenue,
        invoiceRevenue: totalInvoiceRevenue,
        posRevenue: totalPOSRevenue,
        totalLaborRevenue,
        totalPartsRevenue,
        history: revenueHistory
      },
      inventory: {
        totalItems: inventoryStats._count.id,
        totalQuantity: inventoryStats._sum.quantity || 0,
        lowStockParts: inventoryParts.filter((p) => p.quantity <= (p.minStock ?? 5)).length,
        totalStockValue: inventoryParts.reduce(
          (acc, p) => acc + p.quantity * Number(p.cost || 0),
          0
        ),
        topSelling: (() => {
          const map = new Map<string, { name: string, quantity: number, total: number }>();
          topParts.forEach((item) => {
            const name = item.part?.name || 'Producto Desconocido';
            const qty = item.quantity;
            const total = (Number(item.quantity) * Number(item.unitPrice)) - Number(item.discount);
            if (!map.has(name)) {
              map.set(name, { name, quantity: 0, total: 0 });
            }
            const entry = map.get(name)!;
            entry.quantity += qty;
            entry.total += total;
          });
          return Array.from(map.values())
            .sort((a, b) => b.total - a.total)
            .slice(0, 5);
        })()
      }
    };
  }
}
