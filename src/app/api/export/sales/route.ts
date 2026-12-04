import 'server-only';
import { NextRequest } from 'next/server';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { hasPermission, UserRole } from '@/lib/auth-utils';
import { formatCsvCell, iteratorToStream } from '@/lib/export-utils';

async function* makeSalesIterator(
  tenantId: string,
  userId: string,
  startDate?: string,
  endDate?: string
): AsyncGenerator<string> {
  const db = getTenantPrisma(tenantId, userId);
  const BATCH_SIZE = 1000;
  let cursorId: string | undefined = undefined;

  yield 'ID Venta,Número de Ticket,Cliente,Método de Pago,Subtotal,Descuento,Total,Fecha\n';

  while (true) {
    const batch: Array<{
      id: string;
      saleNumber: string;
      customerName: string;
      subtotal: unknown;
      discountAmount: unknown;
      total: unknown;
      createdAt: Date;
      payments: Array<{ method: string }>;
    }> = await db.pOSSale.findMany({
      take: BATCH_SIZE,
      skip: cursorId ? 1 : 0,
      cursor: cursorId ? { id: cursorId } : undefined,
      orderBy: { id: 'asc' },
      where: {
        ...(startDate && { createdAt: { gte: new Date(startDate) } }),
        ...(endDate && { createdAt: { lte: new Date(`${endDate}T23:59:59.999Z`) } }),
      },
      select: {
        id: true,
        saleNumber: true,
        customerName: true,
        subtotal: true,
        discountAmount: true,
        total: true,
        createdAt: true,
        payments: {
          select: { method: true },
          take: 1,
        },
      },
    });

    if (batch.length === 0) break;

    let chunk = '';
    for (const sale of batch) {
      const paymentMethod = sale.payments?.[0]?.method || 'N/A';
      const subtotal = Number(sale.subtotal);
      const discount = Number(sale.discountAmount);
      const total = Number(sale.total);
      const fecha = sale.createdAt.toISOString().split('T')[0];

      chunk += `${[
        formatCsvCell(sale.id),
        formatCsvCell(sale.saleNumber || ''),
        formatCsvCell(sale.customerName || 'Consumidor Final'),
        formatCsvCell(paymentMethod),
        subtotal.toFixed(2),
        discount.toFixed(2),
        total.toFixed(2),
        formatCsvCell(fecha),
      ].join(',')}\n`;
    }

    yield chunk;
    cursorId = batch[batch.length - 1]?.id;
    if (!cursorId) break;
  }
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return new Response('Unauthorized', { status: 401 });
  }

  if (!hasPermission(session.user.role as UserRole, 'canExportData')) {
    return new Response('Forbidden: Insufficient permissions for data export', { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const startDateRaw = searchParams.get('startDate');
  const endDateRaw = searchParams.get('endDate');
  const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

  if ((startDateRaw && !isoDateRegex.test(startDateRaw)) || (endDateRaw && !isoDateRegex.test(endDateRaw))) {
    return new Response(JSON.stringify({ error: 'Formato de fecha inválido (YYYY-MM-DD)' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const iterator = makeSalesIterator(
    session.user.tenantId,
    session.user.id,
    startDateRaw || undefined,
    endDateRaw || undefined
  );
  const stream = iteratorToStream(iterator);
  const fecha = new Date().toISOString().split('T')[0];

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="ventas-${fecha}.csv"`,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
