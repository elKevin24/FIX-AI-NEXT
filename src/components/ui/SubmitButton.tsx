'use client';

import React from 'react';
import { useFormStatus } from 'react-dom';
import { Button, type ButtonProps } from './Button';

export interface SubmitButtonProps extends Omit<ButtonProps, 'type' | 'as'> {
  pendingText?: string;
}

/**
 * Botón de envío conectado a `useFormStatus()` para evitar doble envío en formularios con Server Actions.
 */
export function SubmitButton({
  children,
  pendingText,
  disabled,
  isLoading,
  ...props
}: SubmitButtonProps) {
  const { pending } = useFormStatus();
  const isBusy = pending || Boolean(isLoading);

  return (
    <Button
      type="submit"
      disabled={Boolean(disabled) || isBusy}
      isLoading={isBusy}
      {...props}
    >
      {pending && pendingText ? pendingText : children}
    </Button>
  );
}
