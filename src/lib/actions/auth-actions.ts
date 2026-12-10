'use server';

import { signIn } from '@/auth';
import { AuthError } from 'next-auth';
import { after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { sendEmail } from '@/lib/email-service';
import { ResetPasswordEmail } from '@/emails/ResetPasswordEmail';
import { hash, compare } from 'bcryptjs';
import crypto from 'crypto';
import { isAdmin } from '@/lib/auth-utils';
import { validatePassword } from '@/lib/password-utils';
import { RegisterWorkshopSchema } from '@/lib/schemas';
import { checkActionRateLimit } from '@/lib/rate-limit';
import { headers } from 'next/headers';
import { z } from 'zod';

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
        const user = await prisma.user.findFirst({
          where: { email },
          orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
        });

        if (user && user.isActive && isAdmin(user.role)) {
          const rawToken = crypto.randomBytes(32).toString('hex');
          const hashedToken = await hash(rawToken, 10);
          const expires = new Date(Date.now() + 3600000); // 1 hora

          await prisma.passwordResetToken.create({
            data: {
              email,
              token: hashedToken,
              expires
            }
          });

          const appUrl = process.env['NEXT_PUBLIC_APP_URL'] || process.env['NEXTAUTH_URL'] || 'https://fix-ai-next.vercel.app';
          const resetUrl = `${appUrl}/reset-password?token=${rawToken}&email=${encodeURIComponent(email)}`;

          const emailRes = await sendEmail({
            to: email,
            subject: 'Restablecer contraseña - FIX Workshop',
            react: ResetPasswordEmail({ resetLink: resetUrl, userEmail: email })
          });

          if (!emailRes.success) {
            console.error('Failed to deliver password reset email:', emailRes);
          }
        }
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

    // Buscamos los tokens válidos para este correo
    const resetTokens = await prisma.passwordResetToken.findMany({
      where: { 
        email,
        expires: { gt: new Date() } // Solo tokens no expirados
      }
    });

    if (!resetTokens || resetTokens.length === 0) {
      return { error: 'El enlace de recuperación es inválido o ha expirado.' };
    }

    // Comparar hashes usando bcrypt
    let validTokenId = null;
    
    for (const rt of resetTokens) {
      const isValid = await compare(rawToken, rt.token);
      if (isValid) {
        validTokenId = rt.id;
        break;
      }
    }

    if (!validTokenId) {
      return { error: 'El enlace de recuperación es inválido o ha expirado.' };
    }

    const hashedPassword = await hash(password, 12);

    // Actualizar usuario, limpiar bloqueo y eliminar tokens atómicamente
    await prisma.$transaction(async (tx) => {
      await tx.user.updateMany({
        where: { email },
        data: {
          password: hashedPassword,
          failedLoginAttempts: 0,
          lockedUntil: null,
          passwordMustChange: false,
        }
      });

      await tx.passwordResetToken.deleteMany({
        where: { email }
      });
    });

    return { success: 'Contraseña actualizada exitosamente. Ya puedes iniciar sesión.' };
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

    const result = await prisma.$transaction(async (tx) => {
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
    });

    if (!result.ok) {
      return { error: result.error };
    }

    return {
      success: 'Taller registrado exitosamente. Ya puedes iniciar sesión con tu cuenta de administrador.',
      tenantId: result.tenantId,
    };
  } catch (error) {
    console.error('Workshop registration error:', error);
    return {
      error: 'Ocurrió un error al registrar tu taller. Inténtalo nuevamente.',
    };
  }
}
