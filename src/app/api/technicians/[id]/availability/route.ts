import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { logAction } from '@/lib/audit-service';
import { TechnicianStatus, type UserRole } from '@prisma/client';
import { isAdmin, isManager, canModifyUser } from '@/lib/auth-utils';
import { TechnicianUnavailabilitySchema } from '@/lib/schemas';
import { z } from 'zod';

const UpdateAvailabilitySchema = z.object({
  status: z.nativeEnum(TechnicianStatus).optional(),
  statusReason: z.string().max(500).optional().nullable(),
  maxConcurrentTickets: z.number().int().min(1).max(50).optional(),
});

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.tenantId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const db = getTenantPrisma(session.user.tenantId, session.user.id);

    const technician = await db.user.findFirst({
      where: {
        id,
      },
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
        maxConcurrentTickets: true,
        statusReason: true,
        availableFrom: true,
        availableUntil: true,
        unavailabilities: {
          where: {
            isActive: true,
          },
          orderBy: {
            startDate: 'asc',
          },
        },
        _count: {
          select: {
            assignedTickets: {
              where: {
                status: {
                  in: ['OPEN', 'IN_PROGRESS', 'WAITING_FOR_PARTS'],
                },
              },
            },
          },
        },
      },
    });

    if (!technician) {
      return NextResponse.json(
        { error: 'Technician not found' },
        { status: 404 }
      );
    }

    const currentWorkload = technician._count.assignedTickets;
    const maxConcurrentTickets = technician.maxConcurrentTickets || 5;
    const availableSlots = Math.max(0, maxConcurrentTickets - currentWorkload);
    const utilizationPercent = maxConcurrentTickets > 0 
      ? Math.min(100, Math.round((currentWorkload / maxConcurrentTickets) * 100))
      : 0;
    const isAvailable = technician.status === 'AVAILABLE' && availableSlots > 0;

    return NextResponse.json({
      ...technician,
      currentWorkload,
      maxConcurrentTickets,
      availableSlots,
      utilizationPercent,
      isAvailable,
    });
  } catch (error) {
    console.error('Error fetching technician availability:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.tenantId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const role = session.user.role as UserRole;
    const isAdminOrMgr = isAdmin(role) || isManager(role);
    const isSelf = session.user.id === id;

    if (!isAdminOrMgr && (!isSelf || role === 'VIEWER')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const rawBody = await req.json();
    const parsed = UpdateAvailabilitySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.issues },
        { status: 400 }
      );
    }

    const { status, statusReason, maxConcurrentTickets } = parsed.data;
    if (maxConcurrentTickets !== undefined && !isAdminOrMgr) {
      return NextResponse.json(
        { error: 'Forbidden: only admin or manager can change maxConcurrentTickets' },
        { status: 403 }
      );
    }

    const db = getTenantPrisma(session.user.tenantId, session.user.id);

    const technician = await db.user.findFirst({
      where: {
        id,
      },
    });

    if (!technician) {
      return NextResponse.json(
        { error: 'Technician not found' },
        { status: 404 }
      );
    }

    if (!canModifyUser(role, technician.role as UserRole, isSelf)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const updated = await db.user.update({
      where: { id },
      data: {
        ...(status && { status: status as TechnicianStatus }),
        ...(statusReason !== undefined && { statusReason }),
        ...(maxConcurrentTickets !== undefined && { maxConcurrentTickets }),
      },
      select: {
        id: true,
        name: true,
        status: true,
        maxConcurrentTickets: true,
        statusReason: true,
        availableFrom: true,
        availableUntil: true,
      },
    });

    await logAction('USER_UPDATED', 'USERS', {
        entityType: 'User',
        entityId: id,
        metadata: {
            action: 'UPDATE_AVAILABILITY',
            status,
            statusReason,
            maxConcurrentTickets
        },
        tenantId: session.user.tenantId,
        userId: session.user.id
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Error updating technician availability:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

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
    const role = session.user.role as UserRole;
    const isAdminOrMgr = isAdmin(role) || isManager(role);
    const isSelf = session.user.id === id;

    if (!isAdminOrMgr && (!isSelf || role === 'VIEWER')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const rawBody = await req.json();
    const parsed = TechnicianUnavailabilitySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Validation failed' },
        { status: 400 }
      );
    }

    const { startDate, endDate, reason, notes } = parsed.data;
    const start = new Date(startDate);
    const end = new Date(endDate);

    const db = getTenantPrisma(session.user.tenantId, session.user.id);

    const technician = await db.user.findFirst({
      where: {
        id,
      },
    });

    if (!technician) {
      return NextResponse.json(
        { error: 'Technician not found' },
        { status: 404 }
      );
    }

    if (!canModifyUser(role, technician.role as UserRole, isSelf)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const unavailability = await db.technicianUnavailability.create({
      data: {
        userId: id,
        tenantId: session.user.tenantId,
        startDate: start,
        endDate: end,
        reason: reason as TechnicianStatus,
        notes,
      },
    });

    const now = new Date();

    if (start <= now && end >= now) {
      await db.user.update({
        where: { id },
        data: {
          status: reason as TechnicianStatus,
          statusReason: notes,
          availableFrom: end,
        },
      });
    }

    await logAction('USER_UPDATED', 'USERS', {
        entityType: 'User',
        entityId: id,
        metadata: {
            action: 'CREATE_UNAVAILABILITY',
            startDate,
            endDate,
            reason,
            notes
        },
        tenantId: session.user.tenantId,
        userId: session.user.id
    });

    return NextResponse.json(unavailability, { status: 201 });
  } catch (error) {
    console.error('Error creating unavailability period:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}