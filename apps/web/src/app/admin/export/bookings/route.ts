import { bookingStatusLabel } from '@/components/ui';
import { api } from '@/lib/api';
import { isDay } from '@/lib/format';
import type { Report } from '@/lib/types';

const nepalTime = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Kathmandu' });
const when = (d: string | null) => (d ? nepalTime.format(new Date(d)) : '');

/** Quotes a value, and stops spreadsheets from running text that looks like a formula. */
const cell = (v: string | number | null) => {
  const s = String(v ?? '');
  return `"${(typeof v === 'string' && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`;
};

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const from = q.get('from') ?? '';
  const to = q.get('to') ?? '';
  if (!isDay(from) || !isDay(to)) return new Response('Bad dates', { status: 400 });
  const { rows } = await api<Report>('GET', '/admin/reports/bookings', { query: { from, to } });
  const lines = [
    ['Booking ID', 'Requested (Nepal time)', 'Completed', 'Status', 'Job', 'Service', 'Customer', 'Worker', 'Amount (NPR)', 'Charged', 'Emergency'],
    ...rows.map((r) => [r.id, when(r.requestedAt), when(r.completedAt), bookingStatusLabel(r.status), r.job, r.service, r.customer, r.worker, r.amount, r.charged.toLowerCase().replace('_', ' '), r.emergency ? 'yes' : 'no']),
  ];
  // The BOM makes Excel read Nepali text correctly.
  return new Response('\uFEFF' + lines.map((l) => l.map(cell).join(',')).join('\r\n'), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="buildom-bookings-${from}-to-${to}.csv"`, 'Cache-Control': 'private, no-store' },
  });
}
