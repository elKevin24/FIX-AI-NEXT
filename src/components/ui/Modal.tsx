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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Use refs for onClose to avoid recreating the effect on every render
  onCloseRef.current = onClose;

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !dialog) return;

    previouslyFocusedRef.current = document.activeElement as HTMLElement | null;

    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else {
      dialog.setAttribute('open', '');
    }

    const panel = panelRef.current;
    const focusables = panel ? getFocusableElements(panel) : [];
    (focusables[0] ?? panel)?.focus();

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

      if (event.key !== 'Tab' || !panel) return;

      const items = getFocusableElements(panel);
      if (items.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }

      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      if (!firstEl || !lastEl) {
        event.preventDefault();
        panel.focus();
        return;
      }

      if (event.shiftKey) {
        if (document.activeElement === firstEl || !panel.contains(document.activeElement)) {
          event.preventDefault();
          lastEl.focus();
        }
      } else if (document.activeElement === lastEl || !panel.contains(document.activeElement)) {
        event.preventDefault();
        firstEl.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
      if (typeof dialog.close === 'function') {
        if (dialog.open) dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
      previouslyFocusedRef.current?.focus();
      previouslyFocusedRef.current = null;
    };
  }, [isOpen]);

  const handleDialogCancel = (event: React.SyntheticEvent<HTMLDialogElement>) => {
    event.preventDefault();
    onCloseRef.current();
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (closeOnOutsideClick && e.target === dialogRef.current) {
      onCloseRef.current();
    }
  };

  if (!isOpen) return null;
  if (typeof document === 'undefined') return null;

  const modalContent = (
    <dialog
      ref={dialogRef}
      className={`${styles['dialog']} ${styles[size]}`}
      aria-labelledby={titleId}
      aria-modal="true"
      onCancel={handleDialogCancel}
      onClick={handleBackdropClick}
    >
      <div className={styles['modal']} ref={panelRef} tabIndex={-1}>
        <div className={styles['header']}>
          <h2 id={titleId} className={styles['title']}>{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className={styles['closeButton']}
            aria-label="Cerrar modal"
          >
            <X size={20} aria-hidden="true" />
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
    </dialog>
  );

  return createPortal(modalContent, document.body);
}
