import 'server-only';

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import ExcelJS from 'exceljs';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { hasPermission, UserRole } from '@/lib/auth-utils';
import { SAFE_USER_SELECT } from '@/lib/prisma-selects';
import { sanitizeSpreadsheetValue } from '@/lib/export-utils';
import { logger } from '@/lib/logger';

const ExportTypeSchema = z.enum(['tickets', 'parts', 'invoices', 'pos-sales']);
const ExportQuerySchema = z.object({
  format: z.enum(['xlsx', 'csv']).default('xlsx'),
  startDate: z
    .union([
      z.string().datetime({ offset: true }),
      z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    ])
    .optional(),
  endDate: z
    .union([
      z.string().datetime({ offset: true }),
      z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    ])
    .optional(),
});

function sanitizeExportRows(rows: Record<string, unknown>[]): Record<string, string | number>[] {
  return rows.map((row) => {
    const clean: Record<string, string | number> = {};
    for (const [key, val] of Object.entries(row)) {
      clean[key] = sanitizeSpreadsheetValue(val);
    }
    return clean;
  });
}

const DEFAULT_COLUMNS: Record<z.infer<typeof ExportTypeSchema>, string[]> = {
  tickets: ['ID', 'Title', 'Status', 'Priority', 'Customer', 'AssignedTo', 'Created', 'Due'],
  parts: ['Name', 'SKU', 'Quantity', 'Price', 'Cost', 'Category', 'Location'],
  invoices: ['Number', 'Customer', 'Date', 'Total', 'Status', 'PaymentMethod'],
  'pos-sales': ['Number', 'Customer', 'Date', 'Total', 'Status'],
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ type: string }> }
) {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return new NextResponse('Unauthorized', { status: 401 });
  }

  if (!hasPermission(session.user.role as UserRole, 'canExportData')) {
    return new NextResponse('Forbidden: Insufficient permissions for data export', { status: 403 });
  }

  const { type: rawType } = await params;
  const parsedType = ExportTypeSchema.safeParse(rawType);
  if (!parsedType.success) {
    return new NextResponse('Invalid export type', { status: 400 });
  }
  const type = parsedType.data;

  const { searchParams } = new URL(request.url);
  const parsedQuery = ExportQuerySchema.safeParse({
    format: searchParams.get('format') || 'xlsx',
    startDate: searchParams.get('startDate') || undefined,
    endDate: searchParams.get('endDate') || undefined,
  });

  if (!parsedQuery.success) {
    return NextResponse.json(
      { error: 'Invalid export query parameters', details: parsedQuery.error.issues },
      { status: 400 }
    );
  }

  const { format, startDate: startDateStr, endDate: endDateStr } = parsedQuery.data;
  const db = getTenantPrisma(session.user.tenantId, session.user.id);

  const dateFilter =
    startDateStr || endDateStr
      ? {
          createdAt: {
            gte: startDateStr ? new Date(startDateStr) : undefined,
            lte: endDateStr ? new Date(endDateStr) : undefined,
          },
        }
      : {};

  let data: Record<string, string | number>[] = [];
  const filename = `export-${type}-${new Date().toISOString().split('T')[0]}`;

  try {
    if (type === 'tickets') {
      const tickets = await db.ticket.findMany({
        where: { ...dateFilter },
        include: {
          customer: { select: { name: true } },
          assignedTo: { select: SAFE_USER_SELECT },
        },
        orderBy: { createdAt: 'desc' },
      });

      data = sanitizeExportRows(
        tickets.map((t) => ({
          ID: t.ticketNumber || t.id.slice(0, 8),
          Title: t.title,
          Status: t.status,
          Priority: t.priority,
          Customer: t.customer.name,
          AssignedTo: t.assignedTo?.name || 'Unassigned',
          Created: t.createdAt.toISOString().split('T')[0],
          Due: t.dueDate ? t.dueDate.toISOString().split('T')[0] : '',
        }))
      );
    } else if (type === 'parts') {
      const parts = await db.part.findMany({
        where: {},
        orderBy: { name: 'asc' },
      });
      data = sanitizeExportRows(
        parts.map((p) => ({
          Name: p.name,
          SKU: p.sku || '',
          Quantity: p.quantity,
          Price: Number(p.price),
          Cost: Number(p.cost),
          Category: p.category || '',
          Location: p.location || '',
        }))
      );
    } else if (type === 'invoices') {
      const invoices = await db.invoice.findMany({
        where: { ...dateFilter },
        include: {
          customer: { select: { name: true } },
          payments: { select: { paymentMethod: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
      data = sanitizeExportRows(
        invoices.map((i) => ({
          Number: i.invoiceNumber,
          Customer: i.customer.name,
          Date: i.createdAt.toISOString().split('T')[0],
          Total: Number(i.total),
          Status: i.status,
          PaymentMethod: i.payments.map((p) => p.paymentMethod).join(', ') || 'N/A',
        }))
      );
    } else if (type === 'pos-sales') {
      const sales = await db.pOSSale.findMany({
        where: { ...dateFilter },
        include: { customer: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
      });
      data = sanitizeExportRows(
        sales.map((s) => ({
          Number: s.saleNumber || s.id.slice(0, 8),
          Customer: s.customer?.name || s.customerName || 'Walk-in',
          Date: s.createdAt.toISOString().split('T')[0],
          Total: Number(s.total),
          Status: s.status,
        }))
      );
    }

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Data');
    const firstRow = data[0];
    const columnKeys = firstRow ? Object.keys(firstRow) : DEFAULT_COLUMNS[type];
    worksheet.columns = columnKeys.map((key) => ({ header: key, key, width: 20 }));
    if (data.length > 0) {
      worksheet.addRows(data);
    }

    const rawBuffer =
      format === 'csv'
        ? await workbook.csv.writeBuffer()
        : await workbook.xlsx.writeBuffer();
    const body = new Uint8Array(rawBuffer);

    return new NextResponse(body, {
      headers: {
        'Content-Disposition': `attachment; filename="${filename}.${format}"`,
        'Content-Type':
          format === 'csv'
            ? 'text/csv; charset=utf-8'
            : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    logger.error('Failed to export data', error, {
      route: '/api/export/[type]',
      type,
      tenantId: session.user.tenantId,
    });
    return new NextResponse('Export failed', { status: 500 });
  }
}
