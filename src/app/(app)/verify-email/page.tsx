import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertCircle, MailCheck } from 'lucide-react';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { runWithSystemContext } from '@/lib/system-prisma';
import { verifyEmailVerificationToken } from '@/lib/email-verification';
import styles from '@/app/(app)/login/login.module.css';

export const metadata: Metadata = {
  title: 'Verificación de Correo',
  description: 'Verifica tu correo electrónico para completar el registro de tu taller.',
  robots: { index: false, follow: false },
};

type VerificationStatus = 'verified' | 'already-verified' | 'invalid' | 'expired';

const STATUS_MESSAGES: Record<VerificationStatus, string> = {
  verified: 'Tu correo electrónico fue verificado correctamente. Ya puedes usar tu cuenta.',
  'already-verified': 'Tu correo electrónico ya estaba verificado.',
  expired:
    'El enlace de verificación expiró. Inicia sesión y solicita un nuevo correo de verificación.',
  invalid:
    'El enlace de verificación es inválido. Inicia sesión y solicita un nuevo correo de verificación.',
};

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === 'string' ? params.token : undefined;

  let status: VerificationStatus = 'invalid';

  if (token) {
    const result = verifyEmailVerificationToken(token);

    if (!result.valid) {
      status = result.reason === 'expired' ? 'expired' : 'invalid';
    } else {
      try {
        const { userId, email } = result.payload;
        const user = await runWithSystemContext((db) =>
          db.user.findFirst({
            where: { id: userId, email },
            select: { id: true, tenantId: true, emailVerifiedAt: true },
          })
        );

        if (user) {
          if (user.emailVerifiedAt) {
            status = 'already-verified';
          } else {
            // Scoped by tenant + id + email: no puede verificar la cuenta de otro tenant.
            await getTenantPrisma(user.tenantId).user.updateMany({
              where: {
                id: user.id,
                email: result.payload.email,
                emailVerifiedAt: null,
              },
              data: { emailVerifiedAt: new Date() },
            });
            status = 'verified';
          }
        }
      } catch (error) {
        console.error('Email verification error:', error);
        status = 'invalid';
      }
    }
  }

  const isSuccess = status === 'verified' || status === 'already-verified';

  return (
    <main id="main-content" tabIndex={-1} className={styles['container']}>
      <div className={styles['decorativeBlobs']} aria-hidden="true">
        <div className={`${styles['blob']} ${styles['blob1']}`} />
        <div className={`${styles['blob']} ${styles['blob2']}`} />
        <div className={`${styles['blob']} ${styles['blob3']}`} />
      </div>

      <div className={styles['cardWrapper']}>
        <div className={styles['card']}>
          <div className={styles['header']}>
            <div className={styles['iconWrapper']} aria-hidden="true">
              {isSuccess ? <MailCheck size={28} /> : <AlertCircle size={28} />}
            </div>
            <h1 className={styles['title']}>
              {isSuccess ? 'Correo Verificado' : 'Verificación de Correo'}
            </h1>
            <p className={styles['subtitle']}>
              {isSuccess
                ? 'La dirección de correo de tu cuenta quedó confirmada.'
                : 'No pudimos confirmar tu dirección de correo.'}
            </p>
          </div>

          <div className={styles['form']}>
            <div
              className={isSuccess ? styles['successMessage'] : styles['errorMessage']}
              role={isSuccess ? 'status' : 'alert'}
            >
              <p>{STATUS_MESSAGES[status]}</p>
            </div>

            <Link
              href="/login"
              className={`${styles['submitButton']} ${styles['linkButton']}`}
            >
              {isSuccess ? 'Iniciar Sesión' : 'Iniciar Sesión y Reenviar'}
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
