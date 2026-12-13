/**
 * i18n mínimo para emails transaccionales (#87).
 *
 * El diccionario español es la fuente de verdad de las claves: el inglés se
 * tipa contra él para que TypeScript detecte traducciones faltantes.
 */

export type EmailLocale = 'es' | 'en';

const es = {
  'common.hello': 'Hola',
  'common.units': 'uds',
  'common.viewTicket': 'Ver Ticket',

  'status.OPEN': 'Abierto',
  'status.WAITING_APPROVAL': 'Esperando Aprobación',
  'status.IN_PROGRESS': 'En Progreso',
  'status.WAITING_FOR_PARTS': 'Esperando Repuestos',
  'status.RESOLVED': 'Resuelto',
  'status.CLOSED': 'Cerrado',
  'status.CANCELLED': 'Cancelado',
  'status.REJECTED': 'Rechazado',
  'status.DELETED': 'Eliminado',

  'ticketStatus.preview': 'Actualización ticket #{ticket}: {status}',
  'ticketStatus.heading': 'Actualización de Servicio',
  'ticketStatus.body': 'El estado de tu orden de servicio #{ticket} ha cambiado.',
  'ticketStatus.noteLabel': 'Nota del técnico:',
  'ticketStatus.portal':
    'Puedes aprobar presupuestos, enviar mensajes o ver más detalles en tu portal.',
  'ticketStatus.button': 'Ver Detalles del Ticket',
  'ticketStatus.subject': '[FIX-AI] Actualización de ticket #{ticket}',

  'partsApproval.preview':
    'Necesitamos tu aprobación para continuar con el ticket #{ticket}',
  'partsApproval.heading': 'Aprobación de Repuestos Requerida',
  'partsApproval.intro':
    'Para continuar con la reparación del ticket #{ticket} ({title}), necesitamos tu autorización para usar el siguiente repuesto:',
  'partsApproval.part': 'Repuesto',
  'partsApproval.quantity': 'Cantidad',
  'partsApproval.proposedPrice': 'Precio propuesto',
  'partsApproval.total': 'Total',
  'partsApproval.noChargeBefore': 'Este repuesto ',
  'partsApproval.noChargeStrong': 'no ha sido cobrado ni descontado del inventario',
  'partsApproval.noChargeAfter':
    ' hasta que confirmes la aprobación. Puedes comunicarte con el taller para aprobar o rechazar esta propuesta.',
  'partsApproval.ignore':
    'Si no reconoces esta solicitud, ignora este mensaje o contacta al taller.',
  'partsApproval.subject': '[FIX-AI] Aprobación de repuestos - ticket #{ticket}',

  'technicianAssigned.preview': 'Nuevo ticket asignado: #{ticket}',
  'technicianAssigned.heading': 'Tienes un nuevo ticket asignado',
  'technicianAssigned.body': '{assignedBy} te ha asignado una nueva orden de servicio.',
  'technicianAssigned.ticketNumber': 'Ticket No.',
  'technicianAssigned.problem': 'Problema',
  'technicianAssigned.button': 'Gestionar Ticket',
  'technicianAssigned.subject': '[FIX-AI] Asignación: #{ticket}',

  'verifyEmail.preview': 'Verifica tu correo electrónico',
  'verifyEmail.heading': 'Verifica tu Correo',
  'verifyEmail.body':
    'Gracias por registrar tu taller en FIX-AI. Confirma tu dirección de correo para completar la verificación de tu cuenta.',
  'verifyEmail.button': 'Verificar Correo',
  'verifyEmail.linkFallback': 'O copia y pega este enlace en tu navegador:',
  'verifyEmail.expiry': 'Este enlace expira en 24 horas.',
  'verifyEmail.ignore': 'Si no creaste esta cuenta, puedes ignorar este correo.',
  'verifyEmail.subject': '[FIX-AI] Verifica tu correo electrónico',
} as const;

export type EmailTranslationKey = keyof typeof es;

