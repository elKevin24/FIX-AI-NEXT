'use server';

import { auth, signIn } from '@/auth';
import { AuthError } from 'next-auth';
import { after } from 'next/server';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { runWithSystemContext } from '@/lib/system-prisma';
import { hash } from 'bcryptjs';
import { validatePassword } from '@/lib/password-utils';
import { RegisterWorkshopSchema } from '@/lib/schemas';
import { checkActionRateLimit } from '@/lib/rate-limit';
import { signEmailVerificationToken } from '@/lib/email-verification';
import { sendEmail } from '@/lib/email-service';
import { VerifyEmail } from '@/emails/VerifyEmail';
import { getEmailTranslator, normalizeEmailLocale } from '@/emails/i18n';
import { headers } from 'next/headers';
import { z } from 'zod';
import {
  RequestPasswordResetUseCase,
  ResetPasswordUseCase,
} from '@/use-cases/auth';

const ForgotPasswordRequestSchema = z.object({
  email: z.string().trim().email('Ingresa un correo electrónico válido'),
});

const ResetPasswordSubmitSchema = z.object({
  token: z.string().trim().min(10, 'El enlace es inválido o está corrupto.'),
  email: z.string().trim().email('Correo electrónico inválido.'),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres.'),
});

async function getClientIp(): Promise<string> {
  try {
    const headerList = await headers();
    return headerList.get('x-forwarded-for')?.split(',')[0]?.trim() || headerList.get('x-real-ip') || '127.0.0.1';
  } catch {
    return '127.0.0.1';
  }
}

const DEFAULT_APP_URL = 'https://fix-ai-next.vercel.app';

/**
 * Firma un token de verificación y envía el correo informativo (#86).
 * Nunca lanza: un fallo de email no debe romper el registro ni el reenvío.
 */
async function sendVerificationEmail(
  userId: string,
  email: string,
  locale: string = 'es',
): Promise<boolean> {
  try {
    const token = signEmailVerificationToken(userId, email);
    const appUrl =
      process.env['APP_URL'] ||
      process.env['NEXT_PUBLIC_APP_URL'] ||
      DEFAULT_APP_URL;
    const verifyLink = `${appUrl}/verify-email?token=${encodeURIComponent(token)}`;
    const emailLocale = normalizeEmailLocale(locale);

    const result = await sendEmail({
      to: email,
      subject: getEmailTranslator(emailLocale)('verifyEmail.subject'),
      react: VerifyEmail({ verifyLink, userEmail: email, locale: emailLocale }),
    });

    if (!result.success) {
      console.error('Failed to send verification email:', result.error);
      return false;
    }
    return true;
  } catch (error) {
    console.error('Failed to send verification email:', error);
    return false;
  }
}

/**
 * Authenticate user with credentials (Server Action)
 */
export async function authenticate(
  prevState: string | undefined,
  formData: FormData,
) {
  try {
    const email = formData.get('email')?.toString()?.trim()?.toLowerCase() || 'unknown';
    const ip = await getClientIp();
    const ipRateLimit = await checkActionRateLimit(ip, 'login-ip', 20, 60);
    if (!ipRateLimit.success) {
      return `Demasiados intentos de inicio de sesión. Espera ${ipRateLimit.retryAfter || 60} segundos.`;
    }
    const rateLimit = await checkActionRateLimit(`${ip}:${email}`, 'login', 10, 60);
    if (!rateLimit.success) {
      return `Demasiados intentos de inicio de sesión. Espera ${rateLimit.retryAfter || 60} segundos.`;
    }

    await signIn('credentials', {
      ...Object.fromEntries(formData),
      redirectTo: '/dashboard',
    });
  } catch (error) {
    if (error instanceof AuthError) {
      switch (error.type) {
        case 'CredentialsSignin':
          return 'Invalid credentials.';
        default:
          return 'Something went wrong.';
      }
    }
    throw error;
  }
}

