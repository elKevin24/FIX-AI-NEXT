import 'server-only';
import { NextRequest } from 'next/server';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { hasPermission, UserRole } from '@/lib/auth-utils';
import { formatCsvCell, iteratorToStream } from '@/lib/export-utils';

async function* makeInventoryIterator(tenantId: string, userId: string): AsyncGenerator<string> {
  const db = getTenantPrisma(tenantId, userId);
  const BATCH_SIZE = 1000;
  let cursorId: string | undefined = undefined;

  yield 'ID,Nombre,SKU,Stock Actual,Stock Mínimo,Costo,Precio,Total Valorizado\n';

  while (true) {
    const batch: Array<{
      id: string;
      name: string;
      sku: string | null;
      quantity: number;
      minStock: number;
      cost: unknown;
      price: unknown;
    }> = await db.part.findMany({
      take: BATCH_SIZE,
      skip: cursorId ? 1 : 0,
      cursor: cursorId ? { id: cursorId } : undefined,
      orderBy: { id: 'asc' },
      select: {
        id: true,
        name: true,
        sku: true,
        quantity: true,
        minStock: true,
        cost: true,
        price: true,
      },
    });

    if (batch.length === 0) break;

    let chunk = '';
    for (const part of batch) {
      const cost = Number(part.cost);
      const price = Number(part.price);
      const totalValue = cost * part.quantity;

      chunk += `${[
        formatCsvCell(part.id),
        formatCsvCell(part.name),
        formatCsvCell(part.sku || ''),
        part.quantity,
        part.minStock,
        cost.toFixed(2),
        price.toFixed(2),
        totalValue.toFixed(2),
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
    return new Response('Unauthorized', { status: 401 });
  }

  if (!hasPermission(session.user.role as UserRole, 'canExportData')) {
    return new Response('Forbidden: Insufficient permissions for data export', { status: 403 });
  }

  const iterator = makeInventoryIterator(session.user.tenantId, session.user.id);
  const stream = iteratorToStream(iterator);
  const fecha = new Date().toISOString().split('T')[0];

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="inventario-${fecha}.csv"`,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
