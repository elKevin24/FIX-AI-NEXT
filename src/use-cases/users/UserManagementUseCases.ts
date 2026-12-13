import 'server-only';
import bcryptjs from 'bcryptjs';
import type { UserRole, Prisma, Specialization } from '@prisma/client';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import {
  AuthorizationError,
  validateTenantAccess,
  canModifyUser,
  requireAdminOrManager,
  requirePermission,
  getAssignableRoles,
  isAdmin,
} from '@/lib/auth-utils';
import { validatePassword, generateTemporaryPassword } from '@/lib/password-utils';
import { buildUserWhereClause } from '@/lib/user-filters';
import { IUserRepository, PrismaUserRepository } from '@/lib/repositories';

type TenantDb = ReturnType<typeof getTenantPrisma>;

interface FieldValidationError extends Error {
  fieldErrors?: Record<string, string[]>;
}

function createFieldError(message: string, fieldErrors: Record<string, string[]>): FieldValidationError {
  const error: FieldValidationError = new Error(message);
  error.fieldErrors = fieldErrors;
  return error;
}

/** P2002 = violación de restricción única (carrera entre la comprobación previa y el INSERT/UPDATE). */
function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: string }).code === 'P2002'
  );
}

export interface CreateManagedUserInput {
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  name?: string | null;
  role: UserRole;
  password?: string | null;
  specializations?: Specialization[];
}

