import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";

import { authErrorMessage } from "@/lib/auth/errors";
import { getAuth } from "@/lib/auth/server";
import { syncClientAccessForUser } from "@/lib/clients/access";

export const runtime = "nodejs";

const Schema = z.object({
  email: z.string().trim().email().max(255),
  otp: z.string().regex(/^\d{6}$/),
  password: z.string().min(8, "Password must be at least 8 characters long.").max(200),
});

// Sets the new password with the emailed code, ends other sessions, and signs this browser in.
export async function POST(request: Request) {
  const parsed = Schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  const { email, otp, password } = parsed.data;
  const auth = getAuth();
  const h = await headers();

  try {
    await auth.api.resetPasswordEmailOTP({ body: { email, otp, password }, headers: h });
  } catch (error) {
    return NextResponse.json({ error: authErrorMessage(error, "Couldn't update the password. Please try again.") }, { status: 400 });
  }

  // Resetting by email code also proves the address, so sign in straight away.
  try {
    const { user } = await auth.api.signInEmail({ body: { email, password, rememberMe: true }, headers: h });
    await syncClientAccessForUser(user.id);
  } catch {
    // Password is changed; the reader can still sign in by hand.
  }
  return NextResponse.json({ ok: true });
}
