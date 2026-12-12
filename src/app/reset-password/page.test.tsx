import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ResetPasswordPage from './page';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('token=reset-token&email=user%40example.com'),
}));

vi.mock('@/lib/actions/auth-actions', () => ({
  resetPassword: vi.fn(),
}));

describe('ResetPasswordPage', () => {
  it('validates that the confirmation matches the new password', () => {
    render(<ResetPasswordPage />);

    const password = screen.getByLabelText('Nueva Contraseña');
    const confirmation = screen.getByLabelText('Confirmar Contraseña');
    const submit = screen.getByRole('button', { name: 'Guardar Nueva Contraseña' }) as HTMLButtonElement;

    fireEvent.change(password, { target: { value: 'Segura123!' } });
    fireEvent.change(confirmation, { target: { value: 'Segura123?' } });

    expect(screen.getByText('Las contraseñas no coinciden.')).toBeDefined();
    expect(submit.disabled).toBe(true);

    fireEvent.change(confirmation, { target: { value: 'Segura123!' } });

    expect(screen.queryByText('Las contraseñas no coinciden.')).toBeNull();
    expect(submit.disabled).toBe(false);
  });

  it('uses the real password policy minimum length', () => {
    render(<ResetPasswordPage />);

    expect(screen.getByLabelText('Nueva Contraseña').getAttribute('minlength')).toBe('8');
    expect(screen.getByLabelText('Confirmar Contraseña').getAttribute('minlength')).toBe('8');
  });
});
