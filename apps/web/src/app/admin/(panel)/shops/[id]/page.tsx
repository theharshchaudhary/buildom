import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Empty, Pill, Sheet, ShopPill, btn, input } from '@/components/ui';
import { ApiError, api } from '@/lib/api';
import { date, npr, phone } from '@/lib/format';
import { listNames } from '@/lib/staff';
import type { ShopDetail } from '@/lib/types';
import { decideShop, setProductHidden } from '../actions';

export const metadata: Metadata = { title: 'Shop' };

export default async function ShopPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const nameOf = await listNames();
  let s: ShopDetail;
  try {
    s = await api<ShopDetail>('GET', `/admin/shops/${id}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  return (
    <>
      <nav className="mb-3 text-[14px]">
        <Link href="/admin/shops" className="font-semibold text-navy-700 hover:underline">
          Shops
        </Link>
      </nav>
      <header className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="text-[26px] font-semibold">{s.name}</h1>
        <ShopPill status={s.status} />
        {!s.isOpen ? <Pill>Closed</Pill> : null}
      </header>
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="min-w-0 space-y-6">
          <Sheet title={`Products (${s.products.length})`}>
            {s.products.length === 0 ? (
              <Empty>No products yet.</Empty>
            ) : (
              <ul className="divide-y divide-rule text-[15px]">
                {s.products.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    {p.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.imageUrl.replace(/^\/media\//, '/admin/media/')} alt="" className="size-12 rounded-md object-cover" />
                    ) : null}
                    <span className="min-w-40 flex-1">
                      <span className="font-semibold">{p.name}</span>
                      <span className="block text-[14px] text-ink-muted">
                        {nameOf('MATERIAL', p.category)}, {npr(p.price)} per {p.unit}
                        {p.inStock ? '' : ', out of stock'}
                      </span>
                      {p.description ? <span className="block text-[14px] text-ink-muted">{p.description}</span> : null}
                    </span>
                    {p.hidden ? <Pill tone="bad">Hidden</Pill> : null}
                    <ActionForm action={setProductHidden}>
                      <input type="hidden" name="productId" value={p.id} />
                      <input type="hidden" name="hidden" value={String(!p.hidden)} />
                      <Submit className={p.hidden ? btn.secondary : btn.quiet}>{p.hidden ? 'Show again' : 'Hide'}</Submit>
                    </ActionForm>
                  </li>
                ))}
              </ul>
            )}
          </Sheet>
        </div>
        <div className="space-y-6">
          <Sheet title="Details">
            <dl className="divide-y divide-rule text-[15px]">
              {[
                ['Owner', <Link key="o" href={`/admin/users/${s.user.id}`} className="font-semibold text-navy-700 hover:underline">{s.user.fullName}</Link>],
                ['Mobile', phone(s.user.phone)],
                ['PAN or VAT', s.panNo ?? '—'],
                ['Address', [s.addressText, s.city].filter(Boolean).join(', ') || '—'],
                [
                  'Map',
                  s.lat !== null && s.lng !== null ? (
                    <a key="m" href={`https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}`} target="_blank" rel="noreferrer" className="font-semibold text-navy-700 hover:underline">
                      Open in Google Maps
                    </a>
                  ) : (
                    'Not pinned'
                  ),
                ],
                ['Delivery', `${s.deliveryKm} km, ${s.deliveryFee ? npr(s.deliveryFee) : 'free'}${s.deliveryFee && s.freeDeliveryFrom ? `, free from ${npr(s.freeDeliveryFrom)}` : ''}`],
                ['About', s.about || '—'],
                ['Rating', s.ratingCount ? `${s.ratingAvg.toFixed(1)} out of 5, from ${s.ratingCount} ${s.ratingCount === 1 ? 'order' : 'orders'}` : 'None yet'],
                ['Joined', date(s.createdAt)],
                ['Orders', <Link key="n" href={`/admin/orders?shopId=${s.id}`} className="font-semibold text-navy-700 hover:underline">{s._count.orders}</Link>],
              ].map(([k, v]) => (
                <div key={String(k)} className="grid grid-cols-[7rem_1fr] gap-3 px-5 py-2.5">
                  <dt className="text-ink-muted">{k}</dt>
                  <dd className="min-w-0 break-words">{v}</dd>
                </div>
              ))}
            </dl>
          </Sheet>
          <Sheet title="Decision">
            {s.status === 'DRAFT' ? (
              <p className="px-5 py-5 text-[15px] text-ink-muted">The supplier has not filled in the shop yet.</p>
            ) : (
              <ActionForm action={decideShop} className="space-y-3 p-5">
                <input type="hidden" name="shopId" value={s.id} />
                {s.statusNote ? <p className="text-[15px]">Last rejected because: {s.statusNote}</p> : null}
                <label className="block">
                  <span className="mb-1.5 block text-[14px] font-semibold">What to fix (when rejecting)</span>
                  <input name="note" maxLength={500} className={input} placeholder="e.g. The PAN belongs to another shop" />
                </label>
                <div className="flex flex-wrap gap-2">
                  {s.status !== 'APPROVED' ? (
                    <Submit className={btn.primary} name="decision" value="APPROVE">
                      Approve shop
                    </Submit>
                  ) : null}
                  {s.status !== 'REJECTED' ? (
                    <Submit className={btn.danger} name="decision" value="REJECT">
                      {s.status === 'APPROVED' ? 'Take shop down' : 'Reject shop'}
                    </Submit>
                  ) : null}
                </div>
              </ActionForm>
            )}
          </Sheet>
        </div>
      </div>
    </>
  );
}
