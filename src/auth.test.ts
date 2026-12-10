import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { JWT } from 'next-auth/jwt';

const mocks = vi.hoisted(() => ({
  userFindFirst: vi.fn(),
  userFindUnique: vi.fn(),
  userUpdate: vi.fn(),
  compare: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      findFirst: mocks.userFindFirst,
      findUnique: mocks.userFindUnique,
      update: mocks.userUpdate,
    },
  },
}));

vi.mock('bcryptjs', () => ({ compare: mocks.compare }));

// Aislamos solo el pipe de next-auth: capturamos la config real que construye auth.ts
// y probamos la función authorize() que la app implementa (vive en provider.options).
vi.mock('next-auth', () => ({
  default: vi.fn(() => ({ handlers: {}, auth: vi.fn(), signIn: vi.fn(), signOut: vi.fn() })),
}));

import NextAuth from 'next-auth';
import './auth';

const calls = (NextAuth as any).mock?.calls;
type JwtCallback = (args: {
  token: JWT;
  user?: unknown;
  trigger?: string;
}) => Promise<JWT>;

const config = (calls && calls[0] ? calls[0][0] : { providers: [] }) as {
  providers: Array<{
    id?: string;
    options?: { authorize?: (credentials: Record<string, unknown>) => Promise<unknown> };
  }>;
  callbacks?: { jwt?: JwtCallback };
};
const credentialsProvider = config.providers?.find((p: { id?: string }) => p?.id === 'credentials');
const authorize = credentialsProvider?.options?.authorize ?? (async () => null);
const jwtCallback = config.callbacks?.jwt ?? (async ({ token }: { token: JWT }) => token);

const USER = {
  id: 'user-1',
  email: 'admin@electrofix.com',
  password: 'hashed-password',
  name: 'Admin ElectroFix',
  firstName: 'Admin',
  lastName: 'ElectroFix',
  role: 'ADMIN',
  tenant: { id: 'tenant-1' },
  tenantId: 'tenant-1',
  isActive: true,
  lockedUntil: null,
  passwordMustChange: false,
  failedLoginAttempts: 0,
};

