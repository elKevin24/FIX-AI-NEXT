import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { Button } from '@/components/ui';
import Link from 'next/link';
import UsersClient from './UsersClient';
import PageHeader from '@/components/PageHeader';
import styles from './users.module.css';
import { hasPermission } from '@/lib/auth-utils';
import type { UserRole } from '@prisma/client';

export const metadata = {
    title: 'Gestión de Usuarios',
    description: 'Administración de técnicos, administradores y personal del taller.',
    openGraph: {
        title: 'Usuarios | FIX Workshop',
        description: 'Administración de técnicos, administradores y personal del taller.',
    },
};

export default async function UsersPage(props: {
    searchParams?: Promise<{
        page?: string;
        inactive?: string;
    }>;
}) {
    const session = await auth();

    if (!session?.user?.tenantId) {
        redirect('/login');
    }

    // Check if user can manage users
    const canManage = hasPermission(session.user.role as UserRole, 'canCreateUsers') ||
                      hasPermission(session.user.role as UserRole, 'canEditUsers');

    if (!canManage) {
        return (
            <div className={styles['container']}>
                <div className={styles['accessDenied']}>
                    <h2 className={styles['accessDeniedTitle']}>Acceso denegado</h2>
                    <p className={styles['accessDeniedMessage']}>No tienes permisos para gestionar usuarios.</p>
                </div>
            </div>
        );
    }

    const searchParams = (await props.searchParams) ?? {};
    const parsedPage = Number.parseInt(searchParams.page ?? '1', 10);
    const currentPage = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;
    const showInactive = searchParams.inactive === 'true';
    const pageSize = 20;

    const db = getTenantPrisma(session.user.tenantId);
    const isSuperAdminUser = session.user.role === 'SUPER_ADMIN';

    const baseRoleWhere = isSuperAdminUser ? {} : { role: { not: 'SUPER_ADMIN' as const } };
    const listWhere = showInactive ? baseRoleWhere : { ...baseRoleWhere, isActive: true };

    const [users, totalItems, inactiveCount] = await Promise.all([
        db.user.findMany({
            where: listWhere,
            select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                name: true,
                role: true,
                isActive: true,
                lastLoginAt: true,
                passwordMustChange: true,
                createdAt: true,
                _count: {
                    select: {
                        assignedTickets: {
                            where: {
                                status: { notIn: ['RESOLVED', 'CLOSED', 'CANCELLED', 'REJECTED', 'DELETED'] }
                            }
                        }
                    }
                }
            },
            orderBy: [
                { isActive: 'desc' }, // Active users first
                { createdAt: 'desc' },
            ],
            skip: (currentPage - 1) * pageSize,
            take: pageSize,
        }),
        db.user.count({ where: listWhere }),
        db.user.count({ where: { ...baseRoleWhere, isActive: false } }),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const canCreate = hasPermission(session.user.role as UserRole, 'canCreateUsers');

    return (
        <div className={styles['container']}>
            <PageHeader
                title="Usuarios"
                subtitle="Gestiona el equipo del tenant"
                actions={
                    canCreate && (
                        <Button as={Link} href="/dashboard/users/create" variant="primary">
                            + Nuevo Usuario
                        </Button>
                    )
                }
            />

            <UsersClient
                data={users}
                currentUserId={session.user.id}
                currentUserRole={session.user.role as UserRole}
                inactiveCount={inactiveCount}
                pagination={{
                    currentPage,
                    totalPages,
                    hasNextPage: currentPage < totalPages,
                    hasPrevPage: currentPage > 1,
                    totalItems,
                }}
            />
        </div>
    );
}
