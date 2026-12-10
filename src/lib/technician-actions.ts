'use server';

import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import {
  CreateUnavailabilitySchema,
  ToggleTechnicianSpecializationSchema,
} from '@/lib/schemas';
import { isAdmin, isManager, isViewer } from '@/lib/auth-utils';
import type { ActionResponse, ActionState } from '@/lib/types';
import { Prisma, Specialization, TechnicianStatus } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

const DeleteUnavailabilitySchema = z.object({
  id: z.string().trim().min(1, 'ID requerido'),
});

export async function createUnavailability(
  prevState: ActionState,
  formData: FormData
): Promise<ActionResponse> {
  const session = await auth();
  if (!session?.user?.tenantId || !session.user.id) {
    return { success: false, message: 'No autorizado' };
  }

  if (isViewer(session.user.role)) {
    return {
      success: false,
      message: 'Los observadores no tienen permiso para gestionar disponibilidad.',
    };
  }

  // Parse fields manually to handle Dates
  const rawUserId = formData.get('userId');
  const rawStartDate = formData.get('startDate');
  const rawEndDate = formData.get('endDate');
  const rawReason = formData.get('reason');
  const rawNotes = formData.get('notes');

  const rawData = {
    userId:
      typeof rawUserId === 'string' && rawUserId.trim().length > 0
        ? rawUserId.trim()
        : undefined,
    startDate: typeof rawStartDate === 'string' ? rawStartDate : undefined,
    endDate: typeof rawEndDate === 'string' ? rawEndDate : undefined,
    reason: typeof rawReason === 'string' ? rawReason : undefined,
    notes: typeof rawNotes === 'string' ? rawNotes : null,
  };

  const validation = CreateUnavailabilitySchema.safeParse(rawData);

  if (!validation.success) {
    return {
      success: false,
      message: 'Error de validación',
      errors: validation.error.flatten().fieldErrors,
    };
  }

  const { userId, startDate, endDate, reason, notes } = validation.data;

  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return { success: false, message: 'Error de validación' };
  }

  // Security check: Only Admins/Managers can set for others. Non-viewer users can set for themselves.
  if (
    userId &&
    userId !== session.user.id &&
    !isAdmin(session.user.role) &&
    !isManager(session.user.role)
  ) {
    return {
      success: false,
      message: 'No tienes permisos para modificar la disponibilidad de otro usuario.',
    };
  }

  const targetUserId = userId || session.user.id;
  const tenantId = session.user.tenantId;
  const statusValue: TechnicianStatus = reason;

  try {
    const tenantDb = getTenantPrisma(tenantId, session.user.id);

    const txResult = await tenantDb.$transaction(async (tx: Prisma.TransactionClient) => {
      const targetUser = await tx.user.findFirst({
        where: { id: targetUserId, tenantId },
        select: { id: true },
      });

      if (!targetUser) {
        return { success: false as const, message: 'Usuario no encontrado en tu organización' };
      }

      // Check for overlaps scoped to tenant
      const overlaps = await tx.technicianUnavailability.findFirst({
        where: {
          userId: targetUserId,
          user: { tenantId },
          isActive: true,
          startDate: { lte: endDate },
          endDate: { gte: startDate },
        },
      });

      if (overlaps) {
        return {
          success: false as const,
          message: 'El rango de fechas seleccionado entra en conflicto con una ausencia existente.',
        };
      }

      await tx.technicianUnavailability.create({
        data: {
          userId: targetUserId,
          tenantId,
          startDate,
          endDate,
          reason: statusValue,
          notes,
          isActive: true,
        },
      });

      // If the absence starts today, update the user's main status
      const now = new Date();
      if (startDate <= now && endDate >= now) {
        await tx.user.updateMany({
          where: { id: targetUserId, tenantId },
          data: {
            status: statusValue,
            statusReason: notes ?? null,
          },
        });
      }

      return { success: true as const, message: 'Ausencia registrada correctamente' };
    });

    if (txResult.success) {
      revalidatePath(`/dashboard/technicians/${targetUserId}/availability`);
    }

    return txResult;
  } catch (error) {
    console.error('Error creating unavailability:', error);
    return { success: false, message: 'Error al registrar ausencia' };
  }
}

