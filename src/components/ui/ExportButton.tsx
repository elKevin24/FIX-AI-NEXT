'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui';
import { ANALYTICS_EVENTS, trackEvent } from '@/lib/analytics';
import styles from './ExportButton.module.css';

interface Props {
    type: 'tickets' | 'parts' | 'invoices' | 'pos-sales';
    className?: string;
}

const EXPORT_FORMATS = [
    { id: 'xlsx', label: 'Excel (.xlsx)' },
    { id: 'csv', label: 'CSV (.csv)' },
] as const;

export default function ExportButton({ type, className = '' }: Props) {
    const [loading, setLoading] = useState(false);
    const [isOpen, setIsOpen] = useState(false);
    const wrapperRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
    const menuId = useId();

    useEffect(() => {
        if (!isOpen) return;

        const handlePointerDown = (event: PointerEvent) => {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                setIsOpen(false);
                triggerRef.current?.focus();
            } else if (event.key === 'Tab') {
                setIsOpen(false);
            }
        };

        document.addEventListener('pointerdown', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('pointerdown', handlePointerDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen]);

    const focusMenuItem = (index: number) => {
        const count = EXPORT_FORMATS.length;
        const normalized = ((index % count) + count) % count;
        itemRefs.current[normalized]?.focus();
    };

    const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setIsOpen(true);
            const targetIndex = event.key === 'ArrowDown' ? 0 : EXPORT_FORMATS.length - 1;
            requestAnimationFrame(() => focusMenuItem(targetIndex));
        }
    };

    const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
        const currentIndex = itemRefs.current.findIndex(
            (el) => el === document.activeElement || el === event.target
        );
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            focusMenuItem(currentIndex < 0 ? 0 : currentIndex + 1);
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            focusMenuItem(currentIndex < 0 ? EXPORT_FORMATS.length - 1 : currentIndex - 1);
        } else if (event.key === 'Home') {
            event.preventDefault();
            focusMenuItem(0);
        } else if (event.key === 'End') {
            event.preventDefault();
            focusMenuItem(EXPORT_FORMATS.length - 1);
        }
    };

    const handleExport = async (format: string) => {
        setIsOpen(false);
        setLoading(true);
        try {
            const url = `/api/export/${type}?format=${format}`;
            const link = document.createElement('a');
            link.href = url;
            link.download = '';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            trackEvent(ANALYTICS_EVENTS.exportGenerated, {
                format,
                resource: type,
            });
        } catch (e) {
            console.error(e);
        } finally {
            setTimeout(() => setLoading(false), 1000);
        }
    };

    return (
        <div ref={wrapperRef} className={`${styles['wrapper']} ${className}`}>
            <Button
                ref={triggerRef}
                type="button"
                variant="secondary"
                disabled={loading}
                isLoading={loading}
                onClick={() => setIsOpen((prev) => !prev)}
                onKeyDown={handleTriggerKeyDown}
                aria-haspopup="menu"
                aria-expanded={isOpen}
                aria-controls={menuId}
                leftIcon={<Download size={16} aria-hidden="true" />}
            >
                Exportar
            </Button>
            <div
                id={menuId}
                role="menu"
                aria-label="Formatos de exportación"
                hidden={!isOpen}
                onKeyDown={handleMenuKeyDown}
                className={`${styles['dropdown']} ${isOpen ? styles['open'] : ''}`}
            >
                {EXPORT_FORMATS.map((fmt, index) => (
                    <button
                        key={fmt.id}
                        ref={(el) => {
                            itemRefs.current[index] = el;
                        }}
                        type="button"
                        role="menuitem"
                        tabIndex={isOpen ? 0 : -1}
                        onClick={() => handleExport(fmt.id)}
                        className={styles['dropdownItem']}
                    >
                        {fmt.label}
                    </button>
                ))}
            </div>
        </div>
    );
}
