/**
 * Next.js Middleware
 *
 * Handles:
 * - Authentication protection for dashboard routes
 * - Redirect to password change page if passwordMustChange is true
 * - Basic rate limiting for login endpoint
 */

import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { auth } from '@/auth';

import { Redis } from '@upstash/redis';
import { Ratelimit } from '@upstash/ratelimit';
import { CSP_NONCE_HEADER, buildNonceCspHeader, generateNonce } from '@/lib/csp';

// --- CONFIGURATION ---
const DASHBOARD_PATH = '/dashboard';
const LOGIN_PATH = '/login';
const CHANGE_PASSWORD_PATH = '/dashboard/profile/change-password';

// --- RATE LIMITING ---
// Upstash Redis (Distributed, DDoS protection)
let redisRatelimitAuth: Ratelimit | null = null;
let redisRatelimitSearch: Ratelimit | null = null;

const redisUrl = process.env['UPSTASH_REDIS_REST_URL'] || process.env['KV_REST_API_URL'];
const redisToken = process.env['UPSTASH_REDIS_REST_TOKEN'] || process.env['KV_REST_API_TOKEN'];

if (redisUrl && redisToken) {
  const redis = new Redis({
    url: redisUrl,
    token: redisToken,
  });
  
  // Login limit: 10 requests per 1 minute
  redisRatelimitAuth = new Ratelimit({
    redis: redis,
    limiter: Ratelimit.slidingWindow(10, '1 m'),
    analytics: true,
    prefix: '@fix/proxy-auth',
  });

  // Search limit: 30 requests per 1 minute
  redisRatelimitSearch = new Ratelimit({
    redis: redis,
    limiter: Ratelimit.slidingWindow(30, '1 m'),
    analytics: true,
    prefix: '@fix/proxy-search',
  });
}

// Fallback in-memory storage (bounded and lazily pruned; serverless instances should use Upstash)
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_PROXY_MEMORY_ENTRIES = 1000;
const RATE_LIMIT_WINDOW = 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 10;

function cleanupRateLimits(now: number) {
  if (loginAttempts.size < MAX_PROXY_MEMORY_ENTRIES) return;
  Array.from(loginAttempts.entries()).forEach(([ipKey, record]) => {
    if (now > record.resetAt) loginAttempts.delete(ipKey);
  });
  while (loginAttempts.size >= MAX_PROXY_MEMORY_ENTRIES) {
    const oldestKey = loginAttempts.keys().next().value;
    if (oldestKey === undefined) break;
    loginAttempts.delete(oldestKey);
  }
}

async function checkRateLimit(ip: string, type: 'auth' | 'search'): Promise<{ allowed: boolean; retryAfter?: number }> {
  // Use Upstash Redis if configured
  if (type === 'auth' && redisRatelimitAuth) {
    const { success, reset } = await redisRatelimitAuth.limit(ip);
    return { allowed: success, retryAfter: success ? undefined : Math.ceil((reset - Date.now()) / 1000) };
  }
  if (type === 'search' && redisRatelimitSearch) {
    const { success, reset } = await redisRatelimitSearch.limit(ip);
    return { allowed: success, retryAfter: success ? undefined : Math.ceil((reset - Date.now()) / 1000) };
  }

  // Fallback memory rate limit
  const now = Date.now();
  cleanupRateLimits(now);

  const key = `${ip}:${type}`;
  const record = loginAttempts.get(key);
  const maxAttempts = type === 'auth' ? RATE_LIMIT_MAX_ATTEMPTS : 30;
  
  if (!record || now > record.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW });
    return { allowed: true };
  }
  if (record.count >= maxAttempts) {
    return { allowed: false, retryAfter: Math.ceil((record.resetAt - now) / 1000) };
  }
  record.count++;
  return { allowed: true };
}

