import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";

import { authErrorCode, authErrorMessage } from "@/lib/auth/errors";
import { isLegacyHash, hashPassword } from "@/lib/auth/password";
import { getAuth } from "@/lib/auth/server";
import { verifyCaptcha } from "@/lib/captcha";
import { syncClientAccessForUser } from "@/lib/clients/access";
import { sql } from "@/lib/db";

export const runtime = "nodejs";

const Schema = z.object({
  email: z.string().trim().email("Enter a valid email address").max(255),
  password: z.string().min(1, "Enter your password").max(200),
  remember: z.boolean().default(true),
  captchaToken: z.string(),
  captchaAnswer: z.string(),
});

export async function POST(request: Request) {
  const parsed = Schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  const { email, password, remember, captchaToken, captchaAnswer } = parsed.data;

  const captcha = await verifyCaptcha(captchaToken, captchaAnswer);
  if (!captcha.ok) return NextResponse.json({ error: captcha.error, captcha: true }, { status: 400 });

  // Without "Remember me" the session cookie ends with the browser.
  let userId: string;
  try {
    const result = await getAuth().api.signInEmail({
      body: { email, password, rememberMe: remember, callbackURL: "/account" },
      headers: await headers(),
    });
    userId = result.user.id;
  } catch (error) {
    const unverified = authErrorCode(error) === "EMAIL_NOT_VERIFIED";
    return NextResponse.json({ error: authErrorMessage(error, "Incorrect email or password.") }, { status: unverified ? 403 : 401 });
  }

  await syncClientAccessForUser(userId);
  await upgradeLegacyHash(userId, password);
  return NextResponse.json({ ok: true });
}

/** Passwords copied from Supabase are bcrypt; store them as scrypt once the password is known to be right. */
async function upgradeLegacyHash(userId: string, password: string) {
  try {
    const [row] = await sql`select id, password from accounts where user_id = ${userId} and provider_id = 'credential'`;
    if (!row?.password || !isLegacyHash(row.password)) return;
    await sql`update accounts set password = ${await hashPassword(password)}, updated_at = now() where id = ${row.id}`;
  } catch (error) {
    console.warn("[auth] couldn't upgrade password hash", error);
  }
}
