import 'server-only';
import type { Prisma } from '@prisma/client';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { CreateTicketInput } from '@/lib/schemas';
import { CustomerResolver, CustomerInfo, ResolvedCustomer } from './CustomerResolver';
import { LowStockAlert } from './PartUsageHandler';
import { NotificationDispatcher, TicketNotificationData } from './NotificationDispatcher';
import { NotFoundError, AuthorizationError, BusinessRuleError } from '@/lib/errors';
import { SAFE_USER_SELECT } from '@/lib/prisma-selects';

export interface CreateTicketParams {
    ticketData: CreateTicketInput;
    customerInfo: CustomerInfo;
    tenantId: string;
    userId: string;
}

export interface CreatedTicketResult {
    id: string;
    ticketNumber: string | null;
    title: string;
    status: string;
    tenantId: string;
    customerId: string;
    deviceType?: string | null;
    deviceModel?: string | null;
    assignedToId?: string | null;
    customer: ResolvedCustomer;
    assignedTo: {
        name?: string | null;
        email: string;
    } | null;
    lowStockAlerts: LowStockAlert[];
}

export interface ICustomerResolver {
    resolve(customerInfo: CustomerInfo): Promise<ResolvedCustomer>;
}

export interface INotificationDispatcher {
    dispatchLowStockAlerts(alerts: LowStockAlert[]): Promise<void>;
    dispatchTicketCreated(ticket: TicketNotificationData): Promise<void>;
}

export type TenantDb = ReturnType<typeof getTenantPrisma>;

export interface CreateTicketDependencies {
    customerResolver?: ICustomerResolver;
    notificationDispatcher?: INotificationDispatcher;
    db?: TenantDb;
}

export class CreateTicketUseCase {
    private readonly customerResolver: ICustomerResolver;
    private readonly notificationDispatcher: INotificationDispatcher;
    private readonly db: TenantDb;

    constructor(
        private readonly tenantId: string,
        private readonly userId: string,
        deps?: CreateTicketDependencies
    ) {
        this.customerResolver = deps?.customerResolver ?? new CustomerResolver(tenantId, userId);
        this.notificationDispatcher = deps?.notificationDispatcher ?? new NotificationDispatcher(tenantId);
        this.db = deps?.db ?? getTenantPrisma(tenantId, userId);
    }

    async execute({ ticketData, customerInfo }: CreateTicketParams): Promise<CreatedTicketResult> {
        // 1. Resolve or create customer
        const customer = await this.customerResolver.resolve(customerInfo);

        // 2. Prepare ticket data with customer ID
        const ticketDataWithCustomer = {
            ...ticketData,
            customerId: customer.id,
        };

        // 3. Create ticket and process parts in transaction
        const createdTicket = await this.createTicketWithParts(ticketDataWithCustomer);

        // 4. Dispatch notifications (async, fire-and-forget)
        await this.notificationDispatcher.dispatchLowStockAlerts(createdTicket.lowStockAlerts);
        await this.notificationDispatcher.dispatchTicketCreated(createdTicket);

        return createdTicket;
    }

    // Static method for backward compatibility
    static async execute(params: CreateTicketParams, deps?: CreateTicketDependencies): Promise<CreatedTicketResult> {
        const useCase = new CreateTicketUseCase(params.tenantId, params.userId, deps);
        return useCase.execute(params);
    }

    private async createTicketWithParts(ticketData: CreateTicketInput & { customerId: string }): Promise<CreatedTicketResult> {
        const tenantDb = this.db;
        
        const transactionResult = await tenantDb.$transaction(async (tx: Prisma.TransactionClient) => {
            // Create ticket
            const newTicket = await tx.ticket.create({
                data: {
                    title: ticketData.title,
                    description: ticketData.description,
                    customerId: ticketData.customerId,
                    status: ticketData.status || 'OPEN',
                    priority: ticketData.priority || 'MEDIUM',
                    tenantId: this.tenantId,
                    deviceType: ticketData.deviceType,
                    deviceModel: ticketData.deviceModel,
                    serialNumber: ticketData.serialNumber,
                    accessories: ticketData.accessories,
                    checkInNotes: ticketData.checkInNotes,
                    createdById: this.userId,
                    updatedById: this.userId,
                },
                include: {
                    customer: true,
                    assignedTo: { select: SAFE_USER_SELECT },
                }
            });

            // Audit log
            await tx.auditLog.create({
                data: {
                    action: 'TICKET_CREATED',
                    module: 'TICKETS',
                    details: JSON.stringify({ id: newTicket.id, title: newTicket.title }),
                    userId: this.userId,
                    tenantId: this.tenantId,
                    entityType: 'Ticket',
                    entityId: newTicket.id,
                }
            });

            // Process initial parts
            let lowStockAlerts: LowStockAlert[] = [];
            if (ticketData.initialParts && ticketData.initialParts.length > 0) {
                for (const partItem of ticketData.initialParts) {
                    const part = await tx.part.findUnique({ where: { id: partItem.partId } });

                    if (!part) {
                        throw new NotFoundError('Repuesto', partItem.partId);
                    }
                    if (part.tenantId !== this.tenantId) {
                        throw new AuthorizationError('No autorizado para acceder a este repuesto');
                    }
                    if (part.quantity < partItem.quantity) {
                        throw new BusinessRuleError(
                            `Stock insuficiente para '${part.name}'. Disponibles: ${part.quantity}, Solicitados: ${partItem.quantity}`
                        );
                    }

                    await tx.partUsage.create({
                        data: {
                            ticketId: newTicket.id,
                            partId: partItem.partId,
                            quantity: partItem.quantity,
                            approved: true,
                            priceAtProposal: part.price,
                        },
                    });

                    if (part.quantity - partItem.quantity <= part.minStock) {
                        lowStockAlerts.push({ 
                            name: part.name, 
                            quantity: part.quantity - partItem.quantity 
                        });
                    }
                }
            }

            return { ticket: newTicket, lowStockAlerts };
        });

        // Convert to result format
        return {
            id: transactionResult.ticket.id,
            ticketNumber: transactionResult.ticket.ticketNumber,
            title: transactionResult.ticket.title,
            status: transactionResult.ticket.status,
            tenantId: transactionResult.ticket.tenantId,
            customerId: transactionResult.ticket.customerId,
            deviceType: transactionResult.ticket.deviceType,
            deviceModel: transactionResult.ticket.deviceModel,
            assignedToId: transactionResult.ticket.assignedToId,
            customer: {
                id: transactionResult.ticket.customer.id,
                name: transactionResult.ticket.customer.name,
                email: transactionResult.ticket.customer.email,
            },
            assignedTo: transactionResult.ticket.assignedTo ? {
                name: transactionResult.ticket.assignedTo.name,
                email: transactionResult.ticket.assignedTo.email,
            } : null,
            lowStockAlerts: transactionResult.lowStockAlerts,
        };
    }
}