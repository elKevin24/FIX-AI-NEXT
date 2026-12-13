import { z } from 'zod';
import { ServiceCategory, AuditAction, AuditModule } from '@prisma/client';
import { passwordSchema } from '@/lib/password-utils';

// Postgres UUID columns accept any 8-4-4-4-12 hex GUID (including seeded/legacy non-RFC-v4 IDs).
export const uuidField = (message: string = 'UUID inválido') =>
  z.string({ error: message }).uuid({ message });

const emptyToUndefined = (val: unknown) => {
  if (val === null || val === undefined) return undefined;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed === '' ? undefined : trimmed;
  }
  return val;
};

// ============================================================================
// TICKET SCHEMAS
// ============================================================================

// Esquema para uso de partes iniciales
const InitialPartSchema = z.object({
    partId: uuidField('ID de repuesto inválido'),
    quantity: z.number().int().positive('La cantidad debe ser positiva')
});

// Esquema para la creación de un solo ticket (parte del flujo multi-dispositivo)
// NOTA: customerName se envía por separado en FormData, no dentro de cada ticket
export const CreateTicketSchema = z.object({
  title: z.string().min(1, 'El título es requerido.').max(255, 'El título es demasiado largo.'),
  description: z.string().min(1, 'La descripción es requerida.').max(1000, 'La descripción es demasiado larga.'),
  
  // Campos opcionales de estado y prioridad
  status: z.enum(['OPEN', 'IN_PROGRESS', 'WAITING_FOR_PARTS'], {
    error: 'Estado inicial inválido.'
  }).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT'], {
    error: 'Prioridad inválida.'
  }).optional(),

  // Consumo inicial de inventario
  initialParts: z.array(InitialPartSchema).optional(),

  // Campos del dispositivo
  deviceType: z.string().max(50, 'El tipo de dispositivo es demasiado largo.').optional().nullable(),
  deviceModel: z.string().max(255, 'El modelo del dispositivo es demasiado largo.').optional().nullable(),
  serialNumber: z.string().max(255, 'El número de serie es demasiado largo.').optional().nullable(),
  accessories: z.string().optional().nullable(),
  checkInNotes: z.string().max(500, 'Las notas de ingreso son demasiado largas.').optional().nullable(),
  // cancellationReason no es parte de la creación inicial
});

// Esquema para la creación de múltiples tickets (batch creation)
// Esto será un array de CreateTicketSchema, ya que cada elemento es un ticket individual.
export const CreateBatchTicketsSchema = z.array(CreateTicketSchema);

// Esquema para la actualización de un ticket (se podría expandir)
export const UpdateTicketSchema = z.object({
  ticketId: uuidField('ID de ticket inválido.'),
  title: z.string().min(1, 'El título es requerido.').max(255, 'El título es demasiado largo.').optional(),
  description: z.string().min(1, 'La descripción es requerida.').max(1000, 'La descripción es demasiado larga.').optional(),
  status: z.enum(['OPEN', 'IN_PROGRESS', 'WAITING_FOR_PARTS', 'RESOLVED', 'CLOSED', 'CANCELLED', 'DELETED'], {
    error: 'Estado de ticket inválido.'
  }).optional(),
  priority: z.string().max(50, 'La prioridad es demasiado larga.').optional().nullable(),
  assignedToId: uuidField('ID de usuario asignado inválido.').optional().nullable(),
  // Nuevos campos que pueden ser actualizados
  deviceType: z.string().max(50, 'El tipo de dispositivo es demasiado largo.').optional().nullable(),
  deviceModel: z.string().max(255, 'El modelo del dispositivo es demasiado largo.').optional().nullable(),
  serialNumber: z.string().max(255, 'El número de serie es demasiado largo.').optional().nullable(),
  accessories: z.string().optional().nullable(),
  checkInNotes: z.string().max(500, 'Las notas de ingreso son demasiado largas.').optional().nullable(),
  cancellationReason: z.string().max(500, 'El motivo de cancelación es demasiado largo.').optional().nullable(),
});