function hasPathPrefix(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

export async function proxy(request: NextRequest) {
  const url = request.nextUrl.clone();
  const { pathname } = url;

  // Normalización estricta para comparaciones
  const lowerPathname = pathname.toLowerCase();
  const cleanPathname = lowerPathname.replace(/\/+$/, '') || '/';

  // La landing pública "/" es estática (bf-cache enabled) y usa la CSP estática
  // de next.config.base.ts sin nonce por request ni headers dinámicos.
  if (cleanPathname === '/') {
    return NextResponse.next();
  }

  // CSP con nonce por request (issue #122): el nonce viaja en la request para
  // que Next.js y AppRootLayout lo apliquen a sus scripts inline, y la política
  // se devuelve en la respuesta. Se suma a la CSP estática (intersección).
  const nonce = generateNonce();
  const cspHeader = buildNonceCspHeader(nonce, process.env.NODE_ENV === 'production');
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(CSP_NONCE_HEADER, nonce);
  requestHeaders.set('Content-Security-Policy', cspHeader);
  const passThrough = () => {
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set('Content-Security-Policy', cspHeader);
    return response;
  };

  // 1. Rate limiting
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0] || request.headers.get('x-real-ip') || 'unknown';

  // 1a. Rate limiting (Autenticación - Estricto)
  if (cleanPathname === '/api/auth/callback/credentials' && request.method === 'POST') {
    const rateLimit = await checkRateLimit(ip, 'auth');
    if (!rateLimit.allowed) {
      return new NextResponse(JSON.stringify({ error: 'Too many login attempts.' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json', 'Retry-After': String(rateLimit.retryAfter) },
      });
    }
  }

  // 1b. Rate limiting (Búsqueda API - Mitigación DDoS)
  if (hasPathPrefix(cleanPathname, '/api/search')) {
    const rateLimit = await checkRateLimit(ip, 'search'); // Reuse the same function but with a suffixed key
    // A production app should configure a higher limit or specific limit window for search,
    // but reusing the existing memory map prevents simple script floods.
    if (!rateLimit.allowed) {
      return new NextResponse(JSON.stringify({ error: 'Too many search requests.' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json', 'Retry-After': String(rateLimit.retryAfter) },
      });
    }
  }

  // 2. Clasificación de ruta y alcance de autenticación
  const isLogin = cleanPathname === LOGIN_PATH;
  const isApi = hasPathPrefix(cleanPathname, '/api');
  const isPublicApi =
    hasPathPrefix(cleanPathname, '/api/auth') ||
    hasPathPrefix(cleanPathname, '/api/cron') ||
    hasPathPrefix(cleanPathname, '/api/health') ||
    hasPathPrefix(cleanPathname, '/api/ready');
  const isDashboard = hasPathPrefix(cleanPathname, DASHBOARD_PATH);
  const requiresAuthCheck = isLogin || isDashboard || (isApi && !isPublicApi);

  if (!requiresAuthCheck) {
    return passThrough();
  }

  // 3. Obtener sesión de forma segura solo para rutas que requieren autenticación
  const session = await auth();
  const user = session?.user;

  // 4. Lógica de Redirección para Usuarios Autenticados en /login
  if (isLogin) {
    if (user) {
      const redirectUrl = user.passwordMustChange
        ? new URL(CHANGE_PASSWORD_PATH, request.url)
        : new URL(DASHBOARD_PATH, request.url);
      return NextResponse.redirect(redirectUrl);
    }
    return passThrough();
  }

  // 5. Protección de Rutas (Dashboard y API interna)
  if (isDashboard || (isApi && !isPublicApi)) {
    // Si NO está autenticado
    if (!user) {
      if (isApi) {
        return new NextResponse(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const loginRedirect = new URL(LOGIN_PATH, request.url);
      loginRedirect.searchParams.set('callbackUrl', pathname);
      return NextResponse.redirect(loginRedirect);
    }

    // Si requiere cambio de contraseña
    if (user.passwordMustChange) {
      const isChangingPassword = cleanPathname === CHANGE_PASSWORD_PATH;

      if (!isChangingPassword) {
        if (isApi) {
          return new NextResponse(JSON.stringify({ error: 'Password change required', code: 'PASSWORD_MUST_CHANGE' }), {
            status: 403,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return NextResponse.redirect(new URL(CHANGE_PASSWORD_PATH, request.url));
      }
    }
  }

  return passThrough();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|_next/hmr|_next/webpack-hmr|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};