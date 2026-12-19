import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';
import { QuotationCreateModal } from './QuotationCreateModal';

const mocks = vi.hoisted(() => ({
  getCustomersForPOS: vi.fn(),
  setSelectedCustomerId: vi.fn(),
  setCustomerName: vi.fn(),
  setCustomerPhone: vi.fn(),
  setCustomerEmail: vi.fn(),
}));

vi.mock('@/lib/actions/pos-actions', () => ({
  getCustomersForPOS: mocks.getCustomersForPOS,
}));

vi.mock('@/components/ui/Modal', () => ({
  Modal: ({ isOpen, title, children }: { isOpen: boolean; title: string; children: ReactNode }) => (
    isOpen ? <div><h2>{title}</h2>{children}</div> : null
  ),
}));

const baseProps = {
  isOpen: true,
  onClose: vi.fn(),
  customers: [
    { id: 'customer-1', name: 'Cliente Inicial', email: null, phone: null },
  ],
  parts: [],
  selectedCustomerId: '',
  setSelectedCustomerId: mocks.setSelectedCustomerId,
  customerName: '',
  setCustomerName: mocks.setCustomerName,
  customerPhone: '',
  setCustomerPhone: mocks.setCustomerPhone,
  customerEmail: '',
  setCustomerEmail: mocks.setCustomerEmail,
  cartItems: [],
  addToCart: vi.fn(),
  updateCartItem: vi.fn(),
  removeFromCart: vi.fn(),
  productSearch: '',
  setProductSearch: vi.fn(),
  productResults: [],
  globalDiscount: 0,
  setGlobalDiscount: vi.fn(),
  validDays: 15,
  setValidDays: vi.fn(),
  notes: '',
  setNotes: vi.fn(),
  subtotal: 0,
  discountAmount: 0,
  tax: 0,
  total: 0,
  taxRate: 12,
  loading: false,
  onCreateQuotation: vi.fn().mockResolvedValue(undefined),
  formatCurrency: (amount: number) => `Q${amount.toFixed(2)}`,
} satisfies ComponentProps<typeof QuotationCreateModal>;

describe('QuotationCreateModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCustomersForPOS.mockReset();
  });

  it('busca clientes fuera de la lista inicial y completa sus datos al seleccionarlos', async () => {
    mocks.getCustomersForPOS.mockResolvedValue([
      {
        id: 'customer-21',
        name: 'Cliente Veintiuno',
        nit: '12345678',
        phone: '5555-0121',
        email: 'cliente21@example.com',
      },
    ]);

    render(<QuotationCreateModal {...baseProps} />);

    fireEvent.change(screen.getByLabelText('Buscar Cliente Registrado'), {
      target: { value: 'Veintiuno' },
    });
    expect(mocks.getCustomersForPOS).not.toHaveBeenCalled();

    await waitFor(() => {
      expect(mocks.getCustomersForPOS).toHaveBeenCalledWith('Veintiuno');
    });
    expect(await screen.findByRole('option', { name: 'Cliente Veintiuno' })).toBeDefined();

    fireEvent.change(screen.getByLabelText('Cliente Registrado', { selector: 'select' }), {
      target: { value: 'customer-21' },
    });

    expect(mocks.setSelectedCustomerId).toHaveBeenCalledWith('customer-21');
    expect(mocks.setCustomerName).toHaveBeenCalledWith('Cliente Veintiuno');
    expect(mocks.setCustomerPhone).toHaveBeenCalledWith('5555-0121');
    expect(mocks.setCustomerEmail).toHaveBeenCalledWith('cliente21@example.com');
  });
});
