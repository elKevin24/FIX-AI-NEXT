import { getTenantPrisma } from '@/lib/tenant-prisma';
import { runWithSystemContext } from '@/lib/system-prisma';
import { auth } from '@/auth';
import { isSuperAdmin } from '@/lib/authz';
import { isAdmin as checkIsAdmin, hasPermission } from '@/lib/auth-utils';
import type { UserRole } from '@prisma/client';
import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { Card, CardBody, Button } from '@/components/ui';
import EditCustomerForm from './EditCustomerForm';

export const metadata = {
    title: 'Editar Cliente',
    description: 'Actualiza los datos de contacto e información de un cliente.',
};

interface Props {
    params: Promise<{ id: string }>;
}

export default async function EditCustomerPage({ params }: Props) {
    const { id } = await params;
    const session = await auth();

    if (!session?.user?.id || !session?.user?.tenantId) {
        redirect('/login');
    }

    if (!hasPermission(session.user.role as UserRole, 'canEditCustomers')) {
        return (
            <div style={{ maxWidth: '560px', margin: '3rem auto', width: '100%' }}>
                <Card>
                    <CardBody>
                        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '0.75rem', alignItems: 'center', padding: '1rem' }}>
                            <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-error-600)', margin: 0 }}>
                                Acceso denegado
                            </h1>
                            <p style={{ fontSize: '0.95rem', color: 'var(--color-text-secondary)', margin: 0 }}>
                                No tienes permisos para editar clientes.
                            </p>
                            <Button as={Link} href="/dashboard/customers" variant="primary" size="sm">
                                Volver a Clientes
                            </Button>
                        </div>
                    </CardBody>
                </Card>
            </div>
        );
    }

    const isSuperAdminUser = isSuperAdmin(session.user);
    const isAdmin = checkIsAdmin(session.user.role);
    const tenantId = session.user.tenantId;

    let customer;

    if (isSuperAdminUser) {
        customer = await runWithSystemContext((db) =>
            db.customer.findUnique({
                where: { id },
                select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                address: true,
                dpi: true,
                nit: true,
                tenantId: true,
                tenant: {
                    select: {
                        name: true,
                    },
                },
                _count: {
                    select: {
                        tickets: true,
                    },
                },
            },
        })
        );
    } else {
        const tenantPrisma = getTenantPrisma(tenantId);
        customer = await tenantPrisma.customer.findUnique({
            where: { id }, // Wrapper auto-injects { tenantId } check
            select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                address: true,
                dpi: true,
                nit: true,
                tenantId: true,
                tenant: {
                    select: {
                        name: true,
                    },
                },
                _count: {
                    select: {
                        tickets: true,
                    },
                },
            },
        });
    }

    if (!customer) {
        notFound();
    }

    // No need for manual tenant check as the query filtered it (or allowed it for SuperAdmin)

    return (
        <EditCustomerForm
            customer={customer}
            isSuperAdmin={isSuperAdminUser}
            isAdmin={isAdmin}
        />
    );
}
