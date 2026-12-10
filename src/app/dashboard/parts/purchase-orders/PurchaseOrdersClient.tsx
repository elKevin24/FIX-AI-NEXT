'use client';

import React, { useState, useTransition } from 'react';
import {
  createPurchaseOrder,
  updatePurchaseOrderStatus,
  type SerializedPurchaseOrder,
} from '@/lib/purchase-order-actions';
import { formatCurrency } from '@/lib/utils';
import { useLocale } from '@/contexts/LocaleContext';
import styles from './purchase-orders.module.css';

interface PartOption {
  id: string;
  name: string;
  sku: string;
  cost: number;
  quantity: number;
}

interface PurchaseOrdersClientProps {
  initialOrders: SerializedPurchaseOrder[];
  parts: PartOption[];
  canManageStatus: boolean;
  canCreate: boolean;
}

interface DraftItem {
  partId: string;
  quantity: number;
  unitCost: number;
}

export default function PurchaseOrdersClient({
  initialOrders,
  parts,
  canManageStatus,
  canCreate,
}: PurchaseOrdersClientProps) {
  const { t } = useLocale();
  const [supplier, setSupplier] = useState('');
  const [items, setItems] = useState<DraftItem[]>(() =>
    parts[0]
      ? [{ partId: parts[0].id, quantity: 1, unitCost: parts[0].cost }]
      : []
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handlePartChange = (index: number, nextPartId: string) => {
    const matched = parts.find((p) => p.id === nextPartId);
    setItems((prev) =>
      prev.map((row, idx) =>
        idx === index
          ? {
              ...row,
              partId: nextPartId,
              unitCost: matched ? matched.cost : row.unitCost,
            }
          : row
      )
    );
  };

  const handleAddRow = () => {
    const first = parts[0];
    if (!first) return;
    setItems((prev) => [
      ...prev,
      { partId: first.id, quantity: 1, unitCost: first.cost },
    ]);
  };

  const handleRemoveRow = (index: number) => {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const draftTotal = items.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitCost) || 0),
    0
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await createPurchaseOrder({
        supplier,
        items: items.map((i) => ({
          partId: i.partId,
          quantity: Number(i.quantity),
          unitCost: Number(i.unitCost),
        })),
      });
      setFeedback(res.message || null);
      if (res.success) {
        setSupplier('');
      }
    });
  };

  const handleStatusChange = (
    orderId: string,
    status: 'RECEIVED' | 'CANCELLED'
  ) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await updatePurchaseOrderStatus(orderId, status);
      setFeedback(res.message || null);
    });
  };

  return (
    <div className={styles['layoutGrid']}>
      {canCreate && (
        <section className={styles['panelCard']} aria-labelledby="new-po-title">
          <div className={styles['panelHeader']}>
            <h2 id="new-po-title" className={styles['panelTitle']}>
              {t('po.newTitle')}
            </h2>
            <button
              type="button"
              onClick={handleAddRow}
              className={styles['iconBtn']}
              disabled={parts.length === 0 || isPending}
            >
              {t('po.addItem')}
            </button>
          </div>
          <form onSubmit={handleSubmit} className={styles['formBody']}>
            <div className={styles['fieldGroup']}>
              <label htmlFor="po-supplier" className={styles['label']}>
                {t('po.supplier')}
              </label>
              <input
                id="po-supplier"
                type="text"
                required
                minLength={2}
                maxLength={120}
                placeholder={t('po.supplierPlaceholder')}
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                className={styles['input']}
              />
            </div>

            <div className={styles['fieldGroup']}>
              <span className={styles['label']}>{t('po.partsHeader')}</span>
              {items.map((item, idx) => (
                <div key={idx} className={styles['itemRow']}>
                  <select
                    aria-label={`${t('nav.parts')} #${idx + 1}`}
                    value={item.partId}
                    onChange={(e) => handlePartChange(idx, e.target.value)}
                    className={styles['select']}
                  >
                    {parts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.sku}) · Stock: {p.quantity}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    required
                    aria-label={`Qty #${idx + 1}`}
                    value={item.quantity}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, quantity: Number(e.target.value) } : r
                        )
                      )
                    }
                    className={styles['input']}
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    aria-label={`Cost #${idx + 1}`}
                    value={item.unitCost}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, unitCost: Number(e.target.value) } : r
                        )
                      )
                    }
                    className={styles['input']}
                  />
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveRow(idx)}
                      className={styles['iconBtn']}
                      aria-label={`Remove #${idx + 1}`}
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>

            {feedback && (
              <div className={styles['feedbackBanner']} role="status">
                {feedback}
              </div>
            )}

            <div className={styles['formFooter']}>
              <span className={styles['totalPreview']}>
                {t('po.total')}: {formatCurrency(draftTotal)}
              </span>
              <button
                type="submit"
                disabled={isPending || items.length === 0}
                className={styles['primaryBtn']}
              >
                {isPending ? t('po.saving') : t('po.createBtn')}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className={styles['panelCard']} aria-labelledby="po-list-title">
        <div className={styles['panelHeader']}>
          <h2 id="po-list-title" className={styles['panelTitle']}>
            {t('po.historyTitle')} ({initialOrders.length})
          </h2>
        </div>
        <div className={styles['tableScroll']}>
          <table className={styles['table']}>
            <thead>
              <tr>
                <th className={styles['th']}>{t('po.colSupplier')}</th>
                <th className={styles['th']}>{t('po.colDate')}</th>
                <th className={styles['th']}>{t('po.colStatus')}</th>
                <th className={styles['th']}>{t('po.colItems')}</th>
                <th className={styles['th']}>{t('po.colTotal')}</th>
                {canManageStatus && <th className={styles['th']}>{t('po.colAction')}</th>}
              </tr>
            </thead>
            <tbody>
              {initialOrders.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManageStatus ? 6 : 5}
                    className={styles['emptyCell']}
                  >
                    {t('po.empty')}
                  </td>
                </tr>
              ) : (
                initialOrders.map((order) => (
                  <tr key={order.id}>
                    <td className={styles['td']}>
                      <strong>{order.supplier}</strong>
                    </td>
                    <td className={styles['td']}>
                      {new Date(order.orderDate).toLocaleDateString()}
                    </td>
                    <td className={styles['td']}>
                      <span
                        className={
                          order.status === 'RECEIVED'
                            ? styles['badgeReceived']
                            : order.status === 'CANCELLED'
                            ? styles['badgeCancelled']
                            : styles['badgePending']
                        }
                      >
                        {t(`po.status.${order.status}`)}
                      </span>
                    </td>
                    <td className={styles['td']}>
                      <div className={styles['itemsSummary']}>
                        {order.items.map((item) => (
                          <span key={item.id} className={styles['itemChip']}>
                            {item.quantity}x {item.partName}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className={styles['td']}>
                      <strong>{formatCurrency(order.totalCost)}</strong>
                    </td>
                    {canManageStatus && (
                      <td className={styles['td']}>
                        {order.status === 'PENDING' ? (
                          <div className={styles['actionGroup']}>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() =>
                                handleStatusChange(order.id, 'RECEIVED')
                              }
                              className={styles['receiveBtn']}
                            >
                              {t('po.receiveBtn')}
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() =>
                                handleStatusChange(order.id, 'CANCELLED')
                              }
                              className={styles['cancelBtn']}
                            >
                              {t('po.cancelBtn')}
                            </button>
                          </div>
                        ) : order.receivedDate ? (
                          <span>
                            {new Date(order.receivedDate).toLocaleDateString()}
                          </span>
                        ) : (
                          <span>-</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
