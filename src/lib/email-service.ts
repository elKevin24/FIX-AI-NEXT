import 'server-only';
import nodemailer, { type Transporter } from 'nodemailer';
import { render } from '@react-email/render';
import { ReactElement } from 'react';

interface SendEmailParams {
  to: string;
  subject: string;
  text?: string;
  html?: string;
  react?: ReactElement;
}

export type EmailProvider = 'resend' | 'smtp' | 'log';

export interface SendEmailResult {
  success: boolean;
  messageId?: string;
  logged?: boolean;
  error?: unknown;
}

function resolveProvider(): EmailProvider {
  const explicit = process.env['EMAIL_PROVIDER']?.toLowerCase();
  if (explicit === 'resend' || explicit === 'smtp' || explicit === 'log') return explicit;

  if (process.env['RESEND_API_KEY']) return 'resend';
  if (process.env['SMTP_HOST'] && process.env['SMTP_USER']) return 'smtp';
  return 'log';
}

function getFrom() {
  return (
    process.env['EMAIL_FROM'] ||
    'FIX-AI <noreply@fix-ai.local>'
  );
}

let cachedTransporter: Transporter | null = null;
let cachedTransporterKey = '';

function getSmtpTransporter() {
  const host = process.env['SMTP_HOST'] || '';
  const port = Number(process.env['SMTP_PORT']) || 587;
  const secure = process.env['SMTP_SECURE'] === 'true';
  const user = process.env['SMTP_USER'] || '';
  const pass = process.env['SMTP_PASS'] || '';
  const key = `${host}:${port}:${secure}:${user}`;

  if (!cachedTransporter || cachedTransporterKey !== key) {
    cachedTransporter = nodemailer.createTransport({
      host,
      port,
      secure,
      pool: true,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      auth: { user, pass },
    });
    cachedTransporterKey = key;
  }

  return cachedTransporter;
}

async function sendViaResend({ to, subject, text, html, react }: SendEmailParams): Promise<SendEmailResult> {
  const apiKey = process.env['RESEND_API_KEY'];
  if (!apiKey) {
    return { success: false, error: 'RESEND_API_KEY is not configured' };
  }

  const htmlContent = html || (react ? await render(react) : undefined);

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: getFrom(),
      to: [to],
      subject,
      ...(htmlContent ? { html: htmlContent } : {}),
      ...(text ? { text } : {}),
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => response.statusText);
    return { success: false, error: `Resend API error (${response.status}): ${errBody}` };
  }

  const data = (await response.json()) as { id?: string };
  return { success: true, messageId: data.id };
}

async function sendViaSmtp({ to, subject, text, html, react }: SendEmailParams): Promise<SendEmailResult> {
  const htmlContent = html || (react ? await render(react) : undefined);
  const transporter = getSmtpTransporter();

  const info = await transporter.sendMail({
    from: getFrom(),
    to: [to],
    subject,
    text: text || '',
    html: htmlContent,
  });

  return { success: true, messageId: info.messageId };
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, 2);
  return `${visible}***@${domain}`;
}

function logEmail({ to, subject, html, text }: SendEmailParams) {
  const isDev = process.env.NODE_ENV !== 'production';
  const maskedTo = maskEmail(to);

  if (isDev) {
    console.info(`[Email Service (Dev Log)] To: ${maskedTo} | Subject: "${subject}" | Length: ${(text || html || '').length} chars`);
  } else {
    console.warn(`[Email Service (Production)] No SMTP configured. Queued email to ${maskedTo} with subject "${subject}" was not sent.`);
  }
}

/**
 * Sends an email using the configured provider:
 *  - EMAIL_PROVIDER=resend (or RESEND_API_KEY set)    -> native Resend REST API
 *  - EMAIL_PROVIDER=smtp (or SMTP_HOST+SMTP_USER set) -> nodemailer SMTP (Gmail, custom SMTP, etc.)
 *  - otherwise                                        -> log only
 */
export async function sendEmail(params: SendEmailParams): Promise<SendEmailResult> {
  const provider = resolveProvider();

  if (provider === 'resend') {
    try {
      const result = await sendViaResend(params);
      if (result.success) {
        console.info('[Email Service] Email sent via Resend:', result.messageId);
      } else {
        console.error('❌ [Email Service] Resend Error:', result.error);
      }
      return result;
    } catch (error) {
      console.error('❌ [Email Service] Resend Error:', error);
      return { success: false, error };
    }
  }

  if (provider === 'smtp') {
    try {
      const result = await sendViaSmtp(params);
      console.info('[Email Service] Email sent via SMTP:', result.messageId);
      return result;
    } catch (error) {
      console.error('❌ [Email Service] SMTP Error:', error);
      return { success: false, error };
    }
  }

  logEmail(params);
  if (process.env.NODE_ENV === 'production' && process.env['EMAIL_PROVIDER']?.toLowerCase() !== 'log') {
    return { success: false, error: 'SMTP is not configured in production' };
  }
  return { success: true, logged: true };
}
