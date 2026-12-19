export type { ICustomerRepository, CustomerCreateInput, CustomerUpdateInput } from './interfaces/customer.repository.interface';
export type { ITicketRepository, TicketFilters, TicketCreateInput, TicketUpdateInput, TicketWithRelations } from './interfaces/ticket.repository.interface';
export type { IPartRepository, PartFilters, PartCreateInput, PartUpdateInput } from './interfaces/part.repository.interface';
export type { IUserRepository, UserFilters, UserCreateInput, UserUpdateInput } from './interfaces/user.repository.interface';
export type { IInvoiceRepository } from './interfaces/invoice.repository.interface';
export type { ICashRegisterRepository } from './interfaces/cash-register.repository.interface';
export type { IAuditLogRepository } from './interfaces/audit-log.repository.interface';
export type { IServiceTemplateRepository, ServiceTemplateFilters, ServiceTemplateCreateInput, ServiceTemplateUpdateInput } from './interfaces/service-template.repository.interface';
export type { ITenantSettingsRepository, TenantSettingsUpdateInput } from './interfaces/tenant-settings.repository.interface';
export type {
  IPurchaseOrderRepository,
  PurchaseOrderRecord,
  PurchaseOrderItemRecord,
  PurchaseOrderStatusValue,
  CreatePurchaseOrderItemDTO,
  CreatePurchaseOrderResult,
  UpdatePurchaseOrderStatusResult,
} from './interfaces/purchase-order.repository.interface';
export type { IPOSSaleRepository, POSSaleWithRelations } from './interfaces/pos-sale.repository.interface';
export type { IPOSQuotationRepository, POSQuotationWithItems } from './interfaces/quotation.repository.interface';
export type { ICreditNoteRepository, CreditNoteWithItems } from './interfaces/credit-note.repository.interface';
export type { INotificationRepository, NotificationPageResult } from './interfaces/notification.repository.interface';

export { PrismaCustomerRepository } from './implementations/prisma-customer.repository';
export { PrismaTicketRepository, PrismaTicketRepository as TicketRepository } from './implementations/prisma-ticket.repository';
export { PrismaPartRepository } from './implementations/prisma-part.repository';
export { PrismaUserRepository } from './implementations/prisma-user.repository';
export { PrismaInvoiceRepository } from './implementations/prisma-invoice.repository';
export { PrismaCashRegisterRepository } from './implementations/prisma-cash-register.repository';
export { PrismaAuditLogRepository } from './implementations/prisma-audit-log.repository';
export { PrismaServiceTemplateRepository } from './implementations/prisma-service-template.repository';
export { PrismaTenantSettingsRepository } from './implementations/prisma-tenant-settings.repository';
export { PrismaPurchaseOrderRepository } from './implementations/prisma-purchase-order.repository';
export { PrismaPOSSaleRepository } from './implementations/prisma-pos-sale.repository';
export { PrismaPOSQuotationRepository } from './implementations/prisma-quotation.repository';
export { PrismaCreditNoteRepository } from './implementations/prisma-credit-note.repository';
export { PrismaNotificationRepository } from './implementations/prisma-notification.repository';

export { TicketStatus, TicketPriority } from './interfaces/ticket.repository.interface';
export { UserRole } from './interfaces/user.repository.interface';