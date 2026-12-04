import { NextRequest, NextResponse } from "next/server";
import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

const intlMiddleware = createMiddleware(routing);

export default function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const match = pathname.match(/^\/(en|ru|uk|pl)\/@([^/]+)(\/.*)?$/);
  if (match) {
    const [, locale, username, rest = ""] = match;
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}/u/${username}${rest}`;
    return NextResponse.rewrite(url);
  }
  return intlMiddleware(request);
}

export const config = {
  matcher: ["/", "/(en|ru|uk|pl)/:path*"]
};
