'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { PaymentMethod } from '@prisma/client';
import { registerPayment } from '@/lib/actions/invoice-actions';
import { formatCurrency } from '@/lib/utils';
import { Button, Modal } from '@/components/ui';
import styles from './invoice-detail.module.css';

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: 'Efectivo',
  CARD: 'Tarjeta',
  TRANSFER: 'Transferencia Bancaria',
  CHECK: 'Cheque',
  OTHER: 'Otro',
};

interface InvoiceDetailClientProps {
  invoice: any;
  tenantSettings?: {
    businessName?: string | null;
    taxName?: string | null;
    invoiceFooter?: string | null;
  } | null;
}

export default function InvoiceDetailClient({ invoice, tenantSettings }: InvoiceDetailClientProps) {
  const router = useRouter();
  const amountId = useId();
  const methodId = useId();
  const referenceId = useId();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form State
  const [amount, setAmount] = useState<string>('');
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [reference, setReference] = useState('');



  const totalPaid = invoice.payments.reduce((sum: number, p: any) => sum + Number(p.amount), 0);
  const remaining = Math.max(0, Number(invoice.total) - totalPaid);
  const isFullyPaid = invoice.status === 'PAID';

  const openPaymentModal = () => {
    setError(null);
    setReference('');
    setAmount(remaining > 0 ? remaining.toFixed(2) : '');
    setIsModalOpen(true);
  };

  const handleRegisterPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      const result = await registerPayment({
        invoiceId: invoice.id,
        amount: parseFloat(amount),
        paymentMethod: method,
        transactionRef: reference,
      });

      if (result) {
        setIsModalOpen(false);
        router.refresh();
      }
    } catch (err: any) {
      setError(err.message || 'Error al registrar el pago');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles['container']}>
      <div className={styles['backButtonContainer']}>
        <Button 
          as={Link} 
          href="/dashboard/invoices" 
          variant="secondary" 
          size="sm"
          leftIcon={<span aria-hidden="true">←</span>}
        >
          Volver a Facturación
        </Button>

        <Button 
          as="a"
          href={`/api/invoices/${invoice.id}/pdf`}
          target="_blank"
          rel="noopener noreferrer"
          variant="secondary"
          size="sm"
          leftIcon={<span aria-hidden="true">🖨️</span>}
        >
          Imprimir PDF
        </Button>
      </div>

      <div className={styles['invoicePaper']}>
        <div className={styles['invoiceHeader']}>
          <div className={styles['brand']}>
            <h2>{tenantSettings?.businessName || 'FIX Workshop'}</h2>
            <p>Servicio Técnico Profesional</p>
          </div>
          <div className={styles['invoiceTitle']}>
            <h1>FACTURA</h1>
            <p>{invoice.invoiceNumber}</p>
            {isFullyPaid && (
              <div className={styles['paidBadge']}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
                PAGADO
              </div>
            )}
          </div>
        </div>

        <div className={styles['infoGrid']}>
          <div className={styles['infoBlock']}>
            <h3>Facturar a</h3>
            <p><strong>{invoice.customerName}</strong></p>
            <p>NIT: {invoice.customerNIT || 'Consumidor Final'}</p>
            {invoice.customerAddress && <p>{invoice.customerAddress}</p>}
          </div>
          <div className={styles['infoBlock']}>
            <h3>Detalles</h3>
            <p>Fecha: {new Date(invoice.issuedAt).toLocaleDateString()}</p>
            <p>Ticket: #{invoice.ticket?.ticketNumber || invoice.ticketId.slice(0,8)}</p>
            <p>Equipo: {invoice.ticket?.deviceType} {invoice.ticket?.deviceModel}</p>
          </div>
        </div>

        <div className={styles['itemsSection']}>
          <table className={styles['itemTable']}>
            <caption className="sr-only">Detalles de la factura</caption>
            <thead>
              <tr>
                <th scope="col">Descripción</th>
                <th scope="col" style={{ textAlign: 'right' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {Number(invoice.laborCost) > 0 && (
                <tr>
                  <td><strong>Mano de Obra / Servicios Técnicos</strong></td>
                  <td style={{ textAlign: 'right' }}>{formatCurrency(Number(invoice.laborCost))}</td>
                </tr>
              )}
              {invoice.ticket?.partsUsed?.map((usage: any) => {
                const unitPrice = Number(usage.priceAtProposal ?? usage.part.price);
                return (
                  <tr key={usage.id}>
                    <td>{usage.part.name} (x{usage.quantity})</td>
                    <td style={{ textAlign: 'right' }}>{formatCurrency(unitPrice * usage.quantity)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className={styles['summarySection']}>
          <div className={styles['summaryTable']}>
            <div className={styles['summaryRow']}>
              <span>Subtotal</span>
              <span>{formatCurrency(Number(invoice.subtotal))}</span>
            </div>
            <div className={styles['summaryRow']}>
              <span>{tenantSettings?.taxName || 'IVA'} ({Number(invoice.taxRate)}%)</span>
              <span>{formatCurrency(Number(invoice.taxAmount))}</span>
            </div>
            {Number(invoice.discountAmount) > 0 && (
              <div className={styles['summaryRow']}>
                <span>Descuento</span>
                <span style={{ color: 'var(--color-error-600)', fontWeight: 600 }}>-{formatCurrency(Number(invoice.discountAmount))}</span>
              </div>
            )}
            <div className={`${styles['summaryRow']} ${styles['total']}`}>
              <span>TOTAL</span>
              <span>{formatCurrency(Number(invoice.total))}</span>
            </div>
          </div>
        </div>

        <div className={styles['footer']}>
          <h3>Notas</h3>
          <p>{invoice.notes || tenantSettings?.invoiceFooter || 'Gracias por su preferencia. Este documento respalda la garantía del servicio realizado.'}</p>
        </div>
      </div>

      <section className={styles['paymentSection']}>
        <div className={styles['paymentHeader']}>
          <h2>Historial de Pagos</h2>
          {!isFullyPaid && (
            <Button variant="primary" size="sm" onClick={openPaymentModal}>
              Registrar Pago
            </Button>
          )}
        </div>

        <div className={styles['paymentList']}>
          {invoice.payments.length > 0 ? (
            invoice.payments.map((p: any) => (
              <div key={p.id} className={styles['paymentItem']}>
                <div className={styles['paymentInfo']}>
                  <span className={styles['paymentMethod']}>
                    {PAYMENT_METHOD_LABELS[p.paymentMethod] || p.paymentMethod}
                  </span>
                  <span className={styles['paymentDate']}>
                    {new Date(p.paidAt).toLocaleString()} - Recibido por: {p.receivedBy?.name || 'Sistema'}
                  </span>
                  {p.transactionRef && <span className={styles['paymentDate']}>Ref: {p.transactionRef}</span>}
                </div>
                <div className={styles['paymentAmount']}>
                  +{formatCurrency(Number(p.amount))}
                </div>
              </div>
            ))
          ) : (
            <div className={styles['emptyState']} style={{ background: 'var(--color-surface)', borderRadius: '1rem', border: '1px dashed var(--color-border-medium)' }}>
              No hay pagos registrados para esta factura.
            </div>
          )}
        </div>
      </section>

      {/* Modal de Pago accesible con focus trap y Escape */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Registrar Pago"
        size="sm"
      >
        <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.875rem', marginBottom: '1rem' }}>
          Deuda pendiente: <strong>{formatCurrency(remaining)}</strong>
        </p>

        <form onSubmit={handleRegisterPayment}>
          {error && (
            <div
              role="alert"
              className={styles['errorMessage']}
              style={{ color: 'var(--color-error-600)', marginBottom: '1rem', fontSize: '0.875rem' }}
            >
              {error}
            </div>
          )}

          <div className={styles['formGroup']}>
            <label htmlFor={amountId}>Monto a Pagar</label>
            <input
              id={amountId}
              type="number"
              step="0.01"
              min="0.01"
              required
              max={remaining}
              className={styles['input']}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
            />
          </div>

          <div className={styles['formGroup']}>
            <label htmlFor={methodId}>Método de Pago</label>
            <select
              id={methodId}
              className={styles['select']}
              value={method}
              onChange={(e) => setMethod(e.target.value as PaymentMethod)}
            >
              <option value="CASH">Efectivo</option>
              <option value="CARD">Tarjeta (Débito/Crédito)</option>
              <option value="TRANSFER">Transferencia Bancaria</option>
              <option value="OTHER">Otro</option>
            </select>
          </div>

          <div className={styles['formGroup']}>
            <label htmlFor={referenceId}>Referencia (Opcional)</label>
            <input
              id={referenceId}
              type="text"
              className={styles['input']}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="No. de boleta o transacción"
            />
          </div>

          <div className={styles['buttonGroup']}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSubmitting}
              disabled={isSubmitting}
            >
              Confirmar Pago
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
