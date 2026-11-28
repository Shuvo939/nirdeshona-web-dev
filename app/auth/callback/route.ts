import { NextResponse } from "next/server";

// Old Supabase email links (from before the move to Better Auth) can't be used any more.
export function GET(request: Request) {
  const { origin } = new URL(request.url);
  return NextResponse.redirect(`${origin}/login?error=auth_callback`);
}
