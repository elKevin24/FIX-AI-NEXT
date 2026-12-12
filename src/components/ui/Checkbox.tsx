'use client';

import React, { useEffect, useId, useRef } from 'react';
import { Check, Minus } from 'lucide-react';
import styles from './Checkbox.module.css';

export interface CheckboxProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: React.ReactNode;
  description?: React.ReactNode;
  error?: string;
  indeterminate?: boolean;
}

export function Checkbox({
  id,
  label,
  description,
  error,
  indeterminate = false,
  disabled = false,
  className = '',
  checked,
  ...rest
}: CheckboxProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const descriptionId = description ? `${inputId}-desc` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = indeterminate;
    }
  }, [indeterminate]);

  const describedBy = [descriptionId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`${styles['container']} ${className}`.trim()}>
      <label
        htmlFor={inputId}
        className={`${styles['labelRow']} ${disabled ? styles['disabled'] : ''}`.trim()}
      >
        <span className={styles['controlWrap']}>
          <input
            ref={inputRef}
            id={inputId}
            type="checkbox"
            checked={checked}
            disabled={disabled}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            className={styles['nativeInput']}
            {...rest}
          />
          <span
            className={`${styles['box']} ${error ? styles['boxError'] : ''}`.trim()}
            aria-hidden="true"
          >
            {indeterminate ? (
              <Minus size={14} strokeWidth={2.75} className={styles['icon']} />
            ) : (
              <Check size={14} strokeWidth={2.75} className={styles['icon']} />
            )}
          </span>
        </span>

        {(label || description) && (
          <span className={styles['textGroup']}>
            {label && <span className={styles['labelText']}>{label}</span>}
            {description && (
              <span id={descriptionId} className={styles['description']}>
                {description}
              </span>
            )}
          </span>
        )}
      </label>

      {error && (
        <span id={errorId} role="alert" className={styles['errorText']}>
          {error}
        </span>
      )}
    </div>
  );
}

export default Checkbox;
