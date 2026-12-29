import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import InvoiceDetailClient from './InvoiceDetailClient';

vi.mock('next/link', () => ({
  default: ({ children, href, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock('@/lib/actions/invoice-actions', () => ({
  registerPayment: vi.fn(),
}));

const baseInvoice = {
  id: 'inv-1',
  invoiceNumber: 'FAC-0001',
  status: 'PENDING',
  customerName: 'Cliente de Prueba',
  customerNIT: '1234567',
  customerAddress: null,
  issuedAt: '2026-01-15T10:00:00.000Z',
  ticketId: 'ticket-abcdef',
  ticket: {
    ticketNumber: 'T-0001',
    deviceType: 'Teléfono',
    deviceModel: 'Modelo X',
    partsUsed: [
      {
        id: 'usage-1',
        quantity: 2,
        priceAtProposal: 50,
        part: { name: 'Pantalla', price: 999 },
      },
    ],
  },
  laborCost: 0,
  subtotal: 100,
  taxRate: 12,
  taxAmount: 12,
  discountAmount: 0,
  total: 112,
  notes: null,
  payments: [],
};

describe('InvoiceDetailClient', () => {
  it('usa el nombre del negocio y el impuesto configurados en TenantSettings', () => {
    render(
      <InvoiceDetailClient
        invoice={baseInvoice}
        tenantSettings={{ businessName: 'Taller Central', taxName: 'ISR', invoiceFooter: 'Gracias por venir' }}
      />
    );

    expect(screen.getByRole('heading', { name: 'Taller Central' })).toBeDefined();
    expect(screen.getByText(/ISR \(12%\)/)).toBeDefined();
    expect(screen.queryByText(/IVA \(12%\)/)).toBeNull();
    expect(screen.getByText('Gracias por venir')).toBeDefined();
  });

  it('factura los repuestos con priceAtProposal y no con el precio actual del repuesto', () => {
    render(<InvoiceDetailClient invoice={baseInvoice} tenantSettings={null} />);

    expect(screen.getByText('Pantalla (x2)')).toBeDefined();
    const partRow = screen.getByText('Pantalla (x2)').closest('tr');
    expect(partRow).not.toBeNull();
    expect(within(partRow as HTMLElement).getByText('Q100.00')).toBeDefined();
    expect(screen.queryByText('Q1998.00')).toBeNull();
  });

  it('prellena el monto a pagar con el saldo pendiente al abrir el modal de pago', () => {
    render(<InvoiceDetailClient invoice={baseInvoice} tenantSettings={null} />);

    fireEvent.click(screen.getByRole('button', { name: 'Registrar Pago' }));

    const amountInput = screen.getByLabelText('Monto a Pagar') as HTMLInputElement;
    expect(amountInput.value).toBe('112.00');
  });
});
