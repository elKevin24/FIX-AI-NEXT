'use client';

import { useState } from 'react';
import type { PaymentMethod } from '@prisma/client';
import { formatCurrency, PAYMENT_METHOD_LABELS } from '@/lib/utils';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import styles from '../pos.module.css';

export interface PaymentItem {
    id: string;
    amount: number;
    paymentMethod: PaymentMethod;
    transactionRef?: string;
}

interface POSPaymentModalProps {
    isOpen: boolean;
    total: number;
    totalPaid: number;
    remaining: number;
    change: number;
    payments: PaymentItem[];
    notes: string;
    error?: string | null;
    hasOpenCashRegister: boolean;
    isSubmitting: boolean;
    onClose: () => void;
    onAddPayment: (method: PaymentMethod, amount: number, ref?: string) => void;
    onRemovePayment: (id: string) => void;
    onNotesChange: (notes: string) => void;
    onProcessSale: () => void;
}

export default function POSPaymentModal({
    isOpen,
    total,
    totalPaid,
    remaining,
    change,
    payments,
    notes,
    error,
    hasOpenCashRegister,
    isSubmitting,
    onClose,
    onAddPayment,
    onRemovePayment,
    onNotesChange,
    onProcessSale,
}: POSPaymentModalProps) {
    if (!isOpen) return null;

    return (
        <div className={styles['modalOverlay']}>
            <div className={styles['modal']}>
                <div className={styles['modalHeader']}>
                    <h2>Procesar Pago</h2>
                    <button
                        className={styles['modalClose']}
                        onClick={onClose}
                        aria-label="Cerrar modal de pago"
                    >
                        &times;
                    </button>
                </div>

                <div className={styles['modalBody']}>
                    {error && (
                        <Alert variant="error">
                            {error}
                        </Alert>
                    )}

                    {/* Payment Summary */}
                    <div className={styles['paymentSummary']}>
                        <div className={styles['summaryRow']}>
                            <span>Total a pagar</span>
                            <span className={styles['summaryTotal']}>{formatCurrency(total)}</span>
                        </div>
                        <div className={styles['summaryRow']}>
                            <span>Pagado</span>
                            <span>{formatCurrency(totalPaid)}</span>
                        </div>
                        {remaining > 0 && (
                            <div className={`${styles['summaryRow']} ${styles['remaining']}`}>
                                <span>Pendiente</span>
                                <span>{formatCurrency(remaining)}</span>
                            </div>
                        )}
                        {change > 0 && (
                            <div className={`${styles['summaryRow']} ${styles['change']}`}>
                                <span>Cambio</span>
                                <span>{formatCurrency(change)}</span>
                            </div>
                        )}
                    </div>

                    {/* Payment Methods */}
                    <div className={styles['paymentMethods']}>
                        <h3>Agregar Pago</h3>
                        <PaymentForm
                            remainingAmount={remaining > 0 ? remaining : 0}
                            hasOpenCashRegister={hasOpenCashRegister}
                            onAdd={onAddPayment}
                        />
                    </div>

                    {/* Added Payments */}
                    {payments.length > 0 && (
                        <div className={styles['paymentsList']}>
                            <h3>Pagos Agregados</h3>
                            {payments.map((payment) => (
                                <div key={payment.id} className={styles['paymentItem']}>
                                    <span className={styles['paymentMethod']}>
                                        {PAYMENT_METHOD_LABELS[payment.paymentMethod] || payment.paymentMethod}
                                    </span>
                                    <span className={styles['paymentAmount']}>
                                        {formatCurrency(payment.amount)}
                                    </span>
                                    <button
                                        className={styles['removePaymentBtn']}
                                        onClick={() => onRemovePayment(payment.id)}
                                        aria-label={`Eliminar pago ${PAYMENT_METHOD_LABELS[payment.paymentMethod] || payment.paymentMethod} de ${formatCurrency(payment.amount)}`}
                                    >
                                        &times;
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Notes */}
                    <div className={styles['notesSection']}>
                        <label className={styles['label']}>Notas (opcional)</label>
                        <textarea
                            value={notes}
                            onChange={(e) => onNotesChange(e.target.value)}
                            placeholder="Notas adicionales..."
                            className={styles['notesInput']}
                        />
                    </div>
                </div>

                <div className={styles['modalFooter']}>
                    <Button
                        variant="outline"
                        onClick={onClose}
                    >
                        Cancelar
                    </Button>
                    <Button
                        variant="primary"
                        onClick={onProcessSale}
                        disabled={isSubmitting || totalPaid < total}
                        isLoading={isSubmitting}
                    >
                        {isSubmitting ? 'Procesando...' : 'Completar Venta'}
                    </Button>
                </div>
            </div>
        </div>
    );
}

interface PaymentFormProps {
    remainingAmount: number;
    hasOpenCashRegister: boolean;
    onAdd: (method: PaymentMethod, amount: number, ref?: string) => void;
}

function PaymentForm({ remainingAmount, hasOpenCashRegister, onAdd }: PaymentFormProps) {
    const [method, setMethod] = useState<PaymentMethod>(hasOpenCashRegister ? 'CASH' : 'CARD');
    const [amount, setAmount] = useState(remainingAmount);
    const [transactionRef, setTransactionRef] = useState('');

    const cashBlocked = method === 'CASH' && !hasOpenCashRegister;

    const handleAdd = () => {
        if (amount <= 0 || cashBlocked) return;
        onAdd(method, amount, transactionRef || undefined);
        setAmount(remainingAmount - amount > 0 ? remainingAmount - amount : 0);
        setTransactionRef('');
    };

    const needsRef = method === 'CARD' || method === 'TRANSFER';

    return (
        <div className={styles['paymentForm']}>
            <div className={styles['paymentFormRow']}>
                <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                    className={styles['methodSelect']}
                    aria-label="Método de pago"
                >
                    <option value="CASH">Efectivo</option>
                    <option value="CARD">Tarjeta</option>
                    <option value="TRANSFER">Transferencia</option>
                    <option value="CHECK">Cheque</option>
                    <option value="OTHER">Otro</option>
                </select>
                <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(parseFloat(e.target.value) || 0)}
                    placeholder="Monto"
                    aria-label="Monto del pago"
                />
            </div>
            {cashBlocked && (
                <Alert variant="warning">
                    No hay una caja abierta. Abre una caja o elige otro método de pago (tarjeta,
                    transferencia o cheque) para completar la venta.
                </Alert>
            )}
            {needsRef && (
                <Input
                    placeholder="Referencia de transacción"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                />
            )}
            <Button
                variant="secondary"
                onClick={handleAdd}
                disabled={amount <= 0 || cashBlocked}
            >
                Agregar Pago
            </Button>
        </div>
    );
}
