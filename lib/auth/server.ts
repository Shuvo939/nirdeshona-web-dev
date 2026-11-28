import "server-only";

import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";

import { sql } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, type Locale } from "@/lib/i18n/config";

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

function localeOf(request?: Request): Locale {
  const cookie = request?.headers.get("cookie") ?? "";
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE}=([^;]+)`));
  return isLocale(match?.[1]) ? match![1] as Locale : DEFAULT_LOCALE;
}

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
        async sendChangeEmailConfirmation({ user, newEmail, url }, request) {
          const bn = localeOf(request) === "bn";
          await sendEmail({
            to: user.email,
            subject: bn ? "ইমেইল বদলানোর অনুরোধ নিশ্চিত করুন" : "Confirm your email change",
            heading: bn ? "ইমেইল বদলানোর অনুরোধ" : "Email change requested",
            body: bn
              ? `আপনার অ্যাকাউন্টের ইমেইল ${newEmail}-এ বদলানোর অনুরোধ এসেছে। আপনি করে থাকলে নিচের বাটনে চাপুন; তারপর নতুন ঠিকানায় যাওয়া লিংকটিও নিশ্চিত করতে হবে।\n\nআপনি এই অনুরোধ না করে থাকলে এই ইমেইলটি উপেক্ষা করুন এবং পাসওয়ার্ড বদলে নিন।`
              : `Someone asked to change your account's email to ${newEmail}. If it was you, confirm below; then confirm the link sent to the new address too.\n\nIf it wasn't you, ignore this email and change your password.`,
            cta: { label: bn ? "পরিবর্তন নিশ্চিত করুন" : "Confirm the change", url },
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
      async sendVerificationEmail({ user, url }, request) {
        const bn = localeOf(request) === "bn";
        await sendEmail({
          to: user.email,
          subject: bn ? "আপনার ইমেইল নিশ্চিত করুন" : "Confirm your email",
          heading: bn ? "ইমেইল নিশ্চিত করুন" : "Confirm your email",
          body: bn
            ? `নির্দেশনা ওয়েবে স্বাগতম${user.name ? `, ${user.name}` : ""}! অ্যাকাউন্ট চালু করতে নিচের বাটনে চাপুন। লিংকটি ২৪ ঘণ্টা কাজ করবে।\n\nআপনি অ্যাকাউন্ট না খুলে থাকলে এই ইমেইলটি উপেক্ষা করুন।`
            : `Welcome to Nirdeshona Web${user.name ? `, ${user.name}` : ""}! Confirm your email to activate your account. The link works for 24 hours.\n\nIf you didn't sign up, you can ignore this email.`,
          cta: { label: bn ? "ইমেইল নিশ্চিত করুন" : "Confirm email", url },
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
        async sendVerificationOTP({ email, otp, type }, ctx) {
          if (type !== "forget-password") return;
          const bn = localeOf(ctx?.request) === "bn";
          // The code stays in English digits: it is typed into the form.
          await sendEmail({
            to: email,
            subject: bn ? `পাসওয়ার্ড রিসেট কোড: ${otp}` : `Your password reset code: ${otp}`,
            heading: bn ? "পাসওয়ার্ড রিসেট কোড" : "Password reset code",
            body: bn
              ? `আপনার যাচাই কোড: ${otp}\n\nকোডটি ১০ মিনিট কাজ করবে। আপনি অনুরোধ না করে থাকলে এই ইমেইলটি উপেক্ষা করুন; আপনার পাসওয়ার্ড বদলাবে না।`
              : `Your verification code: ${otp}\n\nThe code works for 10 minutes. If you didn't ask for it, ignore this email; your password won't change.`,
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
