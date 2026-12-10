import React from 'react';
import styles from './EmptyState.module.css';

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  className = '',
}: EmptyStateProps) {
  return (
    <section
      className={`${styles['container']} ${className}`.trim()}
      aria-live="polite"
    >
      {icon && (
        <div className={styles['iconBox']} aria-hidden="true">
          {icon}
        </div>
      )}
      <h2 className={styles['title']}>{title}</h2>
      <p className={styles['description']}>{description}</p>
      {action && <div className={styles['action']}>{action}</div>}
    </section>
  );
}

export default EmptyState;
