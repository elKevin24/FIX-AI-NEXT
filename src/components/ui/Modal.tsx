'use client';

import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import styles from './Modal.module.css';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  closeOnOutsideClick?: boolean;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetWidth > 0 || el.offsetHeight > 0 || el === document.activeElement
  );
}

export function Modal({
  isOpen,
  onClose,
  title,
  children,
  footer,
  size = 'md',
  closeOnOutsideClick = true,
}: ModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();

  // Use refs for onClose to avoid recreating the effect on every render
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    // Guardar el elemento que abrió el modal para devolverle el foco al cerrar
    previouslyFocusedRef.current = document.activeElement as HTMLElement | null;

    // Enfocar el primer elemento enfocable (o el propio diálogo)
    const focusables = modalRef.current ? getFocusableElements(modalRef.current) : [];
    (focusables[0] ?? modalRef.current)?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
        return;
      }

      // Space key on a button triggers click; prevent accidental modal close
      // when focus is inside the modal (except on actual interactive elements)
      if (event.key === ' ') {
        const target = event.target as HTMLElement;
        const container = modalRef.current;
        if (container && container.contains(target)) {
          // Allow Space on buttons/inputs (they handle their own click)
          const isInteractive = target.matches('button, input, select, textarea, a[href]');
          if (!isInteractive) {
            event.preventDefault();
          }
        }
        return;
      }

      if (event.key !== 'Tab') return;

      // Focus trap: el ciclo de Tab nunca sale del diálogo
      const container = modalRef.current;
      if (!container) return;

      const items = getFocusableElements(container);
      if (items.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }

      const firstEl = items[0];
      const lastEl = items[items.length - 1];

      if (!firstEl || !lastEl) {
        event.preventDefault();
        container.focus();
        return;
      }

      if (event.shiftKey) {
        if (document.activeElement === firstEl || !container.contains(document.activeElement)) {
          event.preventDefault();
          lastEl.focus();
        }
      } else {
        if (document.activeElement === lastEl || !container.contains(document.activeElement)) {
          event.preventDefault();
          firstEl.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    // Lock scroll on body
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
      // Devolver el foco al elemento disparador al cerrar (Escape, cancelar o click fuera)
      previouslyFocusedRef.current?.focus();
      previouslyFocusedRef.current = null;
    };
  }, [isOpen]);

  // Handle outside click
  const handleBackdropClick = (e: React.MouseEvent) => {
    if (closeOnOutsideClick && modalRef.current && !modalRef.current.contains(e.target as Node)) {
      onClose();
    }
  };

  if (!isOpen) return null;

  const modalContent = (
    <div className={styles['backdrop']} onClick={handleBackdropClick}>
      <div
        className={`${styles['modal']} ${styles[size]}`}
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className={styles['header']}>
          <h2 id={titleId} className={styles['title']}>{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className={styles['closeButton']}
            aria-label="Cerrar modal"
          >
            <X size={20} />
          </button>
        </div>

        <div className={styles['body']}>
          {children}
        </div>

        {footer && (
          <div className={styles['footer']}>
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  // Render to body using portal to ensure it stays on top of everything
  // We need to check if document is defined (for SSR safety)
  if (typeof document === 'undefined') return null;

  return createPortal(modalContent, document.body);
}
