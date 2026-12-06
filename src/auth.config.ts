import { randomBytes } from "crypto";
import type { NextAuthConfig } from "next-auth";

const globalForAuth = globalThis as unknown as {
    __nextAuthFallbackSecret?: string;
};

export function resolveAuthSecret(): string {
    const configuredSecret =
        process.env['AUTH_SECRET']?.trim() ||
        process.env['NEXTAUTH_SECRET']?.trim();

    if (configuredSecret) {
        return configuredSecret;
    }

    const isBuildPhase = process.env['NEXT_PHASE'] === "phase-production-build";
    const isProductionRuntime = process.env['NODE_ENV'] === "production" && !isBuildPhase;

    if (isProductionRuntime) {
        throw new Error(
            "[NextAuth] AUTH_SECRET or NEXTAUTH_SECRET is required in production runtime."
        );
    }

    if (!globalForAuth.__nextAuthFallbackSecret) {
        globalForAuth.__nextAuthFallbackSecret = randomBytes(32).toString("hex");
        if (process.env['NODE_ENV'] !== "test") {
            console.warn(
                "[NextAuth] AUTH_SECRET is not set. Using an ephemeral in-memory secret; configure AUTH_SECRET in your environment for persistent sessions."
            );
        }
    }

    return globalForAuth.__nextAuthFallbackSecret;
}

export const authConfig = {
    secret: resolveAuthSecret(),
    pages: {
        signIn: "/login",
    },
    session: {
        strategy: "jwt",
        maxAge: 8 * 60 * 60, // 8 hours
        updateAge: 15 * 60, // 15 minutes
    },
    callbacks: {},
    
    useSecureCookies: process.env['NODE_ENV'] === "production",
    cookies: {
        sessionToken: {
            name: process.env['NODE_ENV'] === "production" ? "__Host-next-auth.session-token" : "next-auth.session-token",
            options: {
                httpOnly: true,
                sameSite: "lax",
                path: "/",
                secure: process.env['NODE_ENV'] === "production",
            },
        },
    },
    providers: [],
} satisfies NextAuthConfig;