export async function requestPasswordReset(formData: FormData) {
  try {
    const parsedEmail = ForgotPasswordRequestSchema.safeParse({
      email: formData.get('email')?.toString()?.trim()?.toLowerCase(),
    });
    if (!parsedEmail.success) return { error: parsedEmail.error.issues[0]?.message || 'El email es requerido' };
    const email = parsedEmail.data.email;

    const ip = await getClientIp();
    const ipRateLimit = await checkActionRateLimit(ip, 'forgot-password-ip', 10, 900);
    if (!ipRateLimit.success) {
      return { error: `Demasiados intentos. Por favor espera ${ipRateLimit.retryAfter || 900} segundos antes de intentar nuevamente.` };
    }
    const rateLimit = await checkActionRateLimit(`${ip}:${email}`, 'forgot-password', 3, 900);
    if (!rateLimit.success) {
      return { error: `Demasiados intentos. Por favor espera ${rateLimit.retryAfter || 900} segundos antes de intentar nuevamente.` };
    }

    // Siempre retornar éxito para prevenir Timing Attacks (enumeración de usuarios).
    // Se usa next/server after() para garantizar ejecución en Vercel Serverless tras enviar la respuesta.
    const processReset = async () => {
      try {
        await runWithSystemContext((db) => RequestPasswordResetUseCase.execute(email, { db }));
      } catch (err) {
        console.error('Background error processing password reset:', err);
      }
    };

    try {
      after(processReset);
    } catch {
      await processReset();
    }

    return { success: 'Si el correo corresponde a un Administrador, recibirás un enlace. Si eres empleado, contacta al dueño del taller.' };
  } catch (error) {
    console.error('Password reset request error:', error);
    return { error: 'Ocurrió un error al procesar tu solicitud.' };
  }
}

export async function resetPassword(formData: FormData) {
  try {
    // Rate limiting must run before validation so abusive clients cannot probe
    // token/format rules without consuming their quota.
    const ip = await getClientIp();
    const ipRateLimit = await checkActionRateLimit(ip, 'reset-password-ip', 15, 900);
    if (!ipRateLimit.success) {
      return { error: `Demasiados intentos fallidos. Por favor espera ${ipRateLimit.retryAfter || 900} segundos.` };
    }
    const emailForKey = formData.get('email')?.toString()?.trim()?.toLowerCase() ?? 'unknown';
    const rateLimit = await checkActionRateLimit(`${ip}:${emailForKey}`, 'reset-password', 5, 900);
    if (!rateLimit.success) {
      return { error: `Demasiados intentos fallidos. Por favor espera ${rateLimit.retryAfter || 900} segundos.` };
    }

    const parsedReset = ResetPasswordSubmitSchema.safeParse({
      token: formData.get('token')?.toString(),
      email: formData.get('email')?.toString()?.trim()?.toLowerCase(),
      password: formData.get('password')?.toString(),
    });
    if (!parsedReset.success) {
      return { error: parsedReset.error.issues[0]?.message || 'Datos inválidos o el enlace está corrupto.' };
    }
    const { token: rawToken, email, password } = parsedReset.data;

    const passwordValidation = validatePassword(password);
    if (!passwordValidation.valid) {
      return { error: passwordValidation.errors[0] || 'La contraseña no cumple los requisitos.' };
    }

    const result = await runWithSystemContext((db) =>
      ResetPasswordUseCase.execute(
        {
          email,
          token: rawToken,
          password,
        },
        { db }
      )
    );

    if ('error' in result) {
      return { error: result.error };
    }

    return { success: result.success };
  } catch (error) {
    console.error('Reset password error:', error);
    return { error: 'Ocurrió un error al restablecer la contraseña.' };
  }
}

