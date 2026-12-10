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

    return orders.map((order) => ({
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
    }));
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
