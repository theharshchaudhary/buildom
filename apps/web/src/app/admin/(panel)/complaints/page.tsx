import type { ComplaintStatus } from '@buildom/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm, Submit } from '@/components/ActionForm';
import { ComplaintPill, Empty, FilterTabs, PageHeader, Pagination, Sheet, btn, input, textarea } from '@/components/ui';
import { api } from '@/lib/api';
import { ago, dateTime, sentence } from '@/lib/format';
import type { ComplaintRow, Paged } from '@/lib/types';
import { updateComplaint } from './actions';

export const metadata: Metadata = { title: 'Complaints' };

const STATUSES: ComplaintStatus[] = ['OPEN', 'INVESTIGATING', 'ESCALATED', 'RESOLVED', 'CLOSED'];
const TYPE_LABEL: Record<string, string> = {
  POOR_QUALITY: 'Poor quality work',
  MISCONDUCT: 'Misconduct',
  PAYMENT: 'Payment issue',
  DELAY: 'Delay',
  CANCELLATION: 'Cancellation',
  OTHER: 'Other',
};

export default async function ComplaintsPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string; open?: string }> }) {
  const sp = await searchParams;
  // Default view: everything still needing staff (open, investigating, escalated), matching the sidebar count.
  const status: ComplaintStatus | 'ACTIVE' | undefined = STATUSES.includes(sp.status as ComplaintStatus)
    ? (sp.status as ComplaintStatus)
    : sp.status === 'all'
      ? undefined
      : 'ACTIVE';
  const page = Math.max(1, Number(sp.page) || 1);
  // Linked straight to one complaint: load enough of the list for it to be there.
  const pageSize = sp.open ? 100 : 20;
  const data = await api<Paged<ComplaintRow>>('GET', '/admin/complaints', { query: { status, page, pageSize } });

  return (
    <>
      <PageHeader title="Complaints" description="Problems reported by customers and workers. Open one to record what you found and how it was settled." />
      <FilterTabs
        current={status ?? 'all'}
        items={[
          { label: 'Needs action', value: 'ACTIVE', href: '/admin/complaints', count: status === 'ACTIVE' ? data.total : undefined },
          ...STATUSES.map((s) => ({ label: sentence(s), value: s as string, href: `/admin/complaints?status=${s}`, count: s === status ? data.total : undefined })),
          { label: 'All', value: 'all', href: '/admin/complaints?status=all' },
        ]}
      />

      {data.items.length === 0 ? (
        <Sheet>
          <Empty>{status === 'ACTIVE' ? 'Nothing needs action. New reports appear here.' : 'Nothing in this list.'}</Empty>
        </Sheet>
      ) : (
        <ul className="space-y-3">
          {data.items.map((c) => (
            <li key={c.id} id={c.id} className="scroll-mt-6">
              <Sheet className="relative overflow-hidden">
                {c.status === 'OPEN' || c.status === 'ESCALATED' ? <span className="hazard absolute inset-y-0 left-0 w-1.5" aria-hidden /> : null}
                <details className="group" open={c.id === sp.open}>
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 py-4 pr-5 pl-7 hover:bg-concrete/40 [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-ink">{c.subject}</span>
                      <span className="block text-[14px] text-ink-muted">
                        {TYPE_LABEL[c.type]}, reported by {c.author.fullName} ({c.author.role === 'WORKER' ? 'worker' : 'customer'}) {ago(c.createdAt)}
                      </span>
                    </span>
                    <ComplaintPill status={c.status} />
                    <span className="text-[14px] font-semibold text-navy-700 group-open:hidden">Open</span>
                    <span className="hidden text-[14px] font-semibold text-navy-700 group-open:inline">Close</span>
                  </summary>
                  <div className="grid gap-6 border-t border-rule px-7 py-5 lg:grid-cols-2">
                    <div className="space-y-3 text-[15px]">
                      <p className="whitespace-pre-line">{c.description}</p>
                      <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1.5 text-[14px]">
                        <dt className="text-ink-muted">Against</dt>
                        <dd>
                          {c.against ? (
                            <Link href={`/admin/users/${c.against.id}`} className="font-semibold text-navy-700 hover:underline">
                              {c.against.fullName}
                            </Link>
                          ) : (
                            'No one named'
                          )}
                        </dd>
                        <dt className="text-ink-muted">Booking</dt>
                        <dd>
                          {c.bookingId ? (
                            <Link href={`/admin/bookings/${c.bookingId}`} className="font-semibold text-navy-700 hover:underline">
                              Open booking
                            </Link>
                          ) : (
                            'Not linked'
                          )}
                        </dd>
                        <dt className="text-ink-muted">Reported</dt>
                        <dd>{dateTime(c.createdAt)}</dd>
                      </dl>
                    </div>
                    <ActionForm action={updateComplaint} className="space-y-3">
                      <input type="hidden" name="complaintId" value={c.id} />
                      <label className="block">
                        <span className="mb-1.5 block text-[14px] font-semibold">Status</span>
                        <select name="status" defaultValue={c.status} className={input}>
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {sentence(s)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="mb-1.5 block text-[14px] font-semibold">Resolution</span>
                        <textarea name="resolution" rows={3} defaultValue={c.resolution ?? ''} className={textarea} placeholder="What you found and what was done" />
                      </label>
                      <Submit className={btn.primary}>Save</Submit>
                    </ActionForm>
                  </div>
                </details>
              </Sheet>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} pageSize={pageSize} total={data.total} hrefFor={(p) => `/admin/complaints?status=${status === 'ACTIVE' ? '' : (status ?? 'all')}&page=${p}`} />
    </>
  );
}
