import { createHmac, timingSafeEqual } from "node:crypto";

import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";

import { authErrorMessage } from "@/lib/auth/errors";
import { getAuth } from "@/lib/auth/server";
import { getSessionUser } from "@/lib/auth/session";
import { verifyCaptcha } from "@/lib/captcha";
import { allowRequest, ipHash } from "@/lib/rate-limit";

export const runtime = "nodejs";

const Schema = z.object({
  email: z.string().trim().email("Enter a valid email address").max(255),
  captchaToken: z.string().optional(),
  captchaAnswer: z.string().optional(),
  resendTicket: z.string().max(200).optional(),
});

/*
 * "Send the code again" can't ask for a second captcha (the first one is spent),
 * so the first successful request returns a ticket: an HMAC of the address and
 * an expiry, valid for 30 minutes. The hourly limits below still apply.
 */
const TICKET_TTL_MS = 30 * 60 * 1000;
const sign = (data: string) => createHmac("sha256", `resend:${process.env.AUTH_SECRET ?? ""}`).update(data).digest("base64url");
function makeTicket(email: string) {
  const exp = Date.now() + TICKET_TTL_MS;
  return `${exp}.${sign(`${email.toLowerCase()}|${exp}`)}`;
}
function validTicket(ticket: string | undefined, email: string) {
  const [exp, mac] = (ticket ?? "").split(".");
  if (!exp || !mac || Number(exp) < Date.now()) return false;
  const expected = Buffer.from(sign(`${email.toLowerCase()}|${exp}`));
  const given = Buffer.from(mac);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// Sends the 6-digit password-reset code. Signed-out visitors must pass the captcha
// (or hold a resend ticket); a signed-in user resetting their own password doesn't need to.
export async function POST(request: Request) {
  const parsed = Schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  const { email, captchaToken, captchaAnswer, resendTicket } = parsed.data;

  const user = await getSessionUser();
  const ownEmail = user && user.email.toLowerCase() === email.toLowerCase();
  if (!ownEmail && !validTicket(resendTicket, email)) {
    const captcha = await verifyCaptcha(captchaToken, captchaAnswer);
    if (!captcha.ok) return NextResponse.json({ error: captcha.error, captcha: true }, { status: 400 });
  }

  // Limit reset emails: 5 per visitor and 3 per address per hour.
  const okIp = await allowRequest("recover-ip", ipHash(request.headers), 5, 3600);
  const okEmail = okIp && (await allowRequest("recover-email", email.toLowerCase(), 3, 3600));
  if (!okIp || !okEmail) {
    return NextResponse.json({ error: "Too many reset requests. Please wait an hour and try again." }, { status: 429 });
  }

  // Answers the same whether or not the address has an account.
  try {
    await getAuth().api.requestPasswordResetEmailOTP({ body: { email }, headers: await headers() });
  } catch (error) {
    return NextResponse.json({ error: authErrorMessage(error, "Couldn't send the code. Please try again.") }, { status: 400 });
  }
  return NextResponse.json({ ok: true, resendTicket: makeTicket(email) });
}
