'use client';

import { useActionState, useState, useEffect, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { updateUser, deleteUser } from '@/lib/actions/user-actions';
import { toggleTechnicianSpecialization } from '@/lib/actions/technician-actions';
import { SPECIALIZATION_VALUES } from '@/lib/schemas';
import { useToast } from '@/contexts/ToastContext';
import { useLocale } from '@/contexts/LocaleContext';
import PageHeader from '@/components/PageHeader';
import { Card, CardHeader, CardTitle, CardDescription, CardBody, Button, Input, Select, Alert } from '@/components/ui';
import Link from 'next/link';
import { ArrowLeft, User, AlertTriangle, Trash2, Wrench } from 'lucide-react';
import formStyles from '@/components/ui/Form.module.css';
import { ROLE_LABELS, getSelectableRoles } from '@/lib/auth-utils';
import { PASSWORD_POLICY } from '@/lib/password-policy';
import type { UserRole, Specialization } from '@prisma/client';

interface UserData {
    id: string;
    firstName?: string | null;
    lastName?: string | null;
    name: string | null;
    email: string;
    role: UserRole;
    tenantId: string;
    tenant: {
        name: string;
    };
    specializations?: Specialization[];
}

interface Props {
    user: UserData;
    currentUserId: string;
    isSuperAdmin: boolean;
}

export default function EditUserForm({ user, currentUserId, isSuperAdmin }: Props) {
    const router = useRouter();
    const { addToast } = useToast();
    const [updateState, updateAction, isUpdating] = useActionState(updateUser, { success: false, message: '' });
    const [deleteState, deleteAction, isDeleting] = useActionState(deleteUser, { success: false, message: '' });
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [passwordValue, setPasswordValue] = useState('');
    const [confirmPasswordValue, setConfirmPasswordValue] = useState('');
    const passwordMismatch =
        (passwordValue.length > 0 || confirmPasswordValue.length > 0) && passwordValue !== confirmPasswordValue;

    const isCurrentUser = user.id === currentUserId;
    const hasExplicitSplit = Boolean(user.firstName || user.lastName);
    const nameParts = (user.name || '').trim().split(/\s+/).filter(Boolean);
    const initialFirstName = hasExplicitSplit ? (user.firstName ?? '') : (nameParts[0] ?? '');
    const initialLastName = hasExplicitSplit ? (user.lastName ?? '') : nameParts.slice(1).join(' ');

    const roleOptions = getSelectableRoles().map((role) => ({
        value: role,
        label: ROLE_LABELS[role] || role,
    }));

    useEffect(() => {
        if (updateState?.success) {
            addToast('Usuario actualizado exitosamente', 'SUCCESS');
            router.push('/dashboard/users');
            router.refresh();
        }
    }, [updateState?.success, router, addToast]);

    useEffect(() => {
        if (deleteState?.success) {
            addToast('Usuario eliminado exitosamente', 'SUCCESS');
            router.push('/dashboard/users');
            router.refresh();
        }
    }, [deleteState?.success, router, addToast]);

    return (
        <div style={{ maxWidth: '680px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <PageHeader
                title="Editar Usuario"
                subtitle={`Usuario: ${user.name || user.email}`}
                actions={
                    <Button as={Link} href="/dashboard/users" variant="secondary" size="sm" leftIcon={<ArrowLeft size={16} aria-hidden="true" />}>
                        Volver a Usuarios
                    </Button>
                }
            />

            {isSuperAdmin && (
                <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '0.25rem 0.75rem',
                    background: 'var(--color-primary-50)',
                    border: '1px solid var(--color-primary-200)',
                    borderRadius: 'var(--radius-full, 9999px)',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    color: 'var(--color-primary-700)',
                    width: 'fit-content'
                }}>
                    Tenant: {user.tenant.name}
                </div>
            )}

            <Card>
                <CardHeader>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div style={{
                            width: '2.25rem',
                            height: '2.25rem',
                            borderRadius: 'var(--radius-lg, 0.75rem)',
                            background: 'var(--color-primary-50)',
                            border: '1px solid var(--color-primary-200)',
                            color: 'var(--color-primary-600)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0
                        }}>
                            <User size={18} aria-hidden="true" />
                        </div>
                        <div>
                            <CardTitle>Información del Usuario</CardTitle>
                            <CardDescription>Actualiza el nombre, correo electrónico, rol o restablece la contraseña</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardBody>
                    <form action={updateAction} className={formStyles['form']}>
                        <input type="hidden" name="userId" value={user.id} />

                        <div className={formStyles['formRow']}>
                            <Input
                                id="firstName"
                                name="firstName"
                                label="Nombre *"
                                type="text"
                                required
                                defaultValue={initialFirstName}
                                placeholder="Ej: Juan"
                                error={updateState?.errors?.['firstName']?.[0]}
                            />

                            <Input
                                id="lastName"
                                name="lastName"
                                label="Apellido"
                                type="text"
                                defaultValue={initialLastName}
                                placeholder="Ej: Pérez"
                                error={updateState?.errors?.['lastName']?.[0]}
                            />
                        </div>

                        <Input
                            id="email"
                            name="email"
                            label="Correo Electrónico *"
                            type="email"
                            required
                            defaultValue={user.email}
                            placeholder="usuario@ejemplo.com"
                            error={updateState?.errors?.['email']?.[0]}
                        />

                        <Input
                            id="password"
                            name="password"
                            label="Nueva Contraseña (opcional)"
                            type="password"
                            minLength={PASSWORD_POLICY.minLength}
                            value={passwordValue}
                            onChange={(e) => setPasswordValue(e.target.value)}
                            placeholder="Dejar vacío para mantener la actual"
                            helper={`Solo completa este campo para cambiar la contraseña (mín. ${PASSWORD_POLICY.minLength} caracteres, mayúscula, minúscula, número y símbolo)`}
                            error={updateState?.errors?.['password']?.[0]}
                        />

                        <Input
                            id="confirmPassword"
                            name="confirmPassword"
                            label="Confirmar Nueva Contraseña"
                            type="password"
                            minLength={PASSWORD_POLICY.minLength}
                            value={confirmPasswordValue}
                            onChange={(e) => setConfirmPasswordValue(e.target.value)}
                            placeholder="Repite la nueva contraseña"
                            error={passwordMismatch ? 'Las contraseñas no coinciden' : undefined}
                            helper="Debe coincidir con la nueva contraseña"
                        />

                        <Select
                            id="role"
                            name="role"
                            label="Rol en el Sistema"
                            defaultValue={user.role}
                            options={roleOptions}
                            disabled={isCurrentUser}
                            helper={isCurrentUser ? 'No puedes modificar tu propio rol de acceso' : 'Define el nivel de permisos en la plataforma'}
                            error={updateState?.errors?.['role']?.[0]}
                        />

                        {updateState?.message && !updateState.success && (
                            <Alert variant="error">
                                {updateState.message}
                            </Alert>
                        )}

                        <div className={formStyles['actions']}>
                            <Button
                                as={Link}
                                href="/dashboard/users"
                                variant="secondary"
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                variant="primary"
                                isLoading={isUpdating}
                                disabled={isUpdating || passwordMismatch}
                            >
                                Guardar Cambios
                            </Button>
                        </div>
                    </form>
                </CardBody>
            </Card>

            {/* Technician specializations (issue 108) */}
            {user.role === 'TECHNICIAN' && (
                <SpecializationsEditor
                    userId={user.id}
                    initial={user.specializations ?? []}
                />
            )}

            {/* Delete Section */}
            {!isCurrentUser && (
                <Card style={{ borderColor: 'rgba(239, 68, 68, 0.3)' }}>
                    <CardHeader>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <div style={{
                                width: '2rem',
                                height: '2rem',
                                borderRadius: 'var(--radius-md, 0.5rem)',
                                background: 'rgba(239, 68, 68, 0.1)',
                                border: '1px solid rgba(239, 68, 68, 0.25)',
                                color: 'var(--color-error-600)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0
                            }}>
                                <AlertTriangle size={16} aria-hidden="true" />
                            </div>
                            <div>
                                <CardTitle style={{ color: 'var(--color-error-600)', fontSize: '1rem' }}>Zona de Peligro</CardTitle>
                                <CardDescription>Eliminar permanentemente este usuario</CardDescription>
                            </div>
                        </div>
                    </CardHeader>
                    <CardBody>
                        {!showDeleteConfirm ? (
                            <Button
                                type="button"
                                onClick={() => setShowDeleteConfirm(true)}
                                variant="danger"
                                size="sm"
                                leftIcon={<Trash2 size={15} aria-hidden="true" />}
                            >
                                Eliminar Usuario
                            </Button>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                <p style={{ color: 'var(--color-error-600)', fontSize: '0.875rem', margin: 0 }}>
                                    ¿Estás seguro de que deseas eliminar a <strong>{user.name || user.email}</strong>? Esta acción no se puede deshacer.
                                </p>

                                <form action={deleteAction} style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                                    <input type="hidden" name="userId" value={user.id} />

                                    {deleteState?.message && !deleteState.success && (
                                        <Alert variant="error">{deleteState.message}</Alert>
                                    )}

                                    <Button
                                        type="submit"
                                        variant="danger"
                                        size="sm"
                                        isLoading={isDeleting}
                                    >
                                        Sí, Eliminar Usuario
                                    </Button>
                                    <Button
                                        type="button"
                                        onClick={() => setShowDeleteConfirm(false)}
                                        variant="secondary"
                                        size="sm"
                                    >
                                        Cancelar
                                    </Button>
                                </form>
                            </div>
                        )}
                    </CardBody>
                </Card>
            )}
        </div>
    );
}

function SpecializationsEditor({ userId, initial }: { userId: string; initial: Specialization[] }) {
    const { addToast } = useToast();
    const { t } = useLocale();
    const [selected, setSelected] = useState<Set<Specialization>>(() => new Set(initial));
    const [isPending, startTransition] = useTransition();

    const handleToggle = (spec: Specialization) => {
        if (isPending) return;
        startTransition(async () => {
            const res = await toggleTechnicianSpecialization(userId, spec);
            if (res.success) {
                setSelected((prev) => {
                    const next = new Set(prev);
                    if (next.has(spec)) {
                        next.delete(spec);
                    } else {
                        next.add(spec);
                    }
                    return next;
                });
                addToast(res.message || 'Especialización actualizada', 'SUCCESS');
            } else {
                addToast(res.message || 'No se pudo actualizar la especialización', 'ERROR');
            }
        });
    };

    return (
        <Card>
            <CardHeader>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{
                        width: '2rem',
                        height: '2rem',
                        borderRadius: 'var(--radius-md, 0.5rem)',
                        background: 'var(--color-primary-50)',
                        border: '1px solid var(--color-primary-200)',
                        color: 'var(--color-primary-600)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                    }}>
                        <Wrench size={16} aria-hidden="true" />
                    </div>
                    <div>
                        <CardTitle>Especializaciones ({selected.size})</CardTitle>
                        <CardDescription>Áreas técnicas que domina este técnico; se usan para asignar tickets del pool</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardBody>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                    {SPECIALIZATION_VALUES.map((spec) => {
                        const isActive = selected.has(spec);
                        return (
                            <Button
                                key={spec}
                                type="button"
                                size="sm"
                                variant={isActive ? 'primary' : 'secondary'}
                                aria-pressed={isActive}
                                disabled={isPending}
                                onClick={() => handleToggle(spec)}
                            >
                                {isActive ? '✓ ' : '+ '}
                                {t(`tech.spec.${spec}`)}
                            </Button>
                        );
                    })}
                </div>
            </CardBody>
        </Card>
    );
}