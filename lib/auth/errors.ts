/*
 * Turns Better Auth errors into the short English messages the forms show
 * (the Bangla versions live in lib/i18n/messages.ts, applied with tm()).
 */

const BY_CODE: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "Incorrect email or password.",
  INVALID_PASSWORD: "Your current password is incorrect.",
  EMAIL_NOT_VERIFIED: "Please confirm your email address first — check your inbox.",
  USER_ALREADY_EXISTS: "An account with this email already exists. Try logging in.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "An account with this email already exists. Try logging in.",
  PASSWORD_TOO_SHORT: "Password must be at least 8 characters long.",
  PASSWORD_TOO_LONG: "That password is too long.",
  INVALID_OTP: "This verification code is invalid or has expired. Please request a new code.",
  OTP_EXPIRED: "This verification code has expired. Please request a new code.",
  TOO_MANY_ATTEMPTS: "Too many wrong codes. Please request a new code.",
  CREDENTIAL_ACCOUNT_NOT_FOUND: "This account has no password yet. Use “Reset it with an email code” to set one.",
  INVALID_TOKEN: "This link is invalid or has expired.",
  TOKEN_EXPIRED: "This link has expired.",
};

/** Message for an error thrown by auth.api.*; falls back to a generic one. */
export function authErrorMessage(error: unknown, fallback = "Something went wrong. Please try again.") {
  const e = error as { body?: { code?: string; message?: string }; message?: string } | null;
  const code = e?.body?.code;
  if (code && BY_CODE[code]) return BY_CODE[code];
  const message = (e?.body?.message ?? e?.message ?? "").toLowerCase();
  if (message.includes("too many")) return "Too many attempts. Please wait a minute and try again.";
  // Unexpected: keep the details in the server log.
  console.warn("[auth] unexpected error:", code ?? "", e?.body?.message ?? e?.message ?? error);
  return fallback;
}

export function authErrorCode(error: unknown): string | undefined {
  return (error as { body?: { code?: string } } | null)?.body?.code;
}
