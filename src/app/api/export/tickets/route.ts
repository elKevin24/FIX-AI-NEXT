import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { hasPermission, UserRole } from '@/lib/auth-utils';
import { formatCsvCell, iteratorToStream } from '@/lib/export-utils';

async function* makeIterator(tenantId: string, userId: string): AsyncGenerator<string> {
  const db = getTenantPrisma(tenantId, userId);
  const BATCH_SIZE = 1000;
  let cursorId: string | undefined = undefined;

  yield 'ID,Ticket Number,Title,Status,Priority,Created At\n';

  while (true) {
    const batch: Array<{
      id: string;
      ticketNumber: string | null;
      title: string;
      status: string;
      priority: string;
      createdAt: Date;
    }> = await db.ticket.findMany({
      take: BATCH_SIZE,
      skip: cursorId ? 1 : 0,
      cursor: cursorId ? { id: cursorId } : undefined,
      orderBy: { id: 'asc' },
      select: {
        id: true,
        ticketNumber: true,
        title: true,
        status: true,
        priority: true,
        createdAt: true,
      },
    });

    if (batch.length === 0) break;

    let chunk = '';
    for (const ticket of batch) {
      chunk += `${[
        formatCsvCell(ticket.id),
        formatCsvCell(ticket.ticketNumber || ''),
        formatCsvCell(ticket.title),
        formatCsvCell(ticket.status),
        formatCsvCell(ticket.priority),
        formatCsvCell(ticket.createdAt.toISOString()),
      ].join(',')}\n`;
    }

    yield chunk;
    cursorId = batch[batch.length - 1]?.id;
    if (!cursorId) break;
  }
}

export async function GET(_req: NextRequest) {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return new NextResponse('Unauthorized', { status: 401 });
  }

  if (!hasPermission(session.user.role as UserRole, 'canExportData')) {
    return new NextResponse('Forbidden: Insufficient permissions for data export', { status: 403 });
  }

  const iterator = makeIterator(session.user.tenantId, session.user.id);
  const stream = iteratorToStream(iterator);

  return new NextResponse(stream, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="tickets-export-${new Date().toISOString().split('T')[0]}.csv"`,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
