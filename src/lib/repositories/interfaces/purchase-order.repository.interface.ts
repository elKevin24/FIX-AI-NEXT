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

export interface IPurchaseOrderRepository {
  findMany(limit?: number): Promise<PurchaseOrderRecord[]>;
  createWithValidatedParts(
    supplier: string,
    items: CreatePurchaseOrderItemDTO[]
  ): Promise<CreatePurchaseOrderResult>;
  transitionStatusAtomically(
    orderId: string,
    status: 'RECEIVED' | 'CANCELLED'
  ): Promise<UpdatePurchaseOrderStatusResult>;
}
