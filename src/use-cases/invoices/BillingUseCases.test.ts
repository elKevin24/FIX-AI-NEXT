import { describe, it, expect, vi, beforeEach } from 'vitest';
import { InvoiceStatus, Prisma } from '@prisma/client';
import type { IInvoiceRepository } from '@/lib/repositories';
import { GenerateInvoiceFromTicketUseCase, CancelInvoiceActionUseCase } from './BillingUseCases';

const mocks = vi.hoisted(() => ({
  getNextAtomicSequence: vi.fn(),
  registerCashPayment: vi.fn(),
  invoiceRepoFind: vi.fn(),
  invoiceRepoUpdate: vi.fn(),
  invoiceRepoCtor: vi.fn(),
}));

vi.mock('@/lib/document-sequences', () => ({
  getNextAtomicSequence: mocks.getNextAtomicSequence,
  formatSequentialDocumentNumber: (prefix: string, sequence: number, padding = 4) =>
    `${prefix}-${String(sequence).padStart(padding, '0')}`,
}));

vi.mock('@/use-cases/cash-register/CashRegisterOperationsUseCases', () => ({
  RegisterInvoicePaymentInCashUseCase: { execute: mocks.registerCashPayment },
}));

vi.mock('@/lib/repositories', () => ({
  PrismaInvoiceRepository: class {
    private readonly db: any;
    constructor(...args: unknown[]) {
      mocks.invoiceRepoCtor(...args);
      this.db = args[2];
    }
    findByIdWithRelations(...args: unknown[]) {
      return mocks.invoiceRepoFind(...args);
    }
    update(...args: unknown[]) {
      return mocks.invoiceRepoUpdate(...args);
    }
    findFirst(...args: unknown[]) {
      return this.db.invoice.findFirst(...args);
    }
    findMany(...args: unknown[]) {
      return this.db.invoice.findMany(...args);
    }
    count(...args: unknown[]) {
      return this.db.invoice.count(...args);
    }
  },
}));

function createDb() {
  return {
    ticket: { findUnique: vi.fn() },
    invoice: { findFirst: vi.fn(), create: vi.fn() },
  };
}

type Db = Parameters<typeof GenerateInvoiceFromTicketUseCase.execute>[4];

function asDb(db: ReturnType<typeof createDb>): Db {
  return db as unknown as Db;
}

function buildTicket(overrides: Record<string, unknown> = {}) {
  return {
    id: 'ticket-1',
    tenantId: 'tenant-1',
    status: 'CLOSED',
    customerId: 'customer-1',
    customer: { name: 'Cliente Uno', nit: '123456-7', dpi: null, address: null },
    partsUsed: [
      {
        approved: true,
        quantity: 2,
        priceAtProposal: new Prisma.Decimal(50),
        part: { price: new Prisma.Decimal(40), cost: new Prisma.Decimal(30) },
      },
      {
        approved: false,
        quantity: 10,
        priceAtProposal: new Prisma.Decimal(999),
        part: { price: new Prisma.Decimal(999), cost: new Prisma.Decimal(1) },
      },
    ],
    serviceTemplate: { laborCost: new Prisma.Decimal(100) },
    services: [{ laborCost: new Prisma.Decimal(60) }, { laborCost: new Prisma.Decimal(40) }],
    invoice: null,
    ...overrides,
  };
}

