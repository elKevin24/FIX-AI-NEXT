'use client';

import React, { useTransition } from 'react';
import { revokeUserSession } from '@/lib/actions/audit-actions';
import { useLocale } from '@/contexts/LocaleContext';
import styles from './audit-logs.module.css';

interface SessionItem {
  id: string;
  userId: string;
  userName: string;
  userRole: string;
  ipAddress: string;
  lastActivityAt: string;
  status: string;
}

interface PresenceItem {
  id: string;
  userId: string;
  userName: string;
  status: string;
  currentRoute: string;
  lastSeenAt: string;
}

interface ActiveSessionsSectionProps {
  sessions: SessionItem[];
  presence: PresenceItem[];
  canRevoke: boolean;
}

export default function ActiveSessionsSection({
  sessions,
  presence,
  canRevoke,
}: ActiveSessionsSectionProps) {
  const { t } = useLocale();
  const [isPending, startTransition] = useTransition();

  const handleRevoke = (sessionId: string) => {
    startTransition(async () => {
      await revokeUserSession(sessionId);
    });
  };

  return (
    <div className={styles['presenceGrid']}>
      <section className={styles['miniCard']} aria-labelledby="presence-title">
        <div className={styles['miniCardHeader']}>
          <h2 id="presence-title" className={styles['miniCardTitle']}>
            {t('audit.presenceTitle')} ({presence.length})
          </h2>
        </div>
        <div className={styles['chipList']}>
          {presence.length === 0 ? (
            <span className={styles['mutedNote']}>
              {t('audit.presenceEmpty')}
            </span>
          ) : (
            presence.map((p) => (
              <div key={p.id} className={styles['presenceChip']}>
                <span className={styles['onlineDot']} aria-hidden="true" />
                <strong>{p.userName}</strong>
                <span className={styles['routeBadge']}>{p.currentRoute}</span>
              </div>
            ))
          )}
        </div>
      </section>

      <section className={styles['miniCard']} aria-labelledby="sessions-title">
        <div className={styles['miniCardHeader']}>
          <h2 id="sessions-title" className={styles['miniCardTitle']}>
            {t('audit.sessionsTitle')} ({sessions.length})
          </h2>
        </div>
        <div className={styles['chipList']}>
          {sessions.length === 0 ? (
            <span className={styles['mutedNote']}>
              {t('audit.sessionsEmpty')}
            </span>
          ) : (
            sessions.map((s) => (
              <div key={s.id} className={styles['sessionChip']}>
                <div>
                  <strong>{s.userName}</strong>{' '}
                  <span className={styles['routeBadge']}>{s.ipAddress}</span>
                </div>
                {canRevoke && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleRevoke(s.id)}
                    className={styles['revokeBtn']}
                  >
                    {t('audit.revokeBtn')}
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
