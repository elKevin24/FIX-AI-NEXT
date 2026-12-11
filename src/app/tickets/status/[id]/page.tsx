import { getTicketById } from '@/lib/actions';
import TicketStatusCard from '@/components/tickets/TicketStatusCard';
import { Metadata } from 'next';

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
    
    const ticket = await getTicketById(id);
    return (
        <main id="main-content" tabIndex={-1}>
            <TicketStatusCard ticket={ticket} approvalToken={id} />
        </main>
    );
}
