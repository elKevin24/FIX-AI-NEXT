import { Plus_Jakarta_Sans, DM_Sans } from "next/font/google";
import "../globals.css";
import ThemeInit from "@/components/ThemeInit";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";
import { sharedMetadata, sharedViewport, siteUrl } from "@/lib/root-layout-metadata";

const plusJakartaSans = Plus_Jakarta_Sans({
    subsets: ["latin"],
    weight: ["500", "600", "700", "800"],
    display: "optional",
    variable: "--font-display",
});

const dmSans = DM_Sans({
    subsets: ["latin"],
    weight: ["400", "500", "600", "700"],
    display: "optional",
    variable: "--font-sans",
});

export const metadata = sharedMetadata;
export const viewport = sharedViewport;

export default function MarketingRootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html
            lang="es"
            className={`${plusJakartaSans.variable} ${dmSans.variable}`}
            suppressHydrationWarning
        >
            <head>
                <ThemeInit />
            </head>
            <body>
                <a href="#main-content" className="skip-link">
                    Saltar al contenido principal
                </a>
                <script
                    type="application/ld+json"
                    suppressHydrationWarning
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
                        }).replace(/</g, '\\u003c'),
                    }}
                />
                {children}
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
