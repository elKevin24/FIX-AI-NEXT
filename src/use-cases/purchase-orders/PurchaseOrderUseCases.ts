import 'server-only';
import {
  type CreatePurchaseOrderItemDTO,
  type IPurchaseOrderRepository,
  PrismaPurchaseOrderRepository,
} from '@/lib/repositories';

export interface SerializedPurchaseItemDTO {
  id: string;
  partId: string;
  partName: string;
  partSku: string;
  quantity: number;
  unitCost: number;
}

export interface SerializedPurchaseOrderDTO {
  id: string;
  supplier: string;
  status: 'PENDING' | 'RECEIVED' | 'CANCELLED';
  orderDate: string;
  receivedDate: string | null;
  totalCost: number;
  items: SerializedPurchaseItemDTO[];
}

function serializePurchaseOrder(
  order: Awaited<ReturnType<IPurchaseOrderRepository['findMany']>>[number]
): SerializedPurchaseOrderDTO {
  return {
    id: order.id,
    supplier: order.supplier,
    status: order.status,
    orderDate: order.orderDate.toISOString(),
    receivedDate: order.receivedDate ? order.receivedDate.toISOString() : null,
    totalCost: Number(order.totalCost),
    items: order.items.map((item) => ({
      id: item.id,
      partId: item.partId,
      partName: item.part?.name ?? 'Repuesto eliminado',
      partSku: item.part?.sku ?? '-',
      quantity: item.quantity,
      unitCost: Number(item.unitCost),
    })),
  };
}

export interface PaginatedPurchaseOrdersDTO {
  items: SerializedPurchaseOrderDTO[];
  currentPage: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
  totalItems: number;
  stats: {
    totalOrders: number;
    pendingCount: number;
    receivedTotal: number;
  };
}

export class ListPurchaseOrdersUseCase {
  static async execute(
    tenantId: string,
    userId: string,
    limit = 100,
    repo?: IPurchaseOrderRepository
  ): Promise<SerializedPurchaseOrderDTO[]> {
    const purchaseOrderRepo =
      repo || new PrismaPurchaseOrderRepository(tenantId, userId);
    const orders = await purchaseOrderRepo.findMany(limit);
    return orders.map(serializePurchaseOrder);
  }
}

export class ListPurchaseOrdersPaginatedUseCase {
  static async execute(
    tenantId: string,
    userId: string,
    page = 1,
    pageSize = 20,
    repo?: IPurchaseOrderRepository
  ): Promise<PaginatedPurchaseOrdersDTO> {
    const purchaseOrderRepo =
      repo || new PrismaPurchaseOrderRepository(tenantId, userId);
    const safePage = Math.max(1, Math.trunc(page));
    const safePageSize = Math.min(Math.max(1, Math.trunc(pageSize)), 100);

    const [{ orders, totalItems }, stats] = await Promise.all([
      purchaseOrderRepo.findPaginated
        ? purchaseOrderRepo.findPaginated(safePage, safePageSize)
        : purchaseOrderRepo.findMany(safePageSize).then((list) => ({
            orders: list,
            totalItems: list.length,
          })),
      purchaseOrderRepo.getSummaryStats
        ? purchaseOrderRepo.getSummaryStats()
        : Promise.resolve({ totalOrders: 0, pendingCount: 0, receivedTotal: 0 }),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));

    return {
      items: orders.map(serializePurchaseOrder),
      currentPage: safePage,
      totalPages,
      hasNextPage: safePage < totalPages,
      hasPrevPage: safePage > 1,
      totalItems,
      stats,
    };
  }
}

export class CreatePurchaseOrderUseCase {
  static async execute(
    input: { supplier: string; items: CreatePurchaseOrderItemDTO[] },
    tenantId: string,
    userId: string,
    repo?: IPurchaseOrderRepository
  ) {
    const purchaseOrderRepo =
      repo || new PrismaPurchaseOrderRepository(tenantId, userId);
    return purchaseOrderRepo.createWithValidatedParts(input.supplier, input.items);
  }
}

export class UpdatePurchaseOrderStatusUseCase {
  static async execute(
    orderId: string,
    status: 'RECEIVED' | 'CANCELLED',
    tenantId: string,
    userId: string,
    repo?: IPurchaseOrderRepository
  ) {
    const purchaseOrderRepo =
      repo || new PrismaPurchaseOrderRepository(tenantId, userId);
    return purchaseOrderRepo.transitionStatusAtomically(orderId, status);
  }
}
