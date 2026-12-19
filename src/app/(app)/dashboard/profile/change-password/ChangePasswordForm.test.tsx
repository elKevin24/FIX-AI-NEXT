import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ChangePasswordForm from './ChangePasswordForm';

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
  back: vi.fn(),
  changePassword: vi.fn(),
}));

vi.mock('next-auth/react', () => ({
  useSession: () => ({ update: mocks.update }),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mocks.push,
    refresh: mocks.refresh,
    back: mocks.back,
  }),
}));

vi.mock('@/lib/actions/user-actions', () => ({
  changePassword: mocks.changePassword,
}));

describe('ChangePasswordForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.update.mockReset();
    mocks.changePassword.mockReset();
  });

  it('espera la actualización de sesión antes de redirigir al dashboard', async () => {
    let resolveUpdate!: () => void;
    mocks.update.mockImplementation(
      () => new Promise<null>((resolve) => {
        resolveUpdate = () => resolve(null);
      }),
    );
    mocks.changePassword.mockResolvedValue({
      success: true,
      message: 'Contraseña actualizada',
    });

    render(<ChangePasswordForm isForced />);

    fireEvent.change(screen.getByLabelText('Contraseña actual'), {
      target: { value: 'Temporary1!' },
    });
    fireEvent.change(screen.getByLabelText('Nueva contraseña'), {
      target: { value: 'NewSecret1!' },
    });
    fireEvent.change(screen.getByLabelText('Confirmar nueva contraseña'), {
      target: { value: 'NewSecret1!' },
    });

    const submit = screen.getByRole('button', { name: 'Cambiar Contraseña' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);

    expect(await screen.findByText('Contraseña actualizada')).toBeDefined();
    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1), { timeout: 2500 });
    expect(mocks.push).not.toHaveBeenCalled();
    expect(mocks.refresh).not.toHaveBeenCalled();

    await act(async () => {
      resolveUpdate();
      await Promise.resolve();
    });

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/dashboard'));
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });
});
