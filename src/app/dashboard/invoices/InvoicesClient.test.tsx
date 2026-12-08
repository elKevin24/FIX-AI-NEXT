import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import InvoicesClient from './InvoicesClient';

vi.mock('next/link', () => ({
  default: ({ children, href, className }: { children: React.ReactNode; href: string; className?: string }) => (
    <a href={href} className={className}>{children}</a>
  ),
}));

describe('InvoicesClient', () => {
  it('renders invoice details as a link without a nested button', () => {
    render(
      <InvoicesClient
        initialInvoices={[{
          id: 'invoice-1',
          invoiceNumber: 'FAC-001',
          createdAt: new Date('2026-01-01'),
          customerName: 'Cliente de prueba',
          customerNIT: null,
          status: 'PAID',
          total: 250,
        }]}
      />
    );

    const detailLink = screen.getByRole('link', { name: 'Ver Detalle' });

    expect(detailLink.getAttribute('href')).toBe('/dashboard/invoices/invoice-1');
    expect(detailLink.querySelector('button')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ver Detalle' })).toBeNull();
  });
});
