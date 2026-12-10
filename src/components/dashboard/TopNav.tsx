'use client';

import Link from 'next/link';
import { KeyRound } from 'lucide-react';
import NotificationBell from './NotificationBell';
import LocaleSwitcher from '@/components/ui/LocaleSwitcher';
import { useLocale } from '@/contexts/LocaleContext';
import styles from './TopNav.module.css';

export default function TopNav() {
    const { t } = useLocale();
    return (
        <header className={styles['topNav']}>
            <div className={styles['rightSection']}>
                <LocaleSwitcher />
                <Link
                    href="/dashboard/profile/change-password"
                    aria-label={t('nav.changePassword')}
                    title={t('nav.changePassword')}
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '2.25rem',
                        height: '2.25rem',
                        borderRadius: 'var(--radius-full, 9999px)',
                        color: 'var(--color-text-secondary)',
                        border: '1px solid var(--color-border-light)',
                        background: 'var(--color-surface)',
                    }}
                >
                    <KeyRound size={18} aria-hidden="true" />
                </Link>
                <NotificationBell />
            </div>
        </header>
    );
}
