import React from 'react';
import Link from 'next/link';
import styles from './PageHeader.module.css';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export interface PageHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  subtitle?: React.ReactNode;
  meta?: React.ReactNode;
  badge?: React.ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
  variant?: 'default' | 'compact';
  className?: string;
}

export function PageHeader({
  title,
  description,
  subtitle,
  meta,
  badge,
  breadcrumbs,
  actions,
  variant = 'default',
  className = '',
}: PageHeaderProps) {
  const supportingText = description ?? subtitle;
  const isCompact = variant === 'compact';

  return (
    <header
      className={`${styles['header']} ${isCompact ? styles['headerCompact'] : ''} ${className}`.trim()}
    >
      <div className={styles['content']}>
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav className={styles['breadcrumbs']} aria-label="Breadcrumb">
            {breadcrumbs.map((crumb, index) => {
              const isLast = index === breadcrumbs.length - 1;
              return (
                <React.Fragment key={`${crumb.label}-${index}`}>
                  {index > 0 && (
                    <span className={styles['separator']} aria-hidden="true">
                      /
                    </span>
                  )}
                  {crumb.href && !isLast ? (
                    <Link href={crumb.href} className={styles['breadcrumbLink']}>
                      {crumb.label}
                    </Link>
                  ) : (
                    <span
                      className={styles['breadcrumbCurrent']}
                      aria-current={isLast ? 'page' : undefined}
                    >
                      {crumb.label}
                    </span>
                  )}
                </React.Fragment>
              );
            })}
          </nav>
        )}

        <div className={styles['titleRow']}>
          <h1 className={styles['title']}>{title}</h1>
          {meta && <span className={styles['meta']}>{meta}</span>}
          {badge && <span className={styles['badgeSlot']}>{badge}</span>}
        </div>

        {supportingText && (
          typeof supportingText === 'string' ? (
            <p className={styles['description']}>{supportingText}</p>
          ) : (
            <div className={styles['description']}>{supportingText}</div>
          )
        )}
      </div>

      {actions && <div className={styles['actions']}>{actions}</div>}
    </header>
  );
}

export default PageHeader;
