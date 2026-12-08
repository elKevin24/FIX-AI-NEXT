import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { redirect } from 'next/navigation';
import SLASettingsForm from './SLASettingsForm';
import PageHeader from '@/components/PageHeader';
import { Card, CardBody } from '@/components/ui';
import { hasPermission } from '@/lib/auth-utils';
import type { UserRole } from '@prisma/client';

export const metadata = {
    title: 'Configuración SLA',
    description: 'Umbrales y notificaciones de Acuerdos de Nivel de Servicio (SLA) para tickets.',
    openGraph: {
        title: 'Configuración SLA | FIX Workshop',
        description: 'Umbrales y notificaciones de Acuerdos de Nivel de Servicio (SLA) para tickets.',
    },
};

export default async function SLASettingsPage() {
    const session = await auth();
    if (!session?.user?.tenantId) {
        redirect('/login');
    }
    if (!hasPermission(session.user.role as UserRole, 'canManageTenantSettings')) {
        redirect('/dashboard');
    }

    const tenantPrisma = getTenantPrisma(session.user.tenantId);
    const settings = await tenantPrisma.tenantSettings.findUnique({
        where: { tenantId: session.user.tenantId }
    });

    return (
        <div style={{ maxWidth: '1400px', margin: '0 auto', width: '100%' }}>
            <PageHeader
                title="Configuración SLA"
                subtitle="Configura las alertas de Service Level Agreement (SLA) para tus tickets."
            />
            
            <div style={{ maxWidth: '42rem' }}>
                <Card>
                    <CardBody>
                        <SLASettingsForm 
                            initialSettings={settings || {
                                slaWarningPercent: 70,
                                slaCriticalPercent: 90,
                                slaEmailEnabled: true,
                                slaInAppEnabled: true
                            }} 
                        />
                    </CardBody>
                </Card>
            </div>
        </div>
    );
}
