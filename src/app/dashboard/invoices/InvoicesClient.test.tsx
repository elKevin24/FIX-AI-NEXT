import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import InvoicesClient from './InvoicesClient';

vi.mock('next/link', () => ({
  default: ({ children, href, className }: { children: React.ReactNode; href: string; className?: string }) => (
    <a href={href} className={className}>{children}</a>
  ),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/dashboard/invoices',
}));

describe('InvoicesClient', () => {
  it('renders invoice details as a link without a nested button', () => {
    render(
      <InvoicesClient
        invoices={[{
          id: 'invoice-1',
          invoiceNumber: 'FAC-001',
          createdAt: new Date('2026-01-01'),
          customerName: 'Cliente de prueba',
          customerNIT: null,
          status: 'PAID',
          total: 250,
        }]}
        pagination={{
          currentPage: 1,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
          totalItems: 1,
        }}
        summaryStats={{
          total: 250,
          paid: 250,
          pending: 0,
          count: 1,
        }}
      />
    );

    const detailLink = screen.getByRole('link', { name: 'Ver Detalle' });

    expect(detailLink.getAttribute('href')).toBe('/dashboard/invoices/invoice-1');
    expect(detailLink.querySelector('button')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ver Detalle' })).toBeNull();
  });
});
