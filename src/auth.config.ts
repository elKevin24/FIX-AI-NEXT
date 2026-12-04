import type { NextAuthConfig } from "next-auth";

export const authConfig = {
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
