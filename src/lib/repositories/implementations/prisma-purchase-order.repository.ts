import 'server-only';
import { Prisma } from '@prisma/client';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import type {
  CreatePurchaseOrderItemDTO,
  CreatePurchaseOrderResult,
  IPurchaseOrderRepository,
  PurchaseOrderRecord,
  UpdatePurchaseOrderStatusResult,
} from '../interfaces/purchase-order.repository.interface';

export class PrismaPurchaseOrderRepository implements IPurchaseOrderRepository {
  constructor(
    private readonly tenantId: string,
    private readonly userId: string
  ) {}

  private get db() {
    return getTenantPrisma(this.tenantId, this.userId);
  }

  async findMany(limit = 100): Promise<PurchaseOrderRecord[]> {
    return this.db.purchaseOrder.findMany({
      include: {
        items: {
          include: {
            part: {
              select: {
                id: true,
                name: true,
                sku: true,
              },
            },
          },
        },
      },
      orderBy: { orderDate: 'desc' },
      take: limit,
    });
  }

  async findPaginated(page = 1, pageSize = 20) {
    const safePage = Math.max(1, Math.trunc(page));
    const safePageSize = Math.min(Math.max(1, Math.trunc(pageSize)), 100);
    const skip = (safePage - 1) * safePageSize;

    const [orders, totalItems] = await Promise.all([
      this.db.purchaseOrder.findMany({
        include: {
          items: {
            include: {
              part: {
                select: {
                  id: true,
                  name: true,
                  sku: true,
                },
              },
            },
          },
        },
        orderBy: { orderDate: 'desc' },
        take: safePageSize,
        skip,
      }),
      this.db.purchaseOrder.count(),
    ]);

    return { orders, totalItems };
  }

  async getSummaryStats() {
    const [totalOrders, pendingCount, receivedAgg] = await Promise.all([
      this.db.purchaseOrder.count(),
      this.db.purchaseOrder.count({ where: { status: 'PENDING' } }),
      this.db.purchaseOrder.aggregate({
        where: { status: 'RECEIVED' },
        _sum: { totalCost: true },
      }),
    ]);

    return {
      totalOrders,
      pendingCount,
      receivedTotal: Number(receivedAgg._sum.totalCost ?? 0),
    };
  }

  async createWithValidatedParts(
    supplier: string,
    items: CreatePurchaseOrderItemDTO[]
  ): Promise<CreatePurchaseOrderResult> {
    return this.db.$transaction(async (tx: Prisma.TransactionClient) => {
      const partIds = Array.from(new Set(items.map((item) => item.partId)));
      const validParts = await tx.part.findMany({
        where: { id: { in: partIds }, tenantId: this.tenantId },
        select: { id: true },
      });

      if (validParts.length !== partIds.length) {
        return {
          success: false,
          message: 'Uno o más repuestos seleccionados no pertenecen a tu taller.',
        };
      }

      const totalCost = items.reduce(
        (acc, item) => acc + item.quantity * item.unitCost,
        0
      );

      const created = await tx.purchaseOrder.create({
        data: {
          supplier,
          status: 'PENDING',
          totalCost,
          tenantId: this.tenantId,
          createdById: this.userId,
          updatedById: this.userId,
          items: {
            create: items.map((item) => ({
              partId: item.partId,
              quantity: item.quantity,
              unitCost: item.unitCost,
            })),
          },
        },
      });

      return {
        success: true,
        orderId: created.id,
        totalCost,
      };
    });
  }

  async transitionStatusAtomically(
    orderId: string,
    status: 'RECEIVED' | 'CANCELLED'
  ): Promise<UpdatePurchaseOrderStatusResult> {
    return this.db.$transaction(async (tx: Prisma.TransactionClient) => {
      const order = await tx.purchaseOrder.findFirst({
        where: { id: orderId, tenantId: this.tenantId },
        include: { items: true },
      });

      if (!order) {
        return {
          success: false,
          message: 'Orden de compra no encontrada.',
        };
      }

      if (order.status !== 'PENDING') {
        return {
          success: false,
          message: `La orden ya fue procesada (${order.status}).`,
        };
      }

      if (status === 'RECEIVED') {
        for (const item of order.items) {
          await tx.part.updateMany({
            where: { id: item.partId, tenantId: this.tenantId },
            data: {
              quantity: { increment: item.quantity },
              cost: item.unitCost,
              updatedById: this.userId,
            },
          });
        }
      }

      await tx.purchaseOrder.update({
        where: { id: order.id },
        data: {
          status,
          receivedDate: status === 'RECEIVED' ? new Date() : null,
          updatedById: this.userId,
        },
      });

      return {
        success: true,
        supplier: order.supplier,
      };
    });
  }
}
