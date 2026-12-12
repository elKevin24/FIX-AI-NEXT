import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ConfirmDialog } from './ConfirmDialog';

describe('ConfirmDialog', () => {
  it('renders an accessible dialog with the given title and description', () => {
    render(
      <ConfirmDialog
        isOpen={true}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        title="Eliminar cliente"
        description="Esta acción no se puede deshacer."
      />
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeDefined();
    expect(screen.getByRole('heading', { name: 'Eliminar cliente' })).toBeDefined();
    expect(screen.getByText('Esta acción no se puede deshacer.')).toBeDefined();
  });

  it('calls onConfirm and onClose from the footer actions', () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();

    render(
      <ConfirmDialog
        isOpen={true}
        onClose={onClose}
        onConfirm={onConfirm}
        title="Confirmar"
        description="¿Continuar?"
        confirmLabel="Sí"
        cancelLabel="No"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Sí' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'No' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('supports a text input and passes the trimmed value to onConfirm', () => {
    const onConfirm = vi.fn();

    render(
      <ConfirmDialog
        isOpen={true}
        onClose={vi.fn()}
        onConfirm={onConfirm}
        title="Anular venta"
        description="Indica el motivo."
        confirmLabel="Anular"
        inputLabel="Motivo"
        inputRequired
      />
    );

    const confirmButton = screen.getByRole('button', { name: 'Anular' }) as HTMLButtonElement;
    expect(confirmButton.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText(/motivo/i), { target: { value: '  Error de cobro  ' } });
    expect(confirmButton.disabled).toBe(false);

    fireEvent.click(confirmButton);
    expect(onConfirm).toHaveBeenCalledWith('Error de cobro');
  });

  it('does not render when closed', () => {
    render(
      <ConfirmDialog
        isOpen={false}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        title="Oculto"
        description="No visible"
      />
    );

    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
