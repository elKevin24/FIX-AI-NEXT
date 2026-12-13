import Link from 'next/link';
import { getTicketById } from '@/lib/actions';
import { RateLimitExceededError } from '@/lib/rate-limit';
import TicketStatusCard from '@/components/tickets/TicketStatusCard';
import { Metadata } from 'next';
import styles from './not-found.module.css';

export async function generateMetadata(): Promise<Metadata> {
    // Issue #123: metadata genérica y NO indexable. Antes se exponía el
    // título/status reales en <title>/OG y se llamaba getTicketById()
    // aquí + en page() (doble consulta y doble rate-limit). Los datos
    // reales solo van en el body, nunca en el head.
    return {
        title: 'Estado de tu reparación | FIX Workshop',
        description: 'Consulta el estado de tu reparación con el código de tu ticket.',
        robots: {
            index: false,
            follow: false,
            nocache: true,
            googleBot: { index: false, follow: false, nocache: true },
        },
        openGraph: {
            title: 'Estado de tu reparación | FIX Workshop',
            description: 'Consulta el estado de tu reparación con el código de tu ticket.',
            type: 'website',
        },
    };
}

export default async function TicketStatusPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;

    let ticket: Awaited<ReturnType<typeof getTicketById>>;
    try {
        ticket = await getTicketById(id);
    } catch (error) {
        if (error instanceof RateLimitExceededError) {
            return (
                <main id="main-content" tabIndex={-1} className={styles['container']}>
                    <div className={styles['wrapper']}>
                        <div className={styles['card']} role="alert">
                            <h1 className={styles['title']}>Demasiadas solicitudes</h1>
                            <p className={styles['description']}>
                                Has realizado demasiadas consultas en poco tiempo.
                                {typeof error.retryAfter === 'number' && error.retryAfter > 0
                                    ? ` Intenta de nuevo en ${error.retryAfter} segundos.`
                                    : ' Intenta de nuevo en unos minutos.'}
                            </p>
                            <Link
                                href={`/tickets/status/${encodeURIComponent(id)}`}
                                className={styles['button']}
                            >
                                Reintentar consulta
                            </Link>
                        </div>
                    </div>
                </main>
            );
        }

        throw error;
    }

    return (
        <main id="main-content" tabIndex={-1}>
            <TicketStatusCard ticket={ticket} approvalToken={id} />
        </main>
    );
}