export class CreateManagedUserUseCase {
  static async execute(
    input: CreateManagedUserInput,
    creatorId: string,
    creatorRole: UserRole,
    tenantId: string,
    db: TenantDb,
    repo?: IUserRepository
  ) {
    if ((input.role as string) === 'SUPER_ADMIN') {
      throw new AuthorizationError('No está permitido crear usuarios con el rol Super Administrador');
    }

    requireAdminOrManager(creatorRole);

    const assignableRoles = getAssignableRoles(creatorRole);
    if (!isAdmin(creatorRole) && !assignableRoles.includes(input.role)) {
      throw new AuthorizationError(`No puedes asignar el rol ${input.role}. Roles disponibles: ${assignableRoles.join(', ')}`);
    }

    const userRepo = repo || new PrismaUserRepository(tenantId, creatorId, db);
    const existingUser = await userRepo.findByEmail(input.email, tenantId);

    if (existingUser) {
      throw createFieldError('El usuario ya existe', { email: ['Email ya registrado'] });
    }

    let finalPassword = input.password || undefined;
    let passwordMustChange = true;

    if (finalPassword) {
      const passwordValidation = validatePassword(finalPassword);
      if (!passwordValidation.valid) {
        throw createFieldError('Contraseña no cumple los requisitos', {
          password: passwordValidation.errors,
        });
      }
      passwordMustChange = false;
    } else {
      finalPassword = generateTemporaryPassword();
    }

    const hashedPassword = await bcryptjs.hash(finalPassword, 12);
    const firstName = input.firstName || '';
    const lastName = input.lastName || '';
    const name = input.name || `${firstName} ${lastName}`.trim() || input.email;

    let newUser;
    try {
      newUser = await userRepo.create({
        email: input.email,
        firstName,
        lastName,
        name,
        password: hashedPassword,
        role: input.role,
        tenantId,
        isActive: true,
        passwordMustChange,
        createdById: creatorId,
        updatedById: creatorId,
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        // Mensaje genérico: no revelar si el email existe en otro tenant.
        throw createFieldError('El usuario ya existe', { email: ['Email ya registrado'] });
      }
      throw error;
    }

    // Specializations only apply to technicians (#108)
    if (input.role === 'TECHNICIAN' && input.specializations && input.specializations.length > 0) {
      await db.technicianSpecialization.createMany({
        data: input.specializations.map((specialization) => ({
          userId: newUser.id,
          specialization,
        })),
        skipDuplicates: true,
      });
    }

    await db.auditLog.create({
      data: {
        action: 'USER_CREATED',
        module: 'USERS',
        details: JSON.stringify({
          newUserId: newUser.id,
          email: newUser.email,
          role: newUser.role,
          createdBy: creatorId,
        }),
        userId: creatorId,
        tenantId,
      },
    });

    return {
      newUser,
      finalPassword,
      passwordMustChange,
    };
  }
}

export interface UpdateManagedUserInput {
  userId: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  name?: string;
  role?: UserRole;
  password?: string;
}

export class UpdateManagedUserUseCase {
  static async execute(
    input: UpdateManagedUserInput,
    actorId: string,
    actorRole: UserRole,
    tenantId: string,
    db: TenantDb,
    repo?: IUserRepository
  ) {
    if ((input.role as string) === 'SUPER_ADMIN') {
      throw new AuthorizationError('No está permitido asignar el rol Super Administrador');
    }

    const userRepo = repo || new PrismaUserRepository(tenantId, actorId, db);
    const targetUser = await userRepo.findById(input.userId);

    if (!targetUser) {
      throw new Error('Usuario no encontrado');
    }

    validateTenantAccess(tenantId, targetUser.tenantId);

    // Proteger usuario SUPER_ADMIN
    if (targetUser.role === 'SUPER_ADMIN') {
      if (actorId !== input.userId) {
        throw new AuthorizationError('No autorizado para modificar al Super Administrador');
      }
      if (input.role && (input.role as string) !== 'SUPER_ADMIN') {
        throw new AuthorizationError('No se puede revocar el rol del Super Administrador');
      }
    }

    const isSelf = actorId === input.userId;

    if (!isSelf && targetUser.role !== 'SUPER_ADMIN') {
      requirePermission(actorRole, 'canEditUsers');

      if (!canModifyUser(actorRole, targetUser.role as UserRole, isSelf)) {
        throw new AuthorizationError('No puedes modificar usuarios de igual o mayor jerarquía');
      }
    }

    if (input.role && input.role !== targetUser.role) {
      if (!isAdmin(actorRole)) {
        throw new AuthorizationError('Solo los administradores pueden cambiar roles');
      }

      if (targetUser.role === 'ADMIN' && input.role !== 'ADMIN') {
        const adminCount = await userRepo.count({
          tenantId,
          role: 'ADMIN',
          isActive: true,
        });
        if (adminCount <= 1) {
          throw new Error('No puedes degradar al único administrador del tenant');
        }
      }
    }

    if (input.email && input.email !== targetUser.email) {
      const existingUser = await userRepo.findByEmail(input.email, tenantId);
      if (existingUser && existingUser.id !== input.userId) {
        throw createFieldError('Ya existe un usuario con este email', {
          email: ['Email ya registrado'],
        });
      }
    }

    const updateData: Record<string, unknown> = {
      updatedById: actorId,
    };

    if (input.email) updateData['email'] = input.email;
    if (input.firstName !== undefined) updateData['firstName'] = input.firstName || null;
    if (input.lastName !== undefined) updateData['lastName'] = input.lastName || null;
    if (input.firstName !== undefined || input.lastName !== undefined || input.name !== undefined) {
      const nextFirst = input.firstName !== undefined ? input.firstName : (targetUser.firstName || '');
      const nextLast = input.lastName !== undefined ? input.lastName : (targetUser.lastName || '');
      const combined = [nextFirst, nextLast].map((s) => s.trim()).filter(Boolean).join(' ');
      updateData['name'] =
        input.firstName !== undefined || input.lastName !== undefined
          ? combined
          : (input.name?.trim() || combined);
    }
    if (input.role) updateData['role'] = targetUser.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : input.role;

    if (input.password && input.password.length > 0) {
      const passwordValidation = validatePassword(input.password);
      if (!passwordValidation.valid) {
        throw createFieldError('Contraseña no cumple los requisitos', {
          password: passwordValidation.errors,
        });
      }
      updateData['password'] = await bcryptjs.hash(input.password, 12);
    }

    let updatedUser;
    try {
      updatedUser = await db.user.update({
        where: { id: input.userId },
        data: updateData,
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw createFieldError('Ya existe un usuario con este email', {
          email: ['Email ya registrado'],
        });
      }
      throw error;
    }

    const { password: updatedPasswordHash, ...safeChanges } = updateData;
    const auditChanges = updatedPasswordHash
      ? { ...safeChanges, passwordChanged: true }
      : safeChanges;

    await db.auditLog.create({
      data: {
        action: 'USER_UPDATED',
        module: 'USERS',
        details: JSON.stringify({
          userId: input.userId,
          changes: auditChanges,
          updatedBy: actorId,
        }),
        userId: actorId,
        tenantId,
      },
    });

    return { updatedUser };
  }
}

export class DeleteUserUseCase {
  static async execute(
    targetUserId: string,
    tenantId: string,
    actorId: string,
    actorRole: UserRole,
    db?: TenantDb,
    repo?: IUserRepository
  ) {
    requirePermission(actorRole, 'canDeleteUsers');

    if (targetUserId === actorId) {
      throw new Error('No puedes eliminar tu propio usuario');
    }

    const tenantDb = db || getTenantPrisma(tenantId, actorId);
    const userRepo = repo || new PrismaUserRepository(tenantId, actorId, tenantDb);
    const targetUser = await tenantDb.user.findUnique({
      where: { id: targetUserId },
      include: {
        _count: {
          select: {
            createdInvoices: true,
            updatedInvoices: true,
            invoiceHistory: true,
            receivedPayments: true,
            posSales: true,
            posQuotations: true,
            cashTransactions: true,
            creditNotesCreated: true,
            uploadedAttachments: true,
            assignedTickets: true,
          },
        },
      },
    });

    if (!targetUser) {
      throw new Error('Usuario no encontrado');
    }

    validateTenantAccess(tenantId, targetUser.tenantId);

    if (targetUser.role === 'SUPER_ADMIN') {
      throw new AuthorizationError('No es posible eliminar al Super Administrador del sistema');
    }

    if (!canModifyUser(actorRole, targetUser.role as UserRole, false)) {
      throw new AuthorizationError('No puedes eliminar usuarios de igual o mayor jerarquía');
    }

    const counts = (targetUser as { _count?: Record<string, number> })._count;
    if (counts) {
      const blockingEntries: string[] = [];
      if ((counts['createdInvoices'] ?? 0) > 0) blockingEntries.push(`${counts['createdInvoices']} factura(s)`);
      if ((counts['updatedInvoices'] ?? 0) > 0) blockingEntries.push(`${counts['updatedInvoices']} factura(s) actualizada(s)`);
      if ((counts['invoiceHistory'] ?? 0) > 0) blockingEntries.push(`${counts['invoiceHistory']} registro(s) de historial de facturas`);
      if ((counts['receivedPayments'] ?? 0) > 0) blockingEntries.push(`${counts['receivedPayments']} pago(s)`);
      if ((counts['posSales'] ?? 0) > 0) blockingEntries.push(`${counts['posSales']} venta(s) POS`);
      if ((counts['posQuotations'] ?? 0) > 0) blockingEntries.push(`${counts['posQuotations']} cotización(es)`);
      if ((counts['cashTransactions'] ?? 0) > 0) blockingEntries.push(`${counts['cashTransactions']} movimiento(s) de caja`);
      if ((counts['creditNotesCreated'] ?? 0) > 0) blockingEntries.push(`${counts['creditNotesCreated']} nota(s) de crédito`);
      if ((counts['uploadedAttachments'] ?? 0) > 0) blockingEntries.push(`${counts['uploadedAttachments']} adjunto(s)`);
      if ((counts['assignedTickets'] ?? 0) > 0) blockingEntries.push(`${counts['assignedTickets']} ticket(s) asignados`);

      if (blockingEntries.length > 0) {
        throw new Error(
          `No se puede eliminar este usuario porque tiene registros históricos asociados (${blockingEntries.join(', ')}). Desactiva la cuenta en su lugar.`
        );
      }
    }

    const deleted = await userRepo.delete(targetUserId);

    await tenantDb.auditLog.create({
      data: {
        action: 'USER_DEACTIVATED',
        module: 'USERS',
        details: JSON.stringify({
          deletedUserId: targetUserId,
          email: targetUser.email,
          deletedBy: actorId,
          type: 'HARD_DELETE',
        }),
        userId: actorId,
        tenantId,
      },
    });

    return deleted;
  }
}

export class DeactivateUserUseCase {
  static async execute(
    userId: string,
    actorId: string,
    actorRole: UserRole,
    tenantId: string,
    db: TenantDb,
    repo?: IUserRepository
  ) {
    requirePermission(actorRole, 'canDeactivateUsers');

    if (userId === actorId) {
      throw new Error('No puedes desactivar tu propia cuenta');
    }

    const userRepo = repo || new PrismaUserRepository(tenantId, actorId, db);
    const targetUser = await userRepo.findById(userId);

    if (!targetUser) {
      throw new Error('Usuario no encontrado');
    }

    validateTenantAccess(tenantId, targetUser.tenantId);

    if (!canModifyUser(actorRole, targetUser.role as UserRole, false)) {
      throw new AuthorizationError('No puedes desactivar usuarios de igual o mayor jerarquía');
    }

    if (targetUser.role === 'ADMIN') {
      const adminCount = await userRepo.count({
        tenantId,
        role: 'ADMIN',
        isActive: true,
      });
      if (adminCount <= 1) {
        throw new Error('No puedes desactivar al único administrador del tenant');
      }
    }

    await db.user.update({
      where: { id: userId },
      data: {
        isActive: false,
        updatedById: actorId,
      },
    });

    await db.auditLog.create({
      data: {
        action: 'USER_DEACTIVATED',
        module: 'USERS',
        details: JSON.stringify({
          userId,
          email: targetUser.email,
          deactivatedBy: actorId,
        }),
        userId: actorId,
        tenantId,
      },
    });

    return { success: true, message: 'Usuario desactivado exitosamente' };
  }
}

export class ReactivateUserUseCase {
  static async execute(
    userId: string,
    actorId: string,
    actorRole: UserRole,
    tenantId: string,
    db: TenantDb,
    repo?: IUserRepository
  ) {
    requirePermission(actorRole, 'canDeactivateUsers');

    const userRepo = repo || new PrismaUserRepository(tenantId, actorId, db);
    const targetUser = await userRepo.findById(userId);

    if (!targetUser) {
      throw new Error('Usuario no encontrado');
    }

    validateTenantAccess(tenantId, targetUser.tenantId);

    if (!canModifyUser(actorRole, targetUser.role as UserRole, actorId === userId)) {
      throw new AuthorizationError('No puedes reactivar usuarios de igual o mayor jerarquía');
    }

    if (targetUser.isActive) {
      throw new Error('El usuario ya está activo');
    }

    await db.user.update({
      where: { id: userId },
      data: {
        isActive: true,
        updatedById: actorId,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    await db.auditLog.create({
      data: {
        action: 'USER_REACTIVATED',
        module: 'USERS',
        details: JSON.stringify({
          userId,
          email: targetUser.email,
          reactivatedBy: actorId,
        }),
        userId: actorId,
        tenantId,
      },
    });

    return { success: true, message: 'Usuario reactivado exitosamente' };
  }
}

export class ResetPasswordUseCase {
  static async execute(
    userId: string,
    newPassword: string | undefined,
    actorId: string,
    actorRole: UserRole,
    tenantId: string,
    db: TenantDb,
    repo?: IUserRepository
  ) {
    const isSelf = userId === actorId;

    if (!isSelf) {
      requireAdminOrManager(actorRole);
    }

    const userRepo = repo || new PrismaUserRepository(tenantId, actorId, db);
    const targetUser = await userRepo.findById(userId);

    if (!targetUser) {
      throw new Error('Usuario no encontrado');
    }

    validateTenantAccess(tenantId, targetUser.tenantId);

    if (!isSelf && !canModifyUser(actorRole, targetUser.role as UserRole, false)) {
      throw new AuthorizationError('No puedes resetear la contraseña de usuarios de igual o mayor jerarquía');
    }

    let finalPassword = newPassword;
    let passwordMustChange = true;

    if (newPassword) {
      const passwordValidation = validatePassword(newPassword);
      if (!passwordValidation.valid) {
        throw createFieldError('Contraseña no cumple los requisitos', {
          newPassword: passwordValidation.errors,
        });
      }
      if (!isSelf) {
        passwordMustChange = true;
      } else {
        passwordMustChange = false;
      }
    } else {
      finalPassword = generateTemporaryPassword();
    }

    const hashedPassword = await bcryptjs.hash(finalPassword!, 12);

    await db.user.update({
      where: { id: userId },
      data: {
        password: hashedPassword,
        passwordMustChange,
        failedLoginAttempts: 0,
        lockedUntil: null,
        updatedById: actorId,
      },
    });

    await db.auditLog.create({
      data: {
        action: 'PASSWORD_RESET',
        module: 'USERS',
        details: JSON.stringify({
          userId,
          resetBy: actorId,
          isSelf,
          passwordMustChange,
        }),
        userId: actorId,
        tenantId,
      },
    });

    return {
      success: true,
      message: passwordMustChange
        ? `Contraseña reseteada. Nueva contraseña temporal: ${finalPassword}`
        : 'Contraseña actualizada exitosamente',
      temporaryPassword: passwordMustChange && !isSelf ? finalPassword : undefined,
    };
  }
}

export class ChangePasswordUseCase {
  static async execute(
    currentPassword: string,
    newPassword: string,
    userId: string,
    tenantId: string,
    db: TenantDb,
    repo?: IUserRepository
  ) {
    const userRepo = repo || new PrismaUserRepository(tenantId, userId, db);
    const user = await userRepo.findById(userId);

    if (!user || !user.password) {
      throw new Error('Usuario no encontrado');
    }

    const isCurrentPasswordValid = await bcryptjs.compare(currentPassword, user.password);
    if (!isCurrentPasswordValid) {
      throw createFieldError('Contraseña actual incorrecta', {
        currentPassword: ['Contraseña incorrecta'],
      });
    }

    const isSamePassword = await bcryptjs.compare(newPassword, user.password);
    if (isSamePassword) {
      throw createFieldError('La nueva contraseña debe ser diferente a la actual', {
        newPassword: ['Debe ser diferente a la actual'],
      });
    }

    const passwordValidation = validatePassword(newPassword);
    if (!passwordValidation.valid) {
      throw createFieldError('Contraseña no cumple los requisitos', {
        newPassword: passwordValidation.errors,
      });
    }

    const hashedPassword = await bcryptjs.hash(newPassword, 12);

    await db.user.update({
      where: { id: userId },
      data: {
        password: hashedPassword,
        passwordMustChange: false,
        updatedById: userId,
      },
    });

    await db.auditLog.create({
      data: {
        action: 'PASSWORD_CHANGED',
        module: 'USERS',
        details: JSON.stringify({
          userId,
          changedBySelf: true,
        }),
        userId,
        tenantId,
      },
    });

    return {
      success: true,
      message: 'Contraseña cambiada exitosamente',
    };
  }
}

export class GetUsersUseCase {
  static async execute(
    options: {
      includeInactive?: boolean;
      role?: UserRole;
      search?: string;
      sortBy?: string;
      sortOrder?: 'asc' | 'desc';
    } | undefined,
    tenantId: string,
    db: TenantDb
  ) {
    const where = buildUserWhereClause({
      tenantId,
      isActive: options?.includeInactive ? undefined : true,
      role: options?.role,
      search: options?.search,
    });

    const sortDirection: 'asc' | 'desc' = options?.sortOrder === 'asc' ? 'asc' : 'desc';

    let orderBy: Prisma.UserOrderByWithRelationInput;
    switch (options?.sortBy) {
      case 'name':
        orderBy = { name: sortDirection };
        break;
      case 'email':
        orderBy = { email: sortDirection };
        break;
      case 'role':
        orderBy = { role: sortDirection };
        break;
      case 'lastLoginAt':
        orderBy = { lastLoginAt: sortDirection };
        break;
      case 'createdAt':
      default:
        orderBy = { createdAt: sortDirection };
        break;
    }

    return await db.user.findMany({
      where,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        name: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
      orderBy,
    });
  }
}
