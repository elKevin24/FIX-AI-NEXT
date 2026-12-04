import 'server-only';
import { NextRequest } from 'next/server';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { hasPermission, UserRole } from '@/lib/auth-utils';
import { QuotationExportSchema } from '@/lib/schemas';
import { QuotationStatus } from '@prisma/client';
import { formatCsvCell, iteratorToStream } from '@/lib/export-utils';

async function* makeQuotationsIterator(
  tenantId: string,
  userId: string,
  startDate?: string,
  endDate?: string,
  status?: QuotationStatus
): AsyncGenerator<string> {
  const db = getTenantPrisma(tenantId, userId);
  const BATCH_SIZE = 1000;
  let cursorId: string | undefined = undefined;

  yield 'ID,Número de Cotización,Cliente,Email,Teléfono,Subtotal,IVA,Descuento,Total,Estado,Válida Hasta,Fecha Creación\n';

  while (true) {
    const batch: Array<{
      id: string;
      quotationNumber: string;
      customerName: string;
      customerEmail: string | null;
      customerPhone: string | null;
      subtotal: unknown;
      taxAmount: unknown;
      discountAmount: unknown;
      total: unknown;
      status: string;
      validUntil: Date | null;
      createdAt: Date;
    }> = await db.pOSQuotation.findMany({
      take: BATCH_SIZE,
      skip: cursorId ? 1 : 0,
      cursor: cursorId ? { id: cursorId } : undefined,
      orderBy: { id: 'asc' },
      where: {
        ...(startDate && { createdAt: { gte: new Date(startDate) } }),
        ...(endDate && { createdAt: { lte: new Date(endDate + 'T23:59:59.999Z') } }),
        ...(status && { status: status as QuotationStatus }),
      },
      select: {
        id: true,
        quotationNumber: true,
        customerName: true,
        customerEmail: true,
        customerPhone: true,
        subtotal: true,
        taxAmount: true,
        discountAmount: true,
        total: true,
        status: true,
        validUntil: true,
        createdAt: true,
      },
    });

    if (batch.length === 0) break;

    let chunk = '';
    for (const q of batch) {
      const subtotal = Number(q.subtotal);
      const tax = Number(q.taxAmount);
      const discount = Number(q.discountAmount);
      const total = Number(q.total);
      const validUntil = q.validUntil ? q.validUntil.toISOString().split('T')[0] : '';
      const fecha = q.createdAt.toISOString().split('T')[0];

      chunk += `${[
        formatCsvCell(q.id),
        formatCsvCell(q.quotationNumber),
        formatCsvCell(q.customerName || 'Consumidor Final'),
        formatCsvCell(q.customerEmail || ''),
        formatCsvCell(q.customerPhone || ''),
        subtotal.toFixed(2),
        tax.toFixed(2),
        discount.toFixed(2),
        total.toFixed(2),
        formatCsvCell(q.status),
        formatCsvCell(validUntil),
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
  const raw = {
    startDate: searchParams.get('startDate') || undefined,
    endDate: searchParams.get('endDate') || undefined,
    status: searchParams.get('status') || undefined,
  };

  const parsed = QuotationExportSchema.safeParse(raw);
  if (!parsed.success) {
    return new Response(
      JSON.stringify({ error: 'Parámetros inválidos', details: parsed.error.flatten().fieldErrors }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const { startDate, endDate, status } = parsed.data;

  const iterator = makeQuotationsIterator(
    session.user.tenantId,
    session.user.id,
    startDate,
    endDate,
    status
  );
  const stream = iteratorToStream(iterator);
  const fecha = new Date().toISOString().split('T')[0];

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="cotizaciones-${fecha}.csv"`,
      'Cache-Control': 'no-cache',
    },
  });
}
