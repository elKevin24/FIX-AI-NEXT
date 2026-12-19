import type { Customer, Invoice, InvoiceStatus, Part, PartUsage, Payment, Prisma, Ticket } from '@prisma/client';

export interface InvoiceFullRelations extends Invoice {
    customer: Customer;
    ticket: Ticket;
    payments: Payment[];
}

export interface InvoiceDetailRelations extends Invoice {
    customer?: Customer | null;
    ticket?: (Ticket & { partsUsed?: Array<PartUsage & { part: Part }> }) | null;
    payments?: Array<Payment & { receivedBy?: { name: string | null; email: string } | null }>;
}

export interface IInvoiceRepository {
    findById(id: string): Promise<Invoice | null>;
    findByIdWithRelations(id: string): Promise<InvoiceFullRelations | null>;
    findFirst(filter?: Prisma.InvoiceFindFirstArgs): Promise<InvoiceDetailRelations | null>;
    findMany(filter?: Prisma.InvoiceFindManyArgs): Promise<Invoice[]>;
    create(data: Prisma.InvoiceUncheckedCreateInput): Promise<Invoice>;
    update(id: string, data: Prisma.InvoiceUncheckedUpdateInput): Promise<Invoice>;
    delete(id: string): Promise<Invoice>;
    count(filter?: Prisma.InvoiceCountArgs): Promise<number>;
}

export interface InvoiceFilters {
    tenantId: string;
    status?: InvoiceStatus;
    customerId?: string;
    ticketId?: string;
    from?: Date;
    to?: Date;
    search?: string;
    page?: number;
    limit?: number;
}

export interface PaymentFilters {
    tenantId: string;
    invoiceId?: string;
    paymentMethod?: string;
    from?: Date;
    to?: Date;
}

export interface InvoiceWithRelations extends Invoice {
    customer?: { id: string; name: string; email?: string | null } | null;
    ticket?: { id: string; ticketNumber?: string | null; status?: string | null } | null;
    payments?: Payment[];
}
