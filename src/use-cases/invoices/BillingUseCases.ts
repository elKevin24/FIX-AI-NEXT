import 'server-only';
import { InvoiceStatus, PaymentMethod, Prisma } from '@prisma/client';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { RegisterInvoicePaymentInCashUseCase } from '@/use-cases/cash-register/CashRegisterOperationsUseCases';
import { IInvoiceRepository, PrismaInvoiceRepository } from '@/lib/repositories';
import { getNextAtomicSequence, formatSequentialDocumentNumber } from '@/lib/document-sequences';

type TenantDb = ReturnType<typeof getTenantPrisma>;

export function computeNextSequentialNumber(lastNumber: string | null | undefined, prefix: string): string {
  const paddingLength = 4;
  if (!lastNumber) return `${prefix}-${'0001'}`;

  const parts = lastNumber.split('-');
  const sequenceDigits = parseInt(parts[parts.length - 1] || '0', 10);
  const next = isNaN(sequenceDigits) ? 1 : sequenceDigits + 1;

  return `${prefix}-${String(next).padStart(paddingLength, '0')}`;
}

export interface GenerateInvoiceParams {
  ticketId: string;
  taxRate?: number;
  discountAmount?: number;
  notes?: string | null;
  paymentTerms?: string | null;
}

export class GenerateInvoiceFromTicketUseCase {
  static async execute(
    data: GenerateInvoiceParams,
    defaultTaxRate: number,
    tenantId: string,
    userId: string,
    db: TenantDb,
    repo?: IInvoiceRepository
  ) {
    const invoiceRepo = repo || new PrismaInvoiceRepository(tenantId, userId, db);
    const taxRate = data.taxRate ?? defaultTaxRate;
    const discountAmount = data.discountAmount ?? 0;

    if (!Number.isFinite(taxRate) || !Number.isFinite(discountAmount)) {
      throw new Error('Los montos de impuesto y descuento deben ser números válidos');
    }

    const ticket = await db.ticket.findUnique({
      where: { id: data.ticketId },
      include: {
        customer: true,
        partsUsed: {
          include: {
            part: true,
          },
        },
        serviceTemplate: true,
        services: true,
        invoice: true,
      },
    });

    if (!ticket) {
      throw new Error('Ticket no encontrado');
    }

    if (ticket.tenantId !== tenantId) {
      throw new Error('No autorizado');
    }

    if (ticket.status !== 'CLOSED' && ticket.status !== 'RESOLVED') {
      throw new Error('El ticket debe estar cerrado o resuelto para generar factura');
    }

    if (ticket.invoice) {
      throw new Error('Este ticket ya tiene una factura generada');
    }

    let laborCost = 0;
    if (ticket.services && ticket.services.length > 0) {
      laborCost = ticket.services.reduce((sum: number, service) => sum + Number(service.laborCost), 0);
    } else if (ticket.serviceTemplate?.laborCost) {
      laborCost = Number(ticket.serviceTemplate.laborCost);
    }

    let partsCost = 0;
    let partsMarkup = 0;

    for (const partUsage of ticket.partsUsed) {
      if (partUsage.approved === false) continue;

      const unitPrice = Number(partUsage.priceAtProposal ?? partUsage.part.price);
      const partPrice = unitPrice * partUsage.quantity;
      const partCost = Number(partUsage.part.cost) * partUsage.quantity;
      partsCost += partPrice;
      partsMarkup += (partPrice - partCost);
    }

    const subtotal = laborCost + partsCost;
    if (
      !Number.isFinite(laborCost) ||
      !Number.isFinite(partsCost) ||
      !Number.isFinite(partsMarkup) ||
      !Number.isFinite(subtotal)
    ) {
      throw new Error('Los montos calculados de la factura deben ser números válidos');
    }
    const taxAmount = (subtotal * taxRate) / 100;
    if (!Number.isFinite(taxAmount)) {
      throw new Error('El impuesto calculado de la factura debe ser un número válido');
    }
    if (discountAmount < 0 || discountAmount > subtotal) {
      throw new Error('El descuento no puede superar el subtotal de la factura');
    }
    const total = subtotal + taxAmount - discountAmount;
    if (!Number.isFinite(total)) {
      throw new Error('El total de la factura debe ser un número válido');
    }
    if (total < 0) {
      throw new Error('El total de la factura no puede ser negativo');
    }

    const year = new Date().getFullYear();
    const nextInvoiceSeq = await getNextAtomicSequence(db, 'invoice', tenantId, year, async () => {
      const lastInvoice = await invoiceRepo.findFirst({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        select: { invoiceNumber: true },
      });
      if (!lastInvoice?.invoiceNumber) return 1;
      const parts = lastInvoice.invoiceNumber.split('-');
      const seq = parseInt(parts[parts.length - 1] || '0', 10);
      return isNaN(seq) ? 1 : seq + 1;
    });
    const invoiceNumber = formatSequentialDocumentNumber(`INV-${year}`, nextInvoiceSeq, 4);

    return await db.invoice.create({
      data: {
        invoiceNumber,
        status: InvoiceStatus.PENDING,
        ticketId: ticket.id,
        customerId: ticket.customerId,

        laborCost: new Prisma.Decimal(laborCost),
        partsCost: new Prisma.Decimal(partsCost),
        partsMarkup: new Prisma.Decimal(partsMarkup),
        subtotal: new Prisma.Decimal(subtotal),
        taxRate: new Prisma.Decimal(taxRate),
        taxAmount: new Prisma.Decimal(taxAmount),
        discountAmount: new Prisma.Decimal(discountAmount),
        total: new Prisma.Decimal(total),

        customerName: ticket.customer.name,
        customerNIT: ticket.customer.nit || undefined,
        customerDPI: ticket.customer.dpi || undefined,
        customerAddress: ticket.customer.address || undefined,

        notes: data.notes,
        paymentTerms: data.paymentTerms || 'Pago al retirar equipo',

        tenantId,
        createdById: userId,
        updatedById: userId,
      },
      include: {
        customer: true,
        ticket: true,
        payments: true,
      },
    });
  }
}

