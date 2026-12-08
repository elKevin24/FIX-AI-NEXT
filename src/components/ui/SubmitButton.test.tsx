import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { SubmitButton } from './SubmitButton';

const mockUseFormStatus = vi.fn(() => ({ pending: false }));

vi.mock('react-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-dom')>();
  return {
    ...actual,
    useFormStatus: () => mockUseFormStatus(),
  };
});

describe('SubmitButton component', () => {
  beforeEach(() => {
    mockUseFormStatus.mockReturnValue({ pending: false });
  });

  it('renders enabled submit button with children when idle', () => {
    render(<SubmitButton pendingText="Guardando...">Guardar cambios</SubmitButton>);
    const button = screen.getByRole('button', { name: /guardar cambios/i }) as HTMLButtonElement;
    expect(button.type).toBe('submit');
    expect(button.disabled).toBe(false);
  });

  it('disables button and shows pendingText when form status is pending', () => {
    mockUseFormStatus.mockReturnValue({ pending: true });
    render(<SubmitButton pendingText="Cerrando sesión...">Cerrar Sesión</SubmitButton>);
    const button = screen.getByRole('button', { name: /cerrando sesión/i }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
  });
});
