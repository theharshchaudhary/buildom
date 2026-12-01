import { cookies } from 'next/headers';
import { ACCESS_COOKIE, API_URL } from '@/lib/session';

/**
 * Streams a private identity document to signed-in staff. The browser never
 * gets an API token or a public file URL; the API checks the staff role and
 * writes every view to the audit log.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) return new Response('Not signed in', { status: 401 });

  const res = await fetch(`${API_URL}/admin/documents/${encodeURIComponent(id)}/file`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok || !res.body) return new Response('Document not available', { status: res.status === 403 ? 403 : 404 });

  return new Response(res.body, {
    headers: {
      'Content-Type': res.headers.get('content-type') ?? 'application/octet-stream',
      'Cache-Control': 'private, no-store',
      'Content-Disposition': 'inline',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
