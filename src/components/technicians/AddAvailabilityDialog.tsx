'use client';

import React, { useActionState, useEffect, useRef } from 'react';
import { createUnavailability } from '@/lib/technician-actions';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';

const styles = {
    form: { display: 'flex', flexDirection: 'column' as const, gap: '1rem' },
    fieldGroup: { display: 'flex', flexDirection: 'column' as const, gap: '0.5rem' },
    label: { fontWeight: 600, fontSize: '0.875rem', color: 'var(--color-text-primary)' },
    input: {
        padding: '0.75rem',
        border: '1px solid var(--color-border-medium)',
        borderRadius: 'var(--radius-base, 0.5rem)',
        backgroundColor: 'var(--color-surface)',
        color: 'var(--color-text-primary)',
    },
    select: {
        padding: '0.75rem',
        border: '1px solid var(--color-border-medium)',
        borderRadius: 'var(--radius-base, 0.5rem)',
        backgroundColor: 'var(--color-surface)',
        color: 'var(--color-text-primary)',
    },
    textarea: {
        padding: '0.75rem',
        border: '1px solid var(--color-border-medium)',
        borderRadius: 'var(--radius-base, 0.5rem)',
        backgroundColor: 'var(--color-surface)',
        color: 'var(--color-text-primary)',
        minHeight: '80px',
    },
    errorBox: {
        backgroundColor: 'var(--color-error-50, #fef2f2)',
        color: 'var(--color-error-700, #b91c1c)',
        padding: '0.75rem',
        borderRadius: 'var(--radius-base, 0.5rem)',
        fontSize: '0.875rem',
    },
};

interface AddAvailabilityDialogProps {
  userId: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

const REASON_OPTIONS = [
    { value: 'ON_VACATION', label: 'Vacaciones' },
    { value: 'SICK_LEAVE', label: 'Enfermedad' },
    { value: 'ON_LEAVE', label: 'Permiso Personal' },
    { value: 'IN_TRAINING', label: 'Capacitación' },
    { value: 'UNAVAILABLE', label: 'No Disponible (Otro)' },
];

export function AddAvailabilityDialog({ userId, isOpen, onClose, onSuccess }: AddAvailabilityDialogProps) {
  const [state, action, isPending] = useActionState(createUnavailability, null);
  const lastHandledStateRef = useRef<typeof state>(null);

  // Close only once per new successful submission so reopening never auto-closes
  useEffect(() => {
    if (state?.success && state !== lastHandledStateRef.current) {
      lastHandledStateRef.current = state;
      onSuccess?.();
      onClose();
    }
  }, [state, onClose, onSuccess]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Registrar Ausencia"
      size="md"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={isPending}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            type="submit"
            form="add-availability-form"
            isLoading={isPending}
          >
            Guardar
          </Button>
        </>
      }
    >
      <form id="add-availability-form" action={action} style={styles['form']}>
        <input type="hidden" name="userId" value={userId} />

        <div style={styles['fieldGroup']}>
            <label htmlFor="reason" style={styles['label']}>Motivo *</label>
            <select name="reason" id="reason" style={styles['select']} required defaultValue="">
                <option value="" disabled>Seleccione un motivo...</option>
                {REASON_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
            </select>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div style={styles['fieldGroup']}>
                <label htmlFor="startDate" style={styles['label']}>Desde *</label>
                <input type="date" name="startDate" id="startDate" style={styles['input']} required />
            </div>
            <div style={styles['fieldGroup']}>
                <label htmlFor="endDate" style={styles['label']}>Hasta *</label>
                <input type="date" name="endDate" id="endDate" style={styles['input']} required />
            </div>
        </div>

        <div style={styles['fieldGroup']}>
            <label htmlFor="notes" style={styles['label']}>Notas adicionales</label>
            <textarea name="notes" id="notes" style={styles['textarea']} placeholder="Detalles opcionales..."></textarea>
        </div>

        {state?.message && !state.success && (
          <div role="alert" style={styles['errorBox']}>
            {state.message}
            {state.errors && (
                <ul style={{ marginTop: '0.5rem', paddingLeft: '1rem' }}>
                    {Object.values(state.errors).flat().map((err, i) => (
                        <li key={i}>{String(err)}</li>
                    ))}
                </ul>
            )}
          </div>
        )}
      </form>
    </Modal>
  );
}
