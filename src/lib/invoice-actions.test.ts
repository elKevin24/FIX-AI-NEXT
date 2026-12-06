import { describe, it, expect, vi, beforeEach } from 'vitest';
import { registerPayment, getInvoicesPaginated, getInvoiceSummaryStats } from './invoice-actions';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { InvoiceStatus, PaymentMethod } from '@prisma/client';
import { revalidatePath } from 'next/cache';

// Mock dependencies
vi.mock('@/auth');
vi.mock('@/lib/tenant-prisma');
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));
vi.mock('./cash-register-actions', () => ({
  registerInvoicePaymentInCash: vi.fn(),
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
        total: 100,
        status: InvoiceStatus.PENDING,
        tenantId: 'tenant-1',
        payments: [],
      };

      mockDb.invoice.findUnique.mockResolvedValue(mockInvoice);
      mockDb.payment.findFirst.mockResolvedValue(null); // For payment number generation
      mockDb.payment.create.mockResolvedValue({ id: 'pay-1', amount: 100 });
      mockDb.invoice.update.mockResolvedValue({ ...mockInvoice, status: InvoiceStatus.PAID });

      await registerPayment(paymentData);

      expect(mockDb.payment.create).toHaveBeenCalled();
      expect(mockDb.invoice.update).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: invoiceId },
        data: expect.objectContaining({
            status: InvoiceStatus.PAID
        })
      }));
      expect(revalidatePath).toHaveBeenCalled();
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
});
