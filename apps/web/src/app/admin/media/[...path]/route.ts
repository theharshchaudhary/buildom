import { cookies } from 'next/headers';
import { ACCESS_COOKIE, API_URL } from '@/lib/session';

/** Public uploads (photos of people and jobs), so the panel never needs the API's own address. */
export async function GET(_: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  if (path[0] !== 'brand' && !(await cookies()).get(ACCESS_COOKIE)) return new Response('Not signed in', { status: 401 });
  if (path.some((p) => p === '..' || p === '.')) return new Response('Not found', { status: 404 });
  const res = await fetch(`${API_URL.replace(/\/api\/v1\/?$/, '')}/media/${path.map(encodeURIComponent).join('/')}`);
  if (!res.ok || !res.body || !res.headers.get('content-type')?.startsWith('image/')) return new Response('Not found', { status: 404 });
  return new Response(res.body, {
    headers: { 'Content-Type': res.headers.get('content-type')!, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' },
  });
}
