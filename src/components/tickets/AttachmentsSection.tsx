
'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/contexts/ToastContext';
import styles from './AttachmentsSection.module.css';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

import Image from 'next/image';

interface Attachment {
    id: string;
    filename: string;
    url: string;
    mimeType: string;
    size: number;
    createdAt: Date;
    uploadedBy: {
        name: string | null;
        email?: string | null;
    };
}

interface Props {
    ticketId: string;
    initialAttachments: Attachment[];
    ticketStatus?: string;
    currentUserId?: string;
    userRole?: string;
}

export default function AttachmentsSection({ ticketId, initialAttachments }: Props) {
    const [isUploading, setIsUploading] = useState(false);
    const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const router = useRouter();
    const { addToast } = useToast();

    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        // Validaciones básicas
        if (file.size > 5 * 1024 * 1024) { // 5MB
            addToast('El archivo no debe exceder 5MB', 'ERROR');
            return;
        }

        setIsUploading(true);
        const formData = new FormData();
        formData.append('file', file);

        try {
            const res = await fetch(`/api/tickets/${ticketId}/attachments`, {
                method: 'POST',
                body: formData,
            });

            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || 'No se pudo subir el archivo');
            }

            addToast('Archivo adjuntado correctamente', 'SUCCESS');
            router.refresh();
        } catch (error: unknown) {
            addToast(error instanceof Error ? error.message : 'No se pudo subir el archivo', 'ERROR');
        } finally {
            setIsUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleDelete = (attachmentId: string) => {
        setDeleteTargetId(attachmentId);
    };

    const handleConfirmDelete = async () => {
        if (!deleteTargetId) return;
        const attachmentId = deleteTargetId;
        setDeleteTargetId(null);

        try {
            const res = await fetch(`/api/tickets/${ticketId}/attachments?attachmentId=${attachmentId}`, {
                method: 'DELETE',
            });

            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.error || 'No se pudo eliminar el archivo');
            }

            addToast('Archivo eliminado', 'SUCCESS');
            router.refresh();
        } catch (error: unknown) {
            addToast(error instanceof Error ? error.message : 'No se pudo eliminar el archivo', 'ERROR');
        }
    };

    const formatSize = (bytes: number) => {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
    };

    return (
        <div className={styles['container']}>
            <div className={styles['header']}>
                <h3 className={styles['title']}>Adjuntos ({initialAttachments.length})</h3>
                <Button 
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploading}
                    isLoading={isUploading}
                    variant="primary"
                    size="sm"
                >
                    Agregar archivo
                </Button>
                <input 
                    type="file" 
                    ref={fileInputRef} 
                    className="hidden" 
                    onChange={handleFileSelect}
                    accept="image/*,application/pdf"
                />
            </div>

            <div className={styles['grid']}>
                {initialAttachments.map((att) => (
                    <div key={att.id} className={styles['card']}>
                        <a href={att.url} target="_blank" rel="noopener noreferrer" className={styles['link']}>
                            <div className={styles['preview']}>
                                {att.mimeType.startsWith('image/') ? (
                                    <Image 
                                        src={att.url} 
                                        alt={att.filename} 
                                        width={200}
                                        height={150}
                                        unoptimized
                                        loading="lazy"
                                        className={styles['imagePreview']} 
                                    />
                                ) : (
                                    <span style={{fontSize: '2rem'}}>📄</span>
                                )}
                            </div>
                        </a>
                        <div className={styles['info']}>
                            <div className={styles['filename']} title={att.filename}>{att.filename}</div>
                            <div className={styles['meta']}>
                                <span>{formatSize(att.size)}</span>
                                <span title={att.uploadedBy.name || 'Desconocido'}>{att.uploadedBy.name?.split(' ')[0] || 'Usuario'}</span>
                            </div>
                        </div>
                        <button 
                            className={styles['deleteBtn']}
                            onClick={(e) => {
                                e.stopPropagation();
                                handleDelete(att.id);
                            }}
                            title="Eliminar"
                            aria-label="Eliminar adjunto"
                        >
                            ×
                        </button>
                    </div>
                ))}
            </div>

            {initialAttachments.length === 0 && (
                 <div className={styles['emptyState']}>
                    Aún no hay archivos adjuntos. <br/>Sube imágenes o documentos relacionados con este ticket.
                 </div>
            )}

            <ConfirmDialog
                isOpen={Boolean(deleteTargetId)}
                onClose={() => setDeleteTargetId(null)}
                onConfirm={handleConfirmDelete}
                title="Eliminar Adjunto"
                description="¿Estás seguro de eliminar este adjunto?"
                confirmLabel="Eliminar"
                variant="danger"
            />
        </div>
    );
}
