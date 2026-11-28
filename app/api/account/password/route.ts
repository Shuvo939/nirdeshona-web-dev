import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";

import { authErrorCode, authErrorMessage } from "@/lib/auth/errors";
import { getAuth } from "@/lib/auth/server";
import { isAllowedOrigin } from "@/lib/same-origin";

export const runtime = "nodejs";

const Schema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(8, "New password must be at least 8 characters.").max(200),
});

// Changing the password needs the current one, so a stolen session alone can't do it.
// Other devices are signed out.
export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const parsed = Schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  try {
    await getAuth().api.changePassword({
      body: { currentPassword: parsed.data.currentPassword, newPassword: parsed.data.newPassword, revokeOtherSessions: true },
      headers: await headers(),
    });
  } catch (error) {
    const code = authErrorCode(error);
    const status = code === "INVALID_PASSWORD" ? 400 : code === "UNAUTHORIZED" ? 401 : 400;
    return NextResponse.json({ error: authErrorMessage(error, "Couldn't update the password. Please try again.") }, { status });
  }
  return NextResponse.json({ ok: true });
}
