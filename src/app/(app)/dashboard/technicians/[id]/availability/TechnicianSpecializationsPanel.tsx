'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toggleTechnicianSpecialization } from '@/lib/actions/technician-actions';
import { SPECIALIZATION_VALUES } from '@/lib/schemas';
import { useLocale } from '@/contexts/LocaleContext';
import type { Specialization } from '@prisma/client';
import styles from './availability.module.css';

interface TechnicianSpecializationsPanelProps {
  userId: string;
  activeSpecializations: Specialization[];
  canEdit: boolean;
}

export default function TechnicianSpecializationsPanel({
  userId,
  activeSpecializations,
  canEdit,
}: TechnicianSpecializationsPanelProps) {
  const { t } = useLocale();
  const router = useRouter();
  const [selected, setSelected] = useState<Set<Specialization>>(
    () => new Set(activeSpecializations)
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleToggle = (spec: Specialization) => {
    if (!canEdit || isPending) return;
    setErrorMessage(null);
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
        router.refresh();
      } else {
        setErrorMessage(res.message || 'No se pudo actualizar la especialización.');
      }
    });
  };

  return (
    <section
      className={styles['card']}
      aria-labelledby="tech-specializations-heading"
    >
      <div className={styles['cardHeader']}>
        <h2 id="tech-specializations-heading" className={styles['cardTitle']}>
          {t('tech.specializationsTitle')} ({selected.size})
        </h2>
      </div>
      {errorMessage && (
        <p role="alert" style={{ color: 'var(--color-error-700)', fontSize: '0.875rem', margin: '0 0 0.75rem' }}>
          {errorMessage}
        </p>
      )}
      <div className={styles['specsGrid']}>
        {SPECIALIZATION_VALUES.map((spec) => {
          const isActive = selected.has(spec);
          return (
            <button
              key={spec}
              type="button"
              disabled={!canEdit || isPending}
              aria-pressed={isActive}
              onClick={() => handleToggle(spec)}
              className={
                isActive ? styles['specChipActive'] : styles['specChip']
              }
            >
              {isActive ? '✓ ' : '+ '}
              {t(`tech.spec.${spec}`)}
            </button>
          );
        })}
      </div>
    </section>
  );
}
