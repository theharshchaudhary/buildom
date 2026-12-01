import type { Metadata } from 'next';
import Link from 'next/link';
import { Empty, PageHeader, Sheet, btn, td, th } from '@/components/ui';
import { describeAction } from '@/lib/activity';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import type { ActivityEntry } from '@/lib/types';

export const metadata: Metadata = { title: 'Audit log' };

const PAGE_SIZE = 50;

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const rows = await api<ActivityEntry[]>('GET', '/admin/activity', { query: { page, pageSize: PAGE_SIZE } });

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Who did what, newest first. Includes every time staff open an identity document. Entries cannot be edited or deleted."
      />
      <Sheet className="overflow-x-auto">
        {rows.length === 0 ? (
          <Empty>Nothing recorded yet.</Empty>
        ) : (
          <table className="w-full min-w-[640px] text-[15px]">
            <thead>
              <tr>
                <th className={th}>When</th>
                <th className={th}>Who</th>
                <th className={th}>What</th>
                <th className={th}>Details</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td className={`${td} whitespace-nowrap text-ink-muted tabular-nums`}>{dateTime(a.createdAt)}</td>
                  <td className={td}>{a.actor?.fullName ?? 'System'}</td>
                  <td className={td}>{describeAction(a.action)}</td>
                  <td className={`${td} text-[14px] text-ink-muted`}>
                    {a.entityType === 'User' || a.entityType === 'Booking' ? (
                      <Link href={`/admin/${a.entityType === 'User' ? 'users' : 'bookings'}/${a.entityId}`} className="text-navy-700 hover:underline">
                        Open {a.entityType.toLowerCase()}
                      </Link>
                    ) : null}
                    {typeof a.meta?.reason === 'string' ? <span className="block">{a.meta.reason}</span> : null}
                    {typeof a.meta?.note === 'string' ? <span className="block">{a.meta.note}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <nav aria-label="Pages" className="flex justify-end gap-2 px-5 py-3">
          {page > 1 ? (
            <Link className={btn.secondary} href={`/admin/activity?page=${page - 1}`}>
              Newer
            </Link>
          ) : null}
          {rows.length === PAGE_SIZE ? (
            <Link className={btn.secondary} href={`/admin/activity?page=${page + 1}`}>
              Older
            </Link>
          ) : null}
        </nav>
      </Sheet>
    </>
  );
}
