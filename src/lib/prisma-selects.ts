/**
 * Safe Prisma user projection constants to ensure sensitive columns
 * (password, failedLoginAttempts, lockedUntil, etc.) are never selected
 * or serialized into API responses or React Server Component props.
 */
export const SAFE_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
} as const;

export const PUBLIC_USER_SELECT = {
  id: true,
  name: true,
} as const;
