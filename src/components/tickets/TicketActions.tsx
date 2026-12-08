/**
 * Wrapper de Gestión para Ticket80mm
 * Funcionalidades:
 * - Descarga como Imagen (PNG)
 * - Descarga como PDF
 * - Web Share API para compartir (WhatsApp/Telegram en móviles)
 * - Impresión optimizada
 * @author Senior Fullstack Developer
 */

'use client';

import React, { useRef, useState, useSyncExternalStore } from 'react';
import { Camera, FileText, Share2, Printer } from 'lucide-react';
import Ticket80mm from './Ticket80mm';
import { Ticket80mmData } from '@/types/ticket80mm';
import styles from './TicketActions.module.css';
import ticketStyles from './Ticket80mm.module.css';

interface TicketActionsProps {
    ticket: Ticket80mmData;
    showParts?: boolean;
    showServices?: boolean;
    showCostSummary?: boolean;
    showQR?: boolean;
    baseUrl?: string;
    onDownloadStart?: () => void;
    onDownloadComplete?: () => void;
    onError?: (error: Error) => void;
}

/**
 * Detecta si el dispositivo es móvil
 */
const isMobileDevice = (): boolean => {
    if (typeof window === 'undefined') return false;
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
        navigator.userAgent
    );
};

/**
 * Verifica si el navegador soporta Web Share API
 */
const supportsWebShare = (): boolean => {
    if (typeof navigator === 'undefined') return false;
    return !!navigator.share;
};

/**
 * Wrapper principal con acciones de descarga, compartir e imprimir
 */
