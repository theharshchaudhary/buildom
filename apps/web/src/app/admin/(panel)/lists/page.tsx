import { LIST_INFO, LIST_KINDS, type ListItem } from '@buildom/shared';
import type { Metadata } from 'next';
import { ActionForm, Submit } from '@/components/ActionForm';
import { AppIcon, IconPicker } from '@/components/IconPicker';
import { Both, EditRow, Mover, Remove, Tick } from '@/components/forms';
import { FilterTabs, PageHeader, Pill, Sheet, btn } from '@/components/ui';
import { api } from '@/lib/api';
import { addItem, editItem, moveItem, removeItem } from './actions';

export const metadata: Metadata = { title: 'Lists' };

const STAGES_HINT = 'One stage on each line, in the same order in both languages. New projects start with these; existing ones keep theirs.';

export default async function ListsPage({ searchParams }: { searchParams: Promise<{ list?: string }> }) {
  const { list: asked } = await searchParams;
  const list = LIST_KINDS.find((k) => k === asked) ?? 'MATERIAL';
  const info = LIST_INFO[list];
  const items = await api<(ListItem & { used: number })[]>('GET', `/admin/lists/${list}`);

  return (
    <>
      <PageHeader title="Lists" description="Choices people pick from in the apps, in the order they see them." />
      <FilterTabs current={list} items={LIST_KINDS.map((k) => ({ value: k, label: LIST_INFO[k].title, href: `/admin/lists?list=${k}` }))} />
      <p className="mb-4 max-w-2xl text-ink-muted">{info.hint}</p>
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[2fr_1fr]">
        <Sheet>
          <ul className="divide-y divide-rule">
            {items.map((c, i) => (
              <li key={c.id}>
                <EditRow
                  before={<Mover action={moveItem.bind(null, list)} id={c.id} first={i === 0} last={i === items.length - 1} what={c.nameEn} />}
                  summary={
                    <>
                      <AppIcon name={c.icon} className={`size-6 ${c.active ? 'text-navy-700' : 'text-ink-subtle'}`} />
                      <span className={`font-semibold ${c.active ? '' : 'text-ink-muted'}`}>{c.nameEn}</span>
                      <span lang="ne" className="text-ink-muted">
                        {c.nameNe}
                      </span>
                      {c.active ? null : <Pill>Hidden</Pill>}
                    </>
                  }
                >
                  <ActionForm action={editItem.bind(null, list, c.sortOrder)} className="space-y-4">
                    <input type="hidden" name="id" value={c.id} />
                    <Both name="name" label="Name" en={c.nameEn} ne={c.nameNe} max={60} />
                    {list === 'PROJECT_TYPE' ? <Both name="stages" label="Stages" en={c.stages.map((s) => s.en).join('\n')} ne={c.stages.map((s) => s.ne).join('\n')} rows={9} optional hint={STAGES_HINT} /> : null}
                    <IconPicker value={c.icon} />
                    <Tick name="active" label="Show in the apps" checked={c.active} hint="When hidden, people can't pick it any more. Whatever already uses it keeps its name." />
                    <Submit className={btn.primary}>Save {info.one}</Submit>
                  </ActionForm>
                  {c.used ? (
                    <p className="text-[14px] text-ink-muted">Used {c.used} {c.used === 1 ? 'time' : 'times'}, so it can be hidden but not deleted.</p>
                  ) : (
                    <Remove action={removeItem.bind(null, list)} id={c.id} ask={`Delete ${c.nameEn}?`} />
                  )}
                </EditRow>
              </li>
            ))}
          </ul>
        </Sheet>
        <Sheet title={`Add a ${info.one}`}>
          <ActionForm key={list} action={addItem.bind(null, list)} clear className="space-y-4 p-5">
            <Both name="name" label="Name" max={60} />
            {list === 'PROJECT_TYPE' ? <Both name="stages" label="Stages" rows={6} optional hint={STAGES_HINT} /> : null}
            <IconPicker />
            <Submit className={`${btn.primary} w-full`}>Add {info.one}</Submit>
          </ActionForm>
        </Sheet>
      </div>
    </>
  );
}
