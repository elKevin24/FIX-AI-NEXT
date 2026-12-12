import 'server-only';
import { compare, hash } from 'bcryptjs';
import type { PrismaClient } from '@prisma/client';

export interface ResetPasswordInput {
  email: string;
  token: string;
  password: string;
}

export interface ResetPasswordDependencies {
  db: PrismaClient;
  compareToken?: (token: string, hashedToken: string) => Promise<boolean>;
  hashPassword?: (password: string, rounds: number) => Promise<string>;
  now?: () => Date;
}

export type ResetPasswordResult = { success: string } | { error: string };

/**
 * Validates a password reset token against the stored bcrypt hashes and, on
 * success, updates the password, clears the lockout state and consumes every
 * reset token for the email atomically.
 */
export class ResetPasswordUseCase {
  static async execute(
    input: ResetPasswordInput,
    deps: ResetPasswordDependencies
  ): Promise<ResetPasswordResult> {
    const db = deps.db;
    const compareToken = deps.compareToken ?? compare;
    const hashPassword = deps.hashPassword ?? hash;
    const now = deps.now ?? (() => new Date());

    // Buscamos los tokens válidos para este correo
    const resetTokens = await db.passwordResetToken.findMany({
      where: {
        email: input.email,
        expires: { gt: now() }, // Solo tokens no expirados
      },
    });

    if (!resetTokens || resetTokens.length === 0) {
      return { error: 'El enlace de recuperación es inválido o ha expirado.' };
    }

    // Comparar hashes usando bcrypt
    let validTokenId: string | null = null;

    for (const rt of resetTokens) {
      const isValid = await compareToken(input.token, rt.token);
      if (isValid) {
        validTokenId = rt.id;
        break;
      }
    }

    if (!validTokenId) {
      return { error: 'El enlace de recuperación es inválido o ha expirado.' };
    }

    const hashedPassword = await hashPassword(input.password, 12);

    // Actualizar usuario, limpiar bloqueo y eliminar tokens atómicamente
    await db.$transaction(async (tx) => {
      await tx.user.updateMany({
        where: { email: input.email },
        data: {
          password: hashedPassword,
          failedLoginAttempts: 0,
          lockedUntil: null,
          passwordMustChange: false,
        },
      });

      await tx.passwordResetToken.deleteMany({
        where: { email: input.email },
      });
    });

    return { success: 'Contraseña actualizada exitosamente. Ya puedes iniciar sesión.' };
  }
}
