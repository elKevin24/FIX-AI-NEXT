'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createBatchTickets } from '@/lib/actions';
import { createTicketFromTemplate } from '@/lib/actions/service-template-actions';
import {
    ANALYTICS_EVENTS,
    cancelDeferredAnalyticsEvent,
    deferAnalyticsEvent,
    trackEvent,
} from '@/lib/analytics';
import { Input, Select, Textarea, Button, Alert } from '@/components/ui';
import PageHeader from '@/components/PageHeader';
import CustomerSearch from '@/components/tickets/CustomerSearch';
import TemplateSelector, { ServiceTemplate } from '@/components/tickets/TemplateSelector';
import { 
    ArrowLeft, 
    User, 
    Layers, 
    Plus, 
    Trash2, 
    Check, 
    Laptop, 
    FileText,
    Smartphone,
    Camera,
    X
} from 'lucide-react';
import styles from './SimpleTicketForm.module.css';

interface Customer {
    id?: string;
    name: string;
    email?: string;
    phone?: string;
    dpi?: string;
    nit?: string;
}

interface Device {
    title?: string;
    description?: string;
    deviceType?: string;
    deviceModel?: string;
    serialNumber?: string;
    accessories?: string;
    checkInNotes?: string;
}

const DEVICE_TYPE_OPTIONS = [
    { value: 'PC', label: 'PC / Computadora de Torre' },
    { value: 'Laptop', label: 'Laptop / Portátil' },
    { value: 'Smartphone', label: 'Teléfono Móvil' },
    { value: 'Console', label: 'Consola de Videojuegos' },
    { value: 'Tablet', label: 'Tablet' },
    { value: 'Printer', label: 'Impresora / Multifuncional' },
    { value: 'Other', label: 'Otro Dispositivo' },
];

const CHECKLIST_TAGS = [
    '⚡ Enciende OK',
    '❌ No enciende',
    '📱 Pantalla intacta',
    '💥 Rayones/Golpes',
    '🔌 Con cargador',
    '🔋 Batería OK',
    '🔒 Con clave/patrón',
    '💧 Mojado/Humedad',
];

/**
 * Un redirect de Server Action rechaza la promesa con un error especial que
 * Next maneja internamente. No es un fallo del formulario: no hay que mostrar
 * error ni descartar el evento de analítica diferido.
 */
function isNextRedirectError(error: unknown): boolean {
    if (typeof error !== 'object' || error === null || !('digest' in error)) {
        return false;
    }
    const digest = (error as { digest?: unknown }).digest;
    return typeof digest === 'string' && digest.startsWith('NEXT_REDIRECT');
}

