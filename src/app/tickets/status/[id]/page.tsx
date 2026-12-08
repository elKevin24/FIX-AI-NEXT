import { getTicketById } from '@/lib/actions';
import TicketStatusCard from '@/components/tickets/TicketStatusCard';
import { Metadata } from 'next';

export async function generateMetadata({
    params,
}: {
    params: Promise<{ id: string }>;
}): Promise<Metadata> {
    const { id } = await params;
    
    const ticket = await getTicketById(id);
    return {
        title: `Ticket ${id.substring(0, 8)} - ${ticket.title} | FIX Workshop`,
        description: `Estado del ticket: ${ticket.status} - ${ticket.title}. Consulta el avance de tu reparación en FIX Workshop.`,
        openGraph: {
            title: `Ticket ${id.substring(0, 8)} - ${ticket.title} | FIX Workshop`,
            description: `Estado del ticket: ${ticket.status} - ${ticket.title}. Consulta el avance de tu reparación en FIX Workshop.`,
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
