import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/auth';
import { UserRole } from '@prisma/client';
import { TicketAction, AuthorizationError } from '@/lib/auth-utils';
import { uuidField } from '@/lib/schemas';
import { ExecuteTicketActionUseCase } from '@/use-cases/tickets/ExecuteTicketActionUseCase';
import { NotFoundError, ValidationError, toClientMessage } from '@/lib/errors';

const TicketActionBodySchema = z.object({
  action: z.enum(
    ['take', 'assign', 'start', 'wait_for_parts', 'resume', 'resolve', 'deliver', 'cancel', 'reopen'],
    { error: 'Acción inválida o requerida' }
  ),
  assignedToId: uuidField('ID de técnico inválido').nullable().optional(),
  note: z.string({ error: 'La nota debe ser texto' }).max(1000, 'La nota es demasiado larga').nullable().optional(),
  cancellationReason: z.string({ error: 'El motivo de cancelación debe ser texto' }).max(500, 'El motivo de cancelación es demasiado largo').nullable().optional(),
});

/**
 * @swagger
 * /api/tickets/{id}/actions:
 *   post:
 *     summary: Perform actions on a ticket (assign, take, start, etc.)
 *     tags: [Tickets]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [action]
 *             properties:
 *               action:
 *                 type: string
 *                 enum: [take, assign, start, wait_for_parts, resume, resolve, deliver, cancel, reopen]
 *               assignedToId:
 *                 type: string
 *                 description: Required for 'assign' action
 *               note:
 *                 type: string
 *                 description: Optional note for the action
 *               cancellationReason:
 *                 type: string
 *                 description: Required for 'cancel' action
 *     responses:
 *       200:
 *         description: Action performed successfully
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.tenantId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const idValidation = uuidField('ID de ticket inválido').safeParse(id);
    if (!idValidation.success) {
      return NextResponse.json(
        { error: idValidation.error.issues[0]?.message || 'ID de ticket inválido' },
        { status: 400 }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const bodyValidation = TicketActionBodySchema.safeParse(rawBody);
    if (!bodyValidation.success) {
      return NextResponse.json(
        { error: bodyValidation.error.issues[0]?.message || 'Datos de acción inválidos' },
        { status: 400 }
      );
    }

    const { action, assignedToId, note, cancellationReason } = bodyValidation.data;

    const result = await ExecuteTicketActionUseCase.execute({
      ticketId: idValidation.data,
      action: action as TicketAction,
      tenantId: session.user.tenantId,
      userId: session.user.id,
      userRole: session.user.role as UserRole,
      userName: session.user.name,
      assignedToId: assignedToId ?? undefined,
      note: note ?? undefined,
      cancellationReason: cancellationReason ?? undefined,
    });

    return NextResponse.json({
      success: true,
      ticket: result.ticket,
      message: `Ticket ${action} successfully`,
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof NotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error('Error performing ticket action:', error);
    return NextResponse.json(
      { error: toClientMessage(error, 'Internal Server Error') },
      { status: 500 }
    );
  }
}
