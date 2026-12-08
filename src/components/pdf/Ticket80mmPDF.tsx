import React from 'react';
import { Document, Page, Text, View, Image, StyleSheet } from '@react-pdf/renderer';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import {
    Ticket80mmData,
    TICKET_STATUS_LABELS,
    TICKET_PRIORITY_LABELS,
} from '@/types/ticket80mm';

export interface Ticket80mmPDFProps {
    ticket: Ticket80mmData;
    qrDataUrl?: string | null;
    showParts?: boolean;
    showServices?: boolean;
    showCostSummary?: boolean;
}

const SPANISH_STATUS_LABELS: Record<string, string> = {
    ...TICKET_STATUS_LABELS,
    ABIERTO: 'Abierto',
    EN_PROCESO: 'En Proceso',
    ESPERANDO_REPUESTOS: 'Esperando Repuestos',
    RESUELTO: 'Resuelto',
    CERRADO: 'Cerrado',
    CANCELADO: 'Cancelado',
    ELIMINADO: 'Eliminado',
};

// Rollo térmico de 80mm (~226.77 pt de ancho) con altura amplia para corte continuo
const styles = StyleSheet.create({
    page: {
        width: 226.77,
        paddingHorizontal: 10,
        paddingVertical: 12,
        fontSize: 7.5,
        fontFamily: 'Helvetica',
        backgroundColor: '#ffffff',
        color: '#000000',
    },
    header: {
        alignItems: 'center',
        borderBottom: '1 dashed #111827',
        paddingBottom: 6,
        marginBottom: 6,
    },
    companyName: {
        fontSize: 10.5,
        fontWeight: 'bold',
        textAlign: 'center',
        marginBottom: 2,
    },
    documentTitle: {
        fontSize: 8,
        fontWeight: 'bold',
        letterSpacing: 0.5,
        marginBottom: 2,
    },
    ticketId: {
        fontSize: 9.5,
        fontFamily: 'Courier',
        fontWeight: 'bold',
        marginBottom: 3,
    },
    section: {
        borderBottom: '0.75 dashed #9ca3af',
        paddingBottom: 5,
        marginBottom: 5,
    },
    sectionTitle: {
        fontSize: 7.5,
        fontWeight: 'bold',
        textTransform: 'uppercase',
        marginBottom: 3,
        color: '#111827',
    },
    dataRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 2,
        gap: 6,
    },
    dataLabel: {
        fontSize: 7,
        color: '#374151',
    },
    dataValue: {
        fontSize: 7,
        fontFamily: 'Courier',
        textAlign: 'right',
        maxWidth: '64%',
    },
    description: {
        fontSize: 7,
        lineHeight: 1.3,
        color: '#111827',
    },
    tableHeader: {
        flexDirection: 'row',
        borderBottom: '0.75 solid #111827',
        paddingBottom: 2,
        marginBottom: 2,
        fontSize: 6.5,
        fontWeight: 'bold',
    },
    tableRow: {
        flexDirection: 'row',
        paddingVertical: 1.5,
        borderBottom: '0.5 dotted #d1d5db',
        fontSize: 6.5,
    },
    colName: { flex: 2.2, paddingRight: 2 },
    colQty: { flex: 0.6, textAlign: 'center', fontFamily: 'Courier' },
    colPrice: { flex: 1, textAlign: 'right', fontFamily: 'Courier' },
    colTotal: { flex: 1, textAlign: 'right', fontFamily: 'Courier' },
    colServiceName: { flex: 2.6, paddingRight: 4 },
    colServiceCost: { flex: 1.2, textAlign: 'right', fontFamily: 'Courier' },
    costSummary: {
        borderBottom: '1 dashed #111827',
        paddingBottom: 5,
        marginBottom: 5,
    },
    totalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        borderTop: '0.75 solid #111827',
        paddingTop: 3,
        marginTop: 2,
    },
    totalLabel: {
        fontSize: 8.5,
        fontWeight: 'bold',
    },
    totalValue: {
        fontSize: 8.5,
        fontFamily: 'Courier',
        fontWeight: 'bold',
    },
    qrSection: {
        alignItems: 'center',
        paddingVertical: 5,
        borderBottom: '0.75 dashed #9ca3af',
        marginBottom: 5,
    },
    qrImage: {
        width: 72,
        height: 72,
        marginBottom: 3,
    },
    qrLabel: {
        fontSize: 6.5,
        color: '#374151',
        textAlign: 'center',
    },
    footer: {
        alignItems: 'center',
        paddingTop: 2,
    },
    footerLine: {
        fontSize: 6.5,
        color: '#4b5563',
        textAlign: 'center',
        marginBottom: 1.5,
    },
    warrantyLine: {
        fontSize: 6.5,
        fontWeight: 'bold',
        textAlign: 'center',
        marginTop: 2,
    },
});

