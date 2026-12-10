'use client';

import React, { useState, useTransition } from 'react';
import { toggleTechnicianSpecialization } from '@/lib/technician-actions';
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
  const [selected, setSelected] = useState<Set<Specialization>>(
    () => new Set(activeSpecializations)
  );
  const [isPending, startTransition] = useTransition();

  const handleToggle = (spec: Specialization) => {
    if (!canEdit || isPending) return;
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
