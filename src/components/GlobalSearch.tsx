'use client';

import { useState, useEffect, useId, useRef } from 'react';
import { useRouter } from 'next/navigation';
import styles from './GlobalSearch.module.css';

interface SearchResult {
    type: 'ticket' | 'customer' | 'part';
    id: string;
    title: string;
    subtitle: string;
    status?: string;
    url: string;
}

export default function GlobalSearch() {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<SearchResult[]>([]);
    const [isOpen, setIsOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);
    const router = useRouter();
    const wrapperRef = useRef<HTMLDivElement>(null);
    const listboxId = useId();

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
                setIsOpen(false);
                setActiveIndex(-1);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        const searchTimeout = setTimeout(async () => {
            if (query.length >= 2) {
                setIsLoading(true);
                try {
                    const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
                    const data = await response.json();
                    setResults(data.results || []);
                    setIsOpen(true);
                    setActiveIndex(-1);
                } catch (error) {
                    console.error('Search error:', error);
                    setResults([]);
                }
                setIsLoading(false);
            } else {
                setResults([]);
                setIsOpen(false);
                setActiveIndex(-1);
            }
        }, 300);

        return () => clearTimeout(searchTimeout);
    }, [query]);

    const handleResultClick = (result: SearchResult) => {
        setIsOpen(false);
        setActiveIndex(-1);
        setQuery('');

        if (result.url) {
            router.push(result.url);
        } else {
            if (result.type === 'ticket') {
                router.push(`/dashboard/tickets/${result.id}`);
            } else if (result.type === 'customer') {
                router.push(`/dashboard/customers/${result.id}/edit`);
            }
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Escape') {
            setIsOpen(false);
            setActiveIndex(-1);
            return;
        }

        if (e.key === 'ArrowDown' && isOpen && results.length > 0) {
            e.preventDefault();
            setActiveIndex((prev) => (prev + 1) % results.length);
            return;
        }

        if (e.key === 'ArrowUp' && isOpen && results.length > 0) {
            e.preventDefault();
            setActiveIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1));
            return;
        }

        if (e.key === 'Enter') {
            if (isOpen && activeIndex >= 0 && results[activeIndex]) {
                e.preventDefault();
                handleResultClick(results[activeIndex]!);
            } else if (query.length >= 2) {
                setIsOpen(false);
                setActiveIndex(-1);
                router.push(`/dashboard/search?q=${encodeURIComponent(query)}`);
            }
        }
    };

    const getBadgeClass = (type: string) => {
        switch (type) {
            case 'ticket': return styles['ticketBadge'];
            case 'customer': return styles['customerBadge'];
            case 'part': return styles['partBadge'];
            default: return styles['ticketBadge'];
        }
    };

    const getBadgeLabel = (type: string) => {
        switch (type) {
            case 'ticket': return 'Ticket';
            case 'customer': return 'Cliente';
            case 'part': return 'Repuesto';
            default: return type;
        }
    };

    const activeOptionId = activeIndex >= 0 && results[activeIndex]
        ? `${listboxId}-option-${activeIndex}`
        : undefined;

    return (
        <div ref={wrapperRef} className={styles['container']}>
            <div className={styles['searchWrapper']}>
                <svg
                    className={styles['searchIcon']}
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <circle cx="11" cy="11" r="8"></circle>
                    <path d="m21 21-4.35-4.35"></path>
                </svg>
                <input
                    type="search"
                    role="combobox"
                    aria-label="Buscar tickets, clientes y repuestos"
                    aria-autocomplete="list"
                    aria-expanded={isOpen}
                    aria-controls={isOpen && results.length > 0 ? listboxId : undefined}
                    aria-activedescendant={activeOptionId}
                    className={styles['searchInput']}
                    placeholder="Buscar tickets, clientes, repuestos..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onFocus={() => query.length >= 2 && setIsOpen(true)}
                    onKeyDown={handleKeyDown}
                    autoComplete="off"
                />
                {isLoading && (
                    <div className={styles['loading']} role="status" aria-label="Buscando...">
                        <div className={styles['loadingSpinner']} aria-hidden="true"></div>
                    </div>
                )}
            </div>

            {isOpen && results.length > 0 && (
                <div className={styles['dropdown']}>
                    <div
                        id={listboxId}
                        role="listbox"
                        aria-label="Resultados de búsqueda"
                        className={styles['resultsContainer']}
                    >
                        {results.map((result, index) => (
                            <button
                                key={`${result.type}-${result.id}`}
                                id={`${listboxId}-option-${index}`}
                                type="button"
                                role="option"
                                tabIndex={-1}
                                aria-selected={index === activeIndex}
                                onClick={() => handleResultClick(result)}
                                onMouseEnter={() => setActiveIndex(index)}
                                className={styles['resultItem']}
                                style={{
                                    width: '100%',
                                    border: 'none',
                                    textAlign: 'left',
                                    background: index === activeIndex ? 'var(--color-bg-secondary)' : 'transparent',
                                }}
                            >
                                <span className={getBadgeClass(result.type)}>
                                    {getBadgeLabel(result.type)}
                                </span>
                                <div className={styles['resultContent']}>
                                    <div className={styles['resultTitle']}>
                                        {result.title}
                                    </div>
                                    <div className={styles['resultSubtitle']}>
                                        {result.subtitle}
                                    </div>
                                </div>
                                {result.status && (
                                    <span className={styles['statusTag']}>
                                        {result.status}
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            setIsOpen(false);
                            setActiveIndex(-1);
                            router.push(`/dashboard/search?q=${encodeURIComponent(query)}`);
                        }}
                        className={styles['viewAll']}
                        style={{ width: '100%', border: 'none', background: 'transparent' }}
                    >
                        Ver todos los resultados
                    </button>
                </div>
            )}

            {isOpen && query.length >= 2 && results.length === 0 && !isLoading && (
                <div role="status" className={`${styles['dropdown']} ${styles['noResults']}`}>
                    No se encontraron resultados
                </div>
            )}
        </div>
    );
}