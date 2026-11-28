import { getAuth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/*
 * Links in Better Auth emails (confirm a new account, confirm an email change)
 * land here. Better Auth checks the token, updates the account, signs the
 * reader in when appropriate, and redirects to the link's callbackURL.
 * This is the only Better Auth HTTP endpoint the site exposes.
 */
export function GET(request: Request) {
  return getAuth().handler(request);
}
