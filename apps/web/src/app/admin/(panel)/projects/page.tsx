import type { Metadata } from 'next';
import Link from 'next/link';
import { Empty, PageHeader, Pagination, Pill, Sheet, btn, input, td, th } from '@/components/ui';
import { api } from '@/lib/api';
import { ago, npr } from '@/lib/format';
import type { Paged } from '@/lib/types';

export const metadata: Metadata = { title: 'Projects' };

interface ProjectRow {
  id: string;
  name: string;
  type: 'NEW_BUILD' | 'RENOVATION' | 'INTERIOR' | 'OTHER';
  status: 'PLANNING' | 'ACTIVE' | 'DONE';
  addressText: string | null;
  areaSqft: number | null;
  budget: number | null;
  estimate: number;
  spent: number;
  updatedAt: string;
  customer: { id: string; fullName: string };
  stagesDone: number;
  stageCount: number;
  jobs: { id: string; title: string }[];
}
const TYPE = { NEW_BUILD: 'New house', RENOVATION: 'Renovation', INTERIOR: 'Interior', OTHER: 'Other' };
const STATUS = { PLANNING: ['Planning', 'navy'], ACTIVE: ['Under way', 'hivis'], DONE: ['Finished', 'ok'] } as const;

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const pageSize = 25;
  const data = await api<Paged<ProjectRow>>('GET', '/admin/projects', { query: { q: sp.q, page, pageSize } });
  return (
    <>
      <PageHeader title="Projects" description="Building projects customers are planning or running, with their own estimates and spending." />
      <form className="mb-4 flex flex-wrap gap-3" role="search">
        <input name="q" defaultValue={sp.q} aria-label="Project or customer" placeholder="Project or customer" className={`${input} min-w-56 flex-1`} />
        <button type="submit" className={btn.primary}>
          Search
        </button>
      </form>
      <Sheet className="overflow-x-auto">
        {data.items.length === 0 ? (
          <Empty>No projects found.</Empty>
        ) : (
          <table className="w-full text-[15px]">
            <thead>
              <tr>
                <th className={th}>Project</th>
                <th className={th}>Customer</th>
                <th className={th}>Status</th>
                <th className={`${th} text-right`}>Budget</th>
                <th className={`${th} text-right`}>Estimate</th>
                <th className={`${th} text-right`}>Spent</th>
                <th className={th}>Jobs</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((p) => (
                <tr key={p.id}>
                  <td className={td}>
                    <span className="font-semibold">{p.name}</span>
                    <span className="block text-[14px] text-ink-muted">
                      {[TYPE[p.type], p.areaSqft ? `${p.areaSqft.toLocaleString('en-IN')} sq ft` : null, p.addressText].filter(Boolean).join(', ')}
                    </span>
                  </td>
                  <td className={td}>
                    <Link href={`/admin/users/${p.customer.id}`} className="text-navy-700 hover:underline">
                      {p.customer.fullName}
                    </Link>
                  </td>
                  <td className={td}>
                    <Pill tone={STATUS[p.status][1]}>{STATUS[p.status][0]}</Pill>
                    <span className="mt-1 block text-[14px] whitespace-nowrap text-ink-muted">
                      {p.stagesDone} of {p.stageCount} stages, {ago(p.updatedAt)}
                    </span>
                  </td>
                  <td className={`${td} text-right whitespace-nowrap tabular-nums`}>{npr(p.budget)}</td>
                  <td className={`${td} text-right whitespace-nowrap tabular-nums`}>{npr(p.estimate || null)}</td>
                  <td className={`${td} text-right whitespace-nowrap tabular-nums ${p.budget && p.spent > p.budget ? 'font-semibold text-bad' : ''}`}>{npr(p.spent)}</td>
                  <td className={td}>
                    {p.jobs.map((j) => (
                      <Link key={j.id} href={`/admin/jobs/${j.id}`} className="block text-navy-700 hover:underline">
                        {j.title}
                      </Link>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pagination page={page} pageSize={pageSize} total={data.total} hrefFor={(n) => `/admin/projects?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), page: String(n) })}`} />
      </Sheet>
    </>
  );
}