const en: Record<EmailTranslationKey, string> = {
  'common.hello': 'Hello',
  'common.units': 'units',
  'common.viewTicket': 'View Ticket',

  'status.OPEN': 'Open',
  'status.WAITING_APPROVAL': 'Waiting for Approval',
  'status.IN_PROGRESS': 'In Progress',
  'status.WAITING_FOR_PARTS': 'Waiting for Parts',
  'status.RESOLVED': 'Resolved',
  'status.CLOSED': 'Closed',
  'status.CANCELLED': 'Cancelled',
  'status.REJECTED': 'Rejected',
  'status.DELETED': 'Deleted',

  'ticketStatus.preview': 'Ticket update #{ticket}: {status}',
  'ticketStatus.heading': 'Service Update',
  'ticketStatus.body': 'The status of your service order #{ticket} has changed.',
  'ticketStatus.noteLabel': 'Technician note:',
  'ticketStatus.portal':
    'You can approve quotes, send messages or see more details in your portal.',
  'ticketStatus.button': 'View Ticket Details',
  'ticketStatus.subject': '[FIX-AI] Ticket update #{ticket}',

  'partsApproval.preview': 'We need your approval to continue with ticket #{ticket}',
  'partsApproval.heading': 'Parts Approval Required',
  'partsApproval.intro':
    'To continue repairing ticket #{ticket} ({title}), we need your authorization to use the following part:',
  'partsApproval.part': 'Part',
  'partsApproval.quantity': 'Quantity',
  'partsApproval.proposedPrice': 'Proposed price',
  'partsApproval.total': 'Total',
  'partsApproval.noChargeBefore': 'This part ',
  'partsApproval.noChargeStrong': 'has not been charged or deducted from inventory',
  'partsApproval.noChargeAfter':
    ' until you confirm the approval. You can contact the workshop to approve or reject this proposal.',
  'partsApproval.ignore':
    'If you do not recognize this request, ignore this message or contact the workshop.',
  'partsApproval.subject': '[FIX-AI] Parts approval - ticket #{ticket}',

  'technicianAssigned.preview': 'New ticket assigned: #{ticket}',
  'technicianAssigned.heading': 'You have a new ticket assigned',
  'technicianAssigned.body': '{assignedBy} assigned you a new service order.',
  'technicianAssigned.ticketNumber': 'Ticket No.',
  'technicianAssigned.problem': 'Problem',
  'technicianAssigned.button': 'Manage Ticket',
  'technicianAssigned.subject': '[FIX-AI] Assignment: #{ticket}',

  'verifyEmail.preview': 'Verify your email address',
  'verifyEmail.heading': 'Verify your Email',
  'verifyEmail.body':
    'Thanks for registering your workshop with FIX-AI. Confirm your email address to complete your account verification.',
  'verifyEmail.button': 'Verify Email',
  'verifyEmail.linkFallback': 'Or copy and paste this link into your browser:',
  'verifyEmail.expiry': 'This link expires in 24 hours.',
  'verifyEmail.ignore': 'If you did not create this account, you can ignore this email.',
  'verifyEmail.subject': '[FIX-AI] Verify your email address',
};

export const EMAIL_DICTIONARIES: Record<
  EmailLocale,
  Record<EmailTranslationKey, string>
> = { es, en };

export const DEFAULT_EMAIL_LOCALE: EmailLocale = 'es';

export function isEmailLocale(value: unknown): value is EmailLocale {
  return value === 'es' || value === 'en';
}

export function normalizeEmailLocale(value: unknown): EmailLocale {
  return isEmailLocale(value) ? value : DEFAULT_EMAIL_LOCALE;
}

export type EmailTranslator = (
  key: EmailTranslationKey,
  vars?: Record<string, string | number>
) => string;

/**
 * Devuelve un traductor para el locale indicado. Las variables se interpolan
 * con la sintaxis `{nombre}`; si una clave no existe se cae a español.
 */
export function getEmailTranslator(locale: EmailLocale = DEFAULT_EMAIL_LOCALE): EmailTranslator {
  const dictionary = EMAIL_DICTIONARIES[locale] ?? EMAIL_DICTIONARIES.es;

  return (key, vars) => {
    const template = dictionary[key] ?? EMAIL_DICTIONARIES.es[key] ?? key;
    if (!vars) return template;
    return template.replace(/\{(\w+)\}/g, (match, name: string) =>
      name in vars ? String(vars[name]) : match
    );
  };
}

/** Traduce un estado de ticket; si no es un estado conocido lo deja igual. */
export function translateEmailStatus(status: string, locale: EmailLocale = DEFAULT_EMAIL_LOCALE): string {
  const key = `status.${status}`;
  if (!(key in es)) return status;
  return getEmailTranslator(locale)(key as EmailTranslationKey);
}
