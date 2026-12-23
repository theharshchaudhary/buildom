import { CHANNELS, CHANNEL_DEFS, UPDATE_GROUPS, UPDATE_GROUP_KEYS, type Channel, type ChannelRoutes } from '@buildom/shared';
import type { Metadata } from 'next';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Banner, Empty, FilterTabs, PageHeader, Pagination, Pill, Sheet, btn, td, th } from '@/components/ui';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import type { Paged } from '@/lib/types';
import { ChannelForm, type ChannelView } from './ChannelForm';
import { saveRoutes } from './actions';

export const metadata: Metadata = { title: 'Notifications' };

interface Delivery {
  id: string;
  channel: 'PUSH' | 'SMS' | 'EMAIL';
  event: string;
  target: string;
  ok: boolean;
  error: string | null;
  createdAt: string;
}
const SHORT: Record<Channel, string> = { push: 'Push', sms: 'SMS', email: 'Email' };
const NAME = { PUSH: 'Push', SMS: 'SMS', EMAIL: 'Email' };
const what = (event: string) => (event === 'code' ? 'Code' : event === 'test' ? 'Test' : event.replace('.', ': ').replace(/_/g, ' '));

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ failed?: string; page?: string }> }) {
  const header = <PageHeader title="Notifications" description="Everyone always gets updates inside the app. Here you choose what also goes out by push, SMS and email, and enter the accounts used to send them." />;
  const me = await api<{ role: string }>('GET', '/me');
  if (me.role !== 'ADMIN') {
    return (
      <>
        {header}
        <Banner tone="info">Only administrators can open these settings.</Banner>
      </>
    );
  }
  const sp = await searchParams;
  const failed = sp.failed === '1' ? '1' : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const pageSize = 20;
  const [{ channels, routes }, log] = await Promise.all([
    api<{ channels: Record<Channel, ChannelView>; routes: ChannelRoutes }>('GET', '/admin/channels'),
    api<Paged<Delivery>>('GET', '/admin/channels/deliveries', { query: { failed, page, pageSize } }),
  ]);

  return (
    <>
      {header}
      <div className="space-y-6">
        {CHANNELS.map((c) => (
          <ChannelForm key={c} channel={c} view={channels[c]} />
        ))}

        <Sheet title="What goes where">
          <ActionForm action={saveRoutes} className="p-5">
            <p className="mb-4 text-[15px] text-ink-muted">Sign-up and password codes always go by SMS and are not in this list. A tick only has an effect while that channel is on.</p>
            <div className="-mx-5 overflow-x-auto">
              {/* A form empties itself after saving, so remount it with what was saved. */}
              <table key={JSON.stringify(routes)} className="w-full text-[15px]">
                <thead>
                  <tr>
                    <th className={th}>Update</th>
                    {CHANNELS.map((c) => (
                      <th key={c} className={`${th} text-center!`}>
                        {SHORT[c]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {UPDATE_GROUP_KEYS.map((g) => (
                    <tr key={g}>
                      <td className={td}>
                        <span className="font-semibold">{UPDATE_GROUPS[g].label}</span>
                        <span className="block text-[14px] text-ink-muted">{UPDATE_GROUPS[g].hint}</span>
                      </td>
                      {CHANNELS.map((c) => (
                        <td key={c} className={`${td} text-center align-middle`}>
                          <label className="inline-grid size-10 cursor-pointer place-items-center">
                            <span className="sr-only">
                              {UPDATE_GROUPS[g].label} by {CHANNEL_DEFS[c].label}
                            </span>
                            <input type="checkbox" name={`${g}.${c}`} defaultChecked={routes[g][c]} className="size-5 accent-navy-700" />
                          </label>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Submit className={`${btn.primary} mt-5`}>Save choices</Submit>
          </ActionForm>
        </Sheet>

        <section id="sent">
          <h2 className="mb-3 text-[18px] font-semibold">Sent in the last 30 days</h2>
          <FilterTabs
            current={failed}
            items={[
              { label: 'All', value: undefined, href: '/admin/settings/notifications#sent' },
              { label: 'Failed', value: '1', href: '/admin/settings/notifications?failed=1#sent' },
            ]}
          />
          <Sheet className="overflow-x-auto">
            {log.items.length === 0 ? (
              <Empty>{failed ? 'Nothing failed.' : 'Nothing has been sent yet.'}</Empty>
            ) : (
              <table className="w-full min-w-[560px] text-[15px]">
                <thead>
                  <tr>
                    <th className={th}>When</th>
                    <th className={th}>By</th>
                    <th className={th}>What</th>
                    <th className={th}>To</th>
                    <th className={th}>Result</th>
                  </tr>
                </thead>
                <tbody>
                  {log.items.map((d) => (
                    <tr key={d.id}>
                      <td className={`${td} whitespace-nowrap`}>{dateTime(d.createdAt)}</td>
                      <td className={td}>{NAME[d.channel]}</td>
                      <td className={`${td} first-letter:uppercase`}>{what(d.event)}</td>
                      <td className={`${td} whitespace-nowrap`}>{d.target}</td>
                      <td className={td}>
                        <Pill tone={d.ok ? 'ok' : 'bad'}>{d.ok ? 'Sent' : 'Failed'}</Pill>
                        {d.error ? <span className="mt-1 block text-[14px] text-ink-muted">{d.error}</span> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <Pagination page={page} pageSize={pageSize} total={log.total} hrefFor={(p) => `/admin/settings/notifications?${failed ? 'failed=1&' : ''}page=${p}#sent`} />
          </Sheet>
        </section>
      </div>
    </>
  );
}
