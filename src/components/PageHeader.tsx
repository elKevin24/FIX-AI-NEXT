import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { PageHeader as UiPageHeader } from '@/components/ui/PageHeader';
import GlobalSearch from './GlobalSearch';
import styles from './PageHeader.module.css';

interface PageHeaderProps {
    title: React.ReactNode;
    subtitle?: React.ReactNode;
    actions?: React.ReactNode;
    search?: boolean;
    superAdmin?: boolean;
}

export default function PageHeader({
    title,
    subtitle,
    actions,
    search,
    superAdmin,
}: PageHeaderProps) {
    const composedActions =
        actions || search || superAdmin ? (
            <>
                {actions}
                {search && (
                    <div className={styles['searchBar']}>
                        <GlobalSearch />
                    </div>
                )}
                {superAdmin && (
                    <span className={styles['superAdminBadge']}>
                        <ShieldCheck size={14} className={styles['superAdminIcon']} aria-hidden="true" />
                        Super Admin
                    </span>
                )}
            </>
        ) : undefined;

    return (
        <UiPageHeader
            variant="compact"
            title={title}
            subtitle={subtitle}
            actions={composedActions}
        />
    );
}