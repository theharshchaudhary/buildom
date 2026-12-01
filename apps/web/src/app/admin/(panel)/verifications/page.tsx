import type { Metadata } from 'next';
import Link from 'next/link';
import { Banner, Empty, FilterTabs, PageHeader, Pagination, Sheet, VerificationPill, btn, td, th } from '@/components/ui';
import { api } from '@/lib/api';
import { ago, phone, sentence } from '@/lib/format';
import type { Paged, QueueItem } from '@/lib/types';

export const metadata: Metadata = { title: 'Verifications' };

const STATUSES = [
  { value: 'PENDING', label: 'Waiting for review' },
  { value: 'NEEDS_INFO', label: 'Asked for more info' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
] as const;
type QueueStatus = (typeof STATUSES)[number]['value'];

const DONE: Record<string, string> = {
  approve: 'approved',
  reject: 'rejected',
  needs_info: 'asked for more information',
};

export default async function VerificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string; done?: string; who?: string }>;
}) {
  const sp = await searchParams;
  const status: QueueStatus = STATUSES.some((s) => s.value === sp.status) ? (sp.status as QueueStatus) : 'PENDING';
  const page = Math.max(1, Number(sp.page) || 1);
  const pageSize = 25;
  const data = await api<Paged<QueueItem>>('GET', '/admin/verifications', { query: { status, page, pageSize } });

  return (
    <>
      <PageHeader
        title="Worker verification"
        description="Check each worker's identity document and skills before they can be found or quote on jobs. Oldest submissions are first."
      />
      {sp.done && DONE[sp.done] ? (
        <div className="mb-4">
          <Banner tone="ok">
            {sp.who ?? 'Worker'} {DONE[sp.done]}.
          </Banner>
        </div>
      ) : null}

      <FilterTabs
        current={status}
        items={STATUSES.map((s) => ({
          label: s.label,
          value: s.value,
          href: `/admin/verifications?status=${s.value}`,
          count: s.value === status ? data.total : undefined,
        }))}
      />

      <Sheet className="overflow-x-auto">
        {data.items.length === 0 ? (
          <Empty>
            {status === 'PENDING' ? 'The queue is clear. New submissions appear here as workers send them.' : 'No workers in this list.'}
          </Empty>
        ) : (
          <table className="w-full min-w-[760px] text-[15px]">
            <thead>
              <tr>
                <th className={th}>Worker</th>
                <th className={th}>Skills</th>
                <th className={th}>Experience</th>
                <th className={th}>Documents</th>
                <th className={th}>{status === 'PENDING' ? 'Waiting' : 'Updated'}</th>
                <th className={th}>
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((w) => (
                <tr key={w.id} className="hover:bg-concrete/40">
                  <td className={td}>
                    <p className="font-semibold">{w.user.fullName}</p>
                    <p className="text-[14px] text-ink-muted">
                      {phone(w.user.phone)}
                      {w.city ? `, ${w.city}` : ''}
                    </p>
                  </td>
                  <td className={td}>{w.skills.map((s) => s.category.nameEn).join(', ') || '—'}</td>
                  <td className={`${td} whitespace-nowrap`}>{w.experienceYears} years</td>
                  <td className={td}>
                    {w.documents.length === 0
                      ? 'None'
                      : w.documents.map((d) => (
                          <span key={d.id} className="mr-2 inline-block whitespace-nowrap text-[14px]">
                            {sentence(d.type)}
                            {d.status !== 'PENDING' ? <span className="text-ink-muted"> ({d.status.toLowerCase()})</span> : null}
                          </span>
                        ))}
                  </td>
                  <td className={`${td} whitespace-nowrap`}>
                    {status === 'PENDING' ? ago(w.updatedAt) : <VerificationPill status={w.verificationStatus} />}
                  </td>
                  <td className={`${td} text-right`}>
                    <Link href={`/admin/verifications/${w.user.id}`} className={status === 'PENDING' ? btn.primary : btn.secondary}>
                      {status === 'PENDING' ? 'Review' : 'Open'}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pagination page={page} pageSize={pageSize} total={data.total} hrefFor={(p) => `/admin/verifications?status=${status}&page=${p}`} />
      </Sheet>
    </>
  );
}
