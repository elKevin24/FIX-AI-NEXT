import 'server-only';
import { cookies } from 'next/headers';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';

/**
 * Idiomas soportados por la aplicación (#87).
 * Este módulo es de servidor: los componentes cliente deben importar
 * únicamente el tipo (`import type { SupportedLocale }`).
 */
export const SUPPORTED_LOCALES = ['es', 'en'] as const;

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: SupportedLocale = 'es';

export const LOCALE_COOKIE = 'NEXT_LOCALE';

/** Type guard para valores provenientes de cookies, BD o localStorage. */
export function isSupportedLocale(value: unknown): value is SupportedLocale {
  return value === 'es' || value === 'en';
}

/**
 * Resuelve el idioma inicial en el servidor con esta prioridad:
 * 1. Cookie `NEXT_LOCALE` (preferencia explícita del navegador actual).
 * 2. `User.locale` del usuario autenticado.
 * 3. `TenantSettings.locale` del taller.
 * 4. Español por defecto.
 *
 * Es tolerante a fallos: si no hay request, sesión o BD disponible
 * devuelve el idioma por defecto en lugar de romper el render.
 */
export async function getResolvedLocale(): Promise<SupportedLocale> {
  try {
    const cookieStore = await cookies();
    const cookieLocale = cookieStore.get(LOCALE_COOKIE)?.value;
    if (isSupportedLocale(cookieLocale)) return cookieLocale;
  } catch {
    // Sin contexto de request (build, tests aislados): continuar con la sesión.
  }

  try {
    const session = await auth();
    const tenantId = session?.user?.tenantId;
    if (!tenantId) return DEFAULT_LOCALE;

    const userId = session.user.id;
    const db = getTenantPrisma(tenantId, userId);

    if (userId) {
      const user = await db.user.findFirst({
        where: { id: userId },
        select: { locale: true },
      });
      if (isSupportedLocale(user?.locale)) return user.locale;
    }

    const settings = await db.tenantSettings.findFirst({
      where: { tenantId },
      select: { locale: true },
    });
    if (isSupportedLocale(settings?.locale)) return settings.locale;
  } catch {
    // Sesión/BD no disponibles: no bloquear el render por i18n.
  }

  return DEFAULT_LOCALE;
}
