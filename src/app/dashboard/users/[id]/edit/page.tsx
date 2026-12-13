import { getTenantPrisma } from '@/lib/tenant-prisma';
import { runWithSystemContext } from '@/lib/system-prisma';
import { auth } from '@/auth';
import { isSuperAdmin } from '@/lib/authz';
import { isAdmin, hasPermission, canModifyUser } from '@/lib/auth-utils';
import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { Card, CardBody, Button } from '@/components/ui';
import EditUserForm from './EditUserForm';
import type { UserRole } from '@prisma/client';

export const metadata = {
    title: 'Editar Usuario',
    description: 'Modifica los datos, rol y estado de un miembro del equipo.',
};

interface Props {
    params: Promise<{ id: string }>;
}

export default async function EditUserPage({ params }: Props) {
    const { id } = await params;
    const session = await auth();

    if (!session?.user) {
        redirect('/login');
    }

    const currentUserRole = session.user.role as UserRole;
    if (!isAdmin(currentUserRole) && !hasPermission(currentUserRole, 'canEditUsers')) {
        redirect('/dashboard');
    }

    const isSuperAdminUser = isSuperAdmin(session.user);
    const userSelect = {
        id: true,
        firstName: true,
        lastName: true,
        name: true,
        email: true,
        role: true,
        tenantId: true,
        tenant: {
            select: {
                name: true,
            },
        },
    } as const;

    const user = isSuperAdminUser
        ? await runWithSystemContext((db) =>
            db.user.findUnique({
                where: { id },
                select: userSelect,
            })
        )
        : session.user.tenantId
            ? await getTenantPrisma(session.user.tenantId, session.user.id).user.findUnique({
                where: { id },
                select: userSelect,
            })
            : null;

    if (!user) {
        notFound();
    }

    // Check tenant isolation (unless super admin)
    if (!isSuperAdminUser && user.tenantId !== session.user.tenantId) {
        redirect('/dashboard/users');
    }

    const specializationRows = isSuperAdminUser
        ? await runWithSystemContext((db) =>
            db.technicianSpecialization.findMany({
                where: { userId: id },
                select: { specialization: true },
            })
        )
        : await getTenantPrisma(user.tenantId, session.user.id).technicianSpecialization.findMany({
            where: { userId: id },
            select: { specialization: true },
        });

    if (!canModifyUser(currentUserRole, user.role, user.id === session.user.id)) {
        return (
            <div style={{ maxWidth: '560px', margin: '3rem auto', width: '100%' }}>
                <Card>
                    <CardBody>
                        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '0.75rem', alignItems: 'center', padding: '1rem' }}>
                            <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-error-600)', margin: 0 }}>
                                Acceso denegado
                            </h1>
                            <p style={{ fontSize: '0.95rem', color: 'var(--color-text-secondary)', margin: 0 }}>
                                No tienes permisos para editar este usuario.
                            </p>
                            <Button as={Link} href="/dashboard/users" variant="primary" size="sm">
                                Volver a Usuarios
                            </Button>
                        </div>
                    </CardBody>
                </Card>
            </div>
        );
    }

    return (
        <EditUserForm
            user={{ ...user, specializations: specializationRows.map((row) => row.specialization) }}
            currentUserId={session.user.id}
            isSuperAdmin={isSuperAdminUser}
        />
    );
}
