import { headers } from "next/headers";
import { Plus_Jakarta_Sans, DM_Sans, JetBrains_Mono } from "next/font/google";
import "../globals.css";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { LocaleProvider } from "@/contexts/LocaleContext";
import { getResolvedLocale } from "@/lib/locale";
import { THEME_SCRIPT } from "@/components/ThemeInit";
import { CSP_NONCE_HEADER } from "@/lib/csp";
import { PWAProvider } from "@/components/PWAProvider";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";
import { sharedMetadata, sharedViewport, siteUrl } from "@/lib/root-layout-metadata";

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

export const metadata = sharedMetadata;
export const viewport = sharedViewport;

export default async function AppRootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    // Nonce de la CSP por request (issue #122), generado en src/proxy.ts.
    const nonce = (await headers()).get(CSP_NONCE_HEADER) ?? undefined;
    // i18n (#87): cookie → usuario → taller → 'es'.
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
                <a href="#main-content" className="skip-link">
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