export default function SimpleTicketForm() {
    const router = useRouter();
    const [customer, setCustomer] = useState<Customer | null>(null);
    const [selectedTemplate, setSelectedTemplate] = useState<ServiceTemplate | null>(null);
    const [devices, setDevices] = useState<Device[]>([{
        title: '',
        description: '',
        deviceType: 'PC',
    }]);
    const [error, setError] = useState<string | null>(null);
    const [isPending, setIsPending] = useState(false);
    const [photos, setPhotos] = useState<File[]>([]);
    const photoInputRef = useRef<HTMLInputElement>(null);

    const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

    const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const selected = Array.from(e.target.files ?? []);
        if (selected.length === 0) return;

        const oversized = selected.find((f) => f.size > MAX_PHOTO_BYTES);
        if (oversized) {
            setError(`El archivo "${oversized.name}" excede el límite de 5MB.`);
            if (photoInputRef.current) photoInputRef.current.value = '';
            return;
        }

        setError(null);
        setPhotos((prev) => [...prev, ...selected]);
        if (photoInputRef.current) photoInputRef.current.value = '';
    };

    const removePhoto = (index: number) => {
        setPhotos((prev) => prev.filter((_, i) => i !== index));
    };

    const uploadInitialPhotos = async (ticketIds: string[]) => {
        if (photos.length === 0 || ticketIds.length === 0) return;
        const targetTicketId = ticketIds[0];
        if (!targetTicketId) return;

        for (const file of photos) {
            const uploadData = new FormData();
            uploadData.append('file', file);
            const res = await fetch(`/api/tickets/${targetTicketId}/attachments`, {
                method: 'POST',
                body: uploadData,
            });
            if (!res.ok) {
                const body = await res.json().catch(() => ({}));
                throw new Error(body.error || `No se pudo adjuntar "${file.name}"`);
            }
        }
    };

    const handleTemplateChange = (template: ServiceTemplate | null) => {
        setSelectedTemplate(template);
        if (template) {
            setDevices([{
                title: template.defaultTitle,
                description: template.defaultDescription,
                deviceType: devices[0]?.deviceType || 'PC',
                deviceModel: devices[0]?.deviceModel || '',
                serialNumber: devices[0]?.serialNumber || '',
                accessories: devices[0]?.accessories || '',
                checkInNotes: devices[0]?.checkInNotes || '',
            }]);
        }
    };

    const handleSubmit = async (formData: FormData) => {
        if (!customer) return;

        setIsPending(true);
        setError(null);

        try {
            if (selectedTemplate && customer.id) {
                const templateFormData = new FormData();
                templateFormData.append('templateId', selectedTemplate.id);
                templateFormData.append('customerId', customer.id);
                if (devices[0]?.deviceType) templateFormData.append('deviceType', devices[0].deviceType);
                if (devices[0]?.deviceModel) templateFormData.append('deviceModel', devices[0].deviceModel);

                const ticket = await createTicketFromTemplate(templateFormData);
                await uploadInitialPhotos([ticket.id]);
                trackEvent(ANALYTICS_EVENTS.ticketCreated, {
                    deviceType: devices[0]?.deviceType,
                    ticketCount: 1,
                });
                router.push(`/dashboard/tickets/${ticket.id}`);
            } else {
                formData.set('customerName', customer.name);
                if (customer.id) formData.set('customerId', customer.id);
                if (customer.email) formData.set('customerEmail', customer.email);
                if (customer.phone) formData.set('customerPhone', customer.phone);
                if (customer.dpi) formData.set('customerDpi', customer.dpi);
                if (customer.nit) formData.set('customerNit', customer.nit);
                formData.set('tickets', JSON.stringify(devices));

                if (photos.length > 0) {
                    formData.set('skipRedirect', 'true');
                }

                // El Server Action redirige en éxito (salvo skipRedirect); el flag lo consume la
                // página de tickets. Si vuelve con error, se descarta.
                deferAnalyticsEvent(ANALYTICS_EVENTS.ticketCreated);
                const result = await createBatchTickets(null, formData);
                if (result && !result.success && result.message) {
                    cancelDeferredAnalyticsEvent(ANALYTICS_EVENTS.ticketCreated);
                    setError(result.message);
                    setIsPending(false);
                    return;
                }

                if (photos.length > 0 && result?.success) {
                    const createdIds = Array.isArray(result.data?.['ticketIds'])
                        ? (result.data['ticketIds'] as string[])
                        : [];
                    await uploadInitialPhotos(createdIds);
                    router.push(
                        createdIds.length === 1
                            ? `/dashboard/tickets/${createdIds[0]}`
                            : '/dashboard/tickets'
                    );
                }
            }
        } catch (err: unknown) {
            if (isNextRedirectError(err)) return;
            cancelDeferredAnalyticsEvent(ANALYTICS_EVENTS.ticketCreated);
            setError(err instanceof Error ? err.message : 'Error al crear el ticket');
            setIsPending(false);
        }
    };

    const addDevice = () => {
        setDevices([...devices, {
            title: '',
            description: '',
            deviceType: 'PC',
        }]);
    };

    const removeDevice = (index: number) => {
        if (devices.length > 1) {
            setDevices(devices.filter((_, i) => i !== index));
        }
    };

    const updateDevice = (index: number, field: keyof Device, value: string) => {
        const updated = [...devices];
        updated[index] = { ...updated[index], [field]: value };
        setDevices(updated);
    };

    const isSubmitDisabled = isPending || !customer || (!selectedTemplate && devices.some(d => !d.title || !d.description));

    return (
        <div className={styles['container']}>
            <PageHeader
                title="Nuevo Ticket"
                subtitle="Registra una nueva orden de servicio para reparación o mantenimiento."
                actions={
                    <Button 
                        as={Link} 
                        href="/dashboard/tickets" 
                        variant="secondary" 
                        size="sm" 
                        leftIcon={<ArrowLeft size={16} aria-hidden="true" />}
                    >
                        Volver a Tickets
                    </Button>
                }
            />

            {error && (
                <div style={{ marginBottom: '1rem' }}>
                    <Alert variant="error">{error}</Alert>
                </div>
            )}

            <form action={handleSubmit} className={styles['form']}>
                <div className={styles['layoutGrid']}>
                    {/* --- Left Column: Configuración y Cliente --- */}
                    <div className={styles['column']}>
                        {/* --- Template Selection --- */}
                        <div className={styles['glassCard']}>
                            <div className={styles['cardHeader']}>
                                <div className={styles['iconCircle']}>
                                    <Layers size={18} aria-hidden="true" />
                                </div>
                                <div className={styles['cardTitleGroup']}>
                                    <h2 className={styles['cardTitle']}>Tipo de Servicio</h2>
                                    <p className={styles['cardSubtitle']}>Plantilla predefinida o servicio personalizado</p>
                                </div>
                                {selectedTemplate && (
                                    <span className={styles['templateSelectedBadge']}>
                                        {selectedTemplate.icon || '📋'} {selectedTemplate.name}
                                    </span>
                                )}
                            </div>
                            <TemplateSelector
                                selectedTemplate={selectedTemplate}
                                onSelect={handleTemplateChange}
                            />
                        </div>

                        {/* --- Customer Glass Card --- */}
                        <div className={styles['glassCard']}>
                            <div className={styles['cardHeader']}>
                                <div className={styles['iconCircle']}>
                                    <User size={18} aria-hidden="true" />
                                </div>
                                <div className={styles['cardTitleGroup']}>
                                    <h2 className={styles['cardTitle']}>Información del Cliente</h2>
                                    <p className={styles['cardSubtitle']}>Selecciona un cliente o ingresa uno nuevo</p>
                                </div>
                            </div>

                            <div className={styles['customerGrid']}>
                                <div style={{ gridColumn: '1 / -1' }}>
                                    <CustomerSearch
                                        onSelect={(c) => setCustomer({
                                            id: 'id' in c ? c.id : undefined,
                                            name: c.name,
                                            email: 'email' in c ? c.email || undefined : undefined,
                                            phone: 'phone' in c ? c.phone || undefined : undefined,
                                            dpi: 'dpi' in c ? c.dpi || undefined : undefined,
                                            nit: 'nit' in c ? c.nit || undefined : undefined
                                        })}
                                        selectedCustomer={customer}
                                    />
                                </div>

                                {customer && !customer.id && (
                                    <>
                                        <Input
                                            label="📧 Email (opcional)"
                                            type="email"
                                            placeholder="cliente@ejemplo.com"
                                            value={customer.email || ''}
                                            onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
                                        />
                                        <Input
                                            label="📱 Teléfono (opcional)"
                                            type="tel"
                                            placeholder="+502 5555-1234"
                                            value={customer.phone || ''}
                                            onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                                        />
                                        <Input
                                            label="🆔 DPI (opcional)"
                                            type="text"
                                            placeholder="1234 56789 0101"
                                            value={customer.dpi || ''}
                                            onChange={(e) => setCustomer({ ...customer, dpi: e.target.value })}
                                        />
                                        <Input
                                            label="📄 NIT (opcional)"
                                            type="text"
                                            placeholder="123456-7"
                                            value={customer.nit || ''}
                                            onChange={(e) => setCustomer({ ...customer, nit: e.target.value })}
                                        />
                                    </>
                                )}

                                {customer?.id && (
                                    <div className={styles['customerSelected']}>
                                        <div className={styles['checkIcon']}>
                                            <Check size={16} aria-hidden="true" />
                                        </div>
                                        <div>
                                            <p className={styles['customerName']}>{customer.name}</p>
                                            {(customer.email || customer.phone || customer.nit) && (
                                                <div className={styles['customerDetail']}>
                                                    {customer.email && <span style={{ display: 'block' }}>{customer.email}</span>}
                                                    {customer.phone && <span style={{ display: 'block' }}>{customer.phone}</span>}
                                                    {customer.dpi && <span style={{ display: 'block' }}>DPI: {customer.dpi}</span>}
                                                    {customer.nit && <span style={{ display: 'block' }}>NIT: {customer.nit}</span>}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* --- Right Column: Dispositivos y Confirmación --- */}
                    <div className={styles['column']}>
                        <div className={styles['glassCard']}>
                            <div className={styles['cardHeader']}>
                                <div className={styles['iconCircle']}>
                                    <Laptop size={18} aria-hidden="true" />
                                </div>
                                <div className={styles['cardTitleGroup']}>
                                    <div className={styles['titleWithBadge']}>
                                        <h2 className={styles['cardTitle']}>Dispositivos y Equipos</h2>
                                        <span className={styles['deviceCount']}>
                                            {devices.length} {devices.length === 1 ? 'equipo' : 'equipos'}
                                        </span>
                                    </div>
                                    <p className={styles['cardSubtitle']}>Detalla las fallas y datos de recepción</p>
                                </div>
                                <div className={styles['headerActions']}>
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        size="sm"
                                        onClick={addDevice}
                                        leftIcon={<Plus size={15} aria-hidden="true" />}
                                    >
                                        Agregar Equipo
                                    </Button>
                                </div>
                            </div>

                            <div className={styles['devicesList']}>
                                {devices.map((device, index) => (
                                    <div key={index} className={styles['deviceItemCard']}>
                                        <div className={styles['deviceItemHeader']}>
                                            <div className={styles['deviceItemBadge']}>
                                                <span className={styles['deviceNumberDot']}>{index + 1}</span>
                                                <span>Equipo #{index + 1}</span>
                                            </div>
                                            {devices.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => removeDevice(index)}
                                                    className={styles['removeBtn']}
                                                    title="Eliminar este equipo"
                                                    aria-label="Eliminar este equipo"
                                                >
                                                    <Trash2 size={15} aria-hidden="true" />
                                                    <span>Eliminar</span>
                                                </button>
                                            )}
                                        </div>

                                        <div className={styles['deviceFormFields']}>
                                            <div className={styles['gridRow']}>
                                                <Input
                                                    label="Problema Principal *"
                                                    value={device.title}
                                                    onChange={(e) => updateDevice(index, 'title', e.target.value)}
                                                    placeholder="Ej: Pantalla Rota / No enciende"
                                                    required
                                                />
                                                <Select
                                                    label="Tipo"
                                                    value={device.deviceType}
                                                    onChange={(e) => updateDevice(index, 'deviceType', e.target.value)}
                                                    options={DEVICE_TYPE_OPTIONS}
                                                />
                                                <Input
                                                    label="Marca / Modelo"
                                                    value={device.deviceModel || ''}
                                                    onChange={(e) => updateDevice(index, 'deviceModel', e.target.value)}
                                                    placeholder="Ej: iPhone 13 Pro"
                                                />
                                            </div>

                                            <div>
                                                <Textarea
                                                    label="Descripción Detallada *"
                                                    value={device.description}
                                                    onChange={(e) => updateDevice(index, 'description', e.target.value)}
                                                    rows={3}
                                                    placeholder="Describe los síntomas, golpes visibles, o detalles importantes..."
                                                    required
                                                />
                                            </div>

                                            <div className={styles['extrasGrid']}>
                                                <Input
                                                    label="🏷️ N° Serie / IMEI"
                                                    value={device.serialNumber || ''}
                                                    onChange={(e) => updateDevice(index, 'serialNumber', e.target.value)}
                                                    placeholder="SN-1234..."
                                                />
                                                <Input
                                                    label="🔌 Accesorios"
                                                    value={device.accessories || ''}
                                                    onChange={(e) => updateDevice(index, 'accessories', e.target.value)}
                                                    placeholder="Cargador, funda..."
                                                />
                                            </div>

                                            <div>
                                                <Input
                                                    label="🔍 Notas de Estado Físico"
                                                    value={device.checkInNotes || ''}
                                                    onChange={(e) => updateDevice(index, 'checkInNotes', e.target.value)}
                                                    placeholder="Rayones en tapa trasera, botón flojo..."
                                                />
                                                <div className={styles['quickTagsContainer']}>
                                                    {CHECKLIST_TAGS.map((tag) => {
                                                        const isSelected = (device.checkInNotes || '').includes(tag);
                                                        return (
                                                            <button
                                                                key={tag}
                                                                type="button"
                                                                className={`${styles['quickTag']} ${isSelected ? styles['quickTagActive'] : ''}`}
                                                                onClick={() => {
                                                                    const current = (device.checkInNotes || '').split(', ').map(s => s.trim()).filter(Boolean);
                                                                    const next = current.includes(tag)
                                                                        ? current.filter(t => t !== tag)
                                                                        : [...current, tag];
                                                                    updateDevice(index, 'checkInNotes', next.join(', '));
                                                                }}
                                                            >
                                                                {tag}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Optional Reception Photos */}
                            <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--color-border)' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '0.5rem' }}>
                                    <div>
                                        <span style={{ fontWeight: 600, fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                                            <Camera size={16} aria-hidden="true" />
                                            Fotos de Recepción (Opcional)
                                        </span>
                                        <p style={{ margin: '0.15rem 0 0', fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                                            Adjunta imágenes o PDF del estado físico al ingresar el equipo (máx. 5MB c/u).
                                        </p>
                                    </div>
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => photoInputRef.current?.click()}
                                        disabled={isPending}
                                        leftIcon={<Camera size={15} aria-hidden="true" />}
                                    >
                                        Agregar fotos
                                    </Button>
                                    <input
                                        ref={photoInputRef}
                                        type="file"
                                        multiple
                                        accept="image/*,application/pdf"
                                        onChange={handlePhotoSelect}
                                        className="hidden"
                                        aria-label="Seleccionar fotos de recepción"
                                    />
                                </div>

                                {photos.length > 0 && (
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem' }}>
                                        {photos.map((file, idx) => (
                                            <span
                                                key={`${file.name}-${idx}`}
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '0.4rem',
                                                    padding: '0.3rem 0.6rem',
                                                    borderRadius: '999px',
                                                    fontSize: '0.8rem',
                                                    background: 'var(--color-surface-secondary, rgba(59,130,246,0.1))',
                                                    border: '1px solid var(--color-border)',
                                                }}
                                            >
                                                <span>{file.name}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => removePhoto(idx)}
                                                    aria-label={`Quitar ${file.name}`}
                                                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'inline-flex', color: 'inherit' }}
                                                >
                                                    <X size={14} aria-hidden="true" />
                                                </button>
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Submit and validation helper footer */}
                            <div className={styles['cardFooter']}>
                                <div className={styles['submitHelper']}>
                                    {!customer ? (
                                        <span className={styles['hintWarning']}>⚠️ Selecciona o ingresa un cliente</span>
                                    ) : !selectedTemplate && devices.some(d => !d.title || !d.description) ? (
                                        <span className={styles['hintWarning']}>⚠️ Completa el problema y descripción</span>
                                    ) : (
                                        <span className={styles['hintSuccess']}>✓ Listo para registrar la orden</span>
                                    )}
                                </div>
                                <Button
                                    type="submit"
                                    disabled={isSubmitDisabled}
                                    className={styles['submitBtn']}
                                    isLoading={isPending}
                                    variant="primary"
                                    size="lg"
                                    leftIcon={<FileText size={18} aria-hidden="true" />}
                                >
                                    Registrar Orden de Servicio
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            </form>
        </div>
    );
}
