import { getTenantPrisma } from '@/lib/tenant-prisma';
import { runWithSystemContext } from '@/lib/system-prisma';
import { auth } from '@/auth';
import { isSuperAdmin } from '@/lib/authz';
import { isAdmin as checkIsAdmin, hasPermission } from '@/lib/auth-utils';
import type { UserRole } from '@prisma/client';
import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { Card, CardBody, Button } from '@/components/ui';
import { getCachedTenantSettings } from '@/lib/cached-tenant-data';
import PartEditForm from './PartEditForm';

export const metadata = {
    title: 'Editar Repuesto',
    description: 'Modifica los datos, precios y stock de un repuesto del inventario.',
};

interface Props {
    params: Promise<{ id: string }>;
}

export default async function EditPartPage({ params }: Props) {
    const { id } = await params;
    const session = await auth();

    if (!session?.user) {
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
                                No tienes permisos para editar repuestos.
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

    const isSuperAdminUser = isSuperAdmin(session.user);
    const partInclude = {
        tenant: {
            select: {
                id: true,
                name: true,
            },
        },
        usages: {
            select: {
                id: true,
            },
        },
    } as const;

    const part = isSuperAdminUser
        ? await runWithSystemContext((db) =>
            db.part.findUnique({
                where: { id },
                include: partInclude,
            })
        )
        : session.user.tenantId
            ? await getTenantPrisma(session.user.tenantId, session.user.id).part.findUnique({
                where: { id },
                include: partInclude,
            })
            : null;

    if (!part) {
        notFound();
    }

    // Check tenant isolation (unless super admin)
    if (!isSuperAdminUser && part.tenantId !== session.user.tenantId) {
        redirect('/dashboard/parts');
    }

    const isAdmin = checkIsAdmin(session.user.role);
    const settings = await getCachedTenantSettings(part.tenantId);

    return (
        <PartEditForm
            part={part}
            isAdmin={isAdmin}
            hasUsageRecords={part.usages.length > 0}
            currency={settings?.currency ?? 'GTQ'}
        />
    );
}
