import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";

import { authErrorMessage } from "@/lib/auth/errors";
import { getAuth } from "@/lib/auth/server";

export const runtime = "nodejs";

const Schema = z.object({
  email: z.string().trim().email().max(255),
  otp: z.string().regex(/^\d{6}$/, "Please enter the 6-digit verification code."),
});

// Checks the reset code before the new-password step (the code stays valid for that step).
export async function POST(request: Request) {
  const parsed = Schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  try {
    await getAuth().api.checkVerificationOTP({
      body: { email: parsed.data.email, otp: parsed.data.otp, type: "forget-password" },
      headers: await headers(),
    });
  } catch (error) {
    return NextResponse.json({ error: authErrorMessage(error, "This verification code is invalid or has expired. Please request a new code.") }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