export function Ticket80mmPDF({
    ticket,
    qrDataUrl,
    showParts = true,
    showServices = true,
    showCostSummary = true,
}: Ticket80mmPDFProps) {
    const partsCost = (ticket.partsUsed ?? []).reduce((total, pu) => {
        const price = typeof pu.part.price === 'string' ? parseFloat(pu.part.price) : pu.part.price;
        return total + price * pu.quantity;
    }, 0);

    const servicesCost = (ticket.services ?? []).reduce((total, svc) => {
        const cost = typeof svc.laborCost === 'string' ? parseFloat(svc.laborCost) : svc.laborCost;
        return total + cost;
    }, 0);

    const totalCost = partsCost + servicesCost;
    const folio = ticket.ticketKey || ticket.ticketNumber || ticket.id.slice(0, 8).toUpperCase();
    const isResolvedOrClosed =
        ticket.status === 'RESOLVED' ||
        ticket.status === 'CLOSED' ||
        ticket.status === 'RESUELTO' ||
        ticket.status === 'CERRADO';

    return (
        <Document>
            <Page size={{ width: 226.77, height: 841.89 }} style={styles.page}>
                <View style={styles.header}>
                    <Text style={styles.companyName}>{ticket.tenant.name}</Text>
                    <Text style={styles.documentTitle}>ORDEN DE SERVICIO</Text>
                    <Text style={styles.ticketId}>#{folio}</Text>
                    <View style={[styles.dataRow, { width: '100%', marginBottom: 0 }]}>
                        <Text style={styles.dataLabel}>Ingreso:</Text>
                        <Text style={styles.dataValue}>{formatDateTime(ticket.createdAt)}</Text>
                    </View>
                </View>

                <View style={styles.section}>
                    <View style={styles.dataRow}>
                        <Text style={styles.dataLabel}>Estado:</Text>
                        <Text style={styles.dataValue}>
                            {SPANISH_STATUS_LABELS[ticket.status] || ticket.status}
                        </Text>
                    </View>
                    <View style={styles.dataRow}>
                        <Text style={styles.dataLabel}>Prioridad:</Text>
                        <Text style={styles.dataValue}>
                            {TICKET_PRIORITY_LABELS[ticket.priority || 'MEDIUM'] || ticket.priority || 'Media'}
                        </Text>
                    </View>
                </View>

                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Cliente</Text>
                    <View style={styles.dataRow}>
                        <Text style={styles.dataLabel}>Nombre:</Text>
                        <Text style={styles.dataValue}>{ticket.customer.name}</Text>
                    </View>
                    {ticket.customer.phone ? (
                        <View style={styles.dataRow}>
                            <Text style={styles.dataLabel}>Teléfono:</Text>
                            <Text style={styles.dataValue}>{ticket.customer.phone}</Text>
                        </View>
                    ) : null}
                    {ticket.customer.nit ? (
                        <View style={styles.dataRow}>
                            <Text style={styles.dataLabel}>NIT:</Text>
                            <Text style={styles.dataValue}>{ticket.customer.nit}</Text>
                        </View>
                    ) : null}
                    {ticket.customer.dpi ? (
                        <View style={styles.dataRow}>
                            <Text style={styles.dataLabel}>DPI:</Text>
                            <Text style={styles.dataValue}>{ticket.customer.dpi}</Text>
                        </View>
                    ) : null}
                </View>

                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Equipo</Text>
                    <View style={styles.dataRow}>
                        <Text style={styles.dataLabel}>Tipo:</Text>
                        <Text style={styles.dataValue}>{ticket.deviceType || 'PC'}</Text>
                    </View>
                    <View style={styles.dataRow}>
                        <Text style={styles.dataLabel}>Título:</Text>
                        <Text style={styles.dataValue}>{ticket.title}</Text>
                    </View>
                    {ticket.deviceModel ? (
                        <View style={styles.dataRow}>
                            <Text style={styles.dataLabel}>Modelo:</Text>
                            <Text style={styles.dataValue}>{ticket.deviceModel}</Text>
                        </View>
                    ) : null}
                    {ticket.serialNumber ? (
                        <View style={styles.dataRow}>
                            <Text style={styles.dataLabel}>S/N:</Text>
                            <Text style={styles.dataValue}>{ticket.serialNumber}</Text>
                        </View>
                    ) : null}
                    {ticket.accessories ? (
                        <View style={styles.dataRow}>
                            <Text style={styles.dataLabel}>Accesorios:</Text>
                            <Text style={styles.dataValue}>{ticket.accessories}</Text>
                        </View>
                    ) : null}
                </View>

                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Problema Reportado</Text>
                    <Text style={styles.description}>{ticket.description}</Text>
                    {ticket.checkInNotes ? (
                        <>
                            <Text style={[styles.sectionTitle, { marginTop: 4 }]}>Notas de Ingreso</Text>
                            <Text style={styles.description}>{ticket.checkInNotes}</Text>
                        </>
                    ) : null}
                </View>

                {ticket.assignedTo ? (
                    <View style={styles.section}>
                        <View style={styles.dataRow}>
                            <Text style={styles.dataLabel}>Técnico:</Text>
                            <Text style={styles.dataValue}>
                                {ticket.assignedTo.name || ticket.assignedTo.email}
                            </Text>
                        </View>
                    </View>
                ) : null}

                {showParts && ticket.partsUsed && ticket.partsUsed.length > 0 ? (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Repuestos</Text>
                        <View style={styles.tableHeader}>
                            <Text style={styles.colName}>Repuesto</Text>
                            <Text style={styles.colQty}>Cant.</Text>
                            <Text style={styles.colPrice}>Precio</Text>
                            <Text style={styles.colTotal}>Total</Text>
                        </View>
                        {ticket.partsUsed.map((pu) => {
                            const price = typeof pu.part.price === 'string'
                                ? parseFloat(pu.part.price)
                                : pu.part.price;
                            return (
                                <View key={pu.id} style={styles.tableRow}>
                                    <Text style={styles.colName}>{pu.part.name}</Text>
                                    <Text style={styles.colQty}>{pu.quantity}</Text>
                                    <Text style={styles.colPrice}>{formatCurrency(price)}</Text>
                                    <Text style={styles.colTotal}>{formatCurrency(price * pu.quantity)}</Text>
                                </View>
                            );
                        })}
                    </View>
                ) : null}

                {showServices && ticket.services && ticket.services.length > 0 ? (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Servicios</Text>
                        <View style={styles.tableHeader}>
                            <Text style={styles.colServiceName}>Servicio</Text>
                            <Text style={styles.colServiceCost}>Costo</Text>
                        </View>
                        {ticket.services.map((svc) => {
                            const cost = typeof svc.laborCost === 'string'
                                ? parseFloat(svc.laborCost)
                                : svc.laborCost;
                            return (
                                <View key={svc.id} style={styles.tableRow}>
                                    <Text style={styles.colServiceName}>{svc.name}</Text>
                                    <Text style={styles.colServiceCost}>{formatCurrency(cost)}</Text>
                                </View>
                            );
                        })}
                    </View>
                ) : null}

                {showCostSummary && (partsCost > 0 || servicesCost > 0) ? (
                    <View style={styles.costSummary}>
                        {partsCost > 0 ? (
                            <View style={styles.dataRow}>
                                <Text style={styles.dataLabel}>Subtotal Repuestos:</Text>
                                <Text style={styles.dataValue}>{formatCurrency(partsCost)}</Text>
                            </View>
                        ) : null}
                        {servicesCost > 0 ? (
                            <View style={styles.dataRow}>
                                <Text style={styles.dataLabel}>Subtotal Servicios:</Text>
                                <Text style={styles.dataValue}>{formatCurrency(servicesCost)}</Text>
                            </View>
                        ) : null}
                        <View style={styles.totalRow}>
                            <Text style={styles.totalLabel}>TOTAL:</Text>
                            <Text style={styles.totalValue}>{formatCurrency(totalCost)}</Text>
                        </View>
                    </View>
                ) : null}

                {(ticket.dueDate || ticket.estimatedCompletionDate) ? (
                    <View style={styles.section}>
                        {ticket.dueDate ? (
                            <View style={styles.dataRow}>
                                <Text style={styles.dataLabel}>Compromiso:</Text>
                                <Text style={styles.dataValue}>{formatDateTime(ticket.dueDate)}</Text>
                            </View>
                        ) : null}
                        {ticket.estimatedCompletionDate ? (
                            <View style={styles.dataRow}>
                                <Text style={styles.dataLabel}>Est. Finalización:</Text>
                                <Text style={styles.dataValue}>{formatDateTime(ticket.estimatedCompletionDate)}</Text>
                            </View>
                        ) : null}
                    </View>
                ) : null}

                {qrDataUrl ? (
                    <View style={styles.qrSection}>
                        {/* eslint-disable-next-line jsx-a11y/alt-text */}
                        <Image src={qrDataUrl} style={styles.qrImage} />
                        <Text style={styles.qrLabel}>Escanea para consultar estado</Text>
                    </View>
                ) : null}

                <View style={styles.footer}>
                    <Text style={styles.footerLine}>Generado: {formatDateTime(new Date())}</Text>
                    <Text style={styles.footerLine}>FIX-AI - Sistema de Gestión de Talleres</Text>
                    {isResolvedOrClosed ? (
                        <Text style={styles.warrantyLine}>Garantía: 30 días sobre trabajo realizado</Text>
                    ) : null}
                </View>
            </Page>
        </Document>
    );
}
