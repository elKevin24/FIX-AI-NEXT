import { z } from 'zod';

/**
 * Política de contraseñas pura (sin dependencias de Node crypto) para compartir
 * entre servidor y navegador sin arrastrar polyfills al bundle cliente.
 */
export const PASSWORD_POLICY = {
  minLength: 8,
  requireUppercase: true,
  requireLowercase: true,
  requireNumber: true,
  requireSpecial: true,
};

export const passwordSchema = z
  .string()
  .min(PASSWORD_POLICY.minLength, `Mínimo ${PASSWORD_POLICY.minLength} caracteres`)
  .refine(
    (val) => !PASSWORD_POLICY.requireUppercase || /[A-Z]/.test(val),
    'Debe contener al menos una mayúscula'
  )
  .refine(
    (val) => !PASSWORD_POLICY.requireLowercase || /[a-z]/.test(val),
    'Debe contener al menos una minúscula'
  )
  .refine(
    (val) => !PASSWORD_POLICY.requireNumber || /\d/.test(val),
    'Debe contener al menos un número'
  )
  .refine(
    (val) => !PASSWORD_POLICY.requireSpecial || /[!@#$%^&*(),.?":{}|<>]/.test(val),
    'Debe contener al menos un carácter especial (!@#$%^&*...)'
  );

export function validatePassword(password: string): {
  valid: boolean;
  errors: string[];
} {
  const result = passwordSchema.safeParse(password);
  if (result.success) {
    return { valid: true, errors: [] };
  }
  return {
    valid: false,
    errors: result.error.issues.map((e) => e.message),
  };
}