const TicketActions: React.FC<TicketActionsProps> = ({
    ticket,
    showParts = true,
    showServices = true,
    showCostSummary = true,
    showQR = true,
    baseUrl,
    onDownloadStart,
    onDownloadComplete,
    onError,
}) => {
    const ticketRef = useRef<HTMLDivElement>(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const canShareMobile = useSyncExternalStore(
        () => () => {},
        () => isMobileDevice() && supportsWebShare(),
        () => false
    );

    /**
     * Genera el ticket como imagen usando html2canvas
     */
    const generateImage = async (): Promise<Blob> => {
        const target = ticketRef.current;
        if (!target) {
            throw new Error('Referencia al ticket no disponible');
        }

        // Importación dinámica de html2canvas solo al exportar imagen PNG
        const html2canvas = (await import('html2canvas')).default;

        target.classList.add(ticketStyles['exportSafe'] ?? '');
        let canvas: HTMLCanvasElement;
        try {
            canvas = await html2canvas(target, {
                scale: 3, // Alta resolución
                backgroundColor: '#ffffff',
                logging: false,
                width: 302,
                windowWidth: 302,
            });
        } finally {
            target.classList.remove(ticketStyles['exportSafe'] ?? '');
        }

        return new Promise((resolve, reject) => {
            canvas.toBlob((blob) => {
                if (blob) {
                    resolve(blob);
                } else {
                    reject(new Error('Error al generar imagen'));
                }
            }, 'image/png');
        });
    };

    /**
     * Descarga el ticket como imagen PNG
     */
    const handleDownloadImage = async () => {
        try {
            setIsProcessing(true);
            onDownloadStart?.();

            const blob = await generateImage();
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            const ticketId = ticket.id.slice(0, 8).toUpperCase();
            link.download = `ticket-${ticketId}.png`;
            link.href = url;
            link.click();

            URL.revokeObjectURL(url);
            onDownloadComplete?.();
        } catch (error) {
            onError?.(error instanceof Error ? error : new Error('Error desconocido'));
            console.error('Error al descargar imagen:', error);
        } finally {
            setIsProcessing(false);
        }
    };

    /**
     * Descarga el ticket 80mm como PDF generado en el servidor (@react-pdf/renderer)
     */
    const handleDownloadPDF = async () => {
        try {
            setIsProcessing(true);
            onDownloadStart?.();

            const query = new URLSearchParams({
                parts: String(showParts),
                services: String(showServices),
                costs: String(showCostSummary),
                qr: String(showQR),
            });

            const response = await fetch(
                `/api/tickets/${encodeURIComponent(ticket.id)}/pdf/ticket80mm?${query.toString()}`
            );

            if (!response.ok) {
                throw new Error('No se pudo generar el PDF del ticket 80mm');
            }

            const pdfBlob = await response.blob();
            const url = URL.createObjectURL(pdfBlob);
            const link = document.createElement('a');
            const ticketId = ticket.id.slice(0, 8).toUpperCase();
            link.download = `ticket-${ticketId}.pdf`;
            link.href = url;
            link.click();
            URL.revokeObjectURL(url);

            onDownloadComplete?.();
        } catch (error) {
            onError?.(error instanceof Error ? error : new Error('Error desconocido'));
            console.error('Error al descargar PDF:', error);
        } finally {
            setIsProcessing(false);
        }
    };

    /**
     * Comparte el ticket usando Web Share API
     */
    const handleShare = async () => {
        try {
            setIsProcessing(true);
            onDownloadStart?.();

            const blob = await generateImage();
            const ticketId = ticket.id.slice(0, 8).toUpperCase();
            const file = new File([blob], `ticket-${ticketId}.png`, { type: 'image/png' });

            const shareData = {
                title: `Ticket #${ticketId}`,
                text: `Orden de Servicio #${ticketId}\nCliente: ${ticket.customer.name}\nEstado: ${ticket.status}`,
                files: [file],
            };

            // Verificar si el navegador soporta compartir archivos
            if (navigator.canShare && navigator.canShare(shareData)) {
                await navigator.share(shareData);
            } else {
                // Fallback: compartir solo texto (útil en navegadores que no soportan files)
                await navigator.share({
                    title: shareData.title,
                    text: shareData.text,
                });
            }

            onDownloadComplete?.();
        } catch (error) {
            // El usuario canceló el share dialog, no es un error
            if ((error as Error).name === 'AbortError') {
                // Silenciar: cancelación esperada
            } else {
                onError?.(error instanceof Error ? error : new Error('Error desconocido'));
                console.error('Error al compartir:', error);
            }
        } finally {
            setIsProcessing(false);
        }
    };

    /**
     * Imprime el ticket usando window.print()
     */
    const handlePrint = () => {
        window.print();
    };

    return (
        <div className={styles['container']}>
            {/* Ticket Component */}
            <div className={styles['ticketWrapper']}>
                <Ticket80mm
                    ref={ticketRef}
                    ticket={ticket}
                    showParts={showParts}
                    showServices={showServices}
                    showCostSummary={showCostSummary}
                    showQR={showQR}
                    baseUrl={baseUrl}
                />
            </div>

            {/* Action Buttons */}
            <div className={styles['actionsBar']}>
                <button
                    type="button"
                    className={styles['actionButton']}
                    onClick={handleDownloadImage}
                    disabled={isProcessing}
                    title="Descargar como Imagen"
                >
                    <Camera size={16} aria-hidden="true" />
                    <span className={styles['buttonText']}>Imagen</span>
                </button>

                <button
                    type="button"
                    className={styles['actionButton']}
                    onClick={handleDownloadPDF}
                    disabled={isProcessing}
                    title="Descargar como PDF"
                >
                    <FileText size={16} aria-hidden="true" />
                    <span className={styles['buttonText']}>PDF</span>
                </button>

                {canShareMobile && (
                    <button
                        type="button"
                        className={`${styles['actionButton']} ${styles['shareButton']}`}
                        onClick={handleShare}
                        disabled={isProcessing}
                        title="Compartir por WhatsApp/Telegram"
                    >
                        <Share2 size={16} aria-hidden="true" />
                        <span className={styles['buttonText']}>Compartir</span>
                    </button>
                )}

                <button
                    type="button"
                    className={styles['actionButton']}
                    onClick={handlePrint}
                    disabled={isProcessing}
                    title="Imprimir"
                >
                    <Printer size={16} aria-hidden="true" />
                    <span className={styles['buttonText']}>Imprimir</span>
                </button>
            </div>

            {/* Processing Indicator */}
            {isProcessing && (
                <div className={styles['processingOverlay']}>
                    <div className={styles['spinner']}></div>
                    <p className={styles['processingText']}>Procesando...</p>
                </div>
            )}
        </div>
    );
};

export default TicketActions;
