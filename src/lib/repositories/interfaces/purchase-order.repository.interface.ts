export type PurchaseOrderStatusValue = 'PENDING' | 'RECEIVED' | 'CANCELLED';

export interface PurchaseOrderItemRecord {
  id: string;
  partId: string;
  quantity: number;
  unitCost: number | { toNumber(): number } | string;
  part?: {
    id: string;
    name: string;
    sku: string | null;
  } | null;
}

export interface PurchaseOrderRecord {
  id: string;
  supplier: string;
  status: PurchaseOrderStatusValue;
  orderDate: Date;
  receivedDate: Date | null;
  totalCost: number | { toNumber(): number } | string;
  items: PurchaseOrderItemRecord[];
}

export interface CreatePurchaseOrderItemDTO {
  partId: string;
  quantity: number;
  unitCost: number;
}

export interface CreatePurchaseOrderResult {
  success: boolean;
  orderId?: string;
  totalCost?: number;
  message?: string;
}

export interface UpdatePurchaseOrderStatusResult {
  success: boolean;
  supplier?: string;
  message?: string;
}

export interface PurchaseOrderSummaryStats {
  totalOrders: number;
  pendingCount: number;
  receivedTotal: number;
}

export interface PaginatedPurchaseOrdersResult {
  orders: PurchaseOrderRecord[];
  totalItems: number;
}

export interface IPurchaseOrderRepository {
  findMany(limit?: number): Promise<PurchaseOrderRecord[]>;
  findPaginated?(page: number, pageSize: number): Promise<PaginatedPurchaseOrdersResult>;
  getSummaryStats?(): Promise<PurchaseOrderSummaryStats>;
  createWithValidatedParts(
    supplier: string,
    items: CreatePurchaseOrderItemDTO[]
  ): Promise<CreatePurchaseOrderResult>;
  transitionStatusAtomically(
    orderId: string,
    status: 'RECEIVED' | 'CANCELLED'
  ): Promise<UpdatePurchaseOrderStatusResult>;
}