export const UpdateTicketStatusSchema = z.object({
  ticketId: z.string().min(1, 'ID de ticket requerido'),
  status: z.enum(['OPEN', 'IN_PROGRESS', 'WAITING_FOR_PARTS', 'RESOLVED', 'CLOSED', 'CANCELLED', 'DELETED'], {
    error: 'Estado de ticket inválido.'
  }),
  note: z.string().optional().nullable(),
}).superRefine((data, ctx) => {
  if (data.status === 'CANCELLED') {
    if (!data.note || data.note.trim().length < 10) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['note'],
        message: 'Debes ingresar un motivo de cancelación de al menos 10 caracteres.',
      });
    }
  }
  if (data.status === 'DELETED') {
    if (!data.note || data.note.trim().length < 10) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['note'],
        message: 'Debes ingresar un motivo de eliminación de al menos 10 caracteres.',
      });
    }
  }
});

export const DeleteTicketSchema = z.object({
  ticketId: z.string().min(1, 'ID de ticket requerido'),
  reason: z.string().min(10, 'El motivo de eliminación debe tener al menos 10 caracteres.'),
});

export const TicketCustomerInputSchema = z.object({
  customerId: z.preprocess(emptyToUndefined, uuidField('ID de cliente inválido').optional()),
  customerName: z.preprocess(emptyToUndefined, z.string({ error: 'Nombre de cliente inválido' }).max(120, 'El nombre del cliente es demasiado largo').optional()),
  customerEmail: z.preprocess(emptyToUndefined, z.string({ error: 'Email de cliente inválido' }).email('Formato de email de cliente inválido').max(255, 'El email es demasiado largo').optional()),
  customerPhone: z.preprocess(emptyToUndefined, z.string({ error: 'Teléfono inválido' }).max(30, 'El teléfono es demasiado largo').optional()),
  customerDpi: z.preprocess(emptyToUndefined, z.string({ error: 'DPI inválido' }).max(30, 'El DPI es demasiado largo').optional()),
  customerNit: z.preprocess(emptyToUndefined, z.string({ error: 'NIT inválido' }).max(30, 'El NIT es demasiado largo').optional()),
}).refine((data) => Boolean(data.customerName || data.customerId), {
  message: 'El nombre del cliente o un ID válido es requerido.',
  path: ['customerName'],
});

export const AddTicketNoteSchema = z.object({
  ticketId: uuidField('ID de ticket inválido'),
  content: z.string({ error: 'El contenido de la nota es requerido' }).trim().min(1, 'El contenido de la nota es requerido').max(2000, 'La nota es demasiado larga'),
  isInternal: z.boolean(),
});

export const DeleteTicketNoteSchema = z.object({
  noteId: uuidField('ID de nota inválido'),
});

export const AddPartToTicketSchema = z.object({
  ticketId: uuidField('ID de ticket inválido'),
  partId: uuidField('ID de repuesto inválido'),
  quantity: z.number({ error: 'Cantidad inválida' }).int('La cantidad debe ser un entero').min(1, 'La cantidad mínima es 1').max(10000, 'La cantidad excede el límite permitido'),
});

export const TicketIdParamSchema = z.object({
  ticketId: uuidField('ID de ticket inválido'),
});

export const RejectTicketPartsSchema = z.object({
  ticketId: uuidField('ID de ticket inválido'),
  reason: z.string({ error: 'El motivo de rechazo es requerido' }).trim().min(10, 'El motivo de rechazo debe tener al menos 10 caracteres').max(500, 'El motivo de rechazo es demasiado largo'),
});

export const RemovePartFromTicketSchema = z.object({
  usageId: uuidField('ID de uso de repuesto inválido'),
});

export const AddServiceToTicketSchema = z.object({
  ticketId: uuidField('ID de ticket inválido'),
  serviceId: uuidField('ID de servicio inválido'),
});

