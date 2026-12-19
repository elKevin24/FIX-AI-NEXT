import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { hasPermission } from '@/lib/auth-utils';
import type { UserRole } from '@prisma/client';
import { Card, CardBody, Button } from '@/components/ui';
import { getTenantSettings } from '@/lib/actions/tenant-settings-actions';
import CreatePartForm from './CreatePartForm';

export default async function CreatePartPage() {
    const session = await auth();

    if (!session?.user?.tenantId) {
        redirect('/login');
    }

    if (!hasPermission(session.user.role as UserRole, 'canEditParts')) {
        return (
            <div style={{ maxWidth: '560px', margin: '3rem auto', width: '100%' }}>
                <Card>
                    <CardBody>
                        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '0.75rem', alignItems: 'center', padding: '1rem' }}>
                            <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-error-600)', margin: 0 }}>
                                Acceso denegado
                            </h1>
                            <p style={{ fontSize: '0.95rem', color: 'var(--color-text-secondary)', margin: 0 }}>
                                No tienes permisos para crear repuestos.
                            </p>
                            <Button as={Link} href="/dashboard/parts" variant="primary" size="sm">
                                Volver a Repuestos
                            </Button>
                        </div>
                    </CardBody>
                </Card>
            </div>
        );
    }

    const settings = await getTenantSettings();

    return <CreatePartForm currency={settings?.currency ?? 'GTQ'} />;
}
