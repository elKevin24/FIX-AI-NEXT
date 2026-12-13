'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { requestPasswordReset } from '@/lib/actions/auth-actions';
import styles from '@/app/(app)/login/login.module.css';

export default function ForgotPasswordPage() {
  const [state, formAction, isPending] = useActionState(
    async (_prevState: unknown, formData: FormData) => {
      return await requestPasswordReset(formData);
    },
    undefined
  );

  return (
    <main id="main-content" tabIndex={-1} className={styles['container']}>
      {/* Decorative Blobs */}
      <div className={styles['decorativeBlobs']} aria-hidden="true">
        <div className={`${styles['blob']} ${styles['blob1']}`} />
        <div className={`${styles['blob']} ${styles['blob2']}`} />
        <div className={`${styles['blob']} ${styles['blob3']}`} />
      </div>

      <div className={styles['cardWrapper']}>
        {/* Back Link */}
        <div className={styles['backNav']}>
          <Link href="/login" className={styles['backLink']}>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={styles['backIcon']}
              aria-hidden="true"
            >
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
            Volver al inicio de sesión
          </Link>
        </div>

        {/* Card */}
        <div className={styles['card']}>
          <div className={`${styles['header']} ${styles['animatedItem']}`}>
            <div className={styles['iconWrapper']} aria-hidden="true">
              <svg
                width="32"
                height="32"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0110 0v4" />
              </svg>
            </div>
            <h1 className={styles['title']}>Recuperar Contraseña</h1>
            <p className={styles['subtitle']}>
              Ingresa tu correo y te enviaremos un enlace
            </p>
          </div>

          <form action={formAction} className={`${styles['form']} ${styles['animatedItem']}`}>
            <div className={styles['inputGroup']}>
              <label htmlFor="email" className={styles['label']}>
                Correo electrónico
              </label>
              <div className={styles['inputContainer']}>
                <input
                  id="email"
                  type="email"
                  name="email"
                  autoComplete="email"
                  placeholder="admin@example.com"
                  required
                  className={styles['input']}
                />
              </div>
            </div>

            {state?.error && (
              <div className={styles['errorMessage']} role="alert">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <p>{state.error}</p>
              </div>
            )}

            {state?.success && (
              <div className={styles['successMessage']} role="status">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                  <polyline points="22 4 12 14.01 9 11.01" />
                </svg>
                <p>{state.success}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={isPending}
              className={styles['submitButton']}
            >
              <span>{isPending ? 'Enviando...' : 'Enviar enlace de recuperación'}</span>
              {!isPending && (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              )}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
