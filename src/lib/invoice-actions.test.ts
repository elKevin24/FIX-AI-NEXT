import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  registerPayment,
  getInvoicesPaginated,
  getInvoiceSummaryStats,
  generateInvoiceFromTicket,
  cancelInvoice,
  getInvoices,
  getInvoiceById,
  getFinancialStats,
} from './invoice-actions';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { InvoiceStatus, PaymentMethod } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { AuthorizationError } from '@/lib/auth-utils';

// Mock dependencies
vi.mock('@/auth');
vi.mock('@/lib/tenant-prisma');
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));
vi.mock('./tenant-settings-actions', () => ({
  getTaxRate: vi.fn().mockResolvedValue(12),
}));

describe('invoice-actions.ts', () => {
  const mockSession = {
    user: {
      id: 'user-1',
      tenantId: 'tenant-1',
      role: 'ADMIN',
    },
  };

  const mockDb: any = {
    invoice: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      groupBy: vi.fn(),
    },
    payment: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    ticket: {
      findUnique: vi.fn(),
    },
    cashRegister: {
      findFirst: vi.fn(),
    },
    cashTransaction: {
      create: vi.fn(),
    },
    $transaction: vi.fn((cb) => cb(mockDb)),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (auth as any).mockResolvedValue(mockSession);
    (getTenantPrisma as any).mockReturnValue(mockDb);
  });

  describe('registerPayment', () => {
    it('should register a payment and update invoice status', async () => {
      const invoiceId = '550e8400-e29b-41d4-a716-446655440002';
      const paymentData = {
        invoiceId,
        amount: 100,
        paymentMethod: PaymentMethod.CASH,
      };

      const mockInvoice = {
        id: invoiceId,
        invoiceNumber: 'INV-2026-0001',
        total: 100,
        status: InvoiceStatus.PENDING,
        tenantId: 'tenant-1',
        customer: { name: 'Cliente Test' },
        ticket: { ticketNumber: 'TK-0001' },
        payments: [],
      };

      mockDb.invoice.findUnique.mockResolvedValue(mockInvoice);
      mockDb.payment.findFirst.mockResolvedValue(null); // For payment number generation
      mockDb.payment.create.mockResolvedValue({ id: 'pay-1', paymentNumber: 'PAY-2026-0001', amount: 100 });
      mockDb.invoice.update.mockResolvedValue({ ...mockInvoice, status: InvoiceStatus.PAID });
      mockDb.cashRegister.findFirst.mockResolvedValue({ id: 'reg-1', isOpen: true, tenantId: 'tenant-1' });
      mockDb.cashTransaction.create.mockResolvedValue({ id: 'tx-1' });

      await registerPayment(paymentData);

      expect(mockDb.payment.create).toHaveBeenCalled();
      expect(mockDb.cashTransaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            cashRegisterId: 'reg-1',
            type: 'INCOME',
            tenantId: 'tenant-1',
            description: expect.stringContaining('INV-2026-0001'),
          }),
        })
      );
      expect(mockDb.invoice.update).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: invoiceId },
        data: expect.objectContaining({
            status: InvoiceStatus.PAID
        })
      }));
      expect(revalidatePath).toHaveBeenCalledWith('/dashboard/cash-register');
    });

    it('should throw error if amount exceeds remaining balance', async () => {
        const invoiceId = '550e8400-e29b-41d4-a716-446655440002';
        const paymentData = {
          invoiceId,
          amount: 150, // Exceeds 100
          paymentMethod: PaymentMethod.CASH,
        };
  
        const mockInvoice = {
          id: invoiceId,
          total: 100,
          status: InvoiceStatus.PENDING,
          tenantId: 'tenant-1',
          payments: [],
        };
  
        mockDb.invoice.findUnique.mockResolvedValue(mockInvoice);
  
        await expect(registerPayment(paymentData)).rejects.toThrow('El monto excede el saldo pendiente');
      });
  });

  describe('getInvoicesPaginated & getInvoiceSummaryStats', () => {
    it('returns SQL-paginated invoices with whitelisted sorting and clamped page', async () => {
      mockDb.invoice.count.mockResolvedValue(22);
      mockDb.invoice.findMany.mockResolvedValue([
        {
          id: 'inv-21',
          invoiceNumber: 'INV-0021',
          status: InvoiceStatus.PAID,
          customerName: 'Cliente Uno',
          customerNIT: 'CF',
          laborCost: 50,
          partsCost: 50,
          partsMarkup: 10,
          subtotal: 100,
          taxRate: 12,
          taxAmount: 12,
          discountAmount: 0,
          total: 112,
          createdAt: new Date('2026-01-01T00:00:00Z'),
          customer: { id: 'c-1', name: 'Cliente Uno' },
          ticket: { ticketNumber: '1001', deviceType: 'Laptop', deviceModel: 'XPS' },
          payments: [{ amount: 112, paidAt: new Date(), paymentMethod: PaymentMethod.CASH }],
        },
      ]);

      const result = await getInvoicesPaginated({
        search: 'INV-00',
        status: InvoiceStatus.PAID,
        sortBy: 'invoiceNumber',
        sortOrder: 'asc',
        page: 5,
        pageSize: 20,
      });

      expect(result.currentPage).toBe(2);
      expect(result.totalPages).toBe(2);
      expect(result.totalItems).toBe(22);
      expect(mockDb.invoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 20,
          take: 20,
          orderBy: [{ invoiceNumber: 'asc' }, { id: 'desc' }],
        })
      );
    });

    it('aggregates invoice summary stats by status in SQL', async () => {
      mockDb.invoice.groupBy.mockResolvedValue([
        { status: InvoiceStatus.PAID, _sum: { total: 500 }, _count: { _all: 3 } },
        { status: InvoiceStatus.PENDING, _sum: { total: 250 }, _count: { _all: 2 } },
        { status: InvoiceStatus.CANCELLED, _sum: { total: 100 }, _count: { _all: 1 } },
      ]);

      const summary = await getInvoiceSummaryStats();
      expect(summary).toEqual({
        total: 850,
        paid: 500,
        pending: 250,
        count: 6,
      });
    });
  });

  describe('RBAC, Zod & financial bounds (#97)', () => {
    const ticketId = '550e8400-e29b-41d4-a716-446655440001';
    const invoiceId = '550e8400-e29b-41d4-a716-446655440002';

    it('denies VIEWER and TECHNICIAN on generateInvoiceFromTicket, registerPayment, and cancelInvoice', async () => {
      for (const role of ['VIEWER', 'TECHNICIAN'] as const) {
        (auth as any).mockResolvedValue({
          user: { id: 'user-1', tenantId: 'tenant-1', role },
        });

        await expect(generateInvoiceFromTicket({ ticketId })).rejects.toThrow(
          'No tienes permiso para generar facturas'
        );

        await expect(
          registerPayment({
            invoiceId,
            amount: 50,
            paymentMethod: PaymentMethod.CASH,
          })
        ).rejects.toThrow('No tienes permiso para registrar pagos');

        await expect(cancelInvoice(invoiceId, 'Motivo válido')).rejects.toThrow(
          'No tienes permiso para cancelar facturas'
        );
      }
    });

    it('denies VIEWER and TECHNICIAN on invoice read actions and allows MANAGER', async () => {
      for (const role of ['VIEWER', 'TECHNICIAN'] as const) {
        (auth as any).mockResolvedValue({
          user: { id: 'user-1', tenantId: 'tenant-1', role },
        });

        await expect(getInvoices()).rejects.toThrow(AuthorizationError);
        await expect(getInvoiceById(invoiceId)).rejects.toThrow(AuthorizationError);
        await expect(getFinancialStats()).rejects.toThrow(AuthorizationError);
        await expect(getInvoicesPaginated()).rejects.toThrow(AuthorizationError);
        await expect(getInvoiceSummaryStats()).rejects.toThrow(AuthorizationError);
      }

      (auth as any).mockResolvedValue({
        user: { id: 'user-1', tenantId: 'tenant-1', role: 'MANAGER' },
      });
      mockDb.invoice.findMany.mockResolvedValue([]);
      await expect(getInvoices()).resolves.toEqual([]);
      await expect(getFinancialStats()).resolves.toBeDefined();
    });

    it('rejects invalid UUID and empty/oversized reason on cancelInvoice', async () => {
      await expect(cancelInvoice('not-a-uuid', 'Motivo válido')).rejects.toThrow('Datos inválidos:');
      await expect(cancelInvoice(invoiceId, '   ')).rejects.toThrow('Datos inválidos:');
      await expect(cancelInvoice(invoiceId, 'x'.repeat(501))).rejects.toThrow('Datos inválidos:');
    });

    it('rejects discountAmount exceeding subtotal and negative total in generateInvoiceFromTicket', async () => {
      mockDb.ticket.findUnique.mockResolvedValue({
        id: ticketId,
        tenantId: 'tenant-1',
        status: 'RESOLVED',
        invoice: null,
        customerId: '550e8400-e29b-41d4-a716-446655440003',
        customer: { name: 'Cliente', nit: null, dpi: null, address: null },
        services: [{ laborCost: 100 }],
        partsUsed: [],
        serviceTemplate: null,
      });

      await expect(
        generateInvoiceFromTicket({
          ticketId,
          discountAmount: 150,
        })
      ).rejects.toThrow('El descuento no puede superar el subtotal de la factura');

      await expect(
        generateInvoiceFromTicket({
          ticketId,
          taxRate: -200,
          discountAmount: 0,
        })
      ).rejects.toThrow('Datos inválidos:');

      // Also verify negative total check directly via negative taxRate in UseCase
      const { GenerateInvoiceFromTicketUseCase } = await import('@/use-cases/invoices');
      await expect(
        GenerateInvoiceFromTicketUseCase.execute(
          { ticketId, taxRate: -200, discountAmount: 0 },
          12,
          'tenant-1',
          'user-1',
          mockDb
        )
      ).rejects.toThrow('El total de la factura no puede ser negativo');
    });

    it('rejects NaN and Infinity financial inputs in direct BillingUseCases calls (#97)', async () => {
      const { GenerateInvoiceFromTicketUseCase, RegisterInvoicePaymentUseCase } = await import(
        '@/use-cases/invoices'
      );

      mockDb.ticket.findUnique.mockResolvedValue({
        id: ticketId,
        tenantId: 'tenant-1',
        status: 'RESOLVED',
        invoice: null,
        customerId: '550e8400-e29b-41d4-a716-446655440003',
        customer: { name: 'Cliente', nit: null, dpi: null, address: null },
        services: [{ laborCost: 100 }],
        partsUsed: [],
        serviceTemplate: null,
      });

      for (const badNum of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        await expect(
          GenerateInvoiceFromTicketUseCase.execute(
            { ticketId, discountAmount: badNum },
            12,
            'tenant-1',
            'user-1',
            mockDb
          )
        ).rejects.toThrow('números válidos');

        await expect(
          GenerateInvoiceFromTicketUseCase.execute(
            { ticketId, taxRate: badNum, discountAmount: 0 },
            12,
            'tenant-1',
            'user-1',
            mockDb
          )
        ).rejects.toThrow('números válidos');

        await expect(
          RegisterInvoicePaymentUseCase.execute(
            { invoiceId, amount: badNum, paymentMethod: PaymentMethod.CASH },
            'tenant-1',
            'user-1',
            mockDb
          )
        ).rejects.toThrow('número válido');
      }

      expect(mockDb.invoice.create).not.toHaveBeenCalled();
      expect(mockDb.payment.create).not.toHaveBeenCalled();
    });
  });
});
