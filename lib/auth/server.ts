import "server-only";

import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";

import { sql } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { site } from "@/lib/site";

import { SiteDialect } from "./kysely-dialect";
import { hashPassword, verifyPassword } from "./password";

/*
 * Sign-in for the whole site (replaced Supabase Auth).
 * Data lives in public.users / sessions / accounts / verifications
 * (db/migrations/0017_better_auth.sql). Our own route handlers call
 * auth.api.* (after captcha and rate limits); Better Auth's catch-all HTTP
 * endpoint is deliberately not mounted, except the email-link route
 * app/api/auth/verify-email.
 */

const HOSTS = ["web.nirdeshona.com", "nirdeshona-web-dev.haque-du939.workers.dev", "*.vercel.app", "localhost:*", "127.0.0.1:*"];
const ORIGINS = [
  "https://web.nirdeshona.com",
  "https://nirdeshona-web-dev.haque-du939.workers.dev",
  "https://*.vercel.app",
  "http://localhost:*",
  "http://127.0.0.1:*",
];

function createAuth() {
  return betterAuth({
    appName: "Nirdeshona Web",
    secret: process.env.AUTH_SECRET,
    baseURL: { allowedHosts: HOSTS, fallback: "https://web.nirdeshona.com" },
    trustedOrigins: ORIGINS,
    telemetry: { enabled: false },
    // Our routes apply captcha and their own limits before calling Better Auth.
    rateLimit: { enabled: false },
    database: { dialect: new SiteDialect(), type: "postgres" },
    advanced: {
      cookiePrefix: "nw",
      database: { generateId: "uuid" },
    },

    user: {
      modelName: "users",
      fields: { emailVerified: "email_verified", createdAt: "created_at", updatedAt: "updated_at" },
      changeEmail: {
        enabled: true,
        // The current address confirms first; then the new address gets a verification link.
        async sendChangeEmailConfirmation({ user, newEmail, url }) {
          await sendEmail({
            to: user.email,
            subject: "Confirm your email change",
            heading: "Confirm your email change",
            body: `Someone asked to change the email on your ${site.legalName} account to ${newEmail}.\n\nIf it was you, confirm below. We'll then send a link to the new address to finish the change.`,
            cta: { label: "Confirm the change", url },
            footnote: "Didn't ask for this? Ignore this email and change your password. Your email stays the same.",
          });
        },
      },
    },
    session: {
      modelName: "sessions",
      fields: {
        userId: "user_id",
        expiresAt: "expires_at",
        ipAddress: "ip_address",
        userAgent: "user_agent",
        createdAt: "created_at",
        updatedAt: "updated_at",
      },
      expiresIn: 60 * 60 * 24 * 60, // 60 days, extended while in use
      updateAge: 60 * 60 * 24,
      // Signed copy of the session in a cookie: most requests need no database read.
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    account: {
      modelName: "accounts",
      fields: {
        userId: "user_id",
        accountId: "account_id",
        providerId: "provider_id",
        accessToken: "access_token",
        refreshToken: "refresh_token",
        idToken: "id_token",
        accessTokenExpiresAt: "access_token_expires_at",
        refreshTokenExpiresAt: "refresh_token_expires_at",
        createdAt: "created_at",
        updatedAt: "updated_at",
      },
      // A Google sign-in with the same (Google-verified) email joins the existing account.
      accountLinking: { enabled: true, trustedProviders: ["google"] },
    },
    verification: {
      modelName: "verifications",
      fields: { expiresAt: "expires_at", createdAt: "created_at", updatedAt: "updated_at" },
    },

    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 8,
      maxPasswordLength: 200,
      autoSignIn: false,
      revokeSessionsOnPasswordReset: true,
      password: { hash: hashPassword, verify: verifyPassword },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60 * 24,
      async sendVerificationEmail({ user, url }) {
        await sendEmail({
          to: user.email,
          subject: "Confirm your email address",
          heading: user.name ? `Welcome, ${user.name.split(" ")[0]}!` : "Confirm your email address",
          body: `Confirm your email address to finish setting up your ${site.legalName} account. The link works for 24 hours.`,
          cta: { label: "Confirm email address", url },
          footnote: "Didn't create an account? You can ignore this email.",
        });
      },
    },

    socialProviders: {
      // Sign-in uses Google's own button (ID token, see app/api/auth/google), so no client secret is needed.
      google: { clientId: process.env.GOOGLE_CLIENT_ID ?? "", clientSecret: "" },
    },

    databaseHooks: {
      session: {
        create: {
          async after(session) {
            await sql`update users set last_sign_in_at = now() where id = ${session.userId}`.catch(() => {});
          },
        },
      },
    },

    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: 10 * 60,
        allowedAttempts: 5,
        disableSignUp: true,
        async sendVerificationOTP({ email, otp, type }) {
          if (type !== "forget-password") return;
          await sendEmail({
            to: email,
            subject: `${otp} is your password reset code`,
            heading: "Reset your password",
            body: "Enter this code on the reset page to choose a new password. It works for 10 minutes.",
            code: otp,
            footnote: "Didn't ask to reset your password? Ignore this email. Your password won't change.",
          });
        },
      }),
      nextCookies(), // must stay last: writes Set-Cookie through next/headers
    ],
  });
}

type Auth = ReturnType<typeof createAuth>;
let instance: Auth | undefined;

/** Created on first use, so env vars are read at request time (Workers fill process.env per request). */
export function getAuth(): Auth {
  return (instance ??= createAuth());
}
