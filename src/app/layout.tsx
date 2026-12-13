import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Plus_Jakarta_Sans, DM_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { LocaleProvider } from "@/contexts/LocaleContext";
import { getResolvedLocale } from "@/lib/locale";
import { THEME_SCRIPT } from "@/components/ThemeInit";
import { CSP_NONCE_HEADER } from "@/lib/csp";
import { PWAProvider } from "@/components/PWAProvider";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";

const plusJakartaSans = Plus_Jakarta_Sans({
    subsets: ["latin"],
    weight: ["500", "600", "700", "800"],
    display: "swap",
    variable: "--font-display",
});

const dmSans = DM_Sans({
    subsets: ["latin"],
    weight: ["400", "500", "600", "700"],
    display: "swap",
    variable: "--font-sans",
});

const jetbrainsMono = JetBrains_Mono({
    subsets: ["latin"],
    weight: ["400", "500", "600"],
    display: "swap",
    variable: "--font-mono",
});

const siteUrl = process.env['NEXT_PUBLIC_APP_URL'] || 'https://fix-ai-next.vercel.app';

export const metadata: Metadata = {
    metadataBase: new URL(siteUrl),
    title: {
        default: "FIX Workshop - Sistema de Gestión Multi-Tenant",
        template: "%s | FIX Workshop",
    },
    description: "Sistema de gestión integral para talleres electrónicos multi-tenant. Tickets, inventario, facturación, clientes y reportes con aislamiento total de datos.",
    keywords: ["taller", "workshop", "tickets", "inventario", "facturación", "multi-tenant", "gestión", "reparaciones"],
    authors: [{ name: "FIX Workshop Team" }],
    creator: "FIX Workshop",
    publisher: "FIX Workshop",
    robots: {
        index: true,
        follow: true,
        googleBot: {
            index: true,
            follow: true,
            'max-video-preview': -1,
            'max-image-preview': 'large',
            'max-snippet': -1,
        },
    },
    openGraph: {
        type: "website",
        locale: "es_ES",
        url: siteUrl,
        siteName: "FIX Workshop",
        title: "FIX Workshop - Sistema de Gestión Multi-Tenant",
        description: "Sistema de gestión integral para talleres electrónicos multi-tenant. Tickets, inventario, facturación, clientes y reportes.",
        images: [
            {
                url: `${siteUrl}/og-image.png`,
                width: 1200,
                height: 630,
                alt: "FIX Workshop - Dashboard",
            },
        ],
    },
    twitter: {
        card: "summary_large_image",
        site: "@fixworkshop",
        creator: "@fixworkshop",
        title: "FIX Workshop - Sistema de Gestión Multi-Tenant",
        description: "Sistema de gestión integral para talleres electrónicos multi-tenant.",
        images: [`${siteUrl}/og-image.png`],
    },
    icons: {
        icon: [
            { url: "/favicon.ico", sizes: "32x32" },
            { url: "/favicon.svg", type: "image/svg+xml" },
        ],
        apple: "/apple-touch-icon.png",
        shortcut: "/favicon.ico",
    },
    manifest: "/manifest.json",
    appleWebApp: {
        capable: true,
        statusBarStyle: "default",
        title: "FIX Workshop",
    },
    // Sin canonical global (issue #123): un canonical en RootLayout se hereda
    // en TODAS las rutas. Cada ruta pública indexable declara el suyo.
    // metadataBase (arriba) se conserva para resolver URLs relativas.
};

export const viewport: Viewport = {
    themeColor: [
        { media: "(prefers-color-scheme: light)", color: "#ffffff" },
        { media: "(prefers-color-scheme: dark)", color: "#0f172a" },
    ],
    width: "device-width",
    initialScale: 1,
    maximumScale: 5,
};

export default async function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    // Nonce de la CSP por request (issue #122), generado en src/proxy.ts.
    // Los scripts inline propios deben llevarlo; Next.js aplica el suyo solo.
    const nonce = (await headers()).get(CSP_NONCE_HEADER) ?? undefined;
    // i18n (#87): cookie → usuario → taller → 'es'. El provider conserva el
    // estado en cliente para cambios de idioma sin recargar.
    const locale = await getResolvedLocale();
    return (
        <html
            lang={locale}
            className={`${plusJakartaSans.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
            suppressHydrationWarning
        >
            <head>
                <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
            </head>
            <body>
                <a
                    href="#main-content"
                    className="skip-link"
                >
                    Saltar al contenido principal
                </a>
                <script
                    type="application/ld+json"
                    nonce={nonce}
                    dangerouslySetInnerHTML={{
                        __html: JSON.stringify({
                            "@context": "https://schema.org",
                            "@graph": [
                                {
                                    "@type": "Organization",
                                    "name": "FIX Workshop",
                                    "url": siteUrl,
                                    "logo": `${siteUrl}/icon-512.png`,
                                },
                                {
                                    "@type": "WebApplication",
                                    "name": "FIX Workshop",
                                    "url": siteUrl,
                                    "applicationCategory": "BusinessApplication",
                                    "operatingSystem": "All",
                                    "offers": {
                                        "@type": "Offer",
                                        "price": "0",
                                        "priceCurrency": "USD"
                                    },
                                    "description": "Sistema de gestión integral para talleres electrónicos multi-tenant con gestión de tickets, inventario y facturación."
                                },
                            ],
                        }),
                    }}
                />
                <ThemeProvider>
                    <LocaleProvider initialLocale={locale}>
                        <PWAProvider>
                            {children}
                        </PWAProvider>
                    </LocaleProvider>
                </ThemeProvider>
                {/* Vercel Analytics/Speed Insights solo existen en Vercel:
                    en self-host/CI sus scripts responden 404 text/plain y
                    ensucian la consola (fallos flaky en los monitores E2E). */}
                {process.env['VERCEL'] ? (
                    <>
                        <SpeedInsights />
                        <Analytics />
                    </>
                ) : null}
            </body>
        </html>
    );
}