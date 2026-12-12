import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RequestPasswordResetUseCase } from './RequestPasswordResetUseCase';
import { ResetPasswordUseCase } from './ResetPasswordUseCase';

const NOW = new Date('2026-01-15T12:00:00.000Z');

describe('RequestPasswordResetUseCase', () => {
  const userFindFirst = vi.fn();
  const tokenCreate = vi.fn();
  const hashToken = vi.fn();
  const sendResetEmail = vi.fn();

  const db = {
    user: { findFirst: userFindFirst },
    passwordResetToken: { create: tokenCreate },
  } as never;

  const deps = {
    db,
    hashToken,
    sendResetEmail,
    generateToken: () => 'raw-token-123',
    now: () => NOW,
    appUrl: 'https://workshop.test',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    hashToken.mockResolvedValue('$2a$10$hashed');
    sendResetEmail.mockResolvedValue({ success: true });
  });

  it('creates a one-hour token and emails the reset link for active admins', async () => {
    userFindFirst.mockResolvedValueOnce({
      id: 'admin-1',
      email: 'admin@example.com',
      isActive: true,
      role: 'ADMIN',
    });

    await RequestPasswordResetUseCase.execute('admin@example.com', deps);

    expect(userFindFirst).toHaveBeenCalledWith({
      where: { email: 'admin@example.com' },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
    });
    expect(hashToken).toHaveBeenCalledWith('raw-token-123', 10);
    expect(tokenCreate).toHaveBeenCalledWith({
      data: {
        email: 'admin@example.com',
        token: '$2a$10$hashed',
        expires: new Date(NOW.getTime() + 3600000),
      },
    });
    expect(sendResetEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'admin@example.com',
        subject: 'Restablecer contraseña - FIX Workshop',
      })
    );
    const sentEmail = sendResetEmail.mock.calls[0]?.[0] as { react: unknown };
    const renderedEmail = JSON.stringify(sentEmail.react);
    expect(renderedEmail).toContain(
      'https://workshop.test/reset-password?token=raw-token-123&email=admin%40example.com'
    );
    expect(renderedEmail).toContain('admin@example.com');
  });

  it('does not create a token or send email for non-admin users', async () => {
    userFindFirst.mockResolvedValueOnce({
      id: 'tech-1',
      email: 'tech@example.com',
      isActive: true,
      role: 'TECHNICIAN',
    });

    await RequestPasswordResetUseCase.execute('tech@example.com', deps);

    expect(tokenCreate).not.toHaveBeenCalled();
    expect(sendResetEmail).not.toHaveBeenCalled();
  });

  it('logs email delivery failures without throwing', async () => {
    userFindFirst.mockResolvedValueOnce({
      id: 'admin-1',
      email: 'admin@example.com',
      isActive: true,
      role: 'ADMIN',
    });
    sendResetEmail.mockResolvedValueOnce({ success: false, error: 'smtp down' });
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(
      RequestPasswordResetUseCase.execute('admin@example.com', deps)
    ).resolves.toBeUndefined();

    expect(consoleError).toHaveBeenCalledWith('Failed to deliver password reset email:', {
      success: false,
      error: 'smtp down',
    });
    consoleError.mockRestore();
  });
});

describe('ResetPasswordUseCase', () => {
  const tokenFindMany = vi.fn();
  const transaction = vi.fn();
  const compareToken = vi.fn();
  const hashPassword = vi.fn();

  const db = {
    passwordResetToken: { findMany: tokenFindMany },
    $transaction: transaction,
  } as never;

  const deps = {
    db,
    compareToken,
    hashPassword,
    now: () => NOW,
  };

  const input = {
    email: 'admin@example.com',
    token: 'raw-token',
    password: 'NewStrong#2026!',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    hashPassword.mockResolvedValue('$2a$12$new-hash');
  });

  it('rejects when there are no unexpired tokens', async () => {
    tokenFindMany.mockResolvedValueOnce([]);

    await expect(ResetPasswordUseCase.execute(input, deps)).resolves.toEqual({
      error: 'El enlace de recuperación es inválido o ha expirado.',
    });

    expect(tokenFindMany).toHaveBeenCalledWith({
      where: { email: 'admin@example.com', expires: { gt: NOW } },
    });
    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects when no stored hash matches the provided token', async () => {
    tokenFindMany.mockResolvedValueOnce([{ id: 'rt-1', token: '$2a$12$stored' }]);
    compareToken.mockResolvedValueOnce(false);

    await expect(ResetPasswordUseCase.execute(input, deps)).resolves.toEqual({
      error: 'El enlace de recuperación es inválido o ha expirado.',
    });

    expect(compareToken).toHaveBeenCalledWith('raw-token', '$2a$12$stored');
    expect(transaction).not.toHaveBeenCalled();
  });

  it('hashes the new password and updates the user + deletes tokens atomically', async () => {
    tokenFindMany.mockResolvedValueOnce([{ id: 'rt-1', token: '$2a$12$stored' }]);
    compareToken.mockResolvedValueOnce(true);
    const tx = {
      user: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      passwordResetToken: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
    };
    transaction.mockImplementationOnce(
      async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)
    );

    await expect(ResetPasswordUseCase.execute(input, deps)).resolves.toEqual({
      success: 'Contraseña actualizada exitosamente. Ya puedes iniciar sesión.',
    });

    expect(hashPassword).toHaveBeenCalledWith('NewStrong#2026!', 12);
    expect(tx.user.updateMany).toHaveBeenCalledWith({
      where: { email: 'admin@example.com' },
      data: {
        password: '$2a$12$new-hash',
        failedLoginAttempts: 0,
        lockedUntil: null,
        passwordMustChange: false,
      },
    });
    expect(tx.passwordResetToken.deleteMany).toHaveBeenCalledWith({
      where: { email: 'admin@example.com' },
    });
  });
});
