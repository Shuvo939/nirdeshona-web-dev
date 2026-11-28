import { NextResponse, type NextRequest } from "next/server";

import { DEFAULT_LOCALE, LOCALE_COOKIE, LOCALE_HEADER, isLocale, isUnlocalizedPath, type Locale } from "@/lib/i18n/config";

// Retired cookies, removed from browsers that still carry them:
// the old view counter (views are counted without cookies now, lib/posts/views.ts),
// and Supabase Auth's session cookies (sign-in moved to Better Auth, lib/auth/server.ts).
const OLD_COOKIES = [/^nirdeshona_visitor_id$/, /^sb-.+-auth-token(\.\d+)?$/, /^nw_remember$/];

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const first = pathname.split("/")[1];
  const preferred = request.cookies.get(LOCALE_COOKIE)?.value;

  // Public pages live under /bn (default) or /en. A path without a prefix is
  // redirected to the visitor's last language (or Bangla).
  if (!isLocale(first) && !isUnlocalizedPath(pathname)) {
    const locale: Locale = isLocale(preferred) ? preferred : DEFAULT_LOCALE;
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
    return NextResponse.redirect(url, 307);
  }

  // /bn/about is served by app/about; the locale travels in a request header.
  // Admin stays English; APIs and other unprefixed routes follow the visitor's language.
  const locale: Locale = isLocale(first) ? first : pathname.startsWith("/admin") ? "en" : isLocale(preferred) ? preferred : DEFAULT_LOCALE;
  const internalPath = isLocale(first) ? pathname.slice(first.length + 1) || "/" : pathname;
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(LOCALE_HEADER, locale);
  const response = isLocale(first)
    ? NextResponse.rewrite(new URL(`${internalPath}${search}`, request.url), { request: { headers: requestHeaders } })
    : NextResponse.next({ request: { headers: requestHeaders } });

  for (const { name } of request.cookies.getAll()) {
    if (OLD_COOKIES.some((re) => re.test(name))) response.cookies.set(name, "", { path: "/", maxAge: 0 });
  }

  if (isLocale(first) && preferred !== first) {
    response.cookies.set(LOCALE_COOKIE, first, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/search-index|sitemap.xml|robots.txt|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif)$).*)",
  ],
};