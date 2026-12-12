'use client';

import React, { useId } from 'react';
import styles from './Switch.module.css';

export interface SwitchProps {
  id?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
  name?: string;
  ariaLabel?: string;
  className?: string;
}

export function Switch({
  id,
  checked,
  onChange,
  label,
  description,
  disabled = false,
  name,
  ariaLabel,
  className = '',
}: SwitchProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const labelId = label ? `${controlId}-label` : undefined;
  const descriptionId = description ? `${controlId}-desc` : undefined;

  return (
    <div
      className={`${styles['wrapper']} ${disabled ? styles['disabled'] : ''} ${className}`.trim()}
    >
      {name && <input type="hidden" name={name} value={checked ? 'true' : 'false'} />}
      <button
        id={controlId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={!label ? ariaLabel : undefined}
        aria-labelledby={labelId}
        aria-describedby={descriptionId}
        disabled={disabled}
        onClick={() => !disabled && onChange(!checked)}
        className={`${styles['track']} ${checked ? styles['trackChecked'] : ''}`.trim()}
      >
        <span
          className={`${styles['thumb']} ${checked ? styles['thumbChecked'] : ''}`.trim()}
          aria-hidden="true"
        />
      </button>

      {(label || description) && (
        <div
          className={styles['textGroup']}
          onClick={() => !disabled && onChange(!checked)}
        >
          {label && (
            <span id={labelId} className={styles['label']}>
              {label}
            </span>
          )}
          {description && (
            <span id={descriptionId} className={styles['description']}>
              {description}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export default Switch;
