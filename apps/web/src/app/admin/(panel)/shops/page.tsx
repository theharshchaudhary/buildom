import type { ShopStatus } from '@buildom/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Empty, FilterTabs, PageHeader, Pagination, Pill, Sheet, ShopPill, btn, input, td, th } from '@/components/ui';
import { api } from '@/lib/api';
import { ago, phone } from '@/lib/format';
import type { Paged, ShopRow } from '@/lib/types';

export const metadata: Metadata = { title: 'Shops' };

const FILTERS: { value: ShopStatus | undefined; label: string }[] = [
  { value: undefined, label: 'All' },
  { value: 'PENDING', label: 'Waiting for check' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'DRAFT', label: 'Not filled in' },
];

export default async function ShopsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; page?: string }> }) {
  const sp = await searchParams;
  const status = FILTERS.find((f) => f.value === sp.status)?.value;
  const page = Math.max(1, Number(sp.page) || 1);
  const pageSize = 25;
  const data = await api<Paged<ShopRow>>('GET', '/admin/shops', { query: { status, q: sp.q, page, pageSize } });
  const href = (s: string | undefined, p?: number) => {
    const u = new URLSearchParams();
    if (s) u.set('status', s);
    if (sp.q) u.set('q', sp.q);
    if (p) u.set('page', String(p));
    return `/admin/shops?${u}`;
  };
  return (
    <>
      <PageHeader title="Shops" description="Suppliers of building materials. Check the PAN and call the shop before you approve it." />
      <form className="mb-4 flex flex-wrap gap-3" role="search">
        {status ? <input type="hidden" name="status" value={status} /> : null}
        <input name="q" defaultValue={sp.q} aria-label="Shop or owner" placeholder="Shop or owner" className={`${input} min-w-56 flex-1`} />
        <button type="submit" className={btn.primary}>
          Search
        </button>
      </form>
      <FilterTabs current={status} items={FILTERS.map((f) => ({ ...f, href: href(f.value), count: f.value === status ? data.total : undefined }))} />
      <Sheet className="overflow-x-auto">
        {data.items.length === 0 ? (
          <Empty>No shops here.</Empty>
        ) : (
          <table className="w-full text-[15px]">
            <thead>
              <tr>
                <th className={th}>Shop</th>
                <th className={th}>Owner</th>
                <th className={th}>Status</th>
                <th className={`${th} text-right`}>Products</th>
                <th className={`${th} text-right`}>Orders</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((s) => (
                <tr key={s.id} className="hover:bg-concrete/40">
                  <td className={td}>
                    <Link href={`/admin/shops/${s.id}`} className="font-semibold text-navy-700 hover:underline">
                      {s.name}
                    </Link>
                    <span className="block text-[14px] text-ink-muted">{s.city ?? '—'}</span>
                  </td>
                  <td className={td}>
                    {s.user.fullName}
                    <span className="block text-[14px] whitespace-nowrap tabular-nums text-ink-muted">{phone(s.user.phone)}</span>
                  </td>
                  <td className={td}>
                    <span className="flex flex-wrap gap-1">
                      <ShopPill status={s.status} />
                      {!s.isOpen ? <Pill>Closed</Pill> : null}
                    </span>
                    <span className="mt-1 block text-[14px] whitespace-nowrap text-ink-muted">{ago(s.updatedAt)}</span>
                  </td>
                  <td className={`${td} text-right tabular-nums`}>{s._count.products}</td>
                  <td className={`${td} text-right tabular-nums`}>{s._count.orders}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pagination page={page} pageSize={pageSize} total={data.total} hrefFor={(p) => href(status, p)} />
      </Sheet>
    </>
  );
}