export const RemoveServiceFromTicketSchema = z.object({
  serviceUsageId: uuidField('ID de servicio de ticket inválido'),
});

// ============================================================================
// USER SCHEMAS
// ============================================================================

export const SPECIALIZATION_VALUES = [
  'LAPTOPS',
  'DESKTOPS',
  'PRINTERS',
  'NETWORKING',
  'MOBILE_DEVICES',
  'SERVERS',
  'PERIPHERALS',
  'SOFTWARE',
  'GENERAL',
] as const;

export const CreateUserSchema = z.object({
  email: z.string().email('Formato de email inválido'),
  role: z.enum(['ADMIN', 'MANAGER', 'TECHNICIAN', 'VIEWER'], {
    error: 'Rol inválido'
  }),
  name: z.string().optional(),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  password: z.union([passwordSchema, z.literal('')]).optional(),
  specializations: z.array(z.enum(SPECIALIZATION_VALUES)).optional(),
}).superRefine((data, ctx) => {
  const hasName = typeof data.name === 'string' && data.name.trim().length > 0;
  const hasFirst = typeof data.firstName === 'string' && data.firstName.trim().length > 0;
  if (!hasName && !hasFirst) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'El nombre es requerido',
      path: data.firstName !== undefined ? ['firstName'] : ['name'],
    });
  }
}).transform((data) => {
  const fullName = (data.name?.trim() || [data.firstName, data.lastName].filter(Boolean).join(' ').trim()) || '';
  const parts = fullName.split(' ');
  const firstName = data.firstName?.trim() || parts[0] || '';
  const lastName = data.lastName?.trim() || parts.slice(1).join(' ') || '';
  return {
    email: data.email,
    role: data.role,
    name: fullName,
    firstName,
    lastName,
    password: data.password || '',
    specializations: data.specializations ?? [],
  };
});

export const UpdateUserSchema = z.object({
  userId: uuidField('ID de usuario inválido'),
  email: z.string().email('Formato de email inválido').optional(),
  name: z.string().optional(),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  role: z.enum(['ADMIN', 'MANAGER', 'TECHNICIAN', 'VIEWER'], {
    error: 'Rol inválido'
  }).optional(),
  password: z.union([passwordSchema, z.literal('')]).optional(),
}).transform((data) => {
  const hasExplicitParts = data.firstName !== undefined || data.lastName !== undefined;
  if (hasExplicitParts) {
    const firstName = data.firstName !== undefined ? data.firstName.trim() : undefined;
    const lastName = data.lastName !== undefined ? data.lastName.trim() : undefined;
    const fullName =
      data.name?.trim() ||
      [firstName, lastName].filter((part): part is string => Boolean(part)).join(' ').trim() ||
      undefined;
    return {
      ...data,
      name: fullName,
      firstName,
      lastName,
    };
  }

  const fullName = data.name?.trim() || undefined;
  const parts = fullName ? fullName.split(/\s+/) : [];
  const firstName = parts[0] || undefined;
  const lastName = parts.length > 1 ? parts.slice(1).join(' ') : undefined;
  return {
    ...data,
    name: fullName,
    firstName,
    lastName,
  };
});

export const UserActionCreateSchema = CreateUserSchema;
export const UserActionUpdateSchema = UpdateUserSchema;

export const ResetPasswordSchema = z.object({
  userId: uuidField('ID de usuario inválido'),
  newPassword: z.string().optional(),
});

// ============================================================================
// CUSTOMER SCHEMAS
// ============================================================================

export const CreateCustomerSchema = z.object({
  name: z.string().min(1, 'El nombre es requerido'),
  email: z.string().email('Formato de email inválido').optional().or(z.literal('')),
  phone: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  dpi: z.string().optional().nullable(),
  nit: z.string().optional().nullable(),
});

export const UpdateCustomerSchema = CreateCustomerSchema.extend({
  customerId: uuidField('ID de cliente inválido'),
});

