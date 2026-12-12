import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import POSPaymentModal from './POSPaymentModal';

const baseProps = {
    isOpen: true,
    total: 280,
    totalPaid: 0,
    remaining: 280,
    change: 0,
    payments: [],
    notes: '',
    hasOpenCashRegister: true,
    isSubmitting: false,
    onClose: vi.fn(),
    onAddPayment: vi.fn(),
    onRemovePayment: vi.fn(),
    onNotesChange: vi.fn(),
    onProcessSale: vi.fn(),
};

describe('POSPaymentModal (#69)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('bloquea el pago en efectivo y avisa cuando no hay caja abierta', () => {
        render(<POSPaymentModal {...baseProps} hasOpenCashRegister={false} />);

        fireEvent.change(screen.getByLabelText('Método de pago'), {
            target: { value: 'CASH' },
        });

        expect(screen.getByText(/No hay una caja abierta/)).toBeDefined();
        const addButton = screen.getByRole('button', { name: 'Agregar Pago' }) as HTMLButtonElement;
        expect(addButton.disabled).toBe(true);

        fireEvent.click(addButton);
        expect(baseProps.onAddPayment).not.toHaveBeenCalled();
    });

    it('permite agregar el pago en efectivo cuando la caja está abierta', () => {
        render(<POSPaymentModal {...baseProps} />);

        fireEvent.click(screen.getByRole('button', { name: 'Agregar Pago' }));

        expect(baseProps.onAddPayment).toHaveBeenCalledWith('CASH', 280, undefined);
    });

    it('muestra el error del servidor dentro del modal de pago', () => {
        render(
            <POSPaymentModal
                {...baseProps}
                error="No hay una caja abierta. Abra una caja para recibir pagos en efectivo."
            />,
        );

        expect(screen.getByText(/No hay una caja abierta/)).toBeDefined();
    });
});
