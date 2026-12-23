import type { Metadata } from 'next';
import Link from 'next/link';
import { Empty, PageHeader, Pagination, Sheet, btn, input } from '@/components/ui';
import { api } from '@/lib/api';
import { TextEditor } from './TextEditor';

export const metadata: Metadata = { title: 'Wording' };

const SECTIONS: Record<string, string> = {
  common: 'Buttons and common words',
  auth: 'Welcome, sign up and log in',
  home: 'Home screen',
  tabs: 'Bottom menu',
  provider: 'Worker profiles and search',
  job: 'Jobs and quotes',
  booking: 'Bookings',
  chat: 'Chat',
  pay: 'How work is priced',
  plan: 'Paying in stages',
  online: 'Paying in the app',
  money: 'Payments and receipts',
  promo: 'Discounts',
  project: 'Building projects',
  shop: 'Materials, shops and orders',
  address: 'Addresses',
  profile: 'Account',
  worker: 'Screens for workers',
  review: 'Reviews',
  saved: 'Saved workers and shops',
  invite: 'Inviting friends',
  support: 'Help and support',
  contact: 'Contact details',
  notifications: 'Notification messages',
  mail: 'Emails',
  errors: 'Error messages',
};
const PAGE_SIZE = 40;

export default async function WordingPage({ searchParams }: { searchParams: Promise<{ section?: string; q?: string; changed?: string; page?: string }> }) {
  const sp = await searchParams;
  const { texts, changed } = await api<{ texts: { key: string; en: string; ne: string }[]; changed: Record<string, { en?: string; ne?: string }> }>('GET', '/admin/texts');
  const all = texts.map((t) => ({ ...t, nowEn: changed[t.key]?.en ?? t.en, nowNe: changed[t.key]?.ne ?? t.ne }));
  const names = [...new Set(all.map((t) => t.key.split('.')[0]))].sort((a, b) => Object.keys(SECTIONS).indexOf(a) - Object.keys(SECTIONS).indexOf(b));
  const q = (sp.q ?? '').trim();
  const only = sp.changed === '1';
  // A search looks everywhere; without one, start with the first section instead of 800 texts.
  const section = names.find((n) => n === sp.section) ?? (q || only || sp.section === 'all' ? '' : 'home');
  const find = q.toLowerCase();
  const rows = all.filter(
    (t) => (!section || t.key.startsWith(`${section}.`)) && (!only || changed[t.key]) && (!find || [t.en, t.ne, t.nowEn, t.nowNe].some((x) => x.toLowerCase().includes(find))),
  );
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const shown = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const query = (n: number) => new URLSearchParams({ ...(section ? { section } : { section: 'all' }), ...(q ? { q } : {}), ...(only ? { changed: '1' } : {}), page: String(n) }).toString();
  const count = Object.keys(changed).length;

  return (
    <>
      <PageHeader title="Wording" description={`Every text in the apps, including notifications, SMS and email, in English and Nepali. ${count ? `You have changed ${count} of ${all.length}.` : `${all.length} in all.`}`} />
      <form role="search" className="mb-4 flex flex-wrap items-end gap-3">
        <label className="min-w-56 flex-1 space-y-1.5">
          <span className="block text-[14px] font-semibold">Find a text</span>
          <input key={q} name="q" type="search" defaultValue={q} placeholder="Type any words you see in the app" className={input} />
        </label>
        <label className="w-full space-y-1.5 sm:w-72">
          <span className="block text-[14px] font-semibold">Part of the app</span>
          <select key={section} name="section" defaultValue={section || 'all'} className={input}>
            <option value="all">Everywhere</option>
            {names.map((n) => (
              <option key={n} value={n}>
                {SECTIONS[n] ?? n}
              </option>
            ))}
          </select>
        </label>
        <label className="flex h-10 items-center gap-2 font-semibold">
          <input key={String(only)} type="checkbox" name="changed" value="1" defaultChecked={only} className="size-5 accent-navy-700" />
          Changed only
        </label>
        <button type="submit" className={btn.primary}>
          Show
        </button>
      </form>
      {shown.length ? (
        <TextEditor key={`${section}|${q}|${only}|${page}`} rows={shown} />
      ) : (
        <Sheet>
          <Empty>
            No texts found.{' '}
            <Link href="/admin/wording?section=all" className="font-semibold text-navy-700 hover:underline">
              Show all
            </Link>
          </Empty>
        </Sheet>
      )}
      <Pagination page={page} pageSize={PAGE_SIZE} total={rows.length} hrefFor={(n) => `/admin/wording?${query(n)}`} />
    </>
  );
}
