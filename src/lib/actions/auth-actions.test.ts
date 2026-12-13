import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from 'vitest';

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(),
  auth: vi.fn(),
  after: vi.fn((cb: () => void | Promise<void>) => cb()),
  headers: vi.fn(),
  checkActionRateLimit: vi.fn(),
  userFindFirst: vi.fn(),
  tokenCreate: vi.fn(),
  tokenFindMany: vi.fn(),
  transaction: vi.fn(),
  sendEmail: vi.fn(),
  hash: vi.fn(),
  compare: vi.fn(),
}));

vi.mock('@/auth', () => ({
  signIn: mocks.signIn,
  auth: mocks.auth,
}));

vi.mock('next-auth', () => ({
  AuthError: class MockAuthError extends Error {
    type: string;
    constructor(type: string) {
      super(type);
      this.type = type;
    }
  },
}));

vi.mock('next/server', () => ({
  after: mocks.after,
}));

vi.mock('next/headers', () => ({
  headers: mocks.headers,
}));

vi.mock('@/lib/rate-limit', () => ({
  checkActionRateLimit: mocks.checkActionRateLimit,
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findFirst: mocks.userFindFirst },
    passwordResetToken: {
      create: mocks.tokenCreate,
      findMany: mocks.tokenFindMany,
    },
    $transaction: mocks.transaction,
  },
}));

vi.mock('@/lib/tenant-prisma', () => ({
  getTenantPrisma: () => ({
    user: { findFirst: mocks.userFindFirst },
  }),
}));

vi.mock('@/lib/email-service', () => ({
  sendEmail: mocks.sendEmail,
}));

vi.mock('@/emails/ResetPasswordEmail', () => ({
  ResetPasswordEmail: vi.fn((props: unknown) => props),
}));

vi.mock('@/emails/VerifyEmail', () => ({
  VerifyEmail: vi.fn((props: unknown) => props),
}));

vi.mock('bcryptjs', () => ({
  hash: mocks.hash,
  compare: mocks.compare,
}));

import { AuthError } from 'next-auth';
import {
  authenticate,
  requestPasswordReset,
  resetPassword,
  registerWorkshop,
  resendVerificationEmail,
} from './auth-actions';

const originalAuthSecret = process.env['AUTH_SECRET'];

beforeAll(() => {
  process.env['AUTH_SECRET'] = 'test-auth-secret';
});

afterAll(() => {
  if (originalAuthSecret === undefined) {
    delete process.env['AUTH_SECRET'];
  } else {
    process.env['AUTH_SECRET'] = originalAuthSecret;
  }
});

