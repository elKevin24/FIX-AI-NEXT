import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { QuotationsClient } from './QuotationsClient';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  back: vi.fn(),
  addToast: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mocks.push,
    replace: mocks.replace,
    refresh: mocks.refresh,
    back: mocks.back,
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/dashboard/pos/quotations',
}));

vi.mock('@/contexts/ToastContext', () => ({
  useToast: () => ({ addToast: mocks.addToast }),
}));

vi.mock('@/lib/actions/quotation-actions', () => ({
  createQuotation: vi.fn(),
  updateQuotationStatus: vi.fn(),
  convertQuotationToSale: vi.fn(),
  duplicateQuotation: vi.fn(),
  deleteQuotation: vi.fn(),
  getQuotationById: vi.fn(),
}));

vi.mock('@/lib/actions/pos-actions', () => ({
  getCustomersForPOS: vi.fn(),
}));

describe('QuotationsClient', () => {
  it('busca repuestos sin fallar cuando otro repuesto tiene SKU nulo', async () => {
    render(
      <QuotationsClient
        initialQuotations={[]}
        stats={{
          totalQuotations: 0,
          thisMonthQuotations: 0,
          pendingQuotations: 0,
          convertedThisMonth: 0,
          expiredCount: 0,
          conversionRate: 0,
        }}
        parts={[
          { id: 'part-1', name: 'Filtro de aceite', sku: null, price: 100, quantity: 4 },
          { id: 'part-2', name: 'Alternador', sku: 'ALT-001', price: 900, quantity: 2 },
        ]}
        customers={[]}
        taxRate={12}
        pagination={{
          currentPage: 1,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
          totalItems: 0,
        }}
      />,
    );

    fireEvent.click(
      within(screen.getByRole('banner')).getByRole('button', { name: '+ Nueva Cotización' }),
    );
    fireEvent.change(screen.getByLabelText('Buscar producto por nombre o SKU'), {
      target: { value: 'ALT' },
    });

    expect(
      await screen.findByRole('button', { name: /Alternador, .*Stock: 2/ }),
    ).toBeDefined();
  });
});
