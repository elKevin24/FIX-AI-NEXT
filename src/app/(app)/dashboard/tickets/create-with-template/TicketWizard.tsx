'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import TemplateSelector, {
  ServiceTemplate,
} from '@/components/tickets/TemplateSelector';
import CustomerSearch from '@/components/tickets/CustomerSearch';
import SuggestedPartsList from '@/components/tickets/SuggestedPartsList';
import { Input, Select, Textarea, Button, Alert } from '@/components/ui';
import { createTicketFromTemplate } from '@/lib/actions/service-template-actions';
import { createBatchTickets } from '@/lib/actions';
import PageHeader from '@/components/PageHeader';
import styles from './TicketWizard.module.css';

interface Customer {
  id?: string;
  name: string;
  email?: string;
  phone?: string;
  dpi?: string;
  nit?: string;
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

const PRIORITY_OPTIONS = [
  { value: 'LOW', label: 'Baja' },
  { value: 'MEDIUM', label: 'Media' },
  { value: 'HIGH', label: 'Alta' },
  { value: 'URGENT', label: 'Urgente' },
];

export default function TicketWizard() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [selectedTemplate, setSelectedTemplate] =
    useState<ServiceTemplate | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);

  // Ticket fields (auto-filled from template or manual)
  const [deviceType, setDeviceType] = useState('PC');
  const [deviceModel, setDeviceModel] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('MEDIUM');
  const [serialNumber, setSerialNumber] = useState('');
  const [accessories, setAccessories] = useState('');
  const [checkInNotes, setCheckInNotes] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [addedOptionalPartIds, setAddedOptionalPartIds] = useState<Set<string>>(new Set());

  // Synchronize fields when template selection changes
  const handleTemplateChange = (template: ServiceTemplate | null) => {
    setSelectedTemplate(template);
    if (template) {
      setTitle(template.defaultTitle);
      setDescription(template.defaultDescription);
      setPriority(template.defaultPriority);
    } else {
      setTitle('');
      setDescription('');
      setPriority('MEDIUM');
    }
  };

  const handleSubmit = async () => {
    if (!customer) {
      setError('Por favor selecciona o crea un cliente');
      return;
    }

    if (!title || !description) {
      setError('Por favor completa todos los campos requeridos');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      if (selectedTemplate) {
        // Create ticket from template (with atomic stock consumption)
        const formData = new FormData();
        formData.append('templateId', selectedTemplate.id);
        if (deviceType) formData.append('deviceType', deviceType);
        if (deviceModel) formData.append('deviceModel', deviceModel);
        formData.append('customerId', customer.id!);
        formData.append('optionalParts', JSON.stringify(Array.from(addedOptionalPartIds)));

        const ticket = await createTicketFromTemplate(formData);

        setSuccess(true);
        setTimeout(() => {
          router.push(`/dashboard/tickets/${ticket.id}`);
        }, 1500);
      } else {
        // Manual ticket creation (original flow)
        const formData = new FormData();
        formData.set('customerName', customer.name);
        if (customer.id) formData.set('customerId', customer.id);
        if (customer.email) formData.set('customerEmail', customer.email);
        if (customer.phone) formData.set('customerPhone', customer.phone);
        if (customer.dpi) formData.set('customerDpi', customer.dpi);
        if (customer.nit) formData.set('customerNit', customer.nit);

        formData.set(
          'tickets',
          JSON.stringify([
            {
              title,
              description,
              deviceType,
              deviceModel,
              serialNumber,
              accessories,
              checkInNotes,
            },
          ])
        );

        const result = await createBatchTickets(null, formData);

        if (result && !result.message) {
          setSuccess(true);
          setTimeout(() => {
            router.push('/dashboard/tickets');
          }, 1500);
        } else {
          setError(result?.message || 'Error al crear el ticket');
        }
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error inesperado al crear el ticket';
      setError(message || 'Error inesperado al crear el ticket');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles['container']}>
      <div className={styles['wizard']}>
        <PageHeader
          title="Nuevo Ticket - Asistente Guiado"
          subtitle="Crea tickets rápidamente con plantillas predefinidas o manualmente"
          actions={
            <Button as={Link} href="/dashboard/tickets" variant="secondary" size="sm" leftIcon={<span aria-hidden="true">←</span>}>
              Volver a Tickets
            </Button>
          }
        />

        {/* Progress Steps */}
        <div className={styles['steps']}>
          <div className={`${styles['step']} ${step >= 1 ? styles['stepActive'] : ''}`}>
            <div className={styles['stepNumber']}>1</div>
            <span>Plantilla</span>
          </div>
          <div className={`${styles['stepLine']} ${step >= 2 ? styles['stepLineActive'] : ''}`} />
          <div className={`${styles['step']} ${step >= 2 ? styles['stepActive'] : ''}`}>
            <div className={styles['stepNumber']}>2</div>
            <span>Cliente</span>
          </div>
          <div className={`${styles['stepLine']} ${step >= 3 ? styles['stepLineActive'] : ''}`} />
          <div className={`${styles['step']} ${step >= 3 ? styles['stepActive'] : ''}`}>
            <div className={styles['stepNumber']}>3</div>
            <span>Detalles</span>
          </div>
        </div>

        {error && (
          <Alert variant="error" className={styles['alert']}>
            {error}
          </Alert>
        )}

        {success && (
          <Alert variant="success" className={styles['alert']}>
            ✅ Ticket creado exitosamente. Redirigiendo...
          </Alert>
        )}

        {/* Step 1: Template Selection */}
        {step === 1 && (
          <div className={styles['stepContent']}>
            <TemplateSelector
              selectedTemplate={selectedTemplate}
              onSelect={handleTemplateChange}
            />

            <div className={styles['actions']}>
              <Button
                onClick={() => setStep(2)}
                variant="primary"
                size="base"
                disabled={false}
              >
                Continuar
              </Button>
            </div>
          </div>
        )}

        {/* Step 2: Customer Selection */}
        {step === 2 && (
          <div className={styles['stepContent']}>
            <div className={styles['card']}>
              <h2 className={styles['cardTitle']}>Información del Cliente</h2>

              <CustomerSearch
                onSelect={(c) =>
                  setCustomer({
                    id: 'id' in c ? c.id : undefined,
                    name: c.name,
                    email: 'email' in c ? c.email || undefined : undefined,
                    phone: 'phone' in c ? c.phone || undefined : undefined,
                    dpi: 'dpi' in c ? c.dpi || undefined : undefined,
                    nit: 'nit' in c ? c.nit || undefined : undefined,
                  })
                }
                selectedCustomer={customer}
              />

              {customer && customer.id && (
                <div className={styles['customerSelected']}>
                  <div className={styles['checkIcon']}>
                    <span>✓</span>
                  </div>
                  <div>
                    <p className={styles['customerName']}>{customer.name}</p>
                    {(customer.email || customer.phone || customer.nit) && (
                      <div className={styles['customerDetail']}>
                        {customer.email && <span style={{ display: 'block' }}>{customer.email}</span>}
                        {customer.phone && <span style={{ display: 'block' }}>{customer.phone}</span>}
                        {customer.nit && <span style={{ display: 'block' }}>NIT: {customer.nit}</span>}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {customer && !customer.id && (
                <div className={styles['newCustomerFields']}>
                  <p className={styles['newCustomerHint']}>
                    Completando estos campos se creará un cliente nuevo
                  </p>
                  <div className={styles['grid2']}>
                    <Input
                      label="📧 Email (opcional)"
                      type="email"
                      placeholder="cliente@ejemplo.com"
                      value={customer.email || ''}
                      onChange={(e) =>
                        setCustomer({ ...customer, email: e.target.value })
                      }
                    />
                    <Input
                      label="📱 Teléfono (opcional)"
                      type="tel"
                      placeholder="12345678"
                      value={customer.phone || ''}
                      onChange={(e) =>
                        setCustomer({ ...customer, phone: e.target.value })
                      }
                    />
                    <Input
                      label="🆔 DPI (opcional)"
                      type="text"
                      placeholder="1234567890123"
                      value={customer.dpi || ''}
                      onChange={(e) =>
                        setCustomer({ ...customer, dpi: e.target.value })
                      }
                    />
                    <Input
                      label="📄 NIT (opcional)"
                      type="text"
                      placeholder="123456-7"
                      value={customer.nit || ''}
                      onChange={(e) =>
                        setCustomer({ ...customer, nit: e.target.value })
                      }
                    />
                  </div>
                </div>
              )}
            </div>

            <div className={styles['actions']}>
              <Button
                onClick={() => setStep(1)}
                variant="secondary"
                size="base"
                leftIcon={<span aria-hidden="true">←</span>}
              >
                Atrás
              </Button>
              <Button
                onClick={() => setStep(3)}
                variant="primary"
                size="base"
                disabled={!customer}
              >
                Continuar
              </Button>
            </div>
          </div>
        )}

        {/* Step 3: Ticket Details */}
        {step === 3 && (
          <div className={styles['stepContent']}>
            <div className={styles['card']}>
              <h2 className={styles['cardTitle']}>Detalles del Ticket</h2>

              <div className={styles['grid2']}>
                <Select
                  label="Tipo de Dispositivo"
                  options={DEVICE_TYPE_OPTIONS}
                  value={deviceType}
                  onChange={(e) => setDeviceType(e.target.value)}
                />
                <Input
                  label="Modelo"
                  type="text"
                  placeholder="Ej: Dell Inspiron 15"
                  value={deviceModel}
                  onChange={(e) => setDeviceModel(e.target.value)}
                />
              </div>

              <Input
                label="Título del Ticket"
                type="text"
                required
                placeholder="Ej: Reparación de pantalla rota"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />

              <Textarea
                label="Descripción del Problema"
                required
                placeholder="Describe el problema en detalle..."
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />

              <div className={styles['grid2']}>
                <Input
                  label="Número de Serie (opcional)"
                  type="text"
                  placeholder="SN123456"
                  value={serialNumber}
                  onChange={(e) => setSerialNumber(e.target.value)}
                />
                <Select
                  label="Prioridad"
                  options={PRIORITY_OPTIONS}
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                />
              </div>

              <Input
                label="Accesorios Entregados (opcional)"
                type="text"
                placeholder="Ej: Cargador, mouse, teclado"
                value={accessories}
                onChange={(e) => setAccessories(e.target.value)}
              />

              <Textarea
                label="Notas de Recepción (opcional)"
                placeholder="Condiciones físicas, daños visibles, etc."
                rows={3}
                value={checkInNotes}
                onChange={(e) => setCheckInNotes(e.target.value)}
              />

              {selectedTemplate && selectedTemplate.defaultParts.length > 0 && (
                <>
                  {/* Required Parts Section */}
                  {selectedTemplate.defaultParts.filter(dp => dp.required).length > 0 && (
                    <div className={styles['requiredPartsInfo']}>
                      <h3 className={styles['requiredPartsTitle']}>
                        Repuestos Requeridos (Consumo Automático)
                      </h3>
                      <ul className={styles['partsList']}>
                        {selectedTemplate.defaultParts
                          .filter(dp => dp.required)
                          .map((dp) => (
                            <li key={dp.id} className={styles['requiredPartItem']}>
                              <span className={styles['partName']}>{dp.part.name}</span>
                              <span className={styles['partQty']}>
                                Cantidad: {dp.quantity}
                              </span>
                              <span className={styles['partStock']}>
                                Stock: {dp.part.quantity}
                              </span>
                            </li>
                          ))}
                      </ul>
                    </div>
                  )}

                  {/* Suggested Parts Section */}
                  {selectedTemplate.defaultParts.filter(dp => !dp.required).length > 0 && (
                    <SuggestedPartsList
                      parts={selectedTemplate.defaultParts
                        .filter(dp => !dp.required)
                        .map(dp => ({
                          partId: dp.part.id,
                          name: dp.part.name,
                          sku: dp.part.sku,
                          quantity: dp.quantity,
                          price: dp.part.price,
                          stockAvailable: dp.part.quantity,
                        }))}
                      onAddPart={(partId, quantity) => {
                        setAddedOptionalPartIds(prev => new Set(prev).add(partId));
                        // Note: En una implementación real, esto se envía con el formulario
                      }}
                      addedPartIds={addedOptionalPartIds}
                    />
                  )}
                </>
              )}
            </div>

            <div className={styles['actions']}>
              <Button
                onClick={() => setStep(2)}
                variant="secondary"
                size="base"
                leftIcon={<span aria-hidden="true">←</span>}
              >
                Atrás
              </Button>
              <Button
                onClick={handleSubmit}
                variant="primary"
                size="base"
                isLoading={loading}
                disabled={loading || !title || !description}
              >
                Crear Ticket
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
