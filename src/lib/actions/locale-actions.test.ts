import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  getTenantPrisma: vi.fn(),
}));

vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/lib/tenant-prisma', () => ({ getTenantPrisma: mocks.getTenantPrisma }));

import { updateLocalePreference } from './locale-actions';

describe('updateLocalePreference (#87)', () => {
  const db = {
    user: { update: vi.fn() },
    tenantSettings: { upsert: vi.fn() },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getTenantPrisma.mockReturnValue(db);
    db.user.update.mockResolvedValue({ id: 'u1', locale: 'en' });
    db.tenantSettings.upsert.mockResolvedValue({ tenantId: 't1', locale: 'en' });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('rechaza idiomas no soportados sin tocar la BD', async () => {
    const result = await updateLocalePreference('fr');

    expect(result).toEqual({ success: false, error: 'Idioma inválido' });
    expect(mocks.auth).not.toHaveBeenCalled();
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it('exige sesión con tenantId', async () => {
    mocks.auth.mockResolvedValue(null);

    await expect(updateLocalePreference('en')).rejects.toThrow('No autorizado');
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it('persiste el idioma en el usuario y en la configuración del taller', async () => {
    mocks.auth.mockResolvedValue({ user: { id: 'u1', tenantId: 't1', role: 'TECHNICIAN' } });

    const result = await updateLocalePreference('en');

    expect(result).toEqual({ success: true, locale: 'en' });
    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { locale: 'en' },
    });
    expect(db.tenantSettings.upsert).toHaveBeenCalledWith({
      where: { tenantId: 't1' },
      update: { locale: 'en' },
      create: { tenantId: 't1', locale: 'en' },
    });
  });

  it('devuelve error controlado si falla la BD', async () => {
    mocks.auth.mockResolvedValue({ user: { id: 'u1', tenantId: 't1', role: 'ADMIN' } });
    db.user.update.mockRejectedValueOnce(new Error('db down'));

    const result = await updateLocalePreference('es');

    expect(result).toEqual({
      success: false,
      error: 'No se pudo guardar la preferencia de idioma',
    });
    expect(db.tenantSettings.upsert).not.toHaveBeenCalled();
  });
});
