import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const originalEnv = { ...process.env };
const originalFetch = globalThis.fetch;

beforeEach(() => {
  vi.resetModules();
  process.env = { ...originalEnv };
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe('email-service provider resolution', () => {
  it('usa modo log cuando no hay proveedor configurado', async () => {
    delete process.env['RESEND_API_KEY'];
    delete process.env['SMTP_HOST'];
    delete process.env['SMTP_USER'];
    delete process.env['EMAIL_PROVIDER'];

    const { sendEmail: logSend } = await import('@/lib/email-service');
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const result = await logSend({ to: 'a@b.com', subject: 'Test', text: 'hi' });
    infoSpy.mockRestore();

    expect(result).toEqual({ success: true, logged: true });
  });

  it('prioriza EMAIL_PROVIDER=log aunque haya SMTP o Resend', async () => {
    process.env['RESEND_API_KEY'] = 're_test_key';
    process.env['SMTP_HOST'] = 'smtp.gmail.com';
    process.env['SMTP_USER'] = 'x@gmail.com';
    process.env['EMAIL_PROVIDER'] = 'log';

    const { sendEmail: logSend } = await import('@/lib/email-service');
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const result = await logSend({ to: 'a@b.com', subject: 'Test', text: 'hi' });
    infoSpy.mockRestore();

    expect(result).toEqual({ success: true, logged: true });
  });

  it('falla explícitamente en producción si no hay proveedor configurado', async () => {
    delete process.env['RESEND_API_KEY'];
    delete process.env['SMTP_HOST'];
    delete process.env['SMTP_USER'];
    delete process.env['EMAIL_PROVIDER'];
    (process.env as Record<string, string | undefined>)['NODE_ENV'] = 'production';

    const { sendEmail: prodSend } = await import('@/lib/email-service');
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const result = await prodSend({ to: 'a@b.com', subject: 'Test', text: 'hi' });
    warnSpy.mockRestore();

    expect(result).toEqual({ success: false, error: 'SMTP is not configured in production' });
  });

  it('auto-selecciona resend cuando RESEND_API_KEY está presente y EMAIL_PROVIDER no está definido', async () => {
    delete process.env['EMAIL_PROVIDER'];
    delete process.env['SMTP_HOST'];
    delete process.env['SMTP_USER'];
    process.env['RESEND_API_KEY'] = 're_auto_123';

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 'msg_auto_1' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const { sendEmail: resendSend } = await import('@/lib/email-service');
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const result = await resendSend({ to: 'client@example.com', subject: 'Auto', text: 'hello' });
    infoSpy.mockRestore();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ success: true, messageId: 'msg_auto_1' });
  });

  it('envía vía Resend con headers, body y retorna messageId cuando EMAIL_PROVIDER=resend', async () => {
    process.env['EMAIL_PROVIDER'] = 'resend';
    process.env['RESEND_API_KEY'] = 're_explicit_456';
    process.env['EMAIL_FROM'] = 'FIX-AI <noreply@example.com>';

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 'msg_explicit_2' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const { sendEmail: resendSend } = await import('@/lib/email-service');
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const result = await resendSend({
      to: 'user@example.com',
      subject: 'Ticket Ready',
      html: '<p>Ready</p>',
      text: 'Ready',
    });
    infoSpy.mockRestore();

    expect(result).toEqual({ success: true, messageId: 'msg_explicit_2' });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.resend.com/emails',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: 'Bearer re_explicit_456',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'FIX-AI <noreply@example.com>',
          to: ['user@example.com'],
          subject: 'Ticket Ready',
          html: '<p>Ready</p>',
          text: 'Ready',
        }),
      })
    );
  });

  it('retorna error controlado cuando Resend responde con status HTTP no-2xx', async () => {
    process.env['EMAIL_PROVIDER'] = 'resend';
    process.env['RESEND_API_KEY'] = 're_fail_789';

    const fetchMock = vi.fn().mockResolvedValue(
      new Response('Invalid API key', { status: 401, statusText: 'Unauthorized' })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const { sendEmail: resendSend } = await import('@/lib/email-service');
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = await resendSend({ to: 'user@example.com', subject: 'Fail', text: 'err' });
    errSpy.mockRestore();

    expect(result).toEqual({
      success: false,
      error: 'Resend API error (401): Invalid API key',
    });
  });

  it('retorna error cuando EMAIL_PROVIDER=resend y falta RESEND_API_KEY', async () => {
    process.env['EMAIL_PROVIDER'] = 'resend';
    delete process.env['RESEND_API_KEY'];

    const { sendEmail: resendSend } = await import('@/lib/email-service');
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = await resendSend({ to: 'user@example.com', subject: 'Missing Key', text: 'hi' });
    errSpy.mockRestore();

    expect(result).toEqual({
      success: false,
      error: 'RESEND_API_KEY is not configured',
    });
  });
});
