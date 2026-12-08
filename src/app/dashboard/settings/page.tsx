import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import styles from '../page.module.css';
import { hasPermission } from '@/lib/auth-utils';
import type { UserRole } from '@prisma/client';

export const metadata = {
    title: 'Configuración General',
    description: 'Ajustes del taller, perfil de usuario, datos de facturación y preferencias.',
    openGraph: {
        title: 'Configuración | FIX Workshop',
        description: 'Ajustes del taller, perfil de usuario, datos de facturación y preferencias.',
    },
};

export default async function SettingsPage() {
    const session = await auth();

    if (!session?.user) {
        redirect('/login');
    }

    return (
        <div className={styles['dashboard']}>
            <PageHeader title="Configuración" />

            <div className={styles['statsGrid']}>
                <div className={styles['card']}>
                    <h3>Información del Usuario</h3>
                    <div style={{ marginTop: '1rem' }}>
                        <p><strong>Nombre:</strong> {session.user.name || 'N/A'}</p>
                        <p><strong>Email:</strong> {session.user.email}</p>
                        <p><strong>Rol:</strong> {session.user.role}</p>
                    </div>
                </div>

                <div className={styles['card']}>
                    <h3>Información del Tenant</h3>
                    <div style={{ marginTop: '1rem' }}>
                        <p><strong>Tenant ID:</strong> {session.user.tenantId}</p>
                    </div>
                </div>

                {hasPermission(session.user.role as UserRole, 'canManageTenantSettings') && (
                    <Link href="/dashboard/settings/business" className={styles['card']} style={{ textDecoration: 'none' }}>
                        <h3>Datos del Negocio</h3>
                        <div style={{ marginTop: '1rem' }}>
                            <p style={{ color: 'var(--text-secondary)' }}>
                                Configura el nombre, NIT, dirección y datos fiscales de tu negocio para facturas y documentos.
                            </p>
                            <p style={{ color: 'var(--primary)', marginTop: '0.5rem' }}>
                                Configurar &rarr;
                            </p>
                        </div>
                    </Link>
                )}

                {hasPermission(session.user.role as UserRole, 'canManageTemplates') && (
                    <Link href="/dashboard/settings/service-templates" className={styles['card']} style={{ textDecoration: 'none' }}>
                        <h3>Plantillas de Servicio</h3>
                        <div style={{ marginTop: '1rem' }}>
                            <p style={{ color: 'var(--text-secondary)' }}>
                                Administra las plantillas de servicio predefinidas para crear tickets rápidamente.
                            </p>
                            <p style={{ color: 'var(--primary)', marginTop: '0.5rem' }}>
                                Administrar &rarr;
                            </p>
                        </div>
                    </Link>
                )}
            </div>
        </div>
    );
}
