import type { Audience } from '@buildom/shared';
import type { Metadata } from 'next';
import { Empty, PageHeader, Pagination, Pill, Sheet } from '@/components/ui';
import { api } from '@/lib/api';
import { audienceLabel } from '@/lib/audience';
import { dateTime } from '@/lib/format';
import { getContent } from '@/lib/staff';
import type { Paged } from '@/lib/types';
import { Composer, type Channels } from './Composer';

export const metadata: Metadata = { title: 'Announcements' };

interface Row extends Channels {
  id: string;
  titleEn: string;
  bodyEn: string;
  audience: Audience;
  city: string | null;
  recipients: number;
  sent: number;
  finishedAt: string | null;
  createdAt: string;
}

export default async function AnnouncementsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const pageSize = 20;
  const [data, { brand }] = await Promise.all([api<Paged<Row> & { channels: Channels }>('GET', '/admin/announcements', { query: { page, pageSize } }), getContent()]);
  return (
    <>
      <PageHeader title="Announcements" description="Message everyone at once, one kind of user, or one city." />
      <Sheet title="New announcement" className="mb-6">
        <Composer channels={data.channels} appName={brand.appName} />
      </Sheet>
      <Sheet title="Sent">
        {data.items.length === 0 ? (
          <Empty>Nothing sent yet.</Empty>
        ) : (
          <ul className="divide-y divide-rule">
            {data.items.map((a) => (
              <li key={a.id} className="px-5 py-4 text-[15px]">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <p className="font-semibold">{a.titleEn}</p>
                  <p className="text-[13px] text-ink-muted">{dateTime(a.createdAt)}</p>
                </div>
                <p className="whitespace-pre-line text-ink-muted">{a.bodyEn}</p>
                <p className="mt-2 flex flex-wrap items-center gap-2 text-[14px] text-ink-muted">
                  <Pill tone={a.finishedAt ? 'ok' : 'warn'}>{a.finishedAt ? `Sent to ${a.sent}` : `${a.sent} of ${a.recipients} sent`}</Pill>
                  {audienceLabel(a.audience)}
                  {a.city ? ` in ${a.city}` : ''}, by {['app', a.push && 'push', a.sms && 'SMS', a.email && 'email'].filter(Boolean).join(', ')}
                </p>
              </li>
            ))}
          </ul>
        )}
        <Pagination page={page} pageSize={pageSize} total={data.total} hrefFor={(p) => `/admin/announcements?page=${p}`} />
      </Sheet>
    </>
  );
}
