import { formatNpr } from '@buildom/shared';

export const npr = (n: number | null | undefined) => (n === null || n === undefined ? '—' : formatNpr(n, 'en'));

const dtf = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Kathmandu',
});
const dttf = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Kathmandu',
});

export const date = (d: string | Date | null | undefined) => (d ? dtf.format(new Date(d)) : '—');
export const dateTime = (d: string | Date | null | undefined) => (d ? dttf.format(new Date(d)) : '—');

/** "3 h ago", "2 days ago". Waiting time is what staff care about in queues. */
export function ago(d: string | Date): string {
  const mins = Math.round((Date.now() - new Date(d).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

export const sentence = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ');

/** Turns "+9779841234567" into "984-123-4567" for reading. */
export const phone = (p: string | null | undefined) =>
  p ? p.replace(/^\+977(\d{3})(\d{3})(\d{4})$/, '$1-$2-$3') : '—';

/** Calendar days in Nepal, as YYYY-MM-DD. */
const isoDay = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeZone: 'Asia/Kathmandu' });
export const today = () => isoDay.format(new Date());
export const daysAgo = (n: number) => isoDay.format(new Date(Date.now() - n * 86_400_000));
export const isDay = (s: string | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

/** For a date and time box, in Nepal time: "2026-12-23T18:30". */
export const localTime = (d: string | null | undefined) =>
  d ? new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Kathmandu' }).format(new Date(d)).replace(' ', 'T') : '';

/** Where something with a start and an end is right now. */
export function runs(x: { active: boolean; startsAt: string | null; endsAt: string | null }): { label: string; tone: 'ok' | 'neutral' | 'warn' } {
  if (!x.active) return { label: 'Off', tone: 'neutral' };
  if (x.endsAt && new Date(x.endsAt).getTime() <= Date.now()) return { label: 'Ended', tone: 'neutral' };
  if (x.startsAt && new Date(x.startsAt).getTime() > Date.now()) return { label: `Starts ${dateTime(x.startsAt)}`, tone: 'warn' };
  return { label: x.endsAt ? `On until ${dateTime(x.endsAt)}` : 'On', tone: 'ok' };
}
