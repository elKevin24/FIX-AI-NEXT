'use server';

import { auth } from '@/auth';
import {
  CreateUnavailabilitySchema,
  ToggleTechnicianSpecializationSchema,
} from '@/lib/schemas';
import { isAdmin, isManager, isViewer } from '@/lib/auth-utils';
import type { ActionResponse, ActionState } from '@/lib/types';
import { Specialization, TechnicianStatus } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import {
  CreateUnavailabilityUseCase,
  DeleteUnavailabilityUseCase,
  ToggleTechnicianSpecializationUseCase,
} from '@/use-cases/technicians/TechnicianUseCases';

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
  const statusValue: TechnicianStatus = reason;

  try {
    const result = await CreateUnavailabilityUseCase.execute({
      tenantId: session.user.tenantId,
      actorId: session.user.id,
      userId: targetUserId,
      startDate,
      endDate,
      reason: statusValue,
      notes,
    });

    if (result.success) {
      revalidatePath(`/dashboard/technicians/${targetUserId}/availability`);
    }

    return result;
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

  try {
    const result = await DeleteUnavailabilityUseCase.execute({
      tenantId: session.user.tenantId,
      actorId: session.user.id,
      actorRole: session.user.role,
      unavailabilityId: parsedId.data.id,
    });

    if (result.success && result.userId) {
      revalidatePath(`/dashboard/technicians/${result.userId}/availability`);
    }

    return { success: result.success, message: result.message };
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

  try {
    const result = await ToggleTechnicianSpecializationUseCase.execute({
      tenantId: session.user.tenantId,
      actorId: session.user.id,
      userId: parsed.data.userId,
      specialization: parsed.data.specialization,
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
