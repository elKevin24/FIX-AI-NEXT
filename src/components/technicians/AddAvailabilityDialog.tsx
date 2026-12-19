'use client';

import React, { useActionState, useEffect, useRef } from 'react';
import { createUnavailability } from '@/lib/actions/technician-actions';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import styles from './AddAvailabilityDialog.module.css';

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
      <form id="add-availability-form" action={action} className={styles['form']}>
        <input type="hidden" name="userId" value={userId} />

        <div className={styles['fieldGroup']}>
            <label htmlFor="reason" className={styles['label']}>Motivo *</label>
            <select name="reason" id="reason" className={styles['select']} required defaultValue="">
                <option value="" disabled>Seleccione un motivo...</option>
                {REASON_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
            </select>
        </div>

        <div className={styles['dateGrid']}>
            <div className={styles['fieldGroup']}>
                <label htmlFor="startDate" className={styles['label']}>Desde *</label>
                <input type="date" name="startDate" id="startDate" className={styles['input']} required />
            </div>
            <div className={styles['fieldGroup']}>
                <label htmlFor="endDate" className={styles['label']}>Hasta *</label>
                <input type="date" name="endDate" id="endDate" className={styles['input']} required />
            </div>
        </div>

        <div className={styles['fieldGroup']}>
            <label htmlFor="notes" className={styles['label']}>Notas adicionales</label>
            <textarea name="notes" id="notes" className={styles['textarea']} placeholder="Detalles opcionales..."></textarea>
        </div>

        {state?.message && !state.success && (
          <div role="alert" className={styles['errorBox']}>
            {state.message}
            {state.errors && (
                <ul className={styles['errorList']}>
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
