'use client';

import { useActionState, useState } from 'react';
import { updatePart, deletePart } from '@/lib/actions';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import { Card, CardHeader, CardTitle, CardDescription, CardBody, Button, Input, Alert } from '@/components/ui';
import { ArrowLeft, Package, AlertTriangle, Trash2, Info } from 'lucide-react';
import formStyles from '@/components/ui/Form.module.css';
import styles from './PartEditForm.module.css';

interface Part {
    id: string;
    name: string;
    sku: string | null;
    category?: string | null;
    location?: string | null;
    quantity: number;
    minStock?: number;
    cost: number | string | { toString(): string };
    price: number | string | { toString(): string };
    tenant: {
        id: string;
        name: string;
    };
}

interface Props {
    part: Part;
    isAdmin: boolean;
    hasUsageRecords: boolean;
    currency: string;
}

export default function PartEditForm({ part, isAdmin, hasUsageRecords, currency }: Props) {
    const [updateState, updateAction, isUpdating] = useActionState(updatePart, null);
    const [deleteState, deleteAction, isDeleting] = useActionState(deletePart, null);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

    return (
        <div className={styles['page']}>
            <PageHeader
                title="Editar Repuesto"
                subtitle={`Repuesto #${part.id.slice(0, 8)} - ${part.name}`}
                actions={
                    <Button as={Link} href="/dashboard/parts" variant="secondary" size="sm" leftIcon={<ArrowLeft size={16} aria-hidden="true" />}>
                        Volver a Repuestos
                    </Button>
                }
            />

            <div className={styles['layoutGrid']}>
                {/* Main Form */}
                <Card>
                    <CardHeader>
                        <div className={styles['cardHeaderRow']}>
                            <div className={styles['headerIcon']}>
                                <Package size={18} aria-hidden="true" />
                            </div>
                            <div>
                                <CardTitle>Información del Repuesto</CardTitle>
                                <CardDescription>Modifica el nombre, código SKU, stock y precios</CardDescription>
                            </div>
                        </div>
                    </CardHeader>
                    <CardBody>
                        <form action={updateAction} className={formStyles['form']}>
                            <input type="hidden" name="partId" value={part.id} />

                            <Input
                                id="name"
                                name="name"
                                label="Nombre del Repuesto *"
                                type="text"
                                required
                                defaultValue={part.name}
                            />

                            <div className={formStyles['formRow']}>
                                <Input
                                    id="sku"
                                    name="sku"
                                    label="SKU / Código"
                                    type="text"
                                    defaultValue={part.sku || ''}
                                />

                                <Input
                                    id="category"
                                    name="category"
                                    label="Categoría"
                                    type="text"
                                    placeholder="Ej: Pantallas, Baterías, Conectores"
                                    defaultValue={part.category || ''}
                                />
                            </div>

                            <div className={formStyles['formRow']}>
                                <Input
                                    id="location"
                                    name="location"
                                    label="Ubicación en Almacén"
                                    type="text"
                                    placeholder="Ej: Estante A-3"
                                    defaultValue={part.location || ''}
                                />

                                <Input
                                    id="minStock"
                                    name="minStock"
                                    label="Stock Mínimo (Alerta)"
                                    type="number"
                                    min="0"
                                    defaultValue={part.minStock ?? 5}
                                />
                            </div>

                            <div className={formStyles['formRow']}>
                                <Input
                                    id="quantity"
                                    name="quantity"
                                    label="Cantidad en Stock *"
                                    type="number"
                                    required
                                    min="0"
                                    defaultValue={part.quantity}
                                />

                                <Input
                                    id="cost"
                                    name="cost"
                                    label={`Costo (${currency}) *`}
                                    type="number"
                                    required
                                    min="0"
                                    step="0.01"
                                    defaultValue={Number(part.cost)}
                                />
                            </div>

                            <Input
                                id="price"
                                name="price"
                                label={`Precio Venta (${currency}) *`}
                                type="number"
                                required
                                min="0"
                                step="0.01"
                                defaultValue={Number(part.price)}
                            />

                            {updateState?.message && (
                                <Alert variant={updateState.message.includes('éxito') || updateState.message.includes('correctamente') ? 'info' : 'error'}>
                                    {updateState.message}
                                </Alert>
                            )}

                            <div className={formStyles['actions']}>
                                <Button
                                    as={Link}
                                    href="/dashboard/parts"
                                    variant="secondary"
                                >
                                    Cancelar
                                </Button>
                                <Button
                                    type="submit"
                                    variant="primary"
                                    isLoading={isUpdating}
                                >
                                    Guardar Cambios
                                </Button>
                            </div>
                        </form>
                    </CardBody>
                </Card>

                {/* Sidebar */}
                <div className={styles['sidebarColumn']}>
                    {/* Status Card */}
                    <Card>
                        <CardHeader>
                            <div className={styles['cardHeaderRow']}>
                                <div className={styles['infoIcon']}>
                                    <Info size={16} aria-hidden="true" />
                                </div>
                                <CardTitle className={styles['cardTitleSmall']}>Resumen</CardTitle>
                            </div>
                        </CardHeader>
                        <CardBody>
                            <div className={styles['summaryList']}>
                                <div className={styles['summaryRow']}>
                                    <span className={styles['summaryLabel']}>ID:</span>
                                    <code className={styles['summaryCode']}>{part.id.slice(0, 8)}</code>
                                </div>
                                <div className={styles['summaryRow']}>
                                    <span className={styles['summaryLabel']}>Tenant:</span>
                                    <strong>{part.tenant.name}</strong>
                                </div>
                                <div className={styles['summaryRow']}>
                                    <span className={styles['summaryLabel']}>Estado Stock:</span>
                                    {part.quantity === 0 ? (
                                        <span className={styles['stockOut']}>Agotado</span>
                                    ) : part.quantity <= (part.minStock ?? 5) ? (
                                        <span className={styles['stockLow']}>Stock Bajo ({part.quantity})</span>
                                    ) : (
                                        <span className={styles['stockOk']}>En Stock ({part.quantity})</span>
                                    )}
                                </div>
                            </div>
                        </CardBody>
                    </Card>

                    {/* Delete Section */}
                    {isAdmin && (
                        <Card className={styles['dangerCard']}>
                            <CardHeader>
                                <div className={styles['cardHeaderRow']}>
                                    <div className={styles['dangerIcon']}>
                                        <AlertTriangle size={16} aria-hidden="true" />
                                    </div>
                                    <CardTitle className={styles['dangerTitle']}>Zona de Peligro</CardTitle>
                                </div>
                            </CardHeader>
                            <CardBody>
                                {hasUsageRecords ? (
                                    <Alert variant="warning">
                                        ⚠️ Este repuesto tiene registros de uso en tickets y no puede ser eliminado.
                                    </Alert>
                                ) : !showDeleteConfirm ? (
                                    <Button
                                        type="button"
                                        onClick={() => setShowDeleteConfirm(true)}
                                        disabled={hasUsageRecords}
                                        variant="danger"
                                        size="sm"
                                        leftIcon={<Trash2 size={15} aria-hidden="true" />}
                                        fullWidth
                                    >
                                        Eliminar Repuesto
                                    </Button>
                                ) : (
                                    <div className={styles['deleteConfirm']}>
                                        <p className={styles['dangerText']}>
                                            ¿Eliminar este repuesto? Esta acción no se puede deshacer.
                                        </p>

                                        <form action={deleteAction}>
                                            <input type="hidden" name="partId" value={part.id} />

                                            {deleteState?.message && (
                                                <Alert variant="error">{deleteState.message}</Alert>
                                            )}

                                            <div className={styles['confirmActions']}>
                                                <Button
                                                    type="submit"
                                                    variant="danger"
                                                    size="sm"
                                                    isLoading={isDeleting}
                                                >
                                                    Confirmar
                                                </Button>
                                                <Button
                                                    type="button"
                                                    onClick={() => setShowDeleteConfirm(false)}
                                                    variant="secondary"
                                                    size="sm"
                                                >
                                                    Cancelar
                                                </Button>
                                            </div>
                                        </form>
                                    </div>
                                )}
                            </CardBody>
                        </Card>
                    )}
                </div>
            </div>
        </div>
    );
}

