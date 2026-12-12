import type { NextConfig } from "next";
import { withSerwist } from "@serwist/turbopack";
import withBundleAnalyzer from "@next/bundle-analyzer";

const analyzeBundle = withBundleAnalyzer({
  enabled: process.env['ANALYZE'] === 'true',
});

const isProduction = process.env.NODE_ENV === 'production';

const HOSTNAME_CHARS_PATTERN = /^[a-zA-Z0-9.-]+$/;

function isValidEmbedOrigin(entry: string): boolean {
  if (entry === "'self'") return true;

  const lower = entry.toLowerCase();
  const scheme = lower.startsWith('https://')
    ? 'https://'
    : lower.startsWith('http://')
      ? 'http://'
      : null;
  if (!scheme) return false;

  const authority = lower.slice(scheme.length);
  if (
    !authority ||
    authority.includes('/') ||
    authority.includes('?') ||
    authority.includes('#') ||
    authority.includes('@')
  ) {
    return false;
  }

  const normalizedForUrl = authority.startsWith('*.')
    ? `${scheme}wildcard.${authority.slice(2)}`
    : lower;

  try {
    const parsed = new URL(normalizedForUrl);
    if (parsed.origin !== normalizedForUrl) return false;
    return (
      HOSTNAME_CHARS_PATTERN.test(parsed.hostname) &&
      !parsed.hostname.startsWith('.') &&
      !parsed.hostname.endsWith('.') &&
      !parsed.hostname.includes('..')
    );
  } catch {
    return false;
  }
}

function parseAllowedEmbedOrigins(rawOrigins: string | undefined): string[] {
  if (!rawOrigins) return [];

  const entries = rawOrigins
    .split(/[\s,]+/)
    .map((entry) => entry.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  return Array.from(new Set(entries.filter(isValidEmbedOrigin)));
}

const AI_STUDIO_PREVIEW_ORIGINS = [
  'https://aistudio.google.com',
  'https://*.google.com',
  'https://*.googleusercontent.com',
  'https://*.run.app',
  'https://*.web.app',
];

function isAiStudioPreviewRuntime(): boolean {
  const kService = process.env['K_SERVICE'] ?? '';
  const appUrl = process.env['APP_URL'] ?? '';
  return (
    /^ais-(dev|pre)-/.test(kService) ||
    /^https:\/\/ais-(dev|pre)-[^/]+\.run\.app$/.test(appUrl)
  );
}

function buildSecurityHeaders() {
  const configuredEmbedOrigins = parseAllowedEmbedOrigins(process.env['ALLOW_EMBED_ORIGINS']);
  const allowedEmbedOrigins = Array.from(
    new Set([
      ...configuredEmbedOrigins,
      ...(isAiStudioPreviewRuntime() ? AI_STUDIO_PREVIEW_ORIGINS : []),
    ])
  );
  const externalEmbedOrigins = allowedEmbedOrigins.filter((origin) => origin !== "'self'");
  const hasEmbedOrigins = allowedEmbedOrigins.length > 0;

  const frameAncestorsDirective = hasEmbedOrigins
    ? ["frame-ancestors", "'self'", ...externalEmbedOrigins].join(' ')
    : "frame-ancestors 'none'";

  // Pragmatic CSP (per Next.js docs "Without Nonces"):
  // allows the inline scripts/styles Next.js emits while blocking objects,
  // base-uri redirection, clickjacking and mixed content in production.
  // Issue #122: además, src/proxy.ts añade una segunda política por request con
  // script-src 'nonce-...' 'strict-dynamic' (el navegador aplica la intersección).
  const cspHeader = [
    "default-src 'self'",
    isProduction
      ? "script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com"
      : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://va.vercel-scripts.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    // Issue #122: `https:` genérico permitía exfiltración a cualquier
    // origen HTTPS. Allowlist: self + Vercel scripts + ingest de Sentry.
    // dev añade ws:/wss: para HMR. Añadir orígenes explícitos si hace falta.
    isProduction
      ? "connect-src 'self' https://va.vercel-scripts.com https://*.sentry.io https://*.ingest.sentry.io"
      : "connect-src 'self' https://va.vercel-scripts.com https://*.sentry.io https://*.ingest.sentry.io wss: ws:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    frameAncestorsDirective,
    ...(isProduction ? ["upgrade-insecure-requests"] : []),
  ].join('; ');

  const xFrameOptionsHeader = !hasEmbedOrigins
    ? [{ key: 'X-Frame-Options', value: 'DENY' }]
    : externalEmbedOrigins.length === 0
      ? [{ key: 'X-Frame-Options', value: 'SAMEORIGIN' }]
      : [];

  return { cspHeader, xFrameOptionsHeader };
}

const nextConfig: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  reactCompiler: true,
  compress: true,
  devIndicators: false,
  allowedDevOrigins: ['localhost', '127.0.0.1', '*.run.app'],
  deploymentId: process.env['NEXT_DEPLOYMENT_ID'] || process.env['VERCEL_DEPLOYMENT_ID'] || undefined,

  // exceljs (usado en /api/export) arrastra unzipper, cuyo require opcional de
  // @aws-sdk/client-s3 rompe el bundleo de Turbopack si no está instalado.
  serverExternalPackages: ['exceljs'],

  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 31536000,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'fix-ai-next.vercel.app',
      },
    ],
  },

  experimental: {
    cpus: 2,
    memoryBasedWorkersCount: true,
    agentUpgrade: 'security',
    optimizePackageImports: [
      '@tanstack/react-table',
      'recharts',
      'lucide-react',
      'date-fns',
      'zod',
      '@react-email/components',
    ],
    serverActions: {
      bodySizeLimit: '2mb',
    },
  },

  async headers() {
    const { cspHeader, xFrameOptionsHeader } = buildSecurityHeaders();

    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on',
          },
          ...xFrameOptionsHeader,
          ...(isProduction
            ? [
                {
                  key: 'Strict-Transport-Security',
                  value: 'max-age=63072000; includeSubDomains; preload',
                },
              ]
            : []),
          {
            key: 'Content-Security-Policy',
            value: cspHeader,
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
        ],
      },
      {
        // Issue #123: estado público de ticket NUNCA indexable (sin Disallow
        // en robots.txt, para que el noindex sea visible a los crawlers).
        source: '/tickets/status/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow',
          },
        ],
      },
      {
        source: '/:all*(svg|jpg|jpeg|png|webp|avif|ico|woff|woff2)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/manifest.json',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400',
          },
        ],
      },
      {
        source: '/sitemap.xml',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=3600',
          },
        ],
      },
      {
        source: '/robots.txt',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=3600',
          },
        ],
      },
      {
        source: '/llm.txt',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=3600',
          },
        ],
      },
    ];
  },
};

export const serwistNextConfig = analyzeBundle(withSerwist(nextConfig));
export default serwistNextConfig;
