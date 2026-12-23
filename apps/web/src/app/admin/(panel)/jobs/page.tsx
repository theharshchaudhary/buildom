import type { Metadata } from 'next';
import Link from 'next/link';
import { SearchBox } from '@/components/SearchBox';
import { Empty, FilterTabs, JobPill, PageHeader, Pagination, Sheet, budget, jobStatusLabel, td, th } from '@/components/ui';
import { api } from '@/lib/api';
import { ago } from '@/lib/format';
import type { JobStatus, Paged } from '@/lib/types';

export const metadata: Metadata = { title: 'Jobs' };

interface JobRow {
  id: string;
  title: string;
  status: JobStatus;
  addressText: string | null;
  budgetMin: number | null;
  budgetMax: number | null;
  createdAt: string;
  targetWorkerId: string | null;
  category: { nameEn: string };
  customer: { id: string; fullName: string };
  _count: { quotes: number };
}
const FILTERS: (JobStatus | undefined)[] = [undefined, 'OPEN', 'BOOKED', 'CLOSED', 'CANCELLED'];

export default async function JobsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; page?: string }> }) {
  const sp = await searchParams;
  const status = FILTERS.find((s) => s && s === sp.status);
  const page = Math.max(1, Number(sp.page) || 1);
  const pageSize = 25;
  const data = await api<Paged<JobRow>>('GET', '/admin/jobs', { query: { status, q: sp.q, page, pageSize } });
  const href = (over: { status?: string; page?: number }) => {
    const u = new URLSearchParams();
    if (over.status) u.set('status', over.status);
    if (sp.q) u.set('q', sp.q);
    if (over.page) u.set('page', String(over.page));
    return `/admin/jobs${u.size ? `?${u}` : ''}`;
  };
  return (
    <>
      <PageHeader title="Jobs" description="Work customers have posted or asked a worker for, and the quotes they received." />
      <SearchBox action="/admin/jobs" q={sp.q} label="Search jobs" placeholder="Job title or customer name" keep={{ status }} />
      <FilterTabs current={status} items={FILTERS.map((s) => ({ label: s ? jobStatusLabel(s) : 'All', value: s, href: href({ status: s }), count: s === status ? data.total : undefined }))} />
      <Sheet className="overflow-x-auto">
        {data.items.length === 0 ? (
          <Empty>{sp.q ? 'No jobs match that search.' : 'No jobs here yet.'}</Empty>
        ) : (
          <table className="w-full min-w-[760px] text-[15px]">
            <thead>
              <tr>
                <th className={th}>Job</th>
                <th className={th}>Customer</th>
                <th className={th}>Status</th>
                <th className={`${th} text-right`}>Quotes</th>
                <th className={`${th} text-right`}>Budget</th>
                <th className={th}>Posted</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((j) => (
                <tr key={j.id} className="hover:bg-concrete/40">
                  <td className={td}>
                    <Link href={`/admin/jobs/${j.id}`} className="font-semibold text-navy-700 hover:underline">
                      {j.title}
                    </Link>
                    <span className="block text-[14px] text-ink-muted">
                      {j.category.nameEn}
                      {j.targetWorkerId ? ', sent to one worker' : ''}
                    </span>
                  </td>
                  <td className={td}>{j.customer.fullName}</td>
                  <td className={td}>
                    <JobPill status={j.status} />
                  </td>
                  <td className={`${td} text-right tabular-nums`}>{j._count.quotes}</td>
                  <td className={`${td} text-right whitespace-nowrap tabular-nums`}>{budget(j)}</td>
                  <td className={`${td} whitespace-nowrap text-ink-muted`}>{ago(j.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pagination page={page} pageSize={pageSize} total={data.total} hrefFor={(p) => href({ status, page: p })} />
      </Sheet>
    </>
  );
}