// ============================================================================
// PART SCHEMAS
// ============================================================================

export const CreatePartSchema = z.object({
  name: z.string().min(1, 'El nombre es requerido'),
  sku: z.preprocess(emptyToUndefined, z.string().max(100, 'El SKU es demasiado largo').optional().nullable()),
  category: z.preprocess(emptyToUndefined, z.string().max(100, 'La categoría es demasiado larga').optional().nullable()),
  location: z.preprocess(emptyToUndefined, z.string().max(100, 'La ubicación es demasiado larga').optional().nullable()),
  quantity: z.number({ error: 'Cantidad inválida' }).int('La cantidad debe ser un entero').nonnegative('La cantidad no puede ser negativa'),
  minStock: z.number({ error: 'Stock mínimo inválido' }).int('El stock mínimo debe ser un entero').nonnegative('El stock mínimo no puede ser negativo').optional(),
  cost: z.number({ error: 'Costo inválido' }).nonnegative('El costo no puede ser negativo'),
  price: z.number({ error: 'Precio inválido' }).nonnegative('El precio no puede ser negativo'),
});

export const UpdatePartSchema = CreatePartSchema.extend({
  partId: uuidField('ID de repuesto inválido'),
});

// ============================================================================
// SERVICE TEMPLATE SCHEMAS
// ============================================================================

export const ServiceTemplateSchema = z.object({
  name: z.string().min(1, 'El nombre es requerido').max(100, 'El nombre es demasiado largo'),
  category: z.enum(['MAINTENANCE', 'REPAIR', 'UPGRADE', 'DIAGNOSTIC', 'INSTALLATION', 'CONSULTATION'] as const satisfies readonly ServiceCategory[], {
    error: 'Categoría inválida',
  }),
  defaultTitle: z.string().min(1, 'El título default es requerido').max(255, 'El título es demasiado largo'),
  defaultDescription: z.string().min(1, 'La descripción es requerida'),
  defaultPriority: z.preprocess(
    (val) => (typeof val === 'string' ? val.trim().toUpperCase() : val),
    z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT'], {
      error: 'Prioridad inválida',
    })
  ),
  estimatedDuration: z.number().int().positive('La duración debe ser positiva').optional(),
  laborCost: z.number().nonnegative('El costo debe ser positivo o cero').optional(),
  isActive: z.boolean().optional().default(true),
  color: z.string().regex(/^#[0-9A-F]{6}$/i, 'Color hexadecimal inválido').optional(),
  icon: z.string().max(10, 'Icono demasiado largo').optional(),
});

export const CreateServiceTemplateSchema = ServiceTemplateSchema;

export const UpdateServiceTemplateSchema = ServiceTemplateSchema.partial().required({
  name: true,
  category: true,
  defaultTitle: true,
  defaultDescription: true,
});

export const CreateTicketFromTemplateSchema = z.object({
  templateId: uuidField('ID de plantilla inválido'),
  deviceType: z.string().max(50, 'El tipo de dispositivo es demasiado largo.').optional().nullable(),
  deviceModel: z.string().max(255, 'El modelo del dispositivo es demasiado largo.').optional().nullable(),
  customerId: uuidField('ID de cliente inválido'),
  optionalParts: z.array(uuidField()).optional(),
});

export const AddPartToTemplateSchema = z.object({
  templateId: uuidField('ID de plantilla inválido'),
  partId: uuidField('ID de repuesto inválido'),
  quantity: z.number().int('La cantidad debe ser un entero').positive('La cantidad debe ser positiva'),
  required: z.boolean(),
});

// ... (existing code)

export const UpdateTemplateDefaultPartSchema = z.object({
  id: uuidField('ID de parte por defecto inválido'),
  quantity: z.number().int('La cantidad debe ser un entero').positive('La cantidad debe ser positiva'),
  required: z.boolean(),
});

