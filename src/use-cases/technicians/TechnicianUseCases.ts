import 'server-only';
import type { Prisma, Specialization, TechnicianStatus, UserRole } from '@prisma/client';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { isAdmin, isManager } from '@/lib/auth-utils';

type TenantDb = ReturnType<typeof getTenantPrisma>;

export interface TechnicianActionResult {
  success: boolean;
  message: string;
}

export interface DeleteUnavailabilityResult extends TechnicianActionResult {
  userId: string | null;
}

export interface CreateUnavailabilityInput {
  tenantId: string;
  actorId: string;
  userId: string;
  startDate: Date;
  endDate: Date;
  reason: TechnicianStatus;
  notes?: string | null;
}

export class CreateUnavailabilityUseCase {
  static async execute(
    input: CreateUnavailabilityInput,
    db?: TenantDb
  ): Promise<TechnicianActionResult> {
    const { tenantId, actorId, userId, startDate, endDate, reason, notes } = input;
    const tenantDb = db ?? getTenantPrisma(tenantId, actorId);

    return tenantDb.$transaction(async (tx: Prisma.TransactionClient) => {
      const targetUser = await tx.user.findFirst({
        where: { id: userId, tenantId },
        select: { id: true },
      });

      if (!targetUser) {
        return { success: false, message: 'Usuario no encontrado en tu organización' };
      }

      // Check for overlaps scoped to tenant
      const overlaps = await tx.technicianUnavailability.findFirst({
        where: {
          userId,
          user: { tenantId },
          isActive: true,
          startDate: { lte: endDate },
          endDate: { gte: startDate },
        },
      });

      if (overlaps) {
        return {
          success: false,
          message: 'El rango de fechas seleccionado entra en conflicto con una ausencia existente.',
        };
      }

      await tx.technicianUnavailability.create({
        data: {
          userId,
          tenantId,
          startDate,
          endDate,
          reason,
          notes,
          isActive: true,
        },
      });

      // If the absence starts today, update the user's main status
      const now = new Date();
      if (startDate <= now && endDate >= now) {
        await tx.user.updateMany({
          where: { id: userId, tenantId },
          data: {
            status: reason,
            statusReason: notes ?? null,
          },
        });
      }

      return { success: true, message: 'Ausencia registrada correctamente' };
    });
  }
}

export interface DeleteUnavailabilityInput {
  tenantId: string;
  actorId: string;
  actorRole: UserRole;
  unavailabilityId: string;
}

export class DeleteUnavailabilityUseCase {
  static async execute(
    input: DeleteUnavailabilityInput,
    db?: TenantDb
  ): Promise<DeleteUnavailabilityResult> {
    const { tenantId, actorId, actorRole, unavailabilityId } = input;
    const tenantDb = db ?? getTenantPrisma(tenantId, actorId);

    return tenantDb.$transaction(async (tx: Prisma.TransactionClient) => {
      // Check tenant ownership via user relation
      const record = await tx.technicianUnavailability.findFirst({
        where: {
          id: unavailabilityId,
          user: { tenantId },
        },
      });

      if (!record) {
        return { success: false, message: 'Registro no encontrado', userId: null };
      }

      if (record.userId !== actorId && !isAdmin(actorRole) && !isManager(actorRole)) {
        return { success: false, message: 'No autorizado', userId: null };
      }

      const deleted = await tx.technicianUnavailability.deleteMany({
        where: {
          id: unavailabilityId,
          user: { tenantId },
        },
      });

      if (deleted.count === 0) {
        return { success: false, message: 'Registro no encontrado', userId: null };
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

      return { success: true, message: 'Registro eliminado', userId: record.userId };
    });
  }
}

export interface ToggleTechnicianSpecializationInput {
  tenantId: string;
  actorId: string;
  userId: string;
  specialization: Specialization;
}

export class ToggleTechnicianSpecializationUseCase {
  static async execute(
    input: ToggleTechnicianSpecializationInput,
    db?: TenantDb
  ): Promise<TechnicianActionResult> {
    const { tenantId, actorId, userId, specialization } = input;
    const tenantDb = db ?? getTenantPrisma(tenantId, actorId);

    return tenantDb.$transaction(async (tx: Prisma.TransactionClient) => {
      const targetUser = await tx.user.findFirst({
        where: { id: userId, tenantId },
        select: { id: true },
      });

      if (!targetUser) {
        return {
          success: false,
          message: 'Técnico no encontrado en tu organización.',
        };
      }

      const existing = await tx.technicianSpecialization.findFirst({
        where: {
          userId,
          specialization,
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
          success: true,
          message: 'Especialización removida.',
        };
      }

      await tx.technicianSpecialization.create({
        data: {
          userId,
          specialization,
        },
      });

      return {
        success: true,
        message: 'Especialización agregada.',
      };
    });
  }
}
