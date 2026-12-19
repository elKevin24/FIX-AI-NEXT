'use server';

import { auth } from '@/auth';
import { isViewer, isAdmin, isManager } from '@/lib/auth-utils';
import {
  CreatePurchaseOrderSchema,
  UpdatePurchaseOrderStatusSchema,
} from '@/lib/schemas';
import { logAction } from '@/lib/audit-service';
import type { ActionResponse } from '@/lib/types';
import {
  ListPurchaseOrdersUseCase,
  ListPurchaseOrdersPaginatedUseCase,
  CreatePurchaseOrderUseCase,
  UpdatePurchaseOrderStatusUseCase,
  type PaginatedPurchaseOrdersDTO,
  type SerializedPurchaseItemDTO,
  type SerializedPurchaseOrderDTO,
} from '@/use-cases/purchase-orders';
import { revalidatePath } from 'next/cache';

export type SerializedPurchaseItem = SerializedPurchaseItemDTO;
export type SerializedPurchaseOrder = SerializedPurchaseOrderDTO;
export type PaginatedPurchaseOrders = PaginatedPurchaseOrdersDTO;

export async function getPurchaseOrders(): Promise<SerializedPurchaseOrder[]> {
  const session = await auth();
  if (!session?.user?.tenantId || !session.user.id) {
    throw new Error('No autorizado');
  }

  return ListPurchaseOrdersUseCase.execute(
    session.user.tenantId,
    session.user.id
  );
}

export async function getPurchaseOrdersPaginated(
  page = 1,
  pageSize = 20
): Promise<PaginatedPurchaseOrders> {
  const session = await auth();
  if (!session?.user?.tenantId || !session.user.id) {
    throw new Error('No autorizado');
  }

  return ListPurchaseOrdersPaginatedUseCase.execute(
    session.user.tenantId,
    session.user.id,
    page,
    pageSize
  );
}

export async function createPurchaseOrder(payload: {
  supplier: string;
  items: Array<{ partId: string; quantity: number; unitCost: number }>;
}): Promise<ActionResponse> {
  const session = await auth();
  if (!session?.user?.tenantId || !session.user.id) {
    return { success: false, message: 'No autorizado' };
  }

  if (isViewer(session.user.role)) {
    return {
      success: false,
      message: 'Los observadores no pueden crear órdenes de compra.',
    };
  }

  const parsed = CreatePurchaseOrderSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message || 'Datos de orden inválidos',
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  const { supplier, items } = parsed.data;
  const tenantId = session.user.tenantId;
  const userId = session.user.id;

  try {
    const result = await CreatePurchaseOrderUseCase.execute(
      { supplier, items },
      tenantId,
      userId
    );

    if (!result.success) {
      return {
        success: false,
        message: result.message || 'No se pudo registrar la orden de compra.',
      };
    }

    await logAction('PARTS_APPROVED', 'INVENTORY', {
      tenantId,
      userId,
      entityId: result.orderId,
      entityType: 'PurchaseOrder',
      metadata: { supplier, totalCost: result.totalCost, itemsCount: items.length },
    });

    revalidatePath('/dashboard/parts/purchase-orders');
    revalidatePath('/dashboard/parts');

    return {
      success: true,
      message: 'Orden de compra creada exitosamente.',
    };
  } catch (error) {
    console.error('Error creating purchase order:', error);
    return {
      success: false,
      message: 'Error al registrar la orden de compra.',
    };
  }
}

export async function updatePurchaseOrderStatus(
  orderId: string,
  status: 'RECEIVED' | 'CANCELLED'
): Promise<ActionResponse> {
  const session = await auth();
  if (!session?.user?.tenantId || !session.user.id) {
    return { success: false, message: 'No autorizado' };
  }

  if (!isAdmin(session.user.role) && !isManager(session.user.role)) {
    return {
      success: false,
      message: 'Solo administradores o gerentes pueden recibir o cancelar órdenes de compra.',
    };
  }

  const parsed = UpdatePurchaseOrderStatusSchema.safeParse({ orderId, status });
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message || 'Solicitud inválida',
    };
  }

  const tenantId = session.user.tenantId;
  const userId = session.user.id;

  try {
    const result = await UpdatePurchaseOrderStatusUseCase.execute(
      parsed.data.orderId,
      parsed.data.status,
      tenantId,
      userId
    );

    if (!result.success) {
      return {
        success: false,
        message: result.message || 'No se pudo actualizar la orden de compra.',
      };
    }

    await logAction(
      parsed.data.status === 'RECEIVED' ? 'PARTS_APPROVED' : 'PARTS_REJECTED',
      'INVENTORY',
      {
        tenantId,
        userId,
        entityId: parsed.data.orderId,
        entityType: 'PurchaseOrder',
        metadata: { status: parsed.data.status, supplier: result.supplier },
      }
    );

    revalidatePath('/dashboard/parts/purchase-orders');
    revalidatePath('/dashboard/parts');

    return {
      success: true,
      message:
        parsed.data.status === 'RECEIVED'
          ? 'Orden recibida y stock incrementado atómicamente.'
          : 'Orden de compra cancelada.',
    };
  } catch (error) {
    console.error('Error updating purchase order status:', error);
    return {
      success: false,
      message: 'Error al actualizar el estado de la orden de compra.',
    };
  }
}