// ============================================================================
// TECHNICIAN AVAILABILITY SCHEMAS
// ============================================================================

export const TechnicianUnavailabilitySchema = z.object({
  userId: uuidField('ID de usuario inválido').optional(), // Optional if checking current user
  startDate: z.string().transform((str) => new Date(str)),
  endDate: z.string().transform((str) => new Date(str)),
  reason: z.enum(['AVAILABLE', 'UNAVAILABLE', 'ON_VACATION', 'ON_LEAVE', 'IN_TRAINING', 'SICK_LEAVE'], {
    error: 'Razón inválida'
  }),
  notes: z.string().optional().nullable(),
}).refine((data) => data.endDate >= data.startDate, {
  message: "La fecha de fin debe ser posterior a la fecha de inicio",
  path: ["endDate"],
});

export const CreateUnavailabilitySchema = TechnicianUnavailabilitySchema;

// ============================================================================
// CASH REGISTER SCHEMAS
// ============================================================================

export const OpenCashRegisterSchema = z.object({
  name: z.string().min(1, 'El nombre de la caja es requerido').max(100),
  openingBalance: z.number().nonnegative('El saldo inicial no puede ser negativo'),
});

export const CashTransactionSchema = z.object({
  cashRegisterId: uuidField('ID de caja inválido'),
  type: z.enum(['INCOME', 'EXPENSE', 'WITHDRAWAL'], { error: 'Tipo de transacción inválido' }),
  amount: z.number().positive('El monto debe ser positivo'),
  description: z.string().min(1, 'La descripción es requerida').max(255),
  reference: z.string().max(100).optional().nullable(),
});

export const CloseCashRegisterSchema = z.object({
  cashRegisterId: uuidField('ID de caja inválido'),
  closingBalance: z.number().nonnegative('El saldo final no puede ser negativo'),
  notes: z.string().max(500).optional().nullable(),
});

export const GetCashRegisterStatsSchema = z.object({
  cashRegisterId: uuidField('ID de caja inválido'),
});

export const RegisterInvoicePaymentInCashSchema = z.object({
  invoiceId: uuidField('ID de factura inválido'),
  amount: z.number({ error: 'Monto inválido' }).positive('El monto debe ser positivo').max(10000000, 'El monto excede el límite permitido'),
});

export const GenerateCashCutSchema = z.object({
  cashRegisterId: uuidField('ID de caja inválido'),
  cutType: z.enum(['CORTE_X', 'CORTE_Z'], { error: 'Tipo de corte inválido' }),
  physicalCashReported: z.number({ error: 'Monto físico inválido' }).nonnegative('El monto físico no puede ser negativo').max(10000000, 'El monto excede el límite permitido').optional(),
});

// ============================================================================
// POS SCHEMAS
// ============================================================================

export const POSCartItemSchema = z.object({
  partId: uuidField('ID de producto inválido'),
  quantity: z.number().int().positive('La cantidad debe ser positiva'),
});

export const POSPaymentItemSchema = z.object({
  amount: z.number().positive('El monto debe ser positivo'),
  paymentMethod: z.enum(['CASH', 'CARD', 'TRANSFER', 'CHECK', 'OTHER'], { error: 'Método de pago inválido' }),
  transactionRef: z.string().max(100).optional().nullable(),
});

export const CreatePOSSaleSchema = z.object({
  items: z.array(POSCartItemSchema).min(1, 'Debe agregar al menos un producto'),
  payments: z.array(POSPaymentItemSchema).min(1, 'Debe agregar al menos un método de pago'),
  customerId: z.string().uuid('ID de cliente inválido').optional().nullable(),
  customerName: z.string().max(100).optional().nullable(),
  customerNIT: z.string().max(20).optional().nullable(),
  discountAmount: z.number().nonnegative('El descuento no puede ser negativo').optional(),
  notes: z.string().max(500).optional().nullable(),
});

