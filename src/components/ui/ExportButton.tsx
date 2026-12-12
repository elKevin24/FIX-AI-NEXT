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

export default function ExportButton({ type, className = '' }: Props) {
    const [loading, setLoading] = useState(false);
    const [isOpen, setIsOpen] = useState(false);
    const wrapperRef = useRef<HTMLDivElement>(null);
    const menuId = useId();

    useEffect(() => {
        if (!isOpen) return;

        const handleClickOutside = (event: MouseEvent) => {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setIsOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen]);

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
                type="button"
                variant="secondary"
                disabled={loading}
                isLoading={loading}
                onClick={() => setIsOpen((prev) => !prev)}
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
                className={`${styles['dropdown']} ${isOpen ? styles['open'] : ''}`}
            >
                <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExport('xlsx')}
                    className={styles['dropdownItem']}
                >
                    Excel (.xlsx)
                </button>
                <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExport('csv')}
                    className={styles['dropdownItem']}
                >
                    CSV (.csv)
                </button>
            </div>
        </div>
    );
}
