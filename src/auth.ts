import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { z } from "zod";
import { authConfig } from "./auth.config";
import { runWithSystemContext } from "@/lib/system-prisma";
import type { JWT } from "next-auth/jwt";

/**
 * Busca usuario por email y tenant.
 * Ahora usa compound unique (tenantId, email) por lo que necesitamos
 * buscar con ambos o usar el índice apropiado.
 */
// Pre-computed dummy bcrypt hash (cost factor 12) for constant-time comparison against timing attacks
const DUMMY_HASH = '$2a$12$e8ukB.Wj/Jz5.1EaM4gXzOKlH.vJvO358oK3Nl70rFj5ZzS2q9J2W';

async function getUser(email: string) {
    try {
        const normalizedEmail = email.trim().toLowerCase();
        // Buscar usuario por email (puede haber múltiples en diferentes tenants)
        // En login, el usuario solo provee email, así que buscamos el primero activo
        const user = await runWithSystemContext((db) =>
            db.user.findFirst({
                where: {
                    email: normalizedEmail,
                },
                orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
                include: { tenant: true },
            })
        );
        return user;
    } catch (error) {
        console.error("Failed to fetch user:", error);
        throw new Error("Failed to fetch user.");
    }
}

/**
 * Verifica si la cuenta está bloqueada por intentos fallidos
 */
function isAccountLocked(lockedUntil: Date | null): boolean {
    if (!lockedUntil) return false;
    return new Date() < lockedUntil;
}

/**
 * Registra intento de login fallido
 */
async function recordFailedLogin(userId: string): Promise<{
    isNowLocked: boolean;
    attemptsRemaining: number;
}> {
    const maxAttempts = 5;
    const lockoutDuration = 15 * 60 * 1000; // 15 minutos en ms

    return runWithSystemContext(async (db) => {
        const user = await db.user.findUnique({
            where: { id: userId },
            select: { failedLoginAttempts: true },
        });

        const currentAttempts = (user?.failedLoginAttempts || 0) + 1;

        if (currentAttempts >= maxAttempts) {
            // Bloquear cuenta
            await db.user.update({
                where: { id: userId },
                data: {
                    failedLoginAttempts: currentAttempts,
                    lockedUntil: new Date(Date.now() + lockoutDuration),
                },
            });
            return { isNowLocked: true, attemptsRemaining: 0 };
        }

        await db.user.update({
            where: { id: userId },
            data: { failedLoginAttempts: currentAttempts },
        });

        return {
            isNowLocked: false,
            attemptsRemaining: maxAttempts - currentAttempts,
        };
    });
}

/**
 * Registra login exitoso y resetea contadores
 */
async function recordSuccessfulLogin(userId: string): Promise<void> {
    await runWithSystemContext((db) =>
        db.user.update({
            where: { id: userId },
            data: {
                failedLoginAttempts: 0,
                lockedUntil: null,
                lastLoginAt: new Date(),
            },
        })
    );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
    ...authConfig,
    trustHost: true,
    providers: [
        Credentials({
            async authorize(credentials) {
                const parsedCredentials = z
                    .object({
                        email: z.string().email(),
                        password: z.string().min(6),
                    })
                    .safeParse(credentials);

                if (!parsedCredentials.success) {
                    return null;
                }

                const { email, password } = parsedCredentials.data;
                
                let user;
                try {
                  user = await getUser(email);
                } catch (err) {
                  console.error(`[NextAuth] Error in getUser:`, err);
                  return null;
                }

                // Mensaje genérico: no revelar si el email existe o no (Timing Attack Protection)
                if (!user) {
                    await compare(password, DUMMY_HASH);
                    console.warn("[NextAuth] Authentication failed: user not found");
                    return null;
                }

                // Verificar si la cuenta está activa
                if (!user.isActive) {
                    await compare(password, DUMMY_HASH);
                    console.warn("[NextAuth] Account deactivated");
                    return null;
                }

                // Verificar si la cuenta está bloqueada
                if (isAccountLocked(user.lockedUntil)) {
                    await compare(password, DUMMY_HASH);
                    console.warn("[NextAuth] Account temporarily locked");
                    return null;
                }

                // Verificar contraseña
                const passwordsMatch = await compare(password, user.password);

                if (!passwordsMatch) {
                    // Registrar intento fallido (no revelar detalles al usuario)
                    await recordFailedLogin(user.id);
                    console.warn("[NextAuth] Authentication failed: invalid password");
                    return null;
                }

                // Login exitoso - resetear contadores
                await recordSuccessfulLogin(user.id);

                // Retornar usuario con campos adicionales para la sesión
                return {
                    id: user.id,
                    email: user.email,
                    name: user.name || `${user.firstName || ''} ${user.lastName || ''}`.trim(),
                    role: user.role,
                    tenantId: user.tenantId,
                    passwordMustChange: user.passwordMustChange,
                };
            },
        }),
    ],
    callbacks: {
        ...authConfig.callbacks,
        async session({ session, token }) {
            if (token.sub && session.user) {
                session.user.id = token.sub;
            }
            if (token.role && session.user) {
                session.user['role'] = token.role as "ADMIN" | "MANAGER" | "TECHNICIAN" | "VIEWER";
            }
            if (token.tenantId && session.user) {
                session.user['tenantId'] = token.tenantId as string;
            }
            if (typeof token.passwordMustChange === 'boolean' && session.user) {
                session.user['passwordMustChange'] = token.passwordMustChange;
            }
            return session;
        },
        async jwt({ token, user, trigger }: { token: JWT; user: any; trigger?: string }) {
            if (user) {
                token.role = user.role;
                token.tenantId = user.tenantId;
                token.passwordMustChange = user.passwordMustChange;
                token['lastValidatedAt'] = Date.now();
            }

            const SESSION_REVALIDATION_INTERVAL_MS = 5 * 60 * 1000;
            const lastValidatedAt = typeof token['lastValidatedAt'] === 'number' ? token['lastValidatedAt'] : 0;
            const shouldRevalidate =
                Boolean(token.sub) &&
                (token.passwordMustChange === true ||
                    trigger === "update" ||
                    Date.now() - lastValidatedAt >= SESSION_REVALIDATION_INTERVAL_MS);

            // Revalidar periódicamente estado/rol del usuario en BD para revocación activa
            if (shouldRevalidate && token.sub) {
                const userId = token.sub;
                const dbUser = await runWithSystemContext((db) =>
                    db.user.findUnique({
                        where: { id: userId },
                        select: {
                            role: true,
                            tenantId: true,
                            passwordMustChange: true,
                            isActive: true,
                        },
                    })
                );

                if (!dbUser || !dbUser.isActive) {
                    return null as unknown as typeof token;
                }

                token.role = dbUser.role;
                token.tenantId = dbUser.tenantId;
                token.passwordMustChange = dbUser.passwordMustChange;
                token['lastValidatedAt'] = Date.now();
            }

            return token;
        },
    },
    events: {
        // SessionLog tracking (#108): record login/logout in the audit trail.
        // Dynamic imports avoid a circular dependency between auth and audit-service.
        async signIn({ user }: { user: { id?: string; tenantId?: string } }) {
            if (!user?.id || !user.tenantId) return;
            try {
                const { createSession } = await import('@/lib/audit-service');
                await createSession(user.id, user.tenantId);
            } catch (error) {
                console.error('Failed to log session start:', error);
            }
        },
        async signOut() {
            try {
                const { endSession } = await import('@/lib/audit-service');
                await endSession();
            } catch (error) {
                console.error('Failed to log session end:', error);
            }
        },
    },
});