describe('auth-actions rate limits & anti-enumeration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.headers.mockResolvedValue({
      get: (name: string) => (name === 'x-forwarded-for' ? '203.0.113.10' : null),
    });
    mocks.checkActionRateLimit.mockResolvedValue({ success: true });
    mocks.sendEmail.mockResolvedValue({ success: true });
    mocks.hash.mockResolvedValue('$2a$12$hashed');
    mocks.compare.mockResolvedValue(true);
  });

  describe('authenticate', () => {
    it('enforces IP-only rate limit (login-ip, 20, 60) before per-account check', async () => {
      mocks.checkActionRateLimit.mockResolvedValueOnce({ success: false, retryAfter: 45 });

      const formData = new FormData();
      formData.append('email', 'user@example.com');
      formData.append('password', 'Password123!');

      const result = await authenticate(undefined, formData);

      expect(mocks.checkActionRateLimit).toHaveBeenCalledTimes(1);
      expect(mocks.checkActionRateLimit).toHaveBeenCalledWith('203.0.113.10', 'login-ip', 20, 60);
      expect(result).toContain('45 segundos');
      expect(mocks.signIn).not.toHaveBeenCalled();
    });

    it('enforces IP+email rate limit (login, 10, 60) after IP-only check passes', async () => {
      mocks.checkActionRateLimit
        .mockResolvedValueOnce({ success: true })
        .mockResolvedValueOnce({ success: false, retryAfter: 30 });

      const formData = new FormData();
      formData.append('email', 'User@Example.com');
      formData.append('password', 'Password123!');

      const result = await authenticate(undefined, formData);

      expect(mocks.checkActionRateLimit).toHaveBeenNthCalledWith(1, '203.0.113.10', 'login-ip', 20, 60);
      expect(mocks.checkActionRateLimit).toHaveBeenNthCalledWith(
        2,
        '203.0.113.10:user@example.com',
        'login',
        10,
        60
      );
      expect(result).toContain('30 segundos');
      expect(mocks.signIn).not.toHaveBeenCalled();
    });

    it('returns homogeneous Invalid credentials. message on CredentialsSignin AuthError', async () => {
      mocks.signIn.mockRejectedValue(new AuthError('CredentialsSignin'));

      const formData = new FormData();
      formData.append('email', 'user@example.com');
      formData.append('password', 'wrongpass');

      const result = await authenticate(undefined, formData);
      expect(result).toBe('Invalid credentials.');
    });

    it('calls signIn with the form credentials and dashboard redirect on success', async () => {
      mocks.signIn.mockResolvedValue(undefined);

      const formData = new FormData();
      formData.append('email', 'User@Example.com');
      formData.append('password', 'Password123!');

      await expect(authenticate(undefined, formData)).resolves.toBeUndefined();

      expect(mocks.signIn).toHaveBeenCalledWith('credentials', {
        email: 'User@Example.com',
        password: 'Password123!',
        redirectTo: '/dashboard',
      });
    });

    it('returns a generic message for non-credentials AuthError types', async () => {
      mocks.signIn.mockRejectedValue(new AuthError('AccessDenied'));

      const formData = new FormData();
      formData.append('email', 'user@example.com');

      await expect(authenticate(undefined, formData)).resolves.toBe('Something went wrong.');
    });

    it('falls back to 127.0.0.1 when headers are unavailable and rethrows unknown errors', async () => {
      mocks.headers.mockRejectedValueOnce(new Error('outside request scope'));
      mocks.signIn.mockRejectedValueOnce(new Error('unexpected'));

      const formData = new FormData();
      formData.append('email', 'user@example.com');

      await expect(authenticate(undefined, formData)).rejects.toThrow('unexpected');
      expect(mocks.checkActionRateLimit).toHaveBeenNthCalledWith(1, '127.0.0.1', 'login-ip', 20, 60);
    });
  });

  describe('requestPasswordReset', () => {
    it('enforces IP-only rate limit (forgot-password-ip, 10, 900)', async () => {
      mocks.checkActionRateLimit.mockResolvedValueOnce({ success: false, retryAfter: 600 });

      const formData = new FormData();
      formData.append('email', 'admin@example.com');

      const result = await requestPasswordReset(formData);

      expect(mocks.checkActionRateLimit).toHaveBeenCalledWith(
        '203.0.113.10',
        'forgot-password-ip',
        10,
        900
      );
      expect(result.error).toContain('600 segundos');
      expect(mocks.userFindFirst).not.toHaveBeenCalled();
    });

    it('enforces IP+email rate limit (forgot-password, 3, 900)', async () => {
      mocks.checkActionRateLimit
        .mockResolvedValueOnce({ success: true })
        .mockResolvedValueOnce({ success: false, retryAfter: 900 });

      const formData = new FormData();
      formData.append('email', 'admin@example.com');

      const result = await requestPasswordReset(formData);

      expect(mocks.checkActionRateLimit).toHaveBeenNthCalledWith(
        2,
        '203.0.113.10:admin@example.com',
        'forgot-password',
        3,
        900
      );
      expect(result.error).toContain('900 segundos');
    });

    it('returns identical success message for missing, non-admin, and active admin emails', async () => {
      const expectedMessage =
        'Si el correo corresponde a un Administrador, recibirás un enlace. Si eres empleado, contacta al dueño del taller.';

      mocks.userFindFirst.mockResolvedValueOnce(null);
      const fdMissing = new FormData();
      fdMissing.append('email', 'missing@example.com');
      const resMissing = await requestPasswordReset(fdMissing);

      mocks.userFindFirst.mockResolvedValueOnce({
        id: 'u-tech',
        email: 'tech@example.com',
        isActive: true,
        role: 'TECHNICIAN',
      });
      const fdTech = new FormData();
      fdTech.append('email', 'tech@example.com');
      const resTech = await requestPasswordReset(fdTech);

      mocks.userFindFirst.mockResolvedValueOnce({
        id: 'u-admin',
        email: 'admin@example.com',
        isActive: true,
        role: 'ADMIN',
      });
      const fdAdmin = new FormData();
      fdAdmin.append('email', 'admin@example.com');
      const resAdmin = await requestPasswordReset(fdAdmin);

      expect(resMissing).toEqual({ success: expectedMessage });
      expect(resTech).toEqual({ success: expectedMessage });
      expect(resAdmin).toEqual({ success: expectedMessage });
      await vi.waitFor(() => {
        expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
      });
    });

    it('rejects invalid emails before consuming rate limit', async () => {
      const formData = new FormData();
      formData.append('email', 'not-an-email');

      const result = await requestPasswordReset(formData);

      expect(result).toEqual({ error: 'Ingresa un correo electrónico válido' });
      expect(mocks.checkActionRateLimit).not.toHaveBeenCalled();
      expect(mocks.userFindFirst).not.toHaveBeenCalled();
    });

    it('does not create a token or email for inactive admins', async () => {
      mocks.userFindFirst.mockResolvedValueOnce({
        id: 'u-admin',
        email: 'admin@example.com',
        isActive: false,
        role: 'ADMIN',
      });

      const formData = new FormData();
      formData.append('email', 'admin@example.com');
      const result = await requestPasswordReset(formData);

      await vi.waitFor(() => {
        expect(mocks.userFindFirst).toHaveBeenCalledTimes(1);
      });
      expect(result.success).toBeDefined();
      expect(mocks.tokenCreate).not.toHaveBeenCalled();
      expect(mocks.sendEmail).not.toHaveBeenCalled();
    });

    it('creates a one-hour reset token and emails the reset link for active admins', async () => {
      mocks.userFindFirst.mockResolvedValueOnce({
        id: 'u-admin',
        email: 'admin@example.com',
        isActive: true,
        role: 'ADMIN',
      });
      mocks.tokenCreate.mockResolvedValue({ id: 'token-1' });
      const before = Date.now();

      const formData = new FormData();
      formData.append('email', 'Admin@Example.com');
      await requestPasswordReset(formData);

      await vi.waitFor(() => {
        expect(mocks.tokenCreate).toHaveBeenCalled();
      });
      expect(mocks.tokenCreate).toHaveBeenCalledWith({
        data: {
          email: 'admin@example.com',
          token: '$2a$12$hashed',
          expires: expect.any(Date),
        },
      });
      const expires = (
        mocks.tokenCreate.mock.calls[0]?.[0] as { data: { expires: Date } }
      ).data.expires;
      expect(expires.getTime()).toBeGreaterThanOrEqual(before + 3600000);
      expect(mocks.sendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'admin@example.com',
          subject: 'Restablecer contraseña - FIX Workshop',
          react: expect.objectContaining({
            userEmail: 'admin@example.com',
            resetLink: expect.stringContaining('/reset-password?token='),
          }),
        })
      );
      const sentEmail = mocks.sendEmail.mock.calls[0]?.[0] as {
        react: { resetLink: string };
      };
      expect(sentEmail.react.resetLink).toContain(
        `email=${encodeURIComponent('admin@example.com')}`
      );
    });

    it('keeps the generic success response when email delivery fails', async () => {
      mocks.userFindFirst.mockResolvedValueOnce({
        id: 'u-admin',
        email: 'admin@example.com',
        isActive: true,
        role: 'ADMIN',
      });
      mocks.sendEmail.mockResolvedValueOnce({ success: false, error: 'smtp down' });
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

      const formData = new FormData();
      formData.append('email', 'admin@example.com');
      const result = await requestPasswordReset(formData);

      expect(result.success).toBeDefined();
      await vi.waitFor(() => {
        expect(consoleError).toHaveBeenCalledWith('Failed to deliver password reset email:', {
          success: false,
          error: 'smtp down',
        });
      });
      consoleError.mockRestore();
    });

    it('runs the reset processing inline when after() is unavailable', async () => {
      mocks.after.mockImplementationOnce(() => {
        throw new Error('after() called outside request scope');
      });
      mocks.userFindFirst.mockResolvedValueOnce({
        id: 'u-admin',
        email: 'admin@example.com',
        isActive: true,
        role: 'ADMIN',
      });
      mocks.tokenCreate.mockResolvedValue({ id: 'token-1' });

      const formData = new FormData();
      formData.append('email', 'admin@example.com');
      await requestPasswordReset(formData);

      expect(mocks.tokenCreate).toHaveBeenCalled();
    });

    it('swallows background processing errors and still returns success', async () => {
      mocks.userFindFirst.mockRejectedValueOnce(new Error('db down'));
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

      const formData = new FormData();
      formData.append('email', 'admin@example.com');
      const result = await requestPasswordReset(formData);

      expect(result.success).toBeDefined();
      await vi.waitFor(() => {
        expect(consoleError).toHaveBeenCalledWith(
          'Background error processing password reset:',
          expect.any(Error)
        );
      });
      consoleError.mockRestore();
    });

    it('returns a generic error when the outer flow throws', async () => {
      mocks.checkActionRateLimit.mockRejectedValueOnce(new Error('redis down'));
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

      const formData = new FormData();
      formData.append('email', 'admin@example.com');
      const result = await requestPasswordReset(formData);

      expect(result).toEqual({ error: 'Ocurrió un error al procesar tu solicitud.' });
      consoleError.mockRestore();
    });
  });

  describe('resetPassword', () => {
    it('enforces IP-only rate limit (reset-password-ip, 15, 900)', async () => {
      mocks.checkActionRateLimit.mockResolvedValueOnce({ success: false, retryAfter: 300 });

      const formData = new FormData();
      formData.append('token', 'raw-token');
      formData.append('email', 'admin@example.com');
      formData.append('password', 'NewStrong#2026!');

      const result = await resetPassword(formData);

      expect(mocks.checkActionRateLimit).toHaveBeenCalledWith(
        '203.0.113.10',
        'reset-password-ip',
        15,
        900
      );
      expect(result.error).toContain('300 segundos');
      expect(mocks.tokenFindMany).not.toHaveBeenCalled();
    });

    it('enforces IP+email rate limit (reset-password, 5, 900)', async () => {
      mocks.checkActionRateLimit
        .mockResolvedValueOnce({ success: true })
        .mockResolvedValueOnce({ success: false, retryAfter: 450 });

      const formData = new FormData();
      formData.append('token', 'raw-token');
      formData.append('email', 'admin@example.com');
      formData.append('password', 'NewStrong#2026!');

      const result = await resetPassword(formData);

      expect(mocks.checkActionRateLimit).toHaveBeenNthCalledWith(
        2,
        '203.0.113.10:admin@example.com',
        'reset-password',
        5,
        900
      );
      expect(result.error).toContain('450 segundos');
    });

    it('validates the token, email and password shape', async () => {
      const base = () => {
        const fd = new FormData();
        fd.append('token', 'long-enough-token');
        fd.append('email', 'admin@example.com');
        fd.append('password', 'NewStrong#2026!');
        return fd;
      };

      const shortToken = base();
      shortToken.set('token', 'short');
      await expect(resetPassword(shortToken)).resolves.toEqual({
        error: 'El enlace es inválido o está corrupto.',
      });

      const badEmail = base();
      badEmail.set('email', 'not-an-email');
      await expect(resetPassword(badEmail)).resolves.toEqual({ error: 'Correo electrónico inválido.' });

      const shortPassword = base();
      shortPassword.set('password', 'short');
      await expect(resetPassword(shortPassword)).resolves.toEqual({
        error: 'La contraseña debe tener al menos 8 caracteres.',
      });
    });

    it('enforces the password policy after schema validation', async () => {
      const formData = new FormData();
      formData.append('token', 'long-enough-token');
      formData.append('email', 'admin@example.com');
      formData.append('password', 'weakpassword');

      const result = await resetPassword(formData);

      expect(result.error).toBe('Debe contener al menos una mayúscula');
      expect(mocks.tokenFindMany).not.toHaveBeenCalled();
    });

    it('rejects unknown or expired reset tokens', async () => {
      mocks.tokenFindMany.mockResolvedValueOnce([]);

      const formData = new FormData();
      formData.append('token', 'long-enough-token');
      formData.append('email', 'admin@example.com');
      formData.append('password', 'NewStrong#2026!');
      await expect(resetPassword(formData)).resolves.toEqual({
        error: 'El enlace de recuperación es inválido o ha expirado.',
      });

      mocks.tokenFindMany.mockResolvedValueOnce([{ id: 'rt-1', token: '$2a$12$stored' }]);
      mocks.compare.mockResolvedValueOnce(false);
      await expect(resetPassword(formData)).resolves.toEqual({
        error: 'El enlace de recuperación es inválido o ha expirado.',
      });
      expect(mocks.transaction).not.toHaveBeenCalled();
    });

    it('updates the password, clears lockout and deletes tokens atomically on success', async () => {
      mocks.tokenFindMany.mockResolvedValueOnce([{ id: 'rt-1', token: '$2a$12$stored' }]);
      mocks.compare.mockResolvedValueOnce(true);
      mocks.hash.mockResolvedValueOnce('$2a$12$new-hash');
      const tx = {
        user: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
        passwordResetToken: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
      };
      mocks.transaction.mockImplementationOnce(async (cb: (client: typeof tx) => Promise<unknown>) =>
        cb(tx)
      );

      const formData = new FormData();
      formData.append('token', 'long-enough-token');
      formData.append('email', 'Admin@Example.com');
      formData.append('password', 'NewStrong#2026!');
      const result = await resetPassword(formData);

      expect(result).toEqual({
        success: 'Contraseña actualizada exitosamente. Ya puedes iniciar sesión.',
      });
      expect(mocks.hash).toHaveBeenCalledWith('NewStrong#2026!', 12);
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

    it('returns a generic error when the transaction fails', async () => {
      mocks.tokenFindMany.mockResolvedValueOnce([{ id: 'rt-1', token: '$2a$12$stored' }]);
      mocks.compare.mockResolvedValueOnce(true);
      mocks.transaction.mockRejectedValueOnce(new Error('tx failed'));
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

      const formData = new FormData();
      formData.append('token', 'long-enough-token');
      formData.append('email', 'admin@example.com');
      formData.append('password', 'NewStrong#2026!');
      const result = await resetPassword(formData);

      expect(result).toEqual({ error: 'Ocurrió un error al restablecer la contraseña.' });
      consoleError.mockRestore();
    });
  });

  describe('registerWorkshop (#86)', () => {
    it('atomically creates Tenant, TenantSettings, and initial ADMIN User', async () => {
      const mockTx = {
        tenant: {
          findUnique: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({ id: 'tenant-new-1' }),
        },
        user: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({ id: 'admin-new-1' }),
        },
      };
      mocks.transaction.mockImplementation(async (cb: (tx: typeof mockTx) => Promise<unknown>) =>
        cb(mockTx)
      );

      const formData = new FormData();
      formData.append('workshopName', 'TechFix Pro');
      formData.append('slug', 'techfix-pro');
      formData.append('adminName', 'Carlos Admin');
      formData.append('email', 'carlos@techfix.com');
      formData.append('password', 'StrongPass123!');

      const res = await registerWorkshop(formData);

      expect(res.success).toContain('registrado exitosamente');
      expect(res.tenantId).toBe('tenant-new-1');
      expect(mockTx.tenant.create).toHaveBeenCalled();
      expect(mockTx.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: 'carlos@techfix.com',
            role: 'ADMIN',
            tenantId: 'tenant-new-1',
          }),
        })
      );
    });

    it('rejects duplicate workshop slug', async () => {
      const mockTx = {
        tenant: {
          findUnique: vi.fn().mockResolvedValue({ id: 'existing-tenant' }),
          create: vi.fn(),
        },
        user: {
          findFirst: vi.fn(),
          create: vi.fn(),
        },
      };
      mocks.transaction.mockImplementation(async (cb: (tx: typeof mockTx) => Promise<unknown>) =>
        cb(mockTx)
      );

      const formData = new FormData();
      formData.append('workshopName', 'TechFix Pro');
      formData.append('slug', 'techfix-pro');
      formData.append('adminName', 'Carlos Admin');
      formData.append('email', 'carlos@techfix.com');
      formData.append('password', 'StrongPass123!');

      const res = await registerWorkshop(formData);
      expect(res.error).toContain('ya está en uso');
      expect(mockTx.tenant.create).not.toHaveBeenCalled();
    });

    it('enforces the registration rate limit', async () => {
      mocks.checkActionRateLimit.mockResolvedValueOnce({ success: false, retryAfter: 120 });

      const formData = new FormData();
      formData.append('workshopName', 'TechFix Pro');
      const res = await registerWorkshop(formData);

      expect(res.error).toContain('120 segundos');
      expect(mocks.transaction).not.toHaveBeenCalled();
    });

    it('returns schema and password policy errors before touching the database', async () => {
      const shortName = new FormData();
      shortName.append('workshopName', 'A');
      shortName.append('slug', 'valid-slug');
      shortName.append('adminName', 'Admin');
      shortName.append('email', 'admin@example.com');
      shortName.append('password', 'StrongPass123!');
      await expect(registerWorkshop(shortName)).resolves.toEqual({
        error: 'El nombre del taller es requerido',
      });

      const weakPassword = new FormData();
      weakPassword.append('workshopName', 'TechFix Pro');
      weakPassword.append('slug', 'techfix-pro');
      weakPassword.append('adminName', 'Admin');
      weakPassword.append('email', 'admin@example.com');
      weakPassword.append('password', 'weakpassword');
      await expect(registerWorkshop(weakPassword)).resolves.toEqual({
        error: 'Debe contener al menos una mayúscula',
      });

      expect(mocks.transaction).not.toHaveBeenCalled();
    });

    it('rejects an email already registered by another user', async () => {
      const mockTx = {
        tenant: {
          findUnique: vi.fn().mockResolvedValue(null),
          create: vi.fn(),
        },
        user: {
          findFirst: vi.fn().mockResolvedValue({ id: 'existing-user' }),
          create: vi.fn(),
        },
      };
      mocks.transaction.mockImplementationOnce(
        async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)
      );

      const formData = new FormData();
      formData.append('workshopName', 'TechFix Pro');
      formData.append('slug', 'techfix-pro');
      formData.append('adminName', 'Admin');
      formData.append('email', 'taken@example.com');
      formData.append('password', 'StrongPass123!');
      const res = await registerWorkshop(formData);

      expect(res.error).toContain('Ya existe una cuenta registrada');
      expect(mockTx.tenant.create).not.toHaveBeenCalled();
      expect(mockTx.user.create).not.toHaveBeenCalled();
    });

    it('derives a normalized slug from the workshop name when omitted', async () => {
      const mockTx = {
        tenant: {
          findUnique: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({ id: 'tenant-new-2' }),
        },
        user: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({ id: 'admin-new-2' }),
        },
      };
      mocks.transaction.mockImplementationOnce(
        async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)
      );

      const formData = new FormData();
      formData.append('workshopName', 'Taller Café Ñandú');
      formData.append('adminName', 'Admin');
      formData.append('email', 'admin@example.com');
      formData.append('password', 'StrongPass123!');
      await registerWorkshop(formData);

      expect(mockTx.tenant.findUnique).toHaveBeenCalledWith({
        where: { slug: 'taller-cafe-nandu' },
        select: { id: true },
      });
    });

    it('returns a generic error when the registration transaction fails', async () => {
      mocks.transaction.mockRejectedValueOnce(new Error('db down'));
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

      const formData = new FormData();
      formData.append('workshopName', 'TechFix Pro');
      formData.append('slug', 'techfix-pro');
      formData.append('adminName', 'Admin');
      formData.append('email', 'admin@example.com');
      formData.append('password', 'StrongPass123!');
      const res = await registerWorkshop(formData);

      expect(res.error).toContain('Ocurrió un error al registrar tu taller');
      consoleError.mockRestore();
    });

    it('sends the verification email after the registration commits (#86)', async () => {
      const mockTx = {
        tenant: {
          findUnique: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({ id: 'tenant-new-3' }),
        },
        user: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({ id: 'admin-new-3' }),
        },
      };
      mocks.transaction.mockImplementationOnce(
        async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)
      );

      const formData = new FormData();
      formData.append('workshopName', 'TechFix Pro');
      formData.append('slug', 'techfix-pro');
      formData.append('adminName', 'Carlos Admin');
      formData.append('email', 'carlos@techfix.com');
      formData.append('password', 'StrongPass123!');

      const res = await registerWorkshop(formData);

      expect(res.success).toContain('correo de verificación');
      expect(mocks.sendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'carlos@techfix.com',
          subject: '[FIX-AI] Verifica tu correo electrónico',
          react: expect.objectContaining({
            userEmail: 'carlos@techfix.com',
            verifyLink: expect.stringContaining('/verify-email?token='),
          }),
        })
      );
    });

    it('keeps the registration successful when the verification email fails (#86)', async () => {
      const mockTx = {
        tenant: {
          findUnique: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({ id: 'tenant-new-4' }),
        },
        user: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({ id: 'admin-new-4' }),
        },
      };
      mocks.transaction.mockImplementationOnce(
        async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)
      );
      mocks.sendEmail.mockResolvedValueOnce({ success: false, error: 'smtp down' });
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

      const formData = new FormData();
      formData.append('workshopName', 'TechFix Pro');
      formData.append('slug', 'techfix-pro');
      formData.append('adminName', 'Admin');
      formData.append('email', 'admin@example.com');
      formData.append('password', 'StrongPass123!');

      const res = await registerWorkshop(formData);

      expect(res.success).toContain('registrado exitosamente');
      expect(res.success).toContain('No pudimos enviar el correo de verificación');
      expect(consoleError).toHaveBeenCalledWith(
        'Failed to send verification email:',
        'smtp down'
      );
      consoleError.mockRestore();
    });
  });

  describe('resendVerificationEmail (#86)', () => {
    it('requires an authenticated session', async () => {
      mocks.auth.mockResolvedValueOnce(null);

      await expect(resendVerificationEmail()).resolves.toEqual({
        error: 'Debes iniciar sesión para reenviar la verificación.',
      });
      expect(mocks.checkActionRateLimit).not.toHaveBeenCalled();
      expect(mocks.sendEmail).not.toHaveBeenCalled();
    });

    it('enforces the resend rate limit per IP + user', async () => {
      mocks.auth.mockResolvedValueOnce({
        user: { id: 'u-1', email: 'admin@example.com', tenantId: 'tenant-1' },
      });
      mocks.checkActionRateLimit.mockResolvedValueOnce({ success: false, retryAfter: 120 });

      const res = await resendVerificationEmail();

      expect(mocks.checkActionRateLimit).toHaveBeenCalledWith(
        '203.0.113.10:u-1',
        'resend-verification',
        3,
        900
      );
      expect(res.error).toContain('120 segundos');
      expect(mocks.userFindFirst).not.toHaveBeenCalled();
    });

    it('does not resend when the email is already verified', async () => {
      mocks.auth.mockResolvedValueOnce({
        user: { id: 'u-1', email: 'admin@example.com', tenantId: 'tenant-1' },
      });
      mocks.userFindFirst.mockResolvedValueOnce({
        id: 'u-1',
        email: 'admin@example.com',
        emailVerifiedAt: new Date(),
        locale: 'es',
      });

      const res = await resendVerificationEmail();

      expect(res.success).toContain('ya está verificado');
      expect(mocks.sendEmail).not.toHaveBeenCalled();
    });

    it('sends a fresh verification email in the user locale', async () => {
      mocks.auth.mockResolvedValueOnce({
        user: { id: 'u-1', email: 'admin@example.com', tenantId: 'tenant-1' },
      });
      mocks.userFindFirst.mockResolvedValueOnce({
        id: 'u-1',
        email: 'admin@example.com',
        emailVerifiedAt: null,
        locale: 'en',
      });

      const res = await resendVerificationEmail();

      expect(res.success).toContain('nuevo correo de verificación');
      expect(mocks.sendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'admin@example.com',
          subject: '[FIX-AI] Verify your email address',
          react: expect.objectContaining({
            userEmail: 'admin@example.com',
            locale: 'en',
            verifyLink: expect.stringContaining('/verify-email?token='),
          }),
        })
      );
    });

    it('returns an error when delivery fails', async () => {
      mocks.auth.mockResolvedValueOnce({
        user: { id: 'u-1', email: 'admin@example.com', tenantId: 'tenant-1' },
      });
      mocks.userFindFirst.mockResolvedValueOnce({
        id: 'u-1',
        email: 'admin@example.com',
        emailVerifiedAt: null,
        locale: 'es',
      });
      mocks.sendEmail.mockResolvedValueOnce({ success: false, error: 'smtp down' });
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

      const res = await resendVerificationEmail();

      expect(res.error).toContain('No pudimos enviar');
      consoleError.mockRestore();
    });
  });
});
