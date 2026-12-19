'use server';

import { z } from 'zod';
import { requireTenantSession } from '@/lib/auth-context';
import type { SupportedLocale } from '@/lib/locale';

const UpdateLocalePreferenceSchema = z.enum(['es', 'en']);

export interface UpdateLocalePreferenceResult {
  success: boolean;
  locale?: SupportedLocale;
  error?: string;
}

/**
 * Persiste la preferencia de idioma (#87) en el usuario actual y en la
 * configuración del taller. Se invoca de forma fire-and-forget desde el
 * LocaleProvider: cualquier fallo debe ser silencioso para el usuario.
 */
export async function updateLocalePreference(
  locale: string
): Promise<UpdateLocalePreferenceResult> {
  const parsed = UpdateLocalePreferenceSchema.safeParse(locale);
  if (!parsed.success) {
    return { success: false, error: 'Idioma inválido' };
  }

  const { tenantId, userId, db } = await requireTenantSession();

  try {
    await db.user.update({
      where: { id: userId },
      data: { locale: parsed.data },
    });

    await db.tenantSettings.upsert({
      where: { tenantId },
      update: { locale: parsed.data },
      create: { tenantId, locale: parsed.data },
    });

    return { success: true, locale: parsed.data };
  } catch (error) {
    console.error('Error updating locale preference:', error);
    return { success: false, error: 'No se pudo guardar la preferencia de idioma' };
  }
}