export async function deleteUnavailability(
  prevState: ActionState,
  formData: FormData
): Promise<ActionResponse> {
  const session = await auth();
  if (!session?.user?.tenantId || !session.user.id) {
    return { success: false, message: 'No autorizado' };
  }

  if (isViewer(session.user.role)) {
    return {
      success: false,
      message: 'Los observadores no tienen permiso para gestionar disponibilidad.',
    };
  }

  const rawId = formData.get('id');
  const parsedId = DeleteUnavailabilitySchema.safeParse({
    id: typeof rawId === 'string' ? rawId : '',
  });
  if (!parsedId.success) {
    return { success: false, message: 'ID requerido' };
  }

  const { id } = parsedId.data;
  const tenantId = session.user.tenantId;

  try {
    const tenantDb = getTenantPrisma(tenantId, session.user.id);

    const txResult = await tenantDb.$transaction(async (tx: Prisma.TransactionClient) => {
      // Check tenant ownership via user relation
      const record = await tx.technicianUnavailability.findFirst({
        where: {
          id,
          user: { tenantId },
        },
      });

      if (!record) {
        return { success: false as const, message: 'Registro no encontrado', userId: null };
      }

      if (
        record.userId !== session.user.id &&
        !isAdmin(session.user.role) &&
        !isManager(session.user.role)
      ) {
        return { success: false as const, message: 'No autorizado', userId: null };
      }

      const deleted = await tx.technicianUnavailability.deleteMany({
        where: {
          id,
          user: { tenantId },
        },
      });

      if (deleted.count === 0) {
        return { success: false as const, message: 'Registro no encontrado', userId: null };
      }

      // If this was the ACTIVE one (happening now), reset user status to AVAILABLE
      const now = new Date();
      if (record.startDate <= now && record.endDate >= now) {
        await tx.user.updateMany({
          where: { id: record.userId, tenantId },
          data: {
            status: 'AVAILABLE',
            statusReason: null,
          },
        });
      }

      return { success: true as const, message: 'Registro eliminado', userId: record.userId };
    });

    if (txResult.success && txResult.userId) {
      revalidatePath(`/dashboard/technicians/${txResult.userId}/availability`);
    }

    return { success: txResult.success, message: txResult.message };
  } catch (error) {
    console.error('Error deleting unavailability:', error);
    return { success: false, message: 'Error al eliminar registro' };
  }
}

export async function toggleTechnicianSpecialization(
  userId: string,
  specialization: Specialization
): Promise<ActionResponse> {
  const session = await auth();
  if (!session?.user?.tenantId || !session.user.id) {
    return { success: false, message: 'No autorizado' };
  }

  if (isViewer(session.user.role)) {
    return {
      success: false,
      message: 'Los observadores no pueden gestionar especializaciones.',
    };
  }

  const parsed = ToggleTechnicianSpecializationSchema.safeParse({
    userId,
    specialization,
  });
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message || 'Datos inválidos',
    };
  }

  if (
    parsed.data.userId !== session.user.id &&
    !isAdmin(session.user.role) &&
    !isManager(session.user.role)
  ) {
    return {
      success: false,
      message: 'No tienes permiso para editar las especializaciones de otro técnico.',
    };
  }

  const tenantId = session.user.tenantId;
  const tenantDb = getTenantPrisma(tenantId, session.user.id);

  try {
    const result = await tenantDb.$transaction(async (tx: Prisma.TransactionClient) => {
      const targetUser = await tx.user.findFirst({
        where: { id: parsed.data.userId, tenantId },
        select: { id: true },
      });

      if (!targetUser) {
        return {
          success: false as const,
          message: 'Técnico no encontrado en tu organización.',
        };
      }

      const existing = await tx.technicianSpecialization.findFirst({
        where: {
          userId: parsed.data.userId,
          specialization: parsed.data.specialization,
          user: { tenantId },
        },
      });

      if (existing) {
        await tx.technicianSpecialization.deleteMany({
          where: {
            id: existing.id,
            user: { tenantId },
          },
        });
        return {
          success: true as const,
          message: 'Especialización removida.',
        };
      }

      await tx.technicianSpecialization.create({
        data: {
          userId: parsed.data.userId,
          specialization: parsed.data.specialization,
        },
      });

      return {
        success: true as const,
        message: 'Especialización agregada.',
      };
    });

    if (result.success) {
      revalidatePath(`/dashboard/technicians/${parsed.data.userId}/availability`);
      revalidatePath('/dashboard/technicians');
    }

    return result;
  } catch (error) {
    console.error('Error toggling technician specialization:', error);
    return {
      success: false,
      message: 'Error al actualizar especialización.',
    };
  }
}
