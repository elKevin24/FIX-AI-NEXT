import { z } from 'zod';

const optionalUrl = z
  .string()
  .trim()
  .url('Debe ser una URL válida')
  .optional()
  .or(z.literal('').transform(() => undefined));

const optionalNonEmpty = z
  .string()
  .trim()
  .min(1)
  .optional()
  .or(z.literal('').transform(() => undefined));

export const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    NEXT_PHASE: optionalNonEmpty,
    DATABASE_URL: optionalNonEmpty,
    AUTH_SECRET: optionalNonEmpty,
    NEXTAUTH_SECRET: optionalNonEmpty,
    NEXT_PUBLIC_APP_URL: optionalUrl,
    AUTH_URL: optionalUrl,
    NEXTAUTH_URL: optionalUrl,
    NEXT_PUBLIC_SUPPORT_EMAIL: z
      .string()
      .email()
      .optional()
      .or(z.literal('').transform(() => undefined)),
    NEXT_PUBLIC_SENTRY_DSN: optionalUrl,
    BLOB_READ_WRITE_TOKEN: optionalNonEmpty,
    CRON_SECRET: optionalNonEmpty,
    EMAIL_PROVIDER: z
      .enum(['log', 'smtp', 'resend'])
      .optional()
      .or(z.literal('').transform(() => undefined)),
    RESEND_API_KEY: optionalNonEmpty,
    SMTP_HOST: optionalNonEmpty,
    SMTP_PORT: z.coerce.number().int().positive().optional(),
    UPSTASH_REDIS_REST_URL: optionalUrl,
    UPSTASH_REDIS_REST_TOKEN: optionalNonEmpty,
    KV_REST_API_URL: optionalUrl,
    KV_REST_API_TOKEN: optionalNonEmpty,
  })
  .superRefine((data, ctx) => {
    const isBuildPhase = data.NEXT_PHASE === 'phase-production-build';
    const isProdRuntime = data.NODE_ENV === 'production' && !isBuildPhase;

    if (isProdRuntime && !data.DATABASE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DATABASE_URL'],
        message: 'DATABASE_URL es obligatoria en producción',
      });
    }

    if (isProdRuntime && !data.AUTH_SECRET && !data.NEXTAUTH_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['AUTH_SECRET'],
        message: 'AUTH_SECRET o NEXTAUTH_SECRET es obligatoria en producción',
      });
    }
  });

export type ValidatedEnv = z.infer<typeof EnvSchema>;

export function validateEnv(source: Record<string, string | undefined> = process.env): ValidatedEnv {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Configuración de variables de entorno inválida: ${details}`);
  }
  return parsed.data;
}
