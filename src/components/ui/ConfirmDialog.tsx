'use client';

import React, { useId, useState } from 'react';
import { Modal } from './Modal';
import { Button } from './Button';
import { Textarea } from './Textarea';
import styles from './ConfirmDialog.module.css';

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (inputValue?: string) => void | Promise<void>;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary' | 'warning';
  isLoading?: boolean;
  /** Si se define, muestra un campo de texto obligatorio/opcional (reemplazo accesible de window.prompt) */
  inputLabel?: string;
  inputPlaceholder?: string;
  inputRequired?: boolean;
}

export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  variant = 'danger',
  isLoading = false,
  inputLabel,
  inputPlaceholder,
  inputRequired = false,
}: ConfirmDialogProps) {
  const inputId = useId();
  const [inputValue, setInputValue] = useState('');
  const [prevOpen, setPrevOpen] = useState(isOpen);

  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen);
    if (!isOpen) {
      setInputValue('');
    }
  }

  const trimmedValue = inputValue.trim();
  const isConfirmDisabled = isLoading || (Boolean(inputLabel) && inputRequired && !trimmedValue);

  const handleConfirm = async () => {
    if (isConfirmDisabled) return;
    await onConfirm(inputLabel ? trimmedValue : undefined);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={isLoading}>
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={variant}
            onClick={handleConfirm}
            isLoading={isLoading}
            disabled={isConfirmDisabled}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className={styles['description']}>
        {description}
      </p>

      {inputLabel && (
        <div className={styles['fieldWrapper']}>
          <Textarea
            id={inputId}
            label={inputRequired ? `${inputLabel} *` : inputLabel}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={inputPlaceholder}
            required={inputRequired}
            rows={3}
          />
        </div>
      )}
    </Modal>
  );
}
