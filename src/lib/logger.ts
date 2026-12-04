import * as Sentry from '@sentry/nextjs';

export interface LogContext {
  tenantId?: string;
  userId?: string;
  module?: string;
  [key: string]: unknown;
}

function serializeError(error: unknown) {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      stack: process.env.NODE_ENV === 'production' ? undefined : error.stack,
    };
  }
  return error;
}

function emit(level: 'info' | 'warn' | 'error', message: string, context?: LogContext, error?: unknown) {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...(context ?? {}),
    ...(error !== undefined ? { error: serializeError(error) } : {}),
  };

  const line = JSON.stringify(payload);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.info(line);
  }
}

export const logger = {
  info(message: string, context?: LogContext) {
    emit('info', message, context);
  },

  warn(message: string, context?: LogContext, error?: unknown) {
    emit('warn', message, context, error);
  },

  error(message: string, error?: unknown, context?: LogContext) {
    emit('error', message, context, error);
    if (error !== undefined) {
      Sentry.withScope((scope) => {
        if (context?.tenantId) scope.setTag('tenantId', String(context.tenantId));
        if (context?.userId) scope.setUser({ id: String(context.userId) });
        if (context?.module) scope.setTag('module', String(context.module));
        if (context) scope.setExtras(context);
        Sentry.captureException(error instanceof Error ? error : new Error(message));
      });
    }
  },
};
