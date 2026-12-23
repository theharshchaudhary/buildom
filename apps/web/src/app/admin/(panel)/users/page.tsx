import type { Metadata } from 'next';
import Link from 'next/link';
import { AccountPill, Empty, LevelPill, PageHeader, Pagination, Sheet, btn, input, td, th } from '@/components/ui';
import { api } from '@/lib/api';
import { date, phone } from '@/lib/format';
import type { Paged, UserRow } from '@/lib/types';

export const metadata: Metadata = { title: 'People' };

const ROLE_LABEL = { CUSTOMER: 'Customer', WORKER: 'Worker', SUPPLIER: 'Supplier', ADMIN: 'Administrator', OPS: 'Operations staff' } as const;

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string; role?: string; status?: string; page?: string }> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const pageSize = 25;
  const role = sp.role && sp.role in ROLE_LABEL ? sp.role : undefined;
  const status = ['ACTIVE', 'SUSPENDED', 'RESTRICTED'].includes(sp.status ?? '') ? sp.status : undefined;
  const data = await api<Paged<UserRow>>('GET', '/admin/users', { query: { q: sp.q, role, status, page, pageSize } });

  const qs = (p: number) => {
    const u = new URLSearchParams();
    if (sp.q) u.set('q', sp.q);
    if (role) u.set('role', role);
    if (status) u.set('status', status);
    u.set('page', String(p));
    return `/admin/users?${u}`;
  };

  return (
    <>
      <PageHeader title="People" description="Every customer, worker, supplier and staff account. Search by name or mobile number." />

      <form className="mb-4 flex flex-wrap items-end gap-3" role="search">
        <label className="min-w-64 flex-1">
          <span className="mb-1.5 block text-[14px] font-semibold">Name or mobile</span>
          <input name="q" defaultValue={sp.q} className={input} placeholder="e.g. Ram Thapa or 9841" />
        </label>
        <label>
          <span className="mb-1.5 block text-[14px] font-semibold">Type</span>
          <select name="role" defaultValue={role ?? ''} className={input}>
            <option value="">Everyone</option>
            {Object.entries(ROLE_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="mb-1.5 block text-[14px] font-semibold">Account</span>
          <select name="status" defaultValue={status ?? ''} className={input}>
            <option value="">Any status</option>
            <option value="ACTIVE">Active</option>
            <option value="RESTRICTED">Restricted</option>
            <option value="SUSPENDED">Suspended</option>
          </select>
        </label>
        <button type="submit" className={btn.primary}>
          Search
        </button>
        {sp.q || role || status ? (
          <Link href="/admin/users" className={btn.quiet}>
            Clear
          </Link>
        ) : null}
      </form>

      <Sheet className="overflow-x-auto">
        {data.items.length === 0 ? (
          <Empty>No one matches. Try part of the name or the last digits of the number.</Empty>
        ) : (
          <table className="w-full min-w-[720px] text-[15px]">
            <thead>
              <tr>
                <th className={th}>Name</th>
                <th className={th}>Mobile</th>
                <th className={th}>Type</th>
                <th className={th}>Verification</th>
                <th className={th}>Account</th>
                <th className={th}>Joined</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((u) => (
                <tr key={u.id} className="hover:bg-concrete/40">
                  <td className={td}>
                    <Link href={`/admin/users/${u.id}`} className="font-semibold text-navy-700 hover:underline">
                      {u.fullName}
                    </Link>
                  </td>
                  <td className={`${td} whitespace-nowrap tabular-nums`}>{phone(u.phone)}</td>
                  <td className={td}>{ROLE_LABEL[u.role]}</td>
                  <td className={td}>{u.workerProfile ? <LevelPill level={u.workerProfile.verificationLevel} /> : <span className="text-ink-subtle">—</span>}</td>
                  <td className={td}>
                    <AccountPill status={u.status} />
                  </td>
                  <td className={`${td} whitespace-nowrap`}>{date(u.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pagination page={page} pageSize={pageSize} total={data.total} hrefFor={qs} />
      </Sheet>
    </>
  );
}
