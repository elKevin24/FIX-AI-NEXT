import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  cookies: vi.fn(),
  auth: vi.fn(),
  getTenantPrisma: vi.fn(),
}));

vi.mock('next/headers', () => ({ cookies: mocks.cookies }));
vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/lib/tenant-prisma', () => ({ getTenantPrisma: mocks.getTenantPrisma }));

import { getResolvedLocale, isSupportedLocale } from './locale';

function cookieStore(value?: string) {
  return {
    get: (name: string) =>
      name === 'NEXT_LOCALE' && value !== undefined ? { value } : undefined,
  };
}

describe('getResolvedLocale (#87)', () => {
  const db = {
    user: { findFirst: vi.fn() },
    tenantSettings: { findFirst: vi.fn() },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.cookies.mockResolvedValue(cookieStore());
    mocks.auth.mockResolvedValue(null);
    mocks.getTenantPrisma.mockReturnValue(db);
  });

  it('prioriza la cookie NEXT_LOCALE válida sin consultar sesión ni BD', async () => {
    mocks.cookies.mockResolvedValue(cookieStore('en'));

    await expect(getResolvedLocale()).resolves.toBe('en');
    expect(mocks.auth).not.toHaveBeenCalled();
    expect(mocks.getTenantPrisma).not.toHaveBeenCalled();
  });

  it('ignora una cookie inválida y usa User.locale de la sesión', async () => {
    mocks.cookies.mockResolvedValue(cookieStore('fr'));
    mocks.auth.mockResolvedValue({ user: { id: 'u1', tenantId: 't1' } });
    db.user.findFirst.mockResolvedValue({ locale: 'en' });

    await expect(getResolvedLocale()).resolves.toBe('en');
    expect(db.user.findFirst).toHaveBeenCalledWith({
      where: { id: 'u1' },
      select: { locale: true },
    });
    expect(db.tenantSettings.findFirst).not.toHaveBeenCalled();
  });

  it('cae a TenantSettings.locale si el usuario no tiene preferencia', async () => {
    mocks.auth.mockResolvedValue({ user: { id: 'u1', tenantId: 't1' } });
    db.user.findFirst.mockResolvedValue({ locale: 'xx' });
    db.tenantSettings.findFirst.mockResolvedValue({ locale: 'en' });

    await expect(getResolvedLocale()).resolves.toBe('en');
  });

  it('devuelve español sin sesión', async () => {
    await expect(getResolvedLocale()).resolves.toBe('es');
    expect(mocks.getTenantPrisma).not.toHaveBeenCalled();
  });

  it('devuelve español si la sesión no tiene tenantId', async () => {
    mocks.auth.mockResolvedValue({ user: { id: 'u1' } });

    await expect(getResolvedLocale()).resolves.toBe('es');
  });

  it('tolera errores de cookies, sesión o BD', async () => {
    mocks.cookies.mockRejectedValue(new Error('no request context'));
    mocks.auth.mockRejectedValue(new Error('auth down'));

    await expect(getResolvedLocale()).resolves.toBe('es');
  });

  it('tolera errores de consulta a la BD', async () => {
    mocks.auth.mockResolvedValue({ user: { id: 'u1', tenantId: 't1' } });
    db.user.findFirst.mockRejectedValue(new Error('db down'));

    await expect(getResolvedLocale()).resolves.toBe('es');
  });
});

describe('isSupportedLocale', () => {
  it('acepta solo es/en', () => {
    expect(isSupportedLocale('es')).toBe(true);
    expect(isSupportedLocale('en')).toBe(true);
    expect(isSupportedLocale('fr')).toBe(false);
    expect(isSupportedLocale(undefined)).toBe(false);
    expect(isSupportedLocale(null)).toBe(false);
  });
});
