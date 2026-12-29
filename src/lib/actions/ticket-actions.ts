'use server';

import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { notFound, redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import {
    CreateTicketSchema,
    CreateBatchTicketsSchema,
    UpdateTicketSchema,
    UpdateTicketStatusSchema,
    DeleteTicketSchema,
    TicketCustomerInputSchema,
    AddTicketNoteSchema,
    DeleteTicketNoteSchema,
    AddPartToTicketSchema,
    TicketIdParamSchema,
    RejectTicketPartsSchema,
    RemovePartFromTicketSchema,
    AddServiceToTicketSchema,
    RemoveServiceFromTicketSchema,
} from '@/lib/schemas';
import { ActionState } from '@/lib/types';
import { notifyTicketCreated } from '@/lib/ticket-notifications';
import { TicketRepository } from '@/lib/repositories';
import { CreateTicketUseCase } from '@/use-cases/tickets/CreateTicketUseCase';
import { CreateBatchTicketsUseCase } from '@/use-cases/tickets/CreateBatchTicketsUseCase';
import { UpdateTicketUseCase } from '@/use-cases/tickets/UpdateTicketUseCase';
import { UpdateTicketStatusUseCase } from '@/use-cases/tickets/UpdateTicketStatusUseCase';
import { DeleteTicketUseCase } from '@/use-cases/tickets/DeleteTicketUseCase';
import { AddTicketNoteUseCase } from '@/use-cases/tickets/AddTicketNoteUseCase';
import { DeleteTicketNoteUseCase } from '@/use-cases/tickets/DeleteTicketNoteUseCase';
import { AddPartToTicketUseCase } from '@/use-cases/tickets/AddPartToTicketUseCase';
import { ApproveTicketPartsUseCase } from '@/use-cases/tickets/ApproveTicketPartsUseCase';
import { RejectTicketPartsUseCase } from '@/use-cases/tickets/RejectTicketPartsUseCase';
import { RemovePartFromTicketUseCase } from '@/use-cases/tickets/RemovePartFromTicketUseCase';
import { AddServiceToTicketUseCase } from '@/use-cases/tickets/AddServiceToTicketUseCase';
import { RemoveServiceFromTicketUseCase } from '@/use-cases/tickets/RemoveServiceFromTicketUseCase';
import { PublicCustomerApprovalUseCase } from '@/use-cases/tickets/PublicCustomerApprovalUseCase';
import { AuthorizationError, hasPermission, type UserRole } from '@/lib/auth-utils';
import { checkActionRateLimit, RateLimitExceededError } from '@/lib/rate-limit';
import { headers } from 'next/headers';

async function getPublicClientIp(): Promise<string> {
    try {
        const headerList = await headers();
        return headerList.get('x-forwarded-for')?.split(',')[0]?.trim() || headerList.get('x-real-ip') || '127.0.0.1';
    } catch {
        return '127.0.0.1';
    }
}

/**
 * Get ticket by ID for public status check.
 */
export async function getTicketById(rawId: string) {
    const ip = await getPublicClientIp();
    const rateLimit = await checkActionRateLimit(ip, 'public-ticket-view', 30, 60);
    if (!rateLimit.success) {
        throw new RateLimitExceededError(rateLimit.retryAfter);
    }

    const ticket = await TicketRepository.findPublicByIdOrNumber(rawId);

    if (!ticket) {
        notFound();
    }

    return ticket;
}

/**
 * Search ticket safely for client-side usage. Returns null when not found
 * instead of throwing, making it safe for UI error states.
 */
export async function searchTicket(rawId: string) {
    try {
        if (typeof rawId !== 'string' || !rawId.trim()) {
            return null;
        }
        const ip = await getPublicClientIp();
        const rateLimit = await checkActionRateLimit(ip, 'public-ticket-search', 30, 60);
        if (!rateLimit.success) {
            return null;
        }
        return await TicketRepository.findPublicByIdOrNumber(rawId);
    } catch (error) {
        console.error('Error searching ticket:', error);
        return null;
    }
}

/**
 * Public action for customer approval/rejection from /tickets/status.
 */
export async function publicCustomerApproval(
    ticketId: string,
    action: 'APPROVE' | 'REJECT',
    rejectionReason?: string,
    approvalToken?: string,
) {
    try {
        const ip = await getPublicClientIp();
        const rateLimit = await checkActionRateLimit(ip, 'public-customer-approval', 10, 300);
        if (!rateLimit.success) {
            return {
                success: false,
                message: 'Demasiados intentos. Intenta nuevamente en unos minutos.',
                ticketId,
                newStatus: '',
            };
        }
        return await PublicCustomerApprovalUseCase.execute({
            ticketId,
            action,
            rejectionReason,
            approvalToken,
        });
    } catch (error) {
        console.error('Failed public customer approval:', error);
        return {
            success: false,
            message: error instanceof Error ? error.message : 'Error al procesar la solicitud.',
            ticketId,
            newStatus: '',
        };
    }
}

/**
 * Create a new ticket with automatic customer lookup/creation (Server Action).
 */
export async function createTicket(
    prevState: ActionState | null,
    formData: FormData,
): Promise<ActionState> {
    const session = await auth();
    if (!session?.user?.tenantId) {
        return { success: false, message: 'No autorizado' };
    }
    if (!hasPermission(session.user.role as UserRole, 'canCreateTickets')) {
        return { success: false, message: 'No tienes permiso para crear tickets' };
    }

    const tenantId = session.user.tenantId;

    const rawData = {
        title: formData.get('title'),
        description: formData.get('description'),
        status: formData.get('status') || undefined,
        priority: formData.get('priority') || undefined,
        deviceType: formData.get('deviceType') || undefined,
        deviceModel: formData.get('deviceModel') || undefined,
        serialNumber: formData.get('serialNumber') || undefined,
        accessories: formData.get('accessories') || undefined,
        checkInNotes: formData.get('checkInNotes') || undefined,
    };

    const initialParts = parseJsonField<unknown[]>(formData.get('initialParts'), []);

    const validatedFields = CreateTicketSchema.safeParse({ ...rawData, initialParts });

    if (!validatedFields.success) {
        return {
            success: false,
            message: 'Error de validación',
            errors: validatedFields.error.flatten().fieldErrors as Record<string, string[]>,
        };
    }

    const customerValidation = TicketCustomerInputSchema.safeParse({
        customerName: formData.get('customerName'),
        customerId: formData.get('customerId'),
        customerEmail: formData.get('customerEmail'),
        customerPhone: formData.get('customerPhone'),
        customerDpi: formData.get('customerDpi'),
        customerNit: formData.get('customerNit'),
    });

    if (!customerValidation.success) {
        return {
            success: false,
            message: customerValidation.error.issues[0]?.message || 'El nombre del cliente o un ID válido es requerido.',
            errors: customerValidation.error.flatten().fieldErrors as Record<string, string[]>,
        };
    }

    try {
        await CreateTicketUseCase.execute({
            ticketData: validatedFields.data,
            customerInfo: customerValidation.data,
            tenantId,
            userId: session.user.id,
        });
    } catch (error) {
        console.error('Failed to create ticket:', error);
        return {
            success: false,
            message: error instanceof Error ? error.message : 'Error creando el ticket',
        };
    }

    redirect('/dashboard/tickets');
}

/**
 * Create multiple tickets for a single customer (Server Action for batch creation).
 */
export async function createBatchTickets(
    prevState: ActionState | null,
    formData: FormData,
): Promise<ActionState> {
    const session = await auth();
    if (!session?.user?.tenantId) {
        return { success: false, message: 'No autorizado' };
    }
    if (!hasPermission(session.user.role as UserRole, 'canCreateTickets')) {
        return { success: false, message: 'No tienes permiso para crear tickets' };
    }

    const rawTickets = formData.get('tickets');
    if (!rawTickets || typeof rawTickets !== 'string') {
        return { success: false, message: 'Customer name and ticket data are required.' };
    }

    const customerValidation = TicketCustomerInputSchema.safeParse({
        customerName: formData.get('customerName'),
        customerId: formData.get('customerId'),
        customerEmail: formData.get('customerEmail'),
        customerPhone: formData.get('customerPhone'),
        customerDpi: formData.get('customerDpi'),
        customerNit: formData.get('customerNit'),
    });

    if (!customerValidation.success) {
        return {
            success: false,
            message: customerValidation.error.issues[0]?.message || 'Datos de cliente inválidos.',
            errors: customerValidation.error.flatten().fieldErrors as Record<string, string[]>,
        };
    }

    let ticketsData: z.infer<typeof CreateBatchTicketsSchema>;
    try {
        const parsed = JSON.parse(rawTickets);
        const validated = CreateBatchTicketsSchema.safeParse(parsed);
        if (!validated.success) {
            return {
                success: false,
                message: 'Error de validación de tickets',
                errors: { tickets: [validated.error?.issues[0]?.message || 'Error de validación'] },
            };
        }
        ticketsData = validated.data;
    } catch {
        return { success: false, message: 'Invalid ticket data format.' };
    }

    let createdTicketIds: string[] = [];
    try {
        createdTicketIds = await CreateBatchTicketsUseCase.execute({
            ticketsData,
            customerInfo: customerValidation.data,
            tenantId: session.user.tenantId,
            userId: session.user.id,
        });

        revalidatePath('/dashboard/tickets');
    } catch (error) {
        console.error('Failed to create batch tickets:', error);
        return {
            success: false,
            message: 'Error de base de datos: No se pudieron crear los tickets.',
        };
    }

    if (formData.get('skipRedirect') === 'true') {
        return {
            success: true,
            message: '',
            data: { ticketIds: createdTicketIds },
        };
    }

    redirect('/dashboard/tickets');
}

/**
 * Update an existing ticket (Server Action).
 */
export async function updateTicket(
    prevState: ActionState | null,
    formData: FormData,
): Promise<ActionState> {
    const session = await auth();
    if (!session?.user?.tenantId) {
        return { success: false, message: 'No autorizado' };
    }
    if (!hasPermission(session.user.role as UserRole, 'canEditTickets')) {
        return { success: false, message: 'No tienes permiso para editar tickets' };
    }

    const { user } = session;
    const rawData: Record<string, unknown> = Object.fromEntries(formData);

    // Normalize empty strings to null/undefined for optional fields
    if (rawData['assignedToId'] === '') rawData['assignedToId'] = null;
    if (rawData['priority'] === '') rawData['priority'] = null;
    if (rawData['status'] === '') rawData['status'] = undefined;
    if (rawData['deviceType'] === '') rawData['deviceType'] = null;
    if (rawData['deviceModel'] === '') rawData['deviceModel'] = null;
    if (rawData['serialNumber'] === '') rawData['serialNumber'] = null;
    if (rawData['accessories'] === '') rawData['accessories'] = null;
    if (rawData['checkInNotes'] === '') rawData['checkInNotes'] = null;
    if (rawData['cancellationReason'] === '') rawData['cancellationReason'] = null;

    const validatedFields = UpdateTicketSchema.safeParse(rawData);

    if (!validatedFields.success) {
        return {
            success: false,
            message: 'Error de validación',
            errors: validatedFields.error.flatten().fieldErrors as Record<string, string[]>,
        };
    }

    try {
        await UpdateTicketUseCase.execute({
            validatedData: validatedFields.data,
            tenantId: user.tenantId,
            userId: user.id,
            userRole: user.role as UserRole,
            userName: user.name || 'Admin',
        });

        return { success: true, message: 'Ticket actualizado exitosamente' };
    } catch (error) {
        if (error instanceof AuthorizationError) {
            return { success: false, message: error.message };
        }
        console.error('Failed to update ticket:', error);
        return {
            success: false,
            message: error instanceof Error ? error.message : 'Error de base de datos: No se pudo actualizar el ticket.',
        };
    }
}

/**
 * Quick status update for a ticket (Server Action).
 */
export async function updateTicketStatus(
    prevState: ActionState | null,
    formData: FormData,
): Promise<ActionState> {
    const session = await auth();
    if (!session?.user?.tenantId) {
        return { success: false, message: 'No autorizado' };
    }
    if (!hasPermission(session.user.role as UserRole, 'canEditTickets')) {
        return { success: false, message: 'No tienes permiso para cambiar el estado' };
    }

    const parseResult = UpdateTicketStatusSchema.safeParse({
        ticketId: formData.get('ticketId') as string,
        status: formData.get('status') as string,
        note: formData.get('note') as string | null,
    });

    if (!parseResult.success) {
        return {
            success: false,
            message: parseResult.error.issues[0]?.message || 'Datos de estado inválidos.',
        };
    }

    const { user } = session;

    try {
        await UpdateTicketStatusUseCase.execute({
            ticketId: parseResult.data.ticketId,
            status: parseResult.data.status,
            note: parseResult.data.note,
            tenantId: user.tenantId,
            userId: user.id,
            userRole: user.role as UserRole,
        });

        revalidatePath(`/dashboard/tickets/${parseResult.data.ticketId}`);
        revalidatePath('/dashboard/tickets');
        return { success: true, message: 'Estado actualizado' };
    } catch (error) {
        if (error instanceof AuthorizationError) {
            return { success: false, message: error.message };
        }
        console.error('Failed to update ticket status:', error);
        return {
            success: false,
            message: error instanceof Error ? error.message : 'Error al actualizar el estado.',
        };
    }
}

/**
 * Delete a ticket (Server Action).
 */
export async function deleteTicket(
    prevState: ActionState | null,
    formData: FormData,
): Promise<ActionState> {
    const session = await auth();
    if (!session?.user?.tenantId) {
        return { success: false, message: 'No autorizado' };
    }
    if (!hasPermission(session.user.role as UserRole, 'canDeleteTickets')) {
        return { success: false, message: 'No tienes permiso para eliminar tickets' };
    }

    const parseResult = DeleteTicketSchema.safeParse({
        ticketId: formData.get('ticketId') as string,
        reason: formData.get('reason') as string,
    });

    if (!parseResult.success) {
        return {
            success: false,
            message: parseResult.error.issues[0]?.message || 'Datos de eliminación inválidos.',
        };
    }

    try {
        await DeleteTicketUseCase.execute({
            ticketId: parseResult.data.ticketId,
            reason: parseResult.data.reason,
            tenantId: session.user.tenantId,
            userId: session.user.id,
            userRole: session.user.role as UserRole,
        });
    } catch (error) {
        if (error instanceof AuthorizationError) {
            return { success: false, message: error.message };
        }
        console.error('Failed to delete ticket:', error);
        return {
            success: false,
            message: error instanceof Error ? error.message : 'Error de base de datos: No se pudo eliminar el ticket.',
        };
    }

    redirect('/dashboard/tickets');
}

/**
 * Add a note to a ticket (Server Action).
 */
export async function addTicketNote(
    prevState: ActionState | null,
    formData: FormData,
): Promise<ActionState> {
    const session = await auth();
    if (!session?.user?.tenantId || !session?.user?.id) {
        return { success: false, message: 'No autorizado' };
    }
    if (!hasPermission(session.user.role as UserRole, 'canAddTicketNotes')) {
        return { success: false, message: 'No tienes permiso para agregar notas' };
    }

    const parsed = AddTicketNoteSchema.safeParse({
        ticketId: formData.get('ticketId'),
        content: formData.get('content'),
        isInternal: formData.get('isInternal') === 'true',
    });

    if (!parsed.success) {
        return { success: false, message: parsed.error.issues[0]?.message || 'El contenido de la nota es requerido' };
    }

    try {
        await AddTicketNoteUseCase.execute({
            ticketId: parsed.data.ticketId,
            content: parsed.data.content,
            isInternal: parsed.data.isInternal,
            tenantId: session.user.tenantId,
            userId: session.user.id,
            userRole: session.user.role as UserRole,
        });

        return { success: true, message: 'Nota agregada correctamente' };
    } catch (error) {
        if (error instanceof AuthorizationError) {
            return { success: false, message: error.message };
        }
        console.error('Failed to add note:', error);
        return { success: false, message: 'Error de base de datos: No se pudo agregar la nota.' };
    }
}

/**
 * Delete a ticket note (Server Action).
 */
export async function deleteTicketNote(
    prevState: ActionState | null,
    formData: FormData,
): Promise<ActionState> {
    const session = await auth();
    if (!session?.user?.tenantId || !session?.user?.id) {
        return { success: false, message: 'No autorizado' };
    }

    const parsed = DeleteTicketNoteSchema.safeParse({
        noteId: formData.get('noteId'),
    });

    if (!parsed.success) {
        return { success: false, message: parsed.error.issues[0]?.message || 'ID de nota requerido' };
    }

    try {
        await DeleteTicketNoteUseCase.execute({
            noteId: parsed.data.noteId,
            tenantId: session.user.tenantId,
            userId: session.user.id,
            role: session.user.role,
            email: session.user.email,
        });

        return { success: true, message: 'Nota eliminada' };
    } catch (error) {
        console.error('Failed to delete note:', error);
        const message = error instanceof Error ? error.message : 'Error de base de datos: No se pudo eliminar la nota.';
        return { success: false, message };
    }
}

/**
 * Add a part to a ticket (Server Action).
 */
export async function addPartToTicket(
    prevState: ActionState | null,
    formData: FormData,
): Promise<ActionState> {
    const session = await auth();
    if (!session?.user?.tenantId) {
        return { success: false, message: 'No autorizado' };
    }
    if (!hasPermission(session.user.role as UserRole, 'canAddPartsToTicket')) {
        return { success: false, message: 'No tienes permiso para agregar repuestos al ticket' };
    }

    const rawQuantity = formData.get('quantity');
    const quantityNum = typeof rawQuantity === 'string' && rawQuantity.trim() !== '' ? Number(rawQuantity) : NaN;
    const parsed = AddPartToTicketSchema.safeParse({
        ticketId: formData.get('ticketId'),
        partId: formData.get('partId'),
        quantity: quantityNum,
    });

    if (!parsed.success) {
        return { success: false, message: parsed.error.issues[0]?.message || 'Datos inválidos' };
    }

    try {
        await AddPartToTicketUseCase.execute({
            ticketId: parsed.data.ticketId,
            partId: parsed.data.partId,
            quantity: parsed.data.quantity,
            tenantId: session.user.tenantId,
            userId: session.user.id,
            userRole: session.user.role as UserRole,
            email: session.user.email,
        });

        return { success: true, message: 'Repuesto agregado al ticket' };
    } catch (error) {
        console.error('Failed to add part to ticket:', error);
        return {
            success: false,
            message: error instanceof Error ? error.message : 'Error de base de datos: No se pudo agregar el repuesto.',
        };
    }
}

/**
 * Approve the customer-authorized parts of a ticket (Server Action).
 * The stock is decremented atomically by the DB trigger on approval.
 */
export async function approveTicketParts(
    prevState: ActionState | null,
    formData: FormData,
): Promise<ActionState> {
    const session = await auth();
    if (!session?.user?.tenantId) {
        return { success: false, message: 'No autorizado' };
    }
    if (!hasPermission(session.user.role as UserRole, 'canApproveTicketParts')) {
        return { success: false, message: 'No tienes permiso para aprobar repuestos' };
    }

    const parsed = TicketIdParamSchema.safeParse({
        ticketId: formData.get('ticketId'),
    });

    if (!parsed.success) {
        return { success: false, message: parsed.error.issues[0]?.message || 'Datos inválidos' };
    }

    try {
        await ApproveTicketPartsUseCase.execute({
            ticketId: parsed.data.ticketId,
            tenantId: session.user.tenantId,
            userId: session.user.id,
            email: session.user.email,
        });

        return { success: true, message: 'Repuestos aprobados. Se continúa con la reparación.' };
    } catch (error) {
        console.error('Failed to approve ticket parts:', error);
        return {
            success: false,
            message: error instanceof Error ? error.message : 'Error de base de datos: No se pudieron aprobar los repuestos.',
        };
    }
}

/**
 * Reject the pending parts of a ticket (Server Action).
 */
export async function rejectTicketParts(
    prevState: ActionState | null,
    formData: FormData,
): Promise<ActionState> {
    const session = await auth();
    if (!session?.user?.tenantId) {
        return { success: false, message: 'No autorizado' };
    }
    if (!hasPermission(session.user.role as UserRole, 'canApproveTicketParts')) {
        return { success: false, message: 'No tienes permiso para rechazar repuestos' };
    }

    const parsed = RejectTicketPartsSchema.safeParse({
        ticketId: formData.get('ticketId'),
        reason: formData.get('reason'),
    });

    if (!parsed.success) {
        return { success: false, message: parsed.error.issues[0]?.message || 'Datos inválidos' };
    }

    try {
        await RejectTicketPartsUseCase.execute({
            ticketId: parsed.data.ticketId,
            reason: parsed.data.reason,
            tenantId: session.user.tenantId,
            userId: session.user.id,
            email: session.user.email,
        });

        return { success: true, message: 'Repuestos rechazados por el cliente. Ticket rechazado.' };
    } catch (error) {
        console.error('Failed to reject ticket parts:', error);
        return {
            success: false,
            message: error instanceof Error ? error.message : 'Error de base de datos: No se pudieron rechazar los repuestos.',
        };
    }
}

/**
 * Remove a part from a ticket (Server Action).
 */
export async function removePartFromTicket(
    prevState: ActionState | null,
    formData: FormData,
): Promise<ActionState> {
    const session = await auth();
    if (!session?.user?.tenantId) {
        return { success: false, message: 'No autorizado' };
    }
    if (!hasPermission(session.user.role as UserRole, 'canAddPartsToTicket')) {
        return { success: false, message: 'No tienes permiso para remover repuestos del ticket' };
    }

    const parsed = RemovePartFromTicketSchema.safeParse({
        usageId: formData.get('usageId'),
    });

    if (!parsed.success) {
        return { success: false, message: parsed.error.issues[0]?.message || 'ID de uso requerido' };
    }

    try {
        await RemovePartFromTicketUseCase.execute({
            usageId: parsed.data.usageId,
            tenantId: session.user.tenantId,
            userId: session.user.id,
            userRole: session.user.role as UserRole,
            email: session.user.email,
        });

        return { success: true, message: 'Repuesto removido del ticket' };
    } catch (error) {
        console.error('Failed to remove part from ticket:', error);
        return {
            success: false,
            message: error instanceof Error ? error.message : 'Error de base de datos: No se pudo remover el repuesto.',
        };
    }
}

/**
 * Add a service to a ticket (Server Action).
 */
export async function addServiceToTicket(
    prevState: ActionState | null,
    formData: FormData,
): Promise<ActionState> {
    const session = await auth();
    if (!session?.user?.tenantId) {
        return { success: false, message: 'No autorizado' };
    }
    if (!hasPermission(session.user.role as UserRole, 'canEditTickets')) {
        return { success: false, message: 'No tienes permiso para agregar servicios al ticket' };
    }

    const parsed = AddServiceToTicketSchema.safeParse({
        ticketId: formData.get('ticketId'),
        serviceId: formData.get('serviceId'),
    });

    if (!parsed.success) {
        return { success: false, message: parsed.error.issues[0]?.message || 'Ticket y Servicio son requeridos' };
    }

    try {
        await AddServiceToTicketUseCase.execute({
            ticketId: parsed.data.ticketId,
            serviceId: parsed.data.serviceId,
            tenantId: session.user.tenantId,
            userId: session.user.id,
            userRole: session.user.role as UserRole,
        });

        return { success: true, message: 'Servicio agregado al ticket' };
    } catch (error) {
        console.error('Failed to add service to ticket:', error);
        return {
            success: false,
            message: error instanceof Error ? error.message : 'Error de base de datos: No se pudo agregar el servicio.',
        };
    }
}

/**
 * Remove a service from a ticket (Server Action).
 */
export async function removeServiceFromTicket(
    prevState: ActionState | null,
    formData: FormData,
): Promise<ActionState> {
    const session = await auth();
    if (!session?.user?.tenantId) {
        return { success: false, message: 'No autorizado' };
    }
    if (!hasPermission(session.user.role as UserRole, 'canEditTickets')) {
        return { success: false, message: 'No tienes permiso para eliminar servicios del ticket' };
    }

    const parsed = RemoveServiceFromTicketSchema.safeParse({
        serviceUsageId: formData.get('serviceUsageId'),
    });

    if (!parsed.success) {
        return { success: false, message: parsed.error.issues[0]?.message || 'ID de servicio requerido' };
    }

    try {
        await RemoveServiceFromTicketUseCase.execute({
            serviceUsageId: parsed.data.serviceUsageId,
            tenantId: session.user.tenantId,
            userId: session.user.id,
            userRole: session.user.role as UserRole,
        });

        return { success: true, message: 'Servicio eliminado del ticket' };
    } catch (error) {
        console.error('Failed to remove service from ticket:', error);
        return {
            success: false,
            message: error instanceof Error ? error.message : 'Error de base de datos: No se pudo eliminar el servicio.',
        };
    }
}

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

/** Safely parses a JSON string field, returning a fallback value on failure. */
function parseJsonField<T>(raw: FormDataEntryValue | null, fallback: T): T {
    if (!raw || typeof raw !== 'string') return fallback;
    try {
        return JSON.parse(raw) as T;
    } catch {
        return fallback;
    }
}