export async function registerWorkshop(formData: FormData) {
  try {
    const ip = await getClientIp();
    const ipRateLimit = await checkActionRateLimit(ip, 'register-workshop-ip', 5, 900);
    if (!ipRateLimit.success) {
      return {
        error: `Demasiadas solicitudes de registro. Espera ${ipRateLimit.retryAfter || 900} segundos.`,
      };
    }

    const rawWorkshopName = formData.get('workshopName')?.toString() || '';
    const rawSlug =
      formData.get('slug')?.toString()?.trim()?.toLowerCase() ||
      rawWorkshopName
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 50);

    const parsed = RegisterWorkshopSchema.safeParse({
      workshopName: rawWorkshopName,
      slug: rawSlug,
      adminName: formData.get('adminName')?.toString() || '',
      email: formData.get('email')?.toString() || '',
      password: formData.get('password')?.toString() || '',
      phone: formData.get('phone')?.toString(),
    });

    if (!parsed.success) {
      return {
        error: parsed.error.issues[0]?.message || 'Datos de registro inválidos.',
      };
    }

    const { workshopName, slug, adminName, email, password, phone } = parsed.data;
    const passwordCheck = validatePassword(password);
    if (!passwordCheck.valid) {
      return {
        error: passwordCheck.errors[0] || 'La contraseña no cumple con la política de seguridad.',
      };
    }

    const hashedPassword = await hash(password, 12);

    const result = await runWithSystemContext((db) =>
      db.$transaction(async (tx) => {
        const existingTenant = await tx.tenant.findUnique({
          where: { slug },
          select: { id: true },
        });

        if (existingTenant) {
          return {
            ok: false as const,
            error: 'El identificador (slug) del taller ya está en uso. Prueba con otro.',
          };
        }

        const existingUser = await tx.user.findFirst({
          where: { email },
          select: { id: true },
        });

        if (existingUser) {
          return {
            ok: false as const,
            error: 'Ya existe una cuenta registrada con este correo electrónico.',
          };
        }

        const tenant = await tx.tenant.create({
          data: {
            name: workshopName,
            slug,
            settings: {
              create: {
                businessName: workshopName,
                businessPhone: phone ?? null,
                businessEmail: email,
                currency: 'GTQ',
                taxName: 'IVA',
                taxRate: 12,
              },
            },
          },
        });

        const adminUser = await tx.user.create({
          data: {
            name: adminName,
            email,
            password: hashedPassword,
            role: 'ADMIN',
            status: 'AVAILABLE',
            isActive: true,
            tenantId: tenant.id,
          },
        });

        return {
          ok: true as const,
          tenantId: tenant.id,
          userId: adminUser.id,
        };
      })
    );

    if (!result.ok) {
      return { error: result.error };
    }

    const verificationEmailSent = await sendVerificationEmail(result.userId, email);

    return {
      success: verificationEmailSent
        ? 'Taller registrado exitosamente. Te enviamos un correo de verificación. Ya puedes iniciar sesión con tu cuenta de administrador.'
        : 'Taller registrado exitosamente. No pudimos enviar el correo de verificación, pero podrás solicitar el reenvío al iniciar sesión. Ya puedes iniciar sesión con tu cuenta de administrador.',
      tenantId: result.tenantId,
    };
  } catch (error) {
    console.error('Workshop registration error:', error);
    return {
      error: 'Ocurrió un error al registrar tu taller. Inténtalo nuevamente.',
    };
  }
}

/**
 * Reenvía el correo de verificación al usuario autenticado (#86), con rate
 * limit por IP + usuario. La verificación es informativa: no bloquea el login.
 */
export async function resendVerificationEmail() {
  try {
    const session = await auth();
    if (!session?.user?.id || !session.user.email) {
      return { error: 'Debes iniciar sesión para reenviar la verificación.' };
    }

    const ip = await getClientIp();
    const rateLimit = await checkActionRateLimit(
      `${ip}:${session.user.id}`,
      'resend-verification',
      3,
      900,
    );
    if (!rateLimit.success) {
      return {
        error: `Demasiadas solicitudes. Espera ${rateLimit.retryAfter || 900} segundos.`,
      };
    }

    const tenantDb = getTenantPrisma(session.user.tenantId);
    const user = await tenantDb.user.findFirst({
      where: { id: session.user.id },
      select: { id: true, email: true, emailVerifiedAt: true, locale: true },
    });

    if (!user) {
      return { error: 'No se encontró tu cuenta.' };
    }

    if (user.emailVerifiedAt) {
      return { success: 'Tu correo electrónico ya está verificado.' };
    }

    const sent = await sendVerificationEmail(user.id, user.email, user.locale);

    return sent
      ? { success: 'Te enviamos un nuevo correo de verificación.' }
      : { error: 'No pudimos enviar el correo de verificación. Inténtalo más tarde.' };
  } catch (error) {
    console.error('Resend verification error:', error);
    return { error: 'Ocurrió un error al reenviar la verificación.' };
  }
}
