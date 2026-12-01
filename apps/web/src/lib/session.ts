/**
 * Session cookies for the admin dashboard. Tokens live in httpOnly cookies,
 * so browser scripts never see them; all API calls happen on the Next server.
 * Shared by proxy.ts, so this file must not import server-only modules.
 */
export const ACCESS_COOKIE = 'bd_at';
export const REFRESH_COOKIE = 'bd_rt';

export const API_URL = process.env.API_URL ?? 'http://localhost:4000/api/v1';

export const cookieOptions = (maxAgeSeconds: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: maxAgeSeconds,
});

export const ACCESS_MAX_AGE = 15 * 60;
export const REFRESH_MAX_AGE = 30 * 24 * 3600;

/** Seconds until a JWT expires (0 if unreadable). Only used to decide when to refresh; the API verifies the signature. */
export function secondsLeft(jwt: string | undefined): number {
  if (!jwt) return 0;
  try {
    const payload = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8')) as { exp?: number };
    return payload.exp ? payload.exp - Math.floor(Date.now() / 1000) : 0;
  } catch {
    return 0;
  }
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  user: { id: string; fullName: string; role: string; phone: string };
}
