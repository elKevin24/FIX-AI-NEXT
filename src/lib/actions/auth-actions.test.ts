import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(),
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

vi.mock('@/lib/email-service', () => ({
  sendEmail: mocks.sendEmail,
}));

vi.mock('@/emails/ResetPasswordEmail', () => ({
  ResetPasswordEmail: vi.fn(() => null),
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
} from './auth-actions';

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
  });
});