// ============================================================================
// INVOICE & PAYMENT SCHEMAS
// ============================================================================

export const GenerateInvoiceSchema = z.object({
  ticketId: uuidField('ID de ticket inválido'),
  taxRate: z.number().nonnegative().optional(),
  discountAmount: z.number().nonnegative('El descuento no puede ser negativo').optional(),
  notes: z.string().max(500).optional().nullable(),
  paymentTerms: z.string().max(255).optional().nullable(),
});

export const RegisterPaymentSchema = z.object({
  invoiceId: uuidField('ID de factura inválido'),
  amount: z.number().positive('El monto debe ser positivo'),
  paymentMethod: z.enum(['CASH', 'CARD', 'TRANSFER', 'OTHER'], { error: 'Método de pago inválido' }),
  transactionRef: z.string().max(100).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

export type CreateTicketInput = z.infer<typeof CreateTicketSchema>;
export type UpdateTicketInput = z.infer<typeof UpdateTicketSchema>;
export type CreateCustomerInput = z.infer<typeof CreateCustomerSchema>;
export type UpdateCustomerInput = z.infer<typeof UpdateCustomerSchema>;
export type CreatePartInput = z.infer<typeof CreatePartSchema>;
export type UpdatePartInput = z.infer<typeof UpdatePartSchema>;
export interface CreateUserInput {
  name: string;
  email: string;
  role: 'ADMIN' | 'MANAGER' | 'TECHNICIAN' | 'VIEWER';
  password: string;
  firstName?: string;
  lastName?: string;
}

export interface UpdateUserInput {
  userId: string;
  name?: string;
  email?: string;
  role?: 'ADMIN' | 'MANAGER' | 'TECHNICIAN' | 'VIEWER';
  password?: string;
  firstName?: string;
  lastName?: string;
}
// ============================================================================
// REPORTS SCHEMAS
// ============================================================================

export const DateRangeSchema = z.object({
  startDate: z.string().transform((str) => new Date(str)).optional().nullable(),
  endDate: z.string().transform((str) => new Date(str)).optional().nullable(),
}).refine((data) => {
  if (data.startDate && data.endDate) {
    return data.endDate >= data.startDate;
  }
  return true;
}, {
  message: "La fecha de fin debe ser posterior a la fecha de inicio",
  path: ["endDate"],
});

// ============================================================================
// NOTIFICATIONS SCHEMAS
// ============================================================================

export const NotificationFilterSchema = z.object({
  page: z.number().int().positive().default(1),
  limit: z.number().int().positive().max(100).default(20),
});

export const NotificationIdSchema = z.object({
  id: uuidField('ID de notificación inválido'),
});

// ============================================================================
// SLA SCHEMAS
// ============================================================================

export const SLACheckSchema = z.object({
  tenantId: uuidField('ID de tenant inválido').optional(), // Opcional para correr el SLA limitadamente
});

export const UpdateSLASettingsSchema = z.object({
  slaWarningPercent: z.number().min(1, 'Debe ser al menos 1%').max(99, 'No puede superar el 99%'),
  slaCriticalPercent: z.number().min(1, 'Debe ser al menos 1%').max(100, 'No puede superar el 100%'),
  slaEmailEnabled: z.boolean(),
  slaInAppEnabled: z.boolean(),
}).refine(data => data.slaWarningPercent < data.slaCriticalPercent, {
  message: 'El porcentaje de advertencia debe ser menor al porcentaje crítico',
  path: ['slaWarningPercent'],
});

// ============================================================================
// QUOTATION EXPORT SCHEMAS
// ============================================================================

export const QuotationExportSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha inválido (YYYY-MM-DD)').optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha inválido (YYYY-MM-DD)').optional(),
  status: z.enum(['DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'CONVERTED', 'CANCELLED']).optional(),
}).refine((data) => {
  if (data.startDate && data.endDate) {
    return data.endDate >= data.startDate;
  }
  return true;
}, {
  message: 'La fecha de fin debe ser posterior a la fecha de inicio',
  path: ['endDate'],
});

export const UpdateTenantSettingsSchema = z.object({
  businessName: z.string().min(1, 'El nombre del negocio es requerido').nullable().optional(),
  businessNIT: z.string().nullable().optional(),
  businessAddress: z.string().nullable().optional(),
  businessPhone: z.string().nullable().optional(),
  businessEmail: z.string().email('Formato de email inválido').nullable().optional().or(z.literal('')),
  taxRate: z.number().min(0, 'La tasa no puede ser negativa').max(100, 'La tasa no puede exceder 100%').optional(),
  taxName: z.string().optional(),
  currency: z.string().optional(),
  defaultPaymentTerms: z.string().nullable().optional(),
  invoiceFooter: z.string().nullable().optional(),
});

// ============================================================================
// AUDIT LOG SCHEMAS
// ============================================================================

export const GetAuditLogsSchema = z.object({
  tenantId: z.string().min(1).optional(),
  limit: z.number().int().min(1, 'El límite mínimo es 1').max(100, 'El límite máximo es 100').default(50),
  offset: z.number().int().min(0, 'El offset no puede ser negativo').default(0),
  filters: z.object({
    userId: uuidField('ID de usuario inválido').optional(),
    action: z.nativeEnum(AuditAction).optional(),
    module: z.nativeEnum(AuditModule).optional(),
    startDate: z.coerce.date().optional(),
    endDate: z.coerce.date().optional(),
  }).optional(),
});

// ============================================================================
// PURCHASE ORDERS, SPECIALIZATIONS & SESSION LOG SCHEMAS (#108)
// ============================================================================

export const PurchaseOrderItemSchema = z.object({
  partId: uuidField('ID de repuesto inválido'),
  quantity: z.number().int().positive('La cantidad debe ser mayor a 0'),
  unitCost: z.number().nonnegative('El costo unitario no puede ser negativo'),
});

export const CreatePurchaseOrderSchema = z.object({
  supplier: z.string().trim().min(2, 'El proveedor debe tener al menos 2 caracteres').max(120, 'El proveedor es demasiado largo'),
  items: z.array(PurchaseOrderItemSchema).min(1, 'Agrega al menos un repuesto a la orden'),
});

export const UpdatePurchaseOrderStatusSchema = z.object({
  orderId: uuidField('ID de orden de compra inválido'),
  status: z.enum(['RECEIVED', 'CANCELLED'], {
    error: 'Estado de orden inválido',
  }),
});

export const ToggleTechnicianSpecializationSchema = z.object({
  userId: uuidField('ID de técnico inválido'),
  specialization: z.enum(SPECIALIZATION_VALUES, {
    error: 'Especialización inválida',
  }),
});

export const RevokeSessionLogSchema = z.object({
  sessionId: uuidField('ID de sesión inválido'),
});

// ============================================================================
// PUBLIC MULTI-TENANT WORKSHOP ONBOARDING SCHEMA (#86)
// ============================================================================

export const RegisterWorkshopSchema = z.object({
  workshopName: z.string().trim().min(2, 'El nombre del taller es requerido').max(100, 'Nombre demasiado largo'),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'Mínimo 3 caracteres')
    .max(50, 'Máximo 50 caracteres')
    .regex(/^[a-z0-9][a-z0-9-]*[a-z0-9]$/, 'El identificador solo permite letras minúsculas, números y guiones')
    .refine((val) => !val.includes('--'), 'El identificador no permite guiones consecutivos'),
  adminName: z.string().trim().min(2, 'El nombre del administrador es requerido').max(100, 'Nombre demasiado largo'),
  email: z.string().trim().toLowerCase().email('Formato de correo electrónico inválido'),
  password: passwordSchema,
  phone: z.preprocess(
    emptyToUndefined,
    z.string().max(30, 'Teléfono demasiado largo').optional()
  ),
});

