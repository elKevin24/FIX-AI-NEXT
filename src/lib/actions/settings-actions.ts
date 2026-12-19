
'use server';

import { auth } from '@/auth';
import { revalidatePath } from 'next/cache';
import { UpdateSLASettingsSchema } from '@/lib/schemas';
import { hasPermission } from '@/lib/auth-utils';
import type { UserRole } from '@prisma/client';
import { UpdateSLASettingsUseCase } from '@/use-cases/tenant-settings/TenantSettingsUseCases';

export async function updateSLASettings(prevState: any, formData: FormData) {
    const session = await auth();
    if (!session?.user?.tenantId || !hasPermission(session.user.role as UserRole, 'canManageTenantSettings')) {
        return { success: false, message: 'Unauthorized' };
    }

    const rawData = {
        slaWarningPercent: Number(formData.get('slaWarningPercent')),
        slaCriticalPercent: Number(formData.get('slaCriticalPercent')),
        slaEmailEnabled: formData.get('slaEmailEnabled') === 'on',
        slaInAppEnabled: formData.get('slaInAppEnabled') === 'on',
    };

    const validatedFields = UpdateSLASettingsSchema.safeParse(rawData);

    if (!validatedFields.success) {
        return { 
            success: false, 
            message: 'Datos inválidos', 
            errors: validatedFields.error.flatten().fieldErrors 
        };
    }

    const { slaWarningPercent, slaCriticalPercent, slaEmailEnabled, slaInAppEnabled } = validatedFields.data;

    try {
        await UpdateSLASettingsUseCase.execute(
            { slaWarningPercent, slaCriticalPercent, slaEmailEnabled, slaInAppEnabled },
            session.user.tenantId,
            session.user.id
        );

        revalidatePath('/dashboard/settings/sla');
        return { success: true, message: 'Settings updated successfully' };
    } catch (error) {
        console.error('Failed to update settings:', error);
        return { success: false, message: 'Failed to update settings' };
    }
}
