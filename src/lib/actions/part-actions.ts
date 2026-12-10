'use server';

import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import { CreatePartSchema, UpdatePartSchema } from '@/lib/schemas';
import { isSuperAdmin } from '@/lib/authz';
import { hasPermission } from '@/lib/auth-utils';
import type { UserRole } from '@prisma/client';
import { CreatePartUseCase, UpdatePartUseCase, DeletePartUseCase } from '@/use-cases/parts/PartUseCases';
import { ActionState } from '@/lib/types';

/**
 * Create a new part (Server Action)
 */
export async function createPart(prevState: ActionState, formData: FormData) {
    const session = await auth();
    if (!session?.user?.tenantId) {
        return { success: false, message: 'No autorizado' };
    }

    if (!hasPermission(session.user.role as UserRole, 'canEditParts')) {
        return { success: false, message: 'No tienes permiso para crear repuestos' };
    }

    const rawMinStock = formData.get('minStock');
    const data = {
        name: formData.get('name'),
        sku: formData.get('sku'),
        category: formData.get('category'),
        location: formData.get('location'),
        quantity: Number(formData.get('quantity')),
        minStock: rawMinStock !== null && String(rawMinStock).trim() !== '' ? Number(rawMinStock) : undefined,
        cost: Number(formData.get('cost')),
        price: Number(formData.get('price')),
    };

    const validatedFields = CreatePartSchema.safeParse(data);

    if (!validatedFields.success) {
        return { success: false, message: validatedFields.error.issues[0]?.message ?? 'Datos inválidos' };
    }

    try {
        await CreatePartUseCase.execute(validatedFields.data, session.user.tenantId, session.user.id);
    } catch (error) {
        console.error('Failed to create part:', error);
        return { success: false, message: error instanceof Error ? error.message : 'Error de base de datos: No se pudo crear el repuesto.' };
    }

    redirect('/dashboard/parts');
}

/**
 * Update an existing part (Server Action)
 */
export async function updatePart(prevState: ActionState, formData: FormData) {
    const session = await auth();
    if (!session?.user?.tenantId) {
        return { success: false, message: 'No autorizado' };
    }

    if (!hasPermission(session.user.role as UserRole, 'canEditParts')) {
        return { success: false, message: 'No tienes permiso para editar repuestos' };
    }

    const rawMinStock = formData.get('minStock');
    const data = {
        partId: formData.get('partId'),
        name: formData.get('name'),
        sku: formData.get('sku'),
        category: formData.get('category'),
        location: formData.get('location'),
        quantity: Number(formData.get('quantity')),
        minStock: rawMinStock !== null && String(rawMinStock).trim() !== '' ? Number(rawMinStock) : undefined,
        cost: Number(formData.get('cost')),
        price: Number(formData.get('price')),
    };

    const validatedFields = UpdatePartSchema.safeParse(data);

    if (!validatedFields.success) {
        return { success: false, message: validatedFields.error.issues[0]?.message ?? 'Datos inválidos' };
    }

    const superAdmin = isSuperAdmin(session.user);

    try {
        await UpdatePartUseCase.execute(validatedFields.data, session.user.tenantId, session.user.id, superAdmin);
    } catch (error) {
        console.error('Failed to update part:', error);
        return { success: false, message: error instanceof Error ? error.message : 'Error de base de datos: No se pudo actualizar el repuesto.' };
    }

    redirect('/dashboard/parts');
}

/**
 * Delete a part (Server Action)
 */
export async function deletePart(prevState: ActionState, formData: FormData) {
    const session = await auth();
    if (!session?.user?.tenantId) {
        return { success: false, message: 'No autorizado' };
    }

    if (!hasPermission(session.user.role as UserRole, 'canDeleteParts')) {
        return { success: false, message: 'No tienes permiso para eliminar repuestos' };
    }

    const partId = formData.get('partId') as string;

    if (!partId) {
        return { success: false, message: 'ID de repuesto requerido' };
    }

    const superAdmin = isSuperAdmin(session.user);

    try {
        await DeletePartUseCase.execute(partId, session.user.tenantId, session.user.id, superAdmin);
    } catch (error) {
        console.error('Failed to delete part:', error);
        return { success: false, message: error instanceof Error ? error.message : 'Error de base de datos: No se pudo eliminar el repuesto.' };
    }

    redirect('/dashboard/parts');
}
