import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";

import { authErrorMessage } from "@/lib/auth/errors";
import { getAuth } from "@/lib/auth/server";
import { allowRequest } from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/auth/session";
import { isAllowedOrigin } from "@/lib/same-origin";

export const runtime = "nodejs";

const Schema = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(255) });

// Emails the current address to confirm; then the new address gets its own link.
export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const parsed = Schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  if (!(await allowRequest("change-email", user.id, 5, 3600))) {
    return NextResponse.json({ error: "Too many attempts. Please wait a minute and try again." }, { status: 429 });
  }
  try {
    await getAuth().api.changeEmail({ body: { newEmail: parsed.data.email, callbackURL: "/settings?email=updated" }, headers: await headers() });
  } catch (error) {
    return NextResponse.json({ error: authErrorMessage(error, "Couldn't start the email change. Please try again.") }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
