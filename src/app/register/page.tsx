'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { registerWorkshop } from '@/lib/actions/auth-actions';
import { PASSWORD_POLICY } from '@/lib/password-policy';
import {
  Building2,
  User,
  Mail,
  Phone,
  Lock,
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import styles from '../login/login.module.css';

export default function RegisterWorkshopPage() {
  const [workshopName, setWorkshopName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const normalizeSlug = (val: string) =>
    val
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50);

  const handleWorkshopNameChange = (value: string) => {
    setWorkshopName(value);
    if (!slugTouched) {
      setSlug(normalizeSlug(value));
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      const res = await registerWorkshop(formData);
      if (res.error) {
        setError(res.error);
      } else if (res.success) {
        setSuccess(res.success);
      }
    });
  };

  const isLengthValid = password.length >= PASSWORD_POLICY.minLength;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(password);

  return (
    <main id="main-content" tabIndex={-1} className={styles['container']}>
      <div className={styles['decorativeBlobs']} aria-hidden="true">
        <div className={`${styles['blob']} ${styles['blob1']}`} />
        <div className={`${styles['blob']} ${styles['blob2']}`} />
        <div className={`${styles['blob']} ${styles['blob3']}`} />
      </div>

      <div className={styles['cardWrapper']}>
        <div className={styles['backNav']}>
          <Link href="/login" className={styles['backLink']}>
            <ArrowLeft size={16} aria-hidden="true" /> Volver a Iniciar Sesión
          </Link>
        </div>

        <div className={styles['card']}>
          <div className={styles['header']}>
            <div className={styles['iconWrapper']}>
              <Building2 size={28} aria-hidden="true" />
            </div>
            <h1 className={styles['title']}>Registrar Taller</h1>
            <p className={styles['subtitle']}>
              Crea tu entorno aislado y cuenta de Administrador
            </p>
          </div>

          {success ? (
            <div className={styles['form']}>
              <div className={styles['successMessage']} role="status">
                <CheckCircle2 size={20} aria-hidden="true" />
                <p>{success}</p>
              </div>
              <Link
                href="/login"
                className={`${styles['submitButton']} ${styles['linkButton']}`}
              >
                <span>Ir a Iniciar Sesión</span>
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className={styles['form']}>
              <div className={styles['inputGroup']}>
                <label htmlFor="workshopName" className={styles['label']}>
                  Nombre del Taller
                </label>
                <div className={styles['inputContainer']}>
                  <input
                    id="workshopName"
                    name="workshopName"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    placeholder="Ej. TechFix Electrónica"
                    value={workshopName}
                    onChange={(e) => handleWorkshopNameChange(e.target.value)}
                    className={styles['input']}
                  />
                  <Building2
                    className={styles['inputIcon']}
                    size={18}
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className={styles['inputGroup']}>
                <label htmlFor="slug" className={styles['label']}>
                  Identificador único (slug)
                </label>
                <div className={styles['inputContainer']}>
                  <input
                    id="slug"
                    name="slug"
                    type="text"
                    required
                    minLength={3}
                    maxLength={50}
                    pattern="^[a-z0-9]+(?:-[a-z0-9]+)*$"
                    placeholder="techfix-electronica"
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(normalizeSlug(e.target.value));
                    }}
                    className={styles['input']}
                  />
                </div>
              </div>

              <div className={styles['inputGroup']}>
                <label htmlFor="adminName" className={styles['label']}>
                  Nombre del Administrador
                </label>
                <div className={styles['inputContainer']}>
                  <input
                    id="adminName"
                    name="adminName"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    placeholder="Carlos Pérez"
                    className={styles['input']}
                  />
                  <User
                    className={styles['inputIcon']}
                    size={18}
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className={styles['inputGroup']}>
                <label htmlFor="email" className={styles['label']}>
                  Correo electrónico
                </label>
                <div className={styles['inputContainer']}>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="admin@taller.com"
                    className={styles['input']}
                  />
                  <Mail
                    className={styles['inputIcon']}
                    size={18}
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className={styles['inputGroup']}>
                <label htmlFor="phone" className={styles['label']}>
                  Teléfono (opcional)
                </label>
                <div className={styles['inputContainer']}>
                  <input
                    id="phone"
                    name="phone"
                    type="tel"
                    maxLength={30}
                    placeholder="+502 5555-0000"
                    className={styles['input']}
                  />
                  <Phone
                    className={styles['inputIcon']}
                    size={18}
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className={styles['inputGroup']}>
                <label htmlFor="password" className={styles['label']}>
                  Contraseña ({PASSWORD_POLICY.minLength}+ caracteres, mayúscula, minúscula y número)
                </label>
                <div className={styles['inputContainer']}>
                  <input
                    id="password"
                    name="password"
                    type="password"
                    required
                    minLength={PASSWORD_POLICY.minLength}
                    autoComplete="new-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={styles['input']}
                  />
                  <Lock
                    className={styles['inputIcon']}
                    size={18}
                    aria-hidden="true"
                  />
                </div>
                {password.length > 0 && (
                  <p className={styles['subtitle']}>
                    {isLengthValid ? '✓' : '•'} 8+ caract. ·{' '}
                    {hasUpper ? '✓' : '•'} Mayús. ·{' '}
                    {hasLower ? '✓' : '•'} Minús. ·{' '}
                    {hasNumber ? '✓' : '•'} Número ·{' '}
                    {hasSpecial ? '✓' : '•'} Símbolo
                  </p>
                )}
              </div>

              {error && (
                <div className={styles['errorMessage']} role="alert">
                  <AlertCircle size={20} aria-hidden="true" />
                  <p>{error}</p>
                </div>
              )}

              <button
                type="submit"
                disabled={isPending}
                className={styles['submitButton']}
              >
                {isPending ? (
                  <>
                    <Loader2
                      className={styles['spinner']}
                      size={20}
                      aria-hidden="true"
                    />
                    Creando taller...
                  </>
                ) : (
                  <>
                    <span>Crear Taller y Cuenta</span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </>
                )}
              </button>
            </form>
          )}

          <p className={styles['footer']}>
            ¿Ya tienes una cuenta?{' '}
            <Link href="/login" className={styles['footerLink']}>
              Inicia sesión
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