describe('auth authorize (credentials)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.userFindFirst.mockReset();
    mocks.userFindUnique.mockReset();
    mocks.userUpdate.mockReset();
    mocks.compare.mockReset();
  });

  it('autentica credenciales válidas y registra el login exitoso', async () => {
    mocks.userFindFirst.mockResolvedValue({ ...USER });
    mocks.compare.mockResolvedValue(true);

    const user = await authorize({ email: USER.email, password: 'Admin@2024!' });

    expect(user).toEqual(
      expect.objectContaining({
        id: USER.id,
        email: USER.email,
        role: 'ADMIN',
        tenantId: 'tenant-1',
        passwordMustChange: false,
      }),
    );
    expect(mocks.userFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: USER.email } }),
    );
    expect(mocks.compare).toHaveBeenCalledWith('Admin@2024!', USER.password);
    expect(mocks.userUpdate).toHaveBeenCalledWith({
      where: { id: USER.id },
      data: expect.objectContaining({
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: expect.any(Date),
      }),
    });
  });

  it('rechaza password incorrecto y registra el intento fallido', async () => {
    mocks.userFindFirst.mockResolvedValue({ ...USER });
    mocks.userFindUnique.mockResolvedValue({ ...USER });
    mocks.compare.mockResolvedValue(false);

    const result = await authorize({ email: USER.email, password: 'wrong-password' });

    expect(result).toBeNull();
    expect(mocks.userUpdate).toHaveBeenCalledWith({
      where: { id: USER.id },
      data: expect.objectContaining({ failedLoginAttempts: 1 }),
    });
  });

  it('rechaza un email inexistente y no registra auditoría', async () => {
    mocks.userFindFirst.mockResolvedValue(null);
    mocks.compare.mockResolvedValue(false);

    const result = await authorize({ email: 'ghost@electrofix.com', password: 'Whatever1!' });

    expect(result).toBeNull();
    expect(mocks.compare).toHaveBeenCalledWith('Whatever1!', expect.any(String));
    expect(mocks.userUpdate).not.toHaveBeenCalled();
  });

  it('rechaza una cuenta desactivada ejecutando comparación constante con DUMMY_HASH', async () => {
    mocks.userFindFirst.mockResolvedValue({ ...USER, isActive: false });
    mocks.compare.mockResolvedValue(false);

    const result = await authorize({ email: USER.email, password: 'Admin@2024!' });

    expect(result).toBeNull();
    expect(mocks.compare).toHaveBeenCalledTimes(1);
    expect(mocks.compare).toHaveBeenCalledWith('Admin@2024!', expect.stringMatching(/^\$2[ab]\$12\$/));
    expect(mocks.userUpdate).not.toHaveBeenCalled();
  });

  it('rechaza una cuenta bloqueada por intentos fallidos ejecutando comparación constante con DUMMY_HASH', async () => {
    mocks.userFindFirst.mockResolvedValue({
      ...USER,
      lockedUntil: new Date(Date.now() + 15 * 60 * 1000),
    });
    mocks.compare.mockResolvedValue(false);

    const result = await authorize({ email: USER.email, password: 'Admin@2024!' });

    expect(result).toBeNull();
    expect(mocks.compare).toHaveBeenCalledTimes(1);
    expect(mocks.compare).toHaveBeenCalledWith('Admin@2024!', expect.stringMatching(/^\$2[ab]\$12\$/));
    expect(mocks.userUpdate).not.toHaveBeenCalled();
  });

  it('retorna respuesta homogénea null entre cuenta inexistente, desactivada, bloqueada y password inválido', async () => {
    mocks.compare.mockResolvedValue(false);

    mocks.userFindFirst.mockResolvedValueOnce(null);
    const missingRes = await authorize({ email: 'missing@electrofix.com', password: 'WrongPassword1!' });

    mocks.userFindFirst.mockResolvedValueOnce({ ...USER, isActive: false });
    const inactiveRes = await authorize({ email: USER.email, password: 'WrongPassword1!' });

    mocks.userFindFirst.mockResolvedValueOnce({
      ...USER,
      lockedUntil: new Date(Date.now() + 15 * 60 * 1000),
    });
    const lockedRes = await authorize({ email: USER.email, password: 'WrongPassword1!' });

    mocks.userFindFirst.mockResolvedValueOnce({ ...USER });
    mocks.userFindUnique.mockResolvedValueOnce({ ...USER });
    const wrongPassRes = await authorize({ email: USER.email, password: 'WrongPassword1!' });

    expect(missingRes).toBeNull();
    expect(inactiveRes).toBeNull();
    expect(lockedRes).toBeNull();
    expect(wrongPassRes).toBeNull();
    expect(mocks.compare).toHaveBeenCalledTimes(4);
  });

  it('rechaza un password que no cumple el formato mínimo sin consultar la DB', async () => {
    const result = await authorize({ email: USER.email, password: '123' });

    expect(result).toBeNull();
    expect(mocks.userFindFirst).not.toHaveBeenCalled();
    expect(mocks.userFindUnique).not.toHaveBeenCalled();
    expect(mocks.userUpdate).not.toHaveBeenCalled();
  });

  it('bloquea la cuenta al llegar a 5 intentos fallidos consecutivos', async () => {
    mocks.userFindFirst.mockResolvedValue({ ...USER, failedLoginAttempts: 4 });
    mocks.userFindUnique.mockResolvedValue({ ...USER, failedLoginAttempts: 4 });
    mocks.compare.mockResolvedValue(false);

    const result = await authorize({ email: USER.email, password: 'wrong1' });

    expect(result).toBeNull();
    expect(mocks.userUpdate).toHaveBeenCalledWith({
      where: { id: USER.id },
      data: expect.objectContaining({
        failedLoginAttempts: 5,
        lockedUntil: expect.any(Date),
      }),
    });
  });
});

describe('auth jwt (revalidación)', () => {
  beforeEach(() => {
    mocks.userFindUnique.mockReset();
  });

  it('revalida de inmediato un token con cambio de contraseña obligatorio', async () => {
    mocks.userFindUnique.mockResolvedValue({
      role: 'ADMIN',
      tenantId: 'tenant-1',
      passwordMustChange: false,
      isActive: true,
    });
    const token: JWT = {
      sub: USER.id,
      role: 'ADMIN',
      tenantId: 'tenant-1',
      passwordMustChange: true,
      lastValidatedAt: Date.now(),
    };

    const result = await jwtCallback({ token, trigger: 'getSession' });

    expect(mocks.userFindUnique).toHaveBeenCalledWith({
      where: { id: USER.id },
      select: {
        role: true,
        tenantId: true,
        passwordMustChange: true,
        isActive: true,
      },
    });
    expect(result.passwordMustChange).toBe(false);
  });

  it('mantiene el intervalo cuando no hay cambio de contraseña pendiente', async () => {
    const token: JWT = {
      sub: USER.id,
      role: 'ADMIN',
      tenantId: 'tenant-1',
      passwordMustChange: false,
      lastValidatedAt: Date.now(),
    };

    const result = await jwtCallback({ token, trigger: 'getSession' });

    expect(mocks.userFindUnique).not.toHaveBeenCalled();
    expect(result).toBe(token);
  });
});