export interface InvoiceListFilters {
  status?: InvoiceStatus;
  customerId?: string;
  from?: Date;
  to?: Date;
  search?: string;
}

export type InvoiceSortField = 'invoiceNumber' | 'createdAt' | 'customerName' | 'status' | 'total';

export interface InvoicePaginatedFilters extends InvoiceListFilters {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedInvoicesResult<T> {
  items: T[];
  totalItems: number;
  currentPage: number;
  pageSize: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface InvoiceSummaryStats {
  total: number;
  paid: number;
  pending: number;
  count: number;
}

function buildInvoiceOrderBy(
  sortBy: string | undefined,
  sortDir: Prisma.SortOrder
): Prisma.InvoiceOrderByWithRelationInput[] {
  switch (sortBy) {
    case 'invoiceNumber':
      return [{ invoiceNumber: sortDir }, { id: 'desc' }];
    case 'createdAt':
      return [{ createdAt: sortDir }, { id: 'desc' }];
    case 'customerName':
      return [{ customerName: sortDir }, { id: 'desc' }];
    case 'status':
      return [{ status: sortDir }, { id: 'desc' }];
    case 'total':
      return [{ total: sortDir }, { id: 'desc' }];
    default:
      return [{ createdAt: 'desc' }, { id: 'desc' }];
  }
}

function buildInvoiceWhere(
  filters: InvoiceListFilters | undefined,
  tenantId: string
): Prisma.InvoiceWhereInput {
  const where: Prisma.InvoiceWhereInput = { tenantId };

  if (filters?.status) {
    where.status = filters.status;
  }

  if (filters?.customerId) {
    where.customerId = filters.customerId;
  }

  if (filters?.from || filters?.to) {
    where.issuedAt = {
      ...(filters.from ? { gte: filters.from } : {}),
      ...(filters.to ? { lte: filters.to } : {}),
    };
  }

  const trimmedSearch = filters?.search?.trim();
  if (trimmedSearch) {
    where.OR = [
      { invoiceNumber: { contains: trimmedSearch, mode: 'insensitive' } },
      { customerName: { contains: trimmedSearch, mode: 'insensitive' } },
      { customerNIT: { contains: trimmedSearch, mode: 'insensitive' } },
      { ticket: { ticketNumber: { contains: trimmedSearch, mode: 'insensitive' } } },
    ];
  }

  return where;
}

const INVOICE_LIST_INCLUDE = {
  customer: true,
  ticket: {
    select: {
      ticketNumber: true,
      deviceType: true,
      deviceModel: true,
    },
  },
  payments: {
    select: {
      amount: true,
      paidAt: true,
      paymentMethod: true,
    },
  },
} satisfies Prisma.InvoiceInclude;

type RawInvoiceListRow = Prisma.InvoiceGetPayload<{ include: typeof INVOICE_LIST_INCLUDE }>;

function mapInvoiceListRow(invoice: RawInvoiceListRow) {
  return {
    ...invoice,
    laborCost: Number(invoice.laborCost),
    partsCost: Number(invoice.partsCost),
    partsMarkup: Number(invoice.partsMarkup),
    subtotal: Number(invoice.subtotal),
    taxRate: Number(invoice.taxRate),
    taxAmount: Number(invoice.taxAmount),
    discountAmount: Number(invoice.discountAmount),
    total: Number(invoice.total),
    payments: invoice.payments.map((payment) => ({
      ...payment,
      amount: Number(payment.amount),
    })),
  };
}

export class GetInvoicesUseCase {
  static async execute(
    filters: InvoiceListFilters | undefined,
    tenantId: string,
    db: TenantDb,
    repo?: IInvoiceRepository
  ) {
    const invoiceRepo = repo || new PrismaInvoiceRepository(tenantId, '', db);
    const where = buildInvoiceWhere(filters, tenantId);

    const invoices = (await invoiceRepo.findMany({
      where,
      include: INVOICE_LIST_INCLUDE,
      orderBy: {
        createdAt: 'desc',
      },
    })) as unknown as RawInvoiceListRow[];

    return invoices.map(mapInvoiceListRow);
  }
}

export class GetInvoicesPaginatedUseCase {
  static async execute(
    filters: InvoicePaginatedFilters | undefined,
    tenantId: string,
    db: TenantDb,
    repo?: IInvoiceRepository
  ): Promise<PaginatedInvoicesResult<ReturnType<typeof mapInvoiceListRow>>> {
    const invoiceRepo = repo || new PrismaInvoiceRepository(tenantId, '', db);
    const where = buildInvoiceWhere(filters, tenantId);
    const pageSize = Math.min(Math.max(1, Math.floor(filters?.pageSize ?? 20)), 100);
    const rawPage = filters?.page ?? 1;
    const requestedPage = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

    const totalItems = await invoiceRepo.count({ where });
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const currentPage = Math.min(requestedPage, totalPages);

    if (totalItems === 0) {
      return {
        items: [],
        totalItems: 0,
        currentPage: 1,
        pageSize,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
      };
    }

    const sortDir: Prisma.SortOrder = filters?.sortOrder === 'asc' ? 'asc' : 'desc';
    const orderBy = buildInvoiceOrderBy(filters?.sortBy, sortDir);

    const invoices = (await invoiceRepo.findMany({
      where,
      include: INVOICE_LIST_INCLUDE,
      orderBy,
      skip: (currentPage - 1) * pageSize,
      take: pageSize,
    })) as unknown as RawInvoiceListRow[];

    return {
      items: invoices.map(mapInvoiceListRow),
      totalItems,
      currentPage,
      pageSize,
      totalPages,
      hasNextPage: currentPage < totalPages,
      hasPrevPage: currentPage > 1,
    };
  }
}

export class GetInvoiceSummaryStatsUseCase {
  static async execute(tenantId: string, db: TenantDb): Promise<InvoiceSummaryStats> {
    const grouped = await db.invoice.groupBy({
      by: ['status'],
      where: { tenantId },
      _sum: { total: true },
      _count: { _all: true },
    });

    let total = 0;
    let paid = 0;
    let pending = 0;
    let count = 0;

    for (const row of grouped) {
      const statusSum = Number(row._sum.total ?? 0);
      total += statusSum;
      count += row._count._all;
      if (row.status === InvoiceStatus.PAID) {
        paid += statusSum;
      } else if (row.status === InvoiceStatus.PENDING) {
        pending += statusSum;
      }
    }

    return { total, paid, pending, count };
  }
}

export class GetInvoiceByIdUseCase {
  static async execute(
    id: string,
    tenantId: string,
    db: TenantDb,
    repo?: IInvoiceRepository
  ) {
    const invoiceRepo = repo || new PrismaInvoiceRepository(tenantId, '', db);
    return await invoiceRepo.findFirst({
      where: { id, tenantId },
      include: {
        customer: true,
        ticket: {
          include: {
            partsUsed: {
              include: {
                part: true,
              },
            },
          },
        },
        payments: {
          include: {
            receivedBy: {
              select: {
                name: true,
                email: true,
              },
            },
          },
          orderBy: {
            paidAt: 'desc',
          },
        },
        createdBy: {
          select: {
            name: true,
            email: true,
          },
        },
      },
    });
  }
}

export interface RegisterPaymentParams {
  invoiceId: string;
  amount: number;
  paymentMethod: PaymentMethod;
  transactionRef?: string | null;
  notes?: string | null;
}

export class RegisterInvoicePaymentUseCase {
  static async execute(
    data: RegisterPaymentParams,
    tenantId: string,
    userId: string,
    db: TenantDb
  ) {
    if (!Number.isFinite(data.amount) || data.amount <= 0) {
      throw new Error('El monto del pago debe ser un número válido mayor a cero');
    }

    const invoice = await db.invoice.findUnique({
      where: { id: data.invoiceId },
      include: { payments: true },
    });

    if (!invoice || invoice.tenantId !== tenantId) {
      throw new Error('Factura no encontrada');
    }

    if (invoice.status === InvoiceStatus.PAID) {
      throw new Error('Esta factura ya está pagada completamente');
    }

    if (invoice.status === InvoiceStatus.CANCELLED) {
      throw new Error('No se puede registrar pago en una factura cancelada');
    }

    const totalPaid = invoice.payments.reduce(
      (sum: number, payment) => sum + Number(payment.amount),
      0,
    );

    const remaining = Number(invoice.total) - totalPaid;

    if (!Number.isFinite(totalPaid) || !Number.isFinite(remaining)) {
      throw new Error('El saldo pendiente de la factura no es válido');
    }

    if (data.amount > remaining) {
      throw new Error(
        `El monto excede el saldo pendiente (Q${remaining.toFixed(2)})`
      );
    }

    return await db.$transaction(async (tx: Prisma.TransactionClient) => {
      const year = new Date().getFullYear();
      const nextPaymentSeq = await getNextAtomicSequence(
        tx as unknown as TenantDb,
        'payment',
        tenantId,
        year,
        async () => {
          const lastPayment = await tx.payment.findFirst({
            where: { tenantId },
            orderBy: { createdAt: 'desc' },
            select: { paymentNumber: true },
          });
          if (!lastPayment?.paymentNumber) return 1;
          const parts = lastPayment.paymentNumber.split('-');
          const seq = parseInt(parts[parts.length - 1] || '0', 10);
          return isNaN(seq) ? 1 : seq + 1;
        }
      );
      const nextPaymentNumber = formatSequentialDocumentNumber(`PAY-${year}`, nextPaymentSeq, 4);

      const payment = await tx.payment.create({
        data: {
          paymentNumber: nextPaymentNumber,
          invoiceId: data.invoiceId,
          amount: new Prisma.Decimal(data.amount),
          paymentMethod: data.paymentMethod,
          transactionRef: data.transactionRef,
          notes: data.notes,
          tenantId,
          receivedById: userId,
        },
      });

      const newTotalPaid = totalPaid + data.amount;
      const isFullyPaid = newTotalPaid >= Number(invoice.total);

      const updatedInvoice = await tx.invoice.update({
        where: { id: data.invoiceId },
        data: {
          status: isFullyPaid ? InvoiceStatus.PAID : InvoiceStatus.PENDING,
          paidAt: isFullyPaid ? new Date() : invoice.paidAt,
          updatedById: userId,
        },
        include: { payments: true, customer: true, ticket: true },
      });

      if (data.paymentMethod === PaymentMethod.CASH) {
        await RegisterInvoicePaymentInCashUseCase.execute(
          data.invoiceId,
          data.amount,
          tenantId,
          userId,
          tx as unknown as TenantDb
        );
      }

      return { payment, invoice: updatedInvoice };
    });
  }
}

export class CancelInvoiceActionUseCase {
  static async execute(
    invoiceId: string,
    reason: string,
    tenantId: string,
    userId: string,
    db: TenantDb,
    repo?: IInvoiceRepository
  ) {
    const invoiceRepo = repo || new PrismaInvoiceRepository(tenantId, userId, db);
    const invoice = await invoiceRepo.findByIdWithRelations(invoiceId);

    if (!invoice || invoice.tenantId !== tenantId) {
      throw new Error('Factura no encontrada');
    }

    if (invoice.payments.length > 0) {
      throw new Error(
        'No se puede cancelar una factura que ya tiene pagos registrados'
      );
    }

    return await invoiceRepo.update(invoiceId, {
      status: InvoiceStatus.CANCELLED,
      notes: invoice.notes
        ? `${invoice.notes}\n\nCANCELADA: ${reason}`
        : `CANCELADA: ${reason}`,
      updatedById: userId,
    });
  }
}

interface FinancialInvoiceRow {
  total: Prisma.Decimal;
  laborCost: Prisma.Decimal;
  partsCost: Prisma.Decimal;
  partsMarkup: Prisma.Decimal;
  status: InvoiceStatus;
  payments: Array<{ amount: Prisma.Decimal }>;
}

export class GetFinancialStatsUseCase {
  static async execute(
    filters: { from?: Date; to?: Date } | undefined,
    tenantId: string,
    db: TenantDb,
    repo?: IInvoiceRepository
  ) {
    const invoiceRepo = repo || new PrismaInvoiceRepository(tenantId, '', db);
    const where: Prisma.InvoiceWhereInput = {
      tenantId,
      status: { not: InvoiceStatus.CANCELLED },
    };

    if (filters?.from || filters?.to) {
      where.issuedAt = {
        ...(filters.from ? { gte: filters.from } : {}),
        ...(filters.to ? { lte: filters.to } : {}),
      };
    }

    const invoices = (await invoiceRepo.findMany({
      where,
      include: {
        payments: true,
      },
    })) as unknown as FinancialInvoiceRow[];

    const totalInvoiced = invoices.reduce((sum: number, invoice) => sum + Number(invoice.total), 0);

    const totalPaid = invoices.reduce((sum: number, invoice) => {
      const paid = invoice.payments.reduce((s: number, payment) => s + Number(payment.amount), 0);
      return sum + paid;
    }, 0);

    const totalPending = totalInvoiced - totalPaid;

    const totalLaborIncome = invoices.reduce((sum: number, invoice) => sum + Number(invoice.laborCost), 0);
    const totalPartsIncome = invoices.reduce((sum: number, invoice) => sum + Number(invoice.partsCost), 0);
    const totalPartsProfit = invoices.reduce((sum: number, invoice) => sum + Number(invoice.partsMarkup), 0);

    const invoicesByStatus = {
      paid: invoices.filter((invoice) => invoice.status === InvoiceStatus.PAID).length,
      pending: invoices.filter((invoice) => invoice.status === InvoiceStatus.PENDING).length,
      overdue: invoices.filter((invoice) => invoice.status === InvoiceStatus.OVERDUE).length,
      draft: invoices.filter((invoice) => invoice.status === InvoiceStatus.DRAFT).length,
    };

    return {
      totalInvoiced,
      totalPaid,
      totalPending,
      totalLaborIncome,
      totalPartsIncome,
      totalPartsProfit,
      invoiceCount: invoices.length,
      invoicesByStatus,
    };
  }
}
