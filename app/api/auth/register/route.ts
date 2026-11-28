import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";

import { authErrorCode, authErrorMessage } from "@/lib/auth/errors";
import { getAuth } from "@/lib/auth/server";
import { verifyCaptcha } from "@/lib/captcha";

export const runtime = "nodejs";

const Schema = z.object({
  fullName: z.string().trim().min(2, "Please enter your full name").max(100),
  email: z.string().trim().email("Enter a valid email address").max(255),
  password: z.string().min(8, "Password must be at least 8 characters long").max(200),
  captchaToken: z.string(),
  captchaAnswer: z.string(),
});

export async function POST(request: Request) {
  const parsed = Schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  const { fullName, email, password, captchaToken, captchaAnswer } = parsed.data;

  const captcha = await verifyCaptcha(captchaToken, captchaAnswer);
  if (!captcha.ok) return NextResponse.json({ error: captcha.error, captcha: true }, { status: 400 });

  try {
    // Sends the confirmation email; the account works after the link is opened.
    await getAuth().api.signUpEmail({
      body: { name: fullName, email, password, callbackURL: "/account" },
      headers: await headers(),
    });
  } catch (error) {
    const code = authErrorCode(error);
    const status = code?.startsWith("USER_ALREADY_EXISTS") ? 409 : 400;
    return NextResponse.json({ error: authErrorMessage(error, "Couldn't create the account. Please try again.") }, { status });
  }

  return NextResponse.json({ ok: true, needsConfirmation: true });
}
