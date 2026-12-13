'use client';

import React from 'react';
import { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/ui/DataTable';
import { Badge, Button, PaginationControls } from '@/components/ui';
import Link from 'next/link';
import DeleteUserButton from './DeleteUserButton';
import { ROLE_LABELS, hasPermission, canModifyUser } from '@/lib/auth-utils';
import type { UserRole } from '@prisma/client';
import { useUrlTableState, useUrlPagination } from '@/hooks/useUrlTableState';
import styles from './users.module.css';

interface UserData {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    name: string | null;
    role: UserRole;
    isActive: boolean;
    lastLoginAt: Date | null;
    passwordMustChange: boolean;
    createdAt: Date;
    _count?: {
        assignedTickets: number;
    };
}

interface UsersPagination {
    currentPage: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
    totalItems: number;
}

interface UsersClientProps {
    data: UserData[];
    currentUserId: string;
    currentUserRole: UserRole;
    pagination?: UsersPagination;
}

export default function UsersClient({
    data,
    currentUserId,
    currentUserRole,
    pagination: serverPagination,
}: UsersClientProps) {
    const { getParam, setParams, sorting, onSortingChange } = useUrlTableState();
    const showInactive = getParam('inactive') === 'true';

    const filteredData = serverPagination || showInactive ? data : data.filter(u => u.isActive);
    const clientPagination = useUrlPagination(filteredData.length, 20);
    const pagination = serverPagination ?? clientPagination;
    const paginatedUsers = serverPagination
        ? filteredData
        : filteredData.slice(clientPagination.startIndex, clientPagination.endIndex);

    const canEdit = hasPermission(currentUserRole, 'canEditUsers');
    const canDelete = hasPermission(currentUserRole, 'canDeleteUsers');

    const getDisplayName = (user: UserData): string => {
        if (user.firstName || user.lastName) {
            return `${user.firstName || ''} ${user.lastName || ''}`.trim();
        }
        return user.name || 'Sin nombre';
    };

    const getInitials = (user: UserData): string => {
        if (user.firstName && user.lastName) {
            return `${user.firstName[0]}${user.lastName[0]}`.toUpperCase();
        }
        if (user.name) {
            const parts = user.name.split(' ');
            return parts.length > 1 && parts[0] && parts[1]
                ? `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase()
                : (user.name[0] ?? '').toUpperCase();
        }
        return (user.email?.[0] ?? 'U').toUpperCase();
    };

    const columns: ColumnDef<UserData>[] = [
        {
            accessorKey: 'name',
            header: 'Usuario',
            cell: ({ row }) => {
                const user = row.original;
                const displayName = getDisplayName(user);
                const initials = getInitials(user);

                return (
                    <div className={styles['tableUserCell']}>
                        <div className={`${styles['tableAvatar']} ${user.isActive ? styles['tableAvatarActive'] : styles['tableAvatarInactive']}`}>
                            {initials}
                        </div>
                        <div className={styles['tableUserInfo']}>
                            <div className={styles['tableUserBadges']}>
                                <span className={user.isActive ? styles['tableUserName'] : styles['tableUserNameInactive']}>
                                    {displayName}
                                </span>
                                {!user.isActive && (
                                    <Badge variant="gray" size="sm">Inactivo</Badge>
                                )}
                                {user.passwordMustChange && user.isActive && (
                                    <Badge variant="warning" size="sm">Cambiar clave</Badge>
                                )}
                            </div>
                            <span className={styles['tableUserEmail']}>{user.email}</span>
                        </div>
                    </div>
                );
            },
        },
        {
            accessorKey: 'role',
            header: 'Rol',
            cell: ({ row }) => {
                const role = row.original.role;
                const label = ROLE_LABELS[role] || role;

                return (
                    <span className={`${styles['roleBadge']} ${styles[`roleBadge${role}`] ?? ''}`}>
                        {label}
                    </span>
                );
            },
            filterFn: (row, _columnId, filterValue) => {
                if (!filterValue || filterValue === 'ALL') return true;
                return row.original.role === filterValue;
            },
        },
        {
            accessorKey: 'isActive',
            header: 'Estado',
            cell: ({ row }) => (
                <Badge variant={row.original.isActive ? 'success' : 'gray'}>
                    {row.original.isActive ? 'Activo' : 'Inactivo'}
                </Badge>
            ),
        },
        {
            accessorKey: '_count.assignedTickets',
            header: 'Tickets',
            cell: ({ row }) => {
                const count = row.original._count?.assignedTickets || 0;
                return (
                    <span className={`${styles['ticketCount']} ${count > 0 ? '' : styles['ticketCountMuted']}`}>
                        {count}
                    </span>
                );
            },
        },
        {
            accessorKey: 'lastLoginAt',
            header: 'Ultimo acceso',
            cell: ({ row }) => {
                const lastLogin = row.original.lastLoginAt;
                if (!lastLogin) {
                    return <span className={styles['neverText']}>Nunca</span>;
                }
                const date = new Date(lastLogin);
                const now = new Date();
                const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));

                let timeAgo: string;
                if (diffDays === 0) {
                    timeAgo = 'Hoy';
                } else if (diffDays === 1) {
                    timeAgo = 'Ayer';
                } else if (diffDays < 7) {
                    timeAgo = `Hace ${diffDays} días`;
                } else {
                    timeAgo = date.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
                }

                return <span className={styles['timeAgo']}>{timeAgo}</span>;
            },
        },
        {
            id: 'actions',
            header: 'Acciones',
            cell: ({ row }) => {
                const user = row.original;
                const isSelf = user.id === currentUserId;
                const canModify = isSelf || canModifyUser(currentUserRole, user.role, isSelf);

                return (
                    <div className={styles['rowActions']}>
                        {canEdit && canModify && user.isActive && user.role !== 'VIEWER' && (
                            <Button
                                as={Link}
                                href={`/dashboard/technicians/${user.id}/availability`}
                                variant="ghost"
                                size="sm"
                            >
                                Disponibilidad
                            </Button>
                        )}
                        {canEdit && canModify && (
                            <Button as={Link} href={`/dashboard/users/${user.id}/edit`} variant="ghost" size="sm">
                                Editar
                            </Button>
                        )}
                        {canDelete && !isSelf && canModify && (
                            <DeleteUserButton
                                userId={user.id}
                                userName={getDisplayName(user)}
                                isActive={user.isActive}
                            />
                        )}
                    </div>
                );
            },
        },
    ];

    const inactiveCount = data.filter(u => !u.isActive).length;

    return (
        <div className={styles['tableSection']}>
            {/* Filters */}
            <div className={styles['filterBar']}>
                <div className={styles['filterGroup']}>
                    <span className={styles['filterCount']}>
                        {filteredData.length} usuario{filteredData.length !== 1 ? 's' : ''}
                    </span>
                    {inactiveCount > 0 && (
                        <label className={styles['filterCheckbox']}>
                            <input
                                type="checkbox"
                                checked={showInactive}
                                onChange={(e) => setParams({ inactive: e.target.checked ? 'true' : null, page: null })}
                                className={styles['checkboxInput']}
                            />
                            <span>
                                Mostrar inactivos ({inactiveCount})
                            </span>
                        </label>
                    )}
                </div>
            </div>

            {/* Data Table */}
            <DataTable
                columns={columns}
                data={paginatedUsers}
                sorting={sorting}
                onSortingChange={onSortingChange}
            />

            {pagination.totalPages > 1 && (
                <PaginationControls
                    currentPage={pagination.currentPage}
                    totalPages={pagination.totalPages}
                    hasNextPage={pagination.hasNextPage}
                    hasPrevPage={pagination.hasPrevPage}
                    totalItems={serverPagination ? serverPagination.totalItems : filteredData.length}
                />
            )}
        </div>
    );
}
