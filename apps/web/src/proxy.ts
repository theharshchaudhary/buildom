import { NextResponse, type NextRequest } from 'next/server';
import {
  ACCESS_COOKIE,
  ACCESS_MAX_AGE,
  API_URL,
  REFRESH_COOKIE,
  REFRESH_MAX_AGE,
  cookieOptions,
  secondsLeft,
  type TokenPair,
} from './lib/session';

/**
 * Keeps the admin session alive. Before any /admin page renders, an expiring
 * access token is swapped using the refresh token, and the new cookies go to
 * both the page render and the browser. No session means the login page.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  // The login page and public pages show the logo too.
  if (pathname === '/admin/login' || pathname.startsWith('/admin/media/brand/')) return NextResponse.next();

  const access = request.cookies.get(ACCESS_COOKIE)?.value;
  if (secondsLeft(access) > 30) return NextResponse.next();

  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;
  const toLogin = () => {
    const url = new URL('/admin/login', request.url);
    if (pathname !== '/admin') url.searchParams.set('next', pathname + search);
    const res = NextResponse.redirect(url);
    res.cookies.delete(ACCESS_COOKIE);
    res.cookies.delete(REFRESH_COOKIE);
    return res;
  };
  if (!refresh) return toLogin();

  let tokens: TokenPair;
  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: refresh }),
      cache: 'no-store',
    });
    if (!res.ok) return toLogin();
    tokens = (await res.json()) as TokenPair;
  } catch {
    return toLogin();
  }

  // Hand the fresh tokens to this render…
  request.cookies.set(ACCESS_COOKIE, tokens.accessToken);
  request.cookies.set(REFRESH_COOKIE, tokens.refreshToken);
  const res = NextResponse.next({ request: { headers: request.headers } });
  // …and to the browser for the next request.
  res.cookies.set(ACCESS_COOKIE, tokens.accessToken, cookieOptions(ACCESS_MAX_AGE));
  res.cookies.set(REFRESH_COOKIE, tokens.refreshToken, cookieOptions(REFRESH_MAX_AGE));
  return res;
}

export const config = {
  matcher: ['/admin/:path*'],
};
