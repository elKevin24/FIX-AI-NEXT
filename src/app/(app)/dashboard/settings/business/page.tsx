import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import { getTenantSettings } from '@/lib/actions/tenant-settings-actions';
import { hasPermission } from '@/lib/auth-utils';
import type { UserRole } from '@prisma/client';
import BusinessSettingsForm from './BusinessSettingsForm';
import PageHeader from '@/components/PageHeader';
import styles from './business.module.css';

export const metadata = {
    title: 'Datos del Negocio',
    description: 'Configuración fiscal, logotipo, dirección y datos comerciales del taller.',
    openGraph: {
        title: 'Datos del Negocio | FIX Workshop',
        description: 'Configuración fiscal, logotipo, dirección y datos comerciales del taller.',
    },
};

export default async function BusinessSettingsPage() {
    const session = await auth();

    if (!session?.user?.tenantId) {
        redirect('/login');
    }

    if (!hasPermission(session.user.role as UserRole, 'canManageTenantSettings')) {
        return (
            <div className={styles['container']}>
                <div className={styles['accessDenied']}>
                    <h1 className={styles['accessDeniedTitle']}>Acceso denegado</h1>
                    <p className={styles['accessDeniedMessage']}>
                        No tienes permisos para configurar los datos del negocio.
                    </p>
                </div>
            </div>
        );
    }

    const settings = await getTenantSettings();

    return (
        <div className={styles['container']}>
            <PageHeader
                title="Configuración del Negocio"
                subtitle="Configura los datos de tu negocio que aparecerán en facturas, recibos y otros documentos."
            />

            <BusinessSettingsForm initialSettings={settings} />
        </div>
    );
}
