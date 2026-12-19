import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import DeleteCustomerButton from './DeleteCustomerButton';

const mockRefresh = vi.fn();
const mockAddToast = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}));

vi.mock('@/contexts/ToastContext', () => ({
  useToast: () => ({ addToast: mockAddToast }),
}));

describe('DeleteCustomerButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn().mockResolvedValue({ ok: true });
  });

  it('uses an accessible confirmation dialog instead of window.confirm', async () => {
    render(<DeleteCustomerButton customerId="customer-1" customerName="Ana López" />);

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(screen.getByRole('dialog')).toBeDefined();
    expect(
      screen.getByText('¿Estás seguro de eliminar a Ana López? Esta acción no se puede deshacer.')
    ).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/customers/customer-1', { method: 'DELETE' });
    });
    expect(mockRefresh).toHaveBeenCalled();
  });

  it('does not delete when the dialog is cancelled', () => {
    render(<DeleteCustomerButton customerId="customer-1" customerName="Ana López" />);

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(global.fetch).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
