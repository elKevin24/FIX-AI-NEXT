import 'server-only';
import crypto from 'crypto';
import { hash } from 'bcryptjs';
import type { PrismaClient } from '@prisma/client';
import { sendEmail } from '@/lib/email-service';
import { ResetPasswordEmail } from '@/emails/ResetPasswordEmail';
import { isAdmin } from '@/lib/auth-utils';

export interface RequestPasswordResetDependencies {
  db: PrismaClient;
  hashToken?: (token: string, rounds: number) => Promise<string>;
  sendResetEmail?: typeof sendEmail;
  generateToken?: () => string;
  now?: () => Date;
  appUrl?: string;
}

/**
 * Generates a one-hour password reset token and emails the reset link to
 * active administrators. Unknown / inactive / non-admin emails are silently
 * ignored to avoid user enumeration.
 */
export class RequestPasswordResetUseCase {
  static async execute(
    email: string,
    deps: RequestPasswordResetDependencies
  ): Promise<void> {
    const db = deps.db;
    const hashToken = deps.hashToken ?? hash;
    const sendResetEmail = deps.sendResetEmail ?? sendEmail;
    const generateToken = deps.generateToken ?? (() => crypto.randomBytes(32).toString('hex'));
    const now = deps.now ?? (() => new Date());

    const user = await db.user.findFirst({
      where: { email },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
    });

    if (!user || !user.isActive || !isAdmin(user.role)) {
      return;
    }

    const rawToken = generateToken();
    const hashedToken = await hashToken(rawToken, 10);
    const expires = new Date(now().getTime() + 3600000); // 1 hora

    await db.passwordResetToken.create({
      data: {
        email,
        token: hashedToken,
        expires,
      },
    });

    const appUrl =
      deps.appUrl ??
      process.env['NEXT_PUBLIC_APP_URL'] ??
      process.env['NEXTAUTH_URL'] ??
      'https://fix-ai-next.vercel.app';
    const resetUrl = `${appUrl}/reset-password?token=${rawToken}&email=${encodeURIComponent(email)}`;

    const emailRes = await sendResetEmail({
      to: email,
      subject: 'Restablecer contraseña - FIX Workshop',
      react: ResetPasswordEmail({ resetLink: resetUrl, userEmail: email }),
    });

    if (!emailRes.success) {
      console.error('Failed to deliver password reset email:', emailRes);
    }
  }
}
