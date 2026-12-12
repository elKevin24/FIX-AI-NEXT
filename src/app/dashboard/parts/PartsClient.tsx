'use client';

import React from 'react';
import { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/ui/DataTable';
import { Badge, Button } from '@/components/ui';
import Link from 'next/link';
import styles from './parts.module.css';

interface PartData {
    id: string;
    name: string;
    sku: string | null;
    quantity: number;
    minStock: number;
    price: number;
    cost: number;
}

export default function PartsClient({ data }: { data: PartData[] }) {
    const columns: ColumnDef<PartData>[] = [
        {
            accessorKey: 'name',
            header: 'Repuesto',
            cell: ({ row }) => (
                <div className={styles['partCell']}>
                    <span className={styles['partName']}>{row.original.name}</span>
                    {row.original.sku && <span className={styles['partSku']}>SKU: {row.original.sku}</span>}
                </div>
            ),
        },
        {
            accessorKey: 'quantity',
            header: 'Stock',
            cell: ({ row }) => {
                const isLow = row.original.quantity <= row.original.minStock;
                return (
                    <div className={styles['stockCell']}>
                        <span className={`${styles['stockValue']} ${isLow ? styles['stockValueLow'] : ''}`}>
                            {row.original.quantity}
                        </span>
                        {isLow && <Badge variant="error">Bajo</Badge>}
                    </div>
                );
            },
        },
        {
            accessorKey: 'price',
            header: 'Precio',
            cell: ({ row }) => `Q${Number(row.original.price).toFixed(2)}`,
        },
        {
            id: 'margin',
            header: 'Margen',
            cell: ({ row }) => {
                const margin = Number(row.original.price) - Number(row.original.cost);
                const percent = row.original.price > 0 ? (margin / Number(row.original.price)) * 100 : 0;
                return (
                    <span className={margin >= 0 ? styles['marginPositive'] : styles['marginNegative']}>
                        {percent.toFixed(0)}%
                    </span>
                );
            }
        },
        {
            id: 'actions',
            header: 'Acciones',
            cell: ({ row }) => (
                <div className={styles['actionsCell']}>
                    <Button as={Link} href={`/dashboard/parts/${row.original.id}/edit`} variant="ghost" size="sm">
                        Editar
                    </Button>
                </div>
            ),
        },
    ];

    return <DataTable columns={columns} data={data} />;
}
