import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  userFindFirst: vi.fn(),
  updateMany: vi.fn(),
  getTenantPrisma: vi.fn(),
  verifyToken: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findFirst: mocks.userFindFirst },
  },
}));

vi.mock('@/lib/tenant-prisma', () => ({
  getTenantPrisma: mocks.getTenantPrisma,
}));

vi.mock('@/lib/email-verification', () => ({
  verifyEmailVerificationToken: mocks.verifyToken,
}));

import VerifyEmailPage from './page';

async function renderPage(token?: string) {
  const element = await VerifyEmailPage({
    searchParams: Promise.resolve(token === undefined ? {} : { token }),
  });
  render(element);
}

describe('VerifyEmailPage (#86)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getTenantPrisma.mockReturnValue({
      user: { updateMany: mocks.updateMany },
    });
    mocks.updateMany.mockResolvedValue({ count: 1 });
  });

  it('muestra error y no toca la base de datos con un token inválido', async () => {
    mocks.verifyToken.mockReturnValue({ valid: false, reason: 'invalid' });

    await renderPage('bad-token');

    expect(screen.getByRole('alert').textContent).toContain('inválido');
    expect(mocks.userFindFirst).not.toHaveBeenCalled();
    expect(mocks.getTenantPrisma).not.toHaveBeenCalled();
  });

  it('muestra error de expiración sin tocar la base de datos', async () => {
    mocks.verifyToken.mockReturnValue({ valid: false, reason: 'expired' });

    await renderPage('expired-token');

    expect(screen.getByRole('alert').textContent).toContain('expiró');
    expect(mocks.userFindFirst).not.toHaveBeenCalled();
  });

  it('muestra error cuando falta el token', async () => {
    await renderPage();

    expect(screen.getByRole('alert').textContent).toContain('inválido');
    expect(mocks.verifyToken).not.toHaveBeenCalled();
  });

  it('marca emailVerifiedAt solo si sigue en null y muestra confirmación', async () => {
    mocks.verifyToken.mockReturnValue({
      valid: true,
      payload: { userId: 'u-1', email: 'admin@example.com', exp: Date.now() + 60000 },
    });
    mocks.userFindFirst.mockResolvedValueOnce({
      id: 'u-1',
      tenantId: 'tenant-1',
      emailVerifiedAt: null,
    });

    await renderPage('good-token');

    expect(mocks.getTenantPrisma).toHaveBeenCalledWith('tenant-1');
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: { id: 'u-1', email: 'admin@example.com', emailVerifiedAt: null },
      data: { emailVerifiedAt: expect.any(Date) },
    });
    expect(screen.getByRole('status').textContent).toContain('verificado correctamente');
  });

  it('no actualiza si el correo ya estaba verificado', async () => {
    mocks.verifyToken.mockReturnValue({
      valid: true,
      payload: { userId: 'u-1', email: 'admin@example.com', exp: Date.now() + 60000 },
    });
    mocks.userFindFirst.mockResolvedValueOnce({
      id: 'u-1',
      tenantId: 'tenant-1',
      emailVerifiedAt: new Date(),
    });

    await renderPage('good-token');

    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toContain('ya estaba verificado');
  });

  it('muestra error si el usuario del token no existe', async () => {
    mocks.verifyToken.mockReturnValue({
      valid: true,
      payload: { userId: 'u-missing', email: 'missing@example.com', exp: Date.now() + 60000 },
    });
    mocks.userFindFirst.mockResolvedValueOnce(null);

    await renderPage('good-token');

    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('inválido');
  });

  it('muestra error genérico si la base de datos falla', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.verifyToken.mockReturnValue({
      valid: true,
      payload: { userId: 'u-1', email: 'admin@example.com', exp: Date.now() + 60000 },
    });
    mocks.userFindFirst.mockRejectedValueOnce(new Error('db down'));

    await renderPage('good-token');

    expect(screen.getByRole('alert').textContent).toContain('inválido');
    expect(consoleError).toHaveBeenCalledWith('Email verification error:', expect.any(Error));
    consoleError.mockRestore();
  });
});
