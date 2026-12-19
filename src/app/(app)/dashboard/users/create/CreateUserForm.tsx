'use client';

import { useActionState, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/contexts/ToastContext';
import { Input, Select, Button, Alert } from '@/components/ui';
import type { SelectOption } from '@/components/ui';
import styles from '@/components/ui/Form.module.css';
import { createUser } from '@/lib/actions/user-actions';
import { PASSWORD_POLICY } from '@/lib/password-policy';
import { SPECIALIZATION_VALUES } from '@/lib/schemas';
import { ROLE_LABELS, ROLE_DESCRIPTIONS, getSelectableRoles } from '@/lib/auth-utils';
import type { UserRole } from '@prisma/client';

interface CreateUserFormProps {
  currentUserRole?: UserRole;
}

export default function CreateUserForm({ currentUserRole = 'ADMIN' }: CreateUserFormProps) {
  const router = useRouter();
  const { addToast } = useToast();
  const [state, formAction, isPending] = useActionState(createUser, {
    success: false,
    message: '',
  });

  const [generatePassword, setGeneratePassword] = useState(true);
  const [password, setPassword] = useState('');

  // Build role options based on current user's role
  const roleOptions: SelectOption[] = getSelectableRoles().map((role) => ({
    value: role,
    label: ROLE_LABELS[role],
  }));

  useEffect(() => {
    if (state.success) {
      // Show temporary password if generated
      if (state.data?.['temporaryPassword']) {
        addToast(`Contraseña temporal: ${state.data['temporaryPassword']}`, 'SUCCESS', 'Usuario creado exitosamente');
      }
      router.push('/dashboard/users');
      router.refresh();
    }
  }, [state.success, state.data, router, addToast]);

  return (
    <form action={formAction}>
      {state.message && !state.success && (
        <Alert variant="error">
          {state.message}
        </Alert>
      )}

      <div className={styles['formRow']}>
        <Input
          label="Nombre"
          name="firstName"
          type="text"
          placeholder="Juan"
          required
          error={state.errors?.['firstName']?.[0]}
        />

        <Input
          label="Apellido"
          name="lastName"
          type="text"
          placeholder="Pérez"
          required
          error={state.errors?.['lastName']?.[0]}
        />
      </div>

      <Input
        label="Correo Electrónico"
        name="email"
        type="email"
        placeholder="juan.perez@ejemplo.com"
        helper="El usuario iniciará sesión con este correo"
        required
        error={state.errors?.['email']?.[0]}
      />

      <div className={styles['checkboxGroup']}>
        <label className={styles['checkboxLabel']}>
          <input
            type="checkbox"
            checked={generatePassword}
            onChange={(e) => setGeneratePassword(e.target.checked)}
            className={styles['checkboxInput']}
          />
          <span>Generar contraseña temporal automáticamente</span>
        </label>
        <p className={styles['checkboxHelper']}>
          El usuario deberá cambiar la contraseña en su primer inicio de sesión
        </p>
      </div>

      {!generatePassword && (
        <div>
          <Input
            label="Contraseña"
            name="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Mínimo 8 caracteres"
            error={state.errors?.['password']?.[0]}
          />
          <div className={styles['infoCard']}>
            <p className={styles['infoCardTitle']}>Requisitos de contraseña:</p>
            <ul className={styles['requirementsList']}>
              <li>Mínimo {PASSWORD_POLICY.minLength} caracteres</li>
              <li>Al menos una mayúscula</li>
              <li>Al menos una minúscula</li>
              <li>Al menos un número</li>
              <li>Al menos un carácter especial (!@#$%^&*...)</li>
            </ul>
          </div>
        </div>
      )}

      <Select
        label="Rol"
        name="role"
        defaultValue="TECHNICIAN"
        options={roleOptions}
        helper="Define los permisos del usuario"
      />

      <fieldset className={styles['checkboxGroup']} style={{ border: 'none', padding: 0, margin: 0 }}>
        <legend className={styles['checkboxLabel']} style={{ fontWeight: 600, marginBottom: '0.5rem' }}>
          Especializaciones (solo aplica al rol Técnico)
        </legend>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
          {SPECIALIZATION_VALUES.map((spec) => (
            <label key={spec} className={styles['checkboxLabel']}>
              <input
                type="checkbox"
                name="specializations"
                value={spec}
                className={styles['checkboxInput']}
              />
              <span>{spec}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className={styles['infoCard']}>
        <p className={styles['infoCardTitle']}>Descripción de roles:</p>
        <ul className={styles['requirementsList']}>
          {getSelectableRoles().map((role) => (
            <li key={role}>
              <strong>{ROLE_LABELS[role]}:</strong> {ROLE_DESCRIPTIONS[role]}
            </li>
          ))}
        </ul>
      </div>

      <div className={styles['actions']}>
        <Button
          type="button"
          variant="secondary"
          onClick={() => router.back()}
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          variant="primary"
          disabled={isPending}
          isLoading={isPending}
        >
          Crear Usuario
        </Button>
      </div>
    </form>
  );
}
