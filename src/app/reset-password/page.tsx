'use client';

import { useActionState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { resetPassword } from '@/lib/actions/auth-actions';
import styles from '@/app/login/login.module.css';

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const email = searchParams.get('email');

  const [state, formAction, isPending] = useActionState(
    async (_prevState: unknown, formData: FormData) => {
      return await resetPassword(formData);
    },
    undefined
  );

  if (!token || !email) {
    return (
      <div className={`${styles['form']} ${styles['animatedItem']}`}>
        <div className={styles['errorMessage']} role="alert">
          <p>El enlace es inválido o falta el token de seguridad.</p>
        </div>
        <Link href="/login" className={`${styles['submitButton']} ${styles['linkButton']}`}>
          Volver a Login
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className={`${styles['form']} ${styles['animatedItem']}`}>
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="email" value={email} />

      <div className={styles['inputGroup']}>
        <label htmlFor="password" className={styles['label']}>
          Nueva Contraseña
        </label>
        <div className={styles['inputContainer']}>
          <input
            id="password"
            type="password"
            name="password"
            autoComplete="new-password"
            placeholder="Min. 6 caracteres"
            required
            minLength={6}
            className={styles['input']}
          />
        </div>
      </div>

      {state?.error && (
        <div className={styles['errorMessage']} role="alert">
          <p>{state.error}</p>
        </div>
      )}

      {state?.success && (
        <div className={styles['successMessage']} role="status">
          <p>{state.success}</p>
        </div>
      )}

      {state?.success ? (
        <Link href="/login" className={`${styles['submitButton']} ${styles['linkButton']}`}>
          Iniciar Sesión
        </Link>
      ) : (
        <button
          type="submit"
          disabled={isPending}
          className={styles['submitButton']}
        >
          {isPending ? 'Actualizando...' : 'Guardar Nueva Contraseña'}
        </button>
      )}
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <main id="main-content" tabIndex={-1} className={styles['container']}>
      {/* Decorative Blobs */}
      <div className={styles['decorativeBlobs']} aria-hidden="true">
        <div className={`${styles['blob']} ${styles['blob1']}`} />
        <div className={`${styles['blob']} ${styles['blob2']}`} />
        <div className={`${styles['blob']} ${styles['blob3']}`} />
      </div>

      <div className={styles['cardWrapper']}>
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
            <h1 className={styles['title']}>Actualiza tu Contraseña</h1>
            <p className={styles['subtitle']}>
              Ingresa una nueva contraseña segura
            </p>
          </div>

          <Suspense fallback={<p className={styles['loadingText']}>Cargando formulario...</p>}>
            <ResetPasswordForm />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