describe('BillingUseCases', () => {
  let db: ReturnType<typeof createDb>;

  beforeEach(() => {
    vi.clearAllMocks();
    db = createDb();
    mocks.getNextAtomicSequence.mockResolvedValue(7);
    db.invoice.create.mockResolvedValue({ id: 'invoice-1', invoiceNumber: 'INV-2026-0007' });
  });

  describe('GenerateInvoiceFromTicketUseCase', () => {
    const year = new Date().getFullYear();

    function createdInvoiceData(): Record<string, unknown> {
      const call = db.invoice.create.mock.calls[0]?.[0] as
        | { data?: Record<string, unknown> }
        | undefined;
      if (!call?.data) throw new Error('invoice.create was not called with data');
      return call.data;
    }

    it('computes labor, approved parts, markup, tax and discount then creates the invoice', async () => {
      db.ticket.findUnique.mockResolvedValue(buildTicket());

      const result = await GenerateInvoiceFromTicketUseCase.execute(
        { ticketId: 'ticket-1', discountAmount: 10, notes: 'Nota', paymentTerms: null },
        12,
        'tenant-1',
        'user-1',
        asDb(db)
      );

      expect(result).toEqual({ id: 'invoice-1', invoiceNumber: 'INV-2026-0007' });
      expect(mocks.getNextAtomicSequence).toHaveBeenCalledWith(
        db,
        'invoice',
        'tenant-1',
        year,
        expect.any(Function)
      );

      const createData = createdInvoiceData();
      expect(createData).toEqual(
        expect.objectContaining({
          invoiceNumber: `INV-${year}-0007`,
          status: InvoiceStatus.PENDING,
          ticketId: 'ticket-1',
          customerId: 'customer-1',
          tenantId: 'tenant-1',
          createdById: 'user-1',
          updatedById: 'user-1',
          customerName: 'Cliente Uno',
          customerNIT: '123456-7',
          notes: 'Nota',
          paymentTerms: 'Pago al retirar equipo',
        })
      );
      expect(Number(createData['laborCost'])).toBe(100);
      expect(Number(createData['partsCost'])).toBe(100);
      expect(Number(createData['partsMarkup'])).toBe(40);
      expect(Number(createData['subtotal'])).toBe(200);
      expect(Number(createData['taxAmount'])).toBe(24);
      expect(Number(createData['discountAmount'])).toBe(10);
      expect(Number(createData['total'])).toBe(214);
    });

    it('uses the service template labor cost when the ticket has no services', async () => {
      db.ticket.findUnique.mockResolvedValue(
        buildTicket({ services: [], serviceTemplate: { laborCost: new Prisma.Decimal(80) }, partsUsed: [] })
      );

      await GenerateInvoiceFromTicketUseCase.execute(
        { ticketId: 'ticket-1' },
        12,
        'tenant-1',
        'user-1',
        asDb(db)
      );

      const createData = createdInvoiceData();
      expect(Number(createData['laborCost'])).toBe(80);
      expect(Number(createData['subtotal'])).toBe(80);
    });

    it('derives the sequence fallback from the latest invoice number', async () => {
      db.ticket.findUnique.mockResolvedValue(buildTicket());
      db.invoice.findFirst.mockResolvedValue(null);

      await GenerateInvoiceFromTicketUseCase.execute(
        { ticketId: 'ticket-1' },
        12,
        'tenant-1',
        'user-1',
        asDb(db)
      );

      const fallback = mocks.getNextAtomicSequence.mock.calls[0]?.[4] as (() => Promise<number>) | undefined;
      if (!fallback) throw new Error('getNextAtomicSequence was not called');
      await expect(fallback()).resolves.toBe(1);

      db.invoice.findFirst.mockResolvedValue({ invoiceNumber: `INV-${year}-0042` });
      await expect(fallback()).resolves.toBe(43);

      db.invoice.findFirst.mockResolvedValue({ invoiceNumber: 'INV-ROTA' });
      await expect(fallback()).resolves.toBe(1);
    });

    it('rejects a missing ticket', async () => {
      db.ticket.findUnique.mockResolvedValue(null);

      await expect(
        GenerateInvoiceFromTicketUseCase.execute(
          { ticketId: 'missing' },
          12,
          'tenant-1',
          'user-1',
          asDb(db)
        )
      ).rejects.toThrow('Ticket no encontrado');
    });

    it('rejects cross-tenant tickets', async () => {
      db.ticket.findUnique.mockResolvedValue(buildTicket({ tenantId: 'tenant-other' }));

      await expect(
        GenerateInvoiceFromTicketUseCase.execute(
          { ticketId: 'ticket-1' },
          12,
          'tenant-1',
          'user-1',
          asDb(db)
        )
      ).rejects.toThrow('No autorizado');
    });

    it('requires a closed or resolved ticket and forbids duplicate invoices', async () => {
      db.ticket.findUnique.mockResolvedValueOnce(buildTicket({ status: 'OPEN' }));
      await expect(
        GenerateInvoiceFromTicketUseCase.execute(
          { ticketId: 'ticket-1' },
          12,
          'tenant-1',
          'user-1',
          asDb(db)
        )
      ).rejects.toThrow('El ticket debe estar cerrado o resuelto para generar factura');

      db.ticket.findUnique.mockResolvedValueOnce(buildTicket({ invoice: { id: 'existing' } }));
      await expect(
        GenerateInvoiceFromTicketUseCase.execute(
          { ticketId: 'ticket-1' },
          12,
          'tenant-1',
          'user-1',
          asDb(db)
        )
      ).rejects.toThrow('Este ticket ya tiene una factura generada');
    });

    it('validates monetary inputs and computed totals', async () => {
      db.ticket.findUnique.mockResolvedValue(buildTicket());

      await expect(
        GenerateInvoiceFromTicketUseCase.execute(
          { ticketId: 'ticket-1', taxRate: Number.NaN },
          12,
          'tenant-1',
          'user-1',
          asDb(db)
        )
      ).rejects.toThrow('Los montos de impuesto y descuento deben ser números válidos');

      await expect(
        GenerateInvoiceFromTicketUseCase.execute(
          { ticketId: 'ticket-1', discountAmount: 250 },
          12,
          'tenant-1',
          'user-1',
          asDb(db)
        )
      ).rejects.toThrow('El descuento no puede superar el subtotal de la factura');

      await expect(
        GenerateInvoiceFromTicketUseCase.execute(
          { ticketId: 'ticket-1', discountAmount: -1 },
          12,
          'tenant-1',
          'user-1',
          asDb(db)
        )
      ).rejects.toThrow('El descuento no puede superar el subtotal de la factura');

      await expect(
        GenerateInvoiceFromTicketUseCase.execute(
          { ticketId: 'ticket-1', taxRate: -200 },
          12,
          'tenant-1',
          'user-1',
          asDb(db)
        )
      ).rejects.toThrow('El total de la factura no puede ser negativo');

      expect(db.invoice.create).not.toHaveBeenCalled();
    });
  });

  describe('CancelInvoiceActionUseCase', () => {
    const repoMocks = {
      findById: vi.fn(),
      findByIdWithRelations: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    };
    const repo: IInvoiceRepository = repoMocks;

    beforeEach(() => {
      repoMocks.findByIdWithRelations.mockReset();
      repoMocks.update.mockReset();
    });

    it('cancels an invoice without payments and appends the reason to existing notes', async () => {
      repoMocks.findByIdWithRelations.mockResolvedValue({
        id: 'invoice-1',
        tenantId: 'tenant-1',
        notes: 'Nota original',
        payments: [],
      });
      repoMocks.update.mockResolvedValue({ id: 'invoice-1', status: InvoiceStatus.CANCELLED });

      const result = await CancelInvoiceActionUseCase.execute(
        'invoice-1',
        'Duplicada',
        'tenant-1',
        'user-1',
        asDb(db),
        repo
      );

      expect(repoMocks.update).toHaveBeenCalledWith('invoice-1', {
        status: InvoiceStatus.CANCELLED,
        notes: 'Nota original\n\nCANCELADA: Duplicada',
        updatedById: 'user-1',
      });
      expect(result).toEqual({ id: 'invoice-1', status: InvoiceStatus.CANCELLED });
    });

    it('writes a standalone cancellation note when the invoice had no notes', async () => {
      repoMocks.findByIdWithRelations.mockResolvedValue({
        id: 'invoice-1',
        tenantId: 'tenant-1',
        notes: null,
        payments: [],
      });
      repoMocks.update.mockResolvedValue({ id: 'invoice-1' });

      await CancelInvoiceActionUseCase.execute(
        'invoice-1',
        'Error de cliente',
        'tenant-1',
        'user-1',
        asDb(db),
        repo
      );

      expect(repoMocks.update).toHaveBeenCalledWith(
        'invoice-1',
        expect.objectContaining({ notes: 'CANCELADA: Error de cliente' })
      );
    });

    it('rejects missing or cross-tenant invoices', async () => {
      repoMocks.findByIdWithRelations.mockResolvedValueOnce(null);
      await expect(
        CancelInvoiceActionUseCase.execute('invoice-1', 'x', 'tenant-1', 'user-1', asDb(db), repo)
      ).rejects.toThrow('Factura no encontrada');

      repoMocks.findByIdWithRelations.mockResolvedValueOnce({
        id: 'invoice-1',
        tenantId: 'tenant-other',
        notes: null,
        payments: [],
      });
      await expect(
        CancelInvoiceActionUseCase.execute('invoice-1', 'x', 'tenant-1', 'user-1', asDb(db), repo)
      ).rejects.toThrow('Factura no encontrada');
      expect(repoMocks.update).not.toHaveBeenCalled();
    });

    it('rejects invoices that already have payments', async () => {
      repoMocks.findByIdWithRelations.mockResolvedValue({
        id: 'invoice-1',
        tenantId: 'tenant-1',
        notes: null,
        payments: [{ id: 'payment-1' }],
      });

      await expect(
        CancelInvoiceActionUseCase.execute('invoice-1', 'x', 'tenant-1', 'user-1', asDb(db), repo)
      ).rejects.toThrow('No se puede cancelar una factura que ya tiene pagos registrados');
    });

    it('uses the default Prisma repository when none is injected', async () => {
      mocks.invoiceRepoFind.mockResolvedValue({
        id: 'invoice-1',
        tenantId: 'tenant-1',
        notes: null,
        payments: [],
      });
      mocks.invoiceRepoUpdate.mockResolvedValue({ id: 'invoice-1', status: InvoiceStatus.CANCELLED });

      await CancelInvoiceActionUseCase.execute('invoice-1', 'x', 'tenant-1', 'user-1', asDb(db));

      expect(mocks.invoiceRepoCtor).toHaveBeenCalledWith('tenant-1', 'user-1', db);
      expect(mocks.invoiceRepoFind).toHaveBeenCalledWith('invoice-1');
      expect(mocks.invoiceRepoUpdate).toHaveBeenCalledWith(
        'invoice-1',
        expect.objectContaining({ status: InvoiceStatus.CANCELLED, updatedById: 'user-1' })
      );
    });
  });
});
