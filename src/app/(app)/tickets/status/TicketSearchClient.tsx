'use client';

import { useId, useRef, useState } from 'react';
import Link from 'next/link';
import { searchTicket } from '@/lib/actions';
import TicketStatusCard from '@/components/tickets/TicketStatusCard';
import ThemeSwitcher from '@/components/ui/ThemeSwitcher';
import styles from './status.module.css';

interface DemoTicket {
    id: string;
    title: string;
    deviceType: string | null;
}

interface TicketSearchClientProps {
    demoTickets?: DemoTicket[];
    initialTicket?: any;
    initialQuery?: string;
}

export default function TicketSearchClient({
    demoTickets = [],
    initialTicket = null,
    initialQuery = ''
}: TicketSearchClientProps) {
    const searchInputId = useId();
    const errorId = useId();
    const [ticketId, setTicketId] = useState(initialQuery);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(initialQuery && !initialTicket ? 'ID o código de ticket no encontrado.' : '');
    const [ticket, setTicket] = useState<any | null>(initialTicket);
    // La aprobación solo se habilita desde el enlace seguro con publicAccessToken
    // (/tickets/status/[token]). La búsqueda libre es de solo lectura.
    const [approvalToken] = useState<string | undefined>(undefined);
    const inputRef = useRef<HTMLInputElement>(null);

    const performSearch = async (query: string) => {
        const cleanQuery = query.trim();
        if (!cleanQuery) {
            setError('Por favor ingresa un ID, código de ticket o número telefónico.');
            inputRef.current?.focus();
            return;
        }

        setLoading(true);
        setError('');
        setTicket(null);

        try {
            const result = await searchTicket(cleanQuery);
            if (result) {
                setTicket(result);
            } else {
                setError('No se encontró ningún ticket con ese código, ID o teléfono.');
            }
        } catch (err) {
            console.error(err);
            setError('Error de conexión.');
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        await performSearch(ticketId);
    };

    return (
        <>
            <div className={styles['backdrop']} aria-hidden="true" />
            <div className={ticket ? styles['pageContainerCompact'] : styles['pageContainer']}>
                {/* Navbar Simple */}
                <nav className={styles['navbar']} aria-label="Navegación del portal">
                    <div className={styles['logo']}>
                        <div className={styles['logoSquare']} aria-hidden="true" />
                        <span>FIX Workshop</span>
                    </div>
                    <div className={styles['navActions']}>
                        <ThemeSwitcher placement="down" />
                        <Link href="/" className={styles['homeLink']}>
                            Inicio
                        </Link>
                    </div>
                </nav>

                <main id="main-content" tabIndex={-1} className={styles['mainArea']}>
                    {/* Buscador Compacto */}
                    <div className={styles['searchBox']}>
                        <div className={styles['searchHeader']}>
                            <h1 className={styles['searchTitle']}>
                                Estado de Reparación
                            </h1>
                            <p className={styles['searchSubtitle']}>
                                Consulta el progreso de tu equipo
                            </p>
                        </div>

                        <form onSubmit={handleSubmit} className={styles['searchForm']} noValidate>
                            <label htmlFor={searchInputId} className="sr-only">
                                ID o código de ticket
                            </label>
                            <div className={`${styles['searchContainer']} ${error ? styles['searchContainerError'] : ''}`}>
                                <input
                                    ref={inputRef}
                                    id={searchInputId}
                                    type="text"
                                    value={ticketId}
                                    onChange={(e) => { setTicketId(e.target.value); setError(''); }}
                                    placeholder="Ingresa tu código (ej: SAT-2026-00001 o 90287b37)"
                                    className={styles['searchInput']}
                                    aria-invalid={Boolean(error)}
                                    aria-describedby={error ? errorId : undefined}
                                />
                                <button
                                    type="submit"
                                    disabled={loading}
                                    className={styles['searchButton']}
                                >
                                    {loading ? '...' : 'Buscar'}
                                </button>
                            </div>
                            {error && (
                                <p id={errorId} className={styles['errorMessage']} role="alert">
                                    {error}
                                </p>
                            )}
                        </form>

                        {/* Ejemplos Dinámicos */}
                        {!ticket && demoTickets.length > 0 && (
                            <div className={styles['demoContainer']}>
                                {demoTickets.map((demo) => (
                                    <button
                                        key={demo.id}
                                        type="button"
                                        onClick={() => {
                                            setTicketId(demo.id);
                                            performSearch(demo.id);
                                        }}
                                        className={styles['demoButton']}
                                    >
                                        Demo {demo.deviceType || 'Equipo'} ({demo.title})
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Resultado (Card) */}
                    {ticket && (
                        <div className={styles['resultContainer']}>
                            <TicketStatusCard key={ticket.id} ticket={ticket} approvalToken={approvalToken} />
                        </div>
                    )}
                </main>
            </div>
        </>
    );
}