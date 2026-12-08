import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { Modal } from './Modal';

function ModalWithInlineOnClose({ onClose }: { onClose: () => void }) {
  const [name, setName] = React.useState('');

  return (
    <Modal isOpen={true} onClose={() => onClose()} title="Inline Close Modal">
      <input
        aria-label="Nombre"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
    </Modal>
  );
}

describe('Modal component', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });
  it('does not render when isOpen is false', () => {
    render(
      <Modal isOpen={false} onClose={vi.fn()} title="Test Modal">
        Modal Content
      </Modal>
    );

    expect(screen.queryByText('Test Modal')).toBeNull();
    expect(screen.queryByText('Modal Content')).toBeNull();
  });

  it('renders modal content, header, and footer when isOpen is true', () => {
    const handleClose = vi.fn();
    render(
      <Modal
        isOpen={true}
        onClose={handleClose}
        title="Diagnostic Summary"
        footer={<button>Confirm Action</button>}
      >
        <p>Repair order details</p>
      </Modal>
    );

    expect(screen.getByRole('dialog')).toBeDefined();
    expect(screen.getByRole('heading', { name: /diagnostic summary/i })).toBeDefined();
    expect(screen.getByText('Repair order details')).toBeDefined();
    expect(screen.getByRole('button', { name: /confirm action/i })).toBeDefined();

    // Close button click
    const closeBtn = screen.getByLabelText(/cerrar modal/i);
    fireEvent.click(closeBtn);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape key press', () => {
    const handleClose = vi.fn();
    render(
      <Modal isOpen={true} onClose={handleClose} title="Escapable Modal">
        Body
      </Modal>
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('uses unique aria-labelledby id and restores focus to trigger on close', () => {
    function TriggerHarness() {
      const [open, setOpen] = React.useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            Abrir Dialogo
          </button>
          <Modal isOpen={open} onClose={() => setOpen(false)} title="Ventana Accesible">
            <input aria-label="Campo interno" />
          </Modal>
        </div>
      );
    }

    render(<TriggerHarness />);
    const trigger = screen.getByRole('button', { name: /abrir dialogo/i });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog');
    const labelledBy = dialog.getAttribute('aria-labelledby');
    expect(labelledBy).toBeTruthy();
    expect(document.getElementById(labelledBy!)?.textContent).toBe('Ventana Accesible');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('keeps input focus when inline onClose changes and uses the latest callback', () => {
    const initialClose = vi.fn();
    const latestClose = vi.fn();
    const { rerender } = render(<ModalWithInlineOnClose onClose={initialClose} />);
    const input = screen.getByLabelText('Nombre');

    input.focus();
    fireEvent.change(input, { target: { value: 'Motor' } });

    expect(document.activeElement).toBe(input);
    expect(document.body.style.overflow).toBe('hidden');

    rerender(<ModalWithInlineOnClose onClose={latestClose} />);
    fireEvent.keyDown(document, { key: 'Escape' });

    expect(initialClose).not.toHaveBeenCalled();
    expect(latestClose).toHaveBeenCalledTimes(1);
  });

  it('associates unique title ids and uses a non-submitting close button', () => {
    render(
      <>
        <Modal isOpen={true} onClose={vi.fn()} title="Primer modal">
          Primer contenido
        </Modal>
        <Modal isOpen={true} onClose={vi.fn()} title="Segundo modal">
          Segundo contenido
        </Modal>
      </>
    );

    const dialogs = screen.getAllByRole('dialog');
    const firstTitle = screen.getByRole('heading', { name: 'Primer modal' });
    const secondTitle = screen.getByRole('heading', { name: 'Segundo modal' });

    expect(firstTitle.id).not.toBe('');
    expect(secondTitle.id).not.toBe('');
    expect(firstTitle.id).not.toBe(secondTitle.id);
    expect(dialogs[0]?.getAttribute('aria-labelledby')).toBe(firstTitle.id);
    expect(dialogs[1]?.getAttribute('aria-labelledby')).toBe(secondTitle.id);

    for (const closeButton of screen.getAllByRole('button', { name: 'Cerrar modal' })) {
      expect(closeButton.getAttribute('type')).toBe('button');
    }
  });

  it('keeps Tab and Shift+Tab navigation inside the dialog', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(100);

    render(
      <Modal
        isOpen={true}
        onClose={vi.fn()}
        title="Focus Trap Modal"
        footer={<button>Confirmar</button>}
      >
        <input aria-label="Descripción" />
      </Modal>
    );

    const closeButton = screen.getByRole('button', { name: 'Cerrar modal' });
    const confirmButton = screen.getByRole('button', { name: 'Confirmar' });

    expect(document.activeElement).toBe(closeButton);

    confirmButton.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(closeButton);

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(confirmButton);
  });
  });
});
