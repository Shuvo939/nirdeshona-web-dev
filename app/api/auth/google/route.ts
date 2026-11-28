import { createHash } from "node:crypto";

import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getAuth } from "@/lib/auth/server";
import { syncClientAccessForUser } from "@/lib/clients/access";
import { allowRequest, ipHash } from "@/lib/rate-limit";
import { isAllowedOrigin } from "@/lib/same-origin";

export const runtime = "nodejs";

const Schema = z.object({
  credential: z.string().min(20).max(4096),
  nonce: z.string().min(16).max(128),
});

/**
 * Google's own button (Google Identity Services) returns an ID token in the
 * browser; Better Auth verifies it here and starts a session. The consent
 * popup shows web.nirdeshona.com. Google sign-ins stay signed in.
 */
export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  if (!(await allowRequest("google-login", ipHash(request.headers), 30, 600))) {
    return NextResponse.json({ error: "Too many attempts. Please wait a few minutes." }, { status: 429 });
  }
  const parsed = Schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Google sign-in didn't complete. Please try again." }, { status: 400 });

  // The browser gave Google the SHA-256 of this nonce; the token carries that hash.
  const nonce = createHash("sha256").update(parsed.data.nonce).digest("hex");
  let user: { id: string; createdAt: Date } | undefined;
  try {
    const result = await getAuth().api.signInSocial({
      body: { provider: "google", idToken: { token: parsed.data.credential, nonce } },
      headers: await headers(),
    });
    user = "user" in result ? (result.user as { id: string; createdAt: Date }) : undefined;
  } catch (error) {
    console.warn("[auth] Google ID token sign-in failed:", (error as { body?: { code?: string } })?.body?.code ?? error);
  }
  if (!user) return NextResponse.json({ error: "Google sign-in didn't complete. Please try again." }, { status: 401 });

  await syncClientAccessForUser(user.id);
  const isNew = Date.now() - new Date(user.createdAt).getTime() < 60_000;
  return NextResponse.json({ ok: true, isNew });
}
