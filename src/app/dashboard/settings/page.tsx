import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import styles from '../page.module.css';
import { hasPermission, isAdmin, isManager } from '@/lib/auth-utils';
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

    const userRole = session.user.role as UserRole;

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
                    <h3>Información del Taller</h3>
                    <div style={{ marginTop: '1rem' }}>
                        <p><strong>Tenant ID:</strong> {session.user.tenantId}</p>
                    </div>
                </div>

                <Link href="/dashboard/profile/change-password" className={styles['card']} style={{ textDecoration: 'none' }}>
                    <h3>Seguridad y Contraseña</h3>
                    <div style={{ marginTop: '1rem' }}>
                        <p style={{ color: 'var(--color-text-secondary)' }}>
                            Actualiza la contraseña de tu cuenta para mantener tu acceso protegido.
                        </p>
                        <p style={{ color: 'var(--color-primary-600)', marginTop: '0.5rem', fontWeight: 600 }}>
                            Cambiar contraseña &rarr;
                        </p>
                    </div>
                </Link>

                {session.user.id && userRole !== 'VIEWER' && (
                    <Link
                        href={`/dashboard/technicians/${session.user.id}/availability`}
                        className={styles['card']}
                        style={{ textDecoration: 'none' }}
                    >
                        <h3>Disponibilidad y Especializaciones</h3>
                        <div style={{ marginTop: '1rem' }}>
                            <p style={{ color: 'var(--color-text-secondary)' }}>
                                Gestiona tus ausencias programadas, disponibilidad operativa y especializaciones técnicas.
                            </p>
                            <p style={{ color: 'var(--color-primary-600)', marginTop: '0.5rem', fontWeight: 600 }}>
                                Gestionar disponibilidad &rarr;
                            </p>
                        </div>
                    </Link>
                )}

                {hasPermission(userRole, 'canManageTenantSettings') && (
                    <Link href="/dashboard/settings/business" className={styles['card']} style={{ textDecoration: 'none' }}>
                        <h3>Datos del Negocio</h3>
                        <div style={{ marginTop: '1rem' }}>
                            <p style={{ color: 'var(--color-text-secondary)' }}>
                                Configura el nombre, NIT, dirección y datos fiscales de tu negocio para facturas y documentos.
                            </p>
                            <p style={{ color: 'var(--color-primary-600)', marginTop: '0.5rem', fontWeight: 600 }}>
                                Configurar &rarr;
                            </p>
                        </div>
                    </Link>
                )}

                {hasPermission(userRole, 'canManageTenantSettings') && (
                    <Link href="/dashboard/settings/sla" className={styles['card']} style={{ textDecoration: 'none' }}>
                        <h3>Políticas SLA</h3>
                        <div style={{ marginTop: '1rem' }}>
                            <p style={{ color: 'var(--color-text-secondary)' }}>
                                Define tiempos objetivo de respuesta y resolución por prioridad de ticket.
                            </p>
                            <p style={{ color: 'var(--color-primary-600)', marginTop: '0.5rem', fontWeight: 600 }}>
                                Configurar SLA &rarr;
                            </p>
                        </div>
                    </Link>
                )}

                {hasPermission(userRole, 'canManageTemplates') && (
                    <Link href="/dashboard/settings/service-templates" className={styles['card']} style={{ textDecoration: 'none' }}>
                        <h3>Plantillas de Servicio</h3>
                        <div style={{ marginTop: '1rem' }}>
                            <p style={{ color: 'var(--color-text-secondary)' }}>
                                Administra las plantillas de servicio predefinidas para crear tickets rápidamente.
                            </p>
                            <p style={{ color: 'var(--color-primary-600)', marginTop: '0.5rem', fontWeight: 600 }}>
                                Administrar &rarr;
                            </p>
                        </div>
                    </Link>
                )}

                {(isAdmin(userRole) || isManager(userRole)) && (
                    <Link href="/dashboard/admin/audit-logs" className={styles['card']} style={{ textDecoration: 'none' }}>
                        <h3>Registros de Auditoría</h3>
                        <div style={{ marginTop: '1rem' }}>
                            <p style={{ color: 'var(--color-text-secondary)' }}>
                                Consulta el historial de eventos, cambios críticos y trazabilidad del taller.
                            </p>
                            <p style={{ color: 'var(--color-primary-600)', marginTop: '0.5rem', fontWeight: 600 }}>
                                Ver auditoría &rarr;
                            </p>
                        </div>
                    </Link>
                )}
            </div>
        </div>
    );
}
