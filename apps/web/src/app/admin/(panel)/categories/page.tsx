import type { Metadata } from 'next';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Field, PageHeader, Pill, Sheet, btn, input } from '@/components/ui';
import { api } from '@/lib/api';
import type { CategoryRow } from '@/lib/types';
import { createCategory, editCategory, toggleCategory } from './actions';

export const metadata: Metadata = { title: 'Services' };

export default async function CategoriesPage() {
  const [cats, me] = await Promise.all([api<CategoryRow[]>('GET', '/admin/categories'), api<{ role: string }>('GET', '/me')]);
  const canEdit = me.role === 'ADMIN';
  const shown = cats.filter((c) => c.active).length;

  return (
    <>
      <PageHeader
        title="Services"
        description={`${shown} of ${cats.length} services are shown in the apps. Hidden ones are kept ready for expansion. Only administrators can change these.`}
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[2fr_1fr]">
        <Sheet>
          <ul className="divide-y divide-rule">
            {cats.map((c) => (
              <li key={c.id}>
                <details className="group">
                  <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-3 text-[15px] hover:bg-concrete/40 [&::-webkit-details-marker]:hidden">
                    <span className={`min-w-0 flex-1 font-semibold ${c.active ? '' : 'text-ink-muted'}`}>
                      {c.nameEn}
                      <span lang="ne" className="block font-normal text-ink-muted sm:ml-3 sm:inline">
                        {c.nameNe}
                      </span>
                    </span>
                    {c.active ? <Pill tone="ok">Shown</Pill> : <Pill>Hidden</Pill>}
                    {canEdit ? <span className="w-10 text-right text-[14px] font-semibold text-navy-700 group-open:hidden">Edit</span> : null}
                    {canEdit ? <span className="hidden w-10 text-right text-[14px] font-semibold text-navy-700 group-open:inline">Close</span> : null}
                  </summary>
                  {canEdit ? (
                    <div className="space-y-4 border-t border-rule bg-concrete/40 p-5">
                      <ActionForm action={editCategory} className="grid gap-4 sm:grid-cols-2">
                        <input type="hidden" name="id" value={c.id} />
                        <Field label="Name in English">
                          <input name="nameEn" defaultValue={c.nameEn} required minLength={2} className={input} />
                        </Field>
                        <Field label="Name in Nepali">
                          <input name="nameNe" defaultValue={c.nameNe} required lang="ne" className={input} />
                        </Field>
                        <Field label="Icon">
                          <input name="icon" defaultValue={c.icon} required className={input} />
                        </Field>
                        <Field label="Position in the list" hint="Lower numbers come first.">
                          <input name="sortOrder" type="number" defaultValue={c.sortOrder} required className={input} />
                        </Field>
                        <span>
                          <Submit className={btn.primary}>Save service</Submit>
                        </span>
                      </ActionForm>
                      <ActionForm action={toggleCategory}>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="active" value={String(!c.active)} />
                        <Submit className={btn.secondary}>{c.active ? 'Hide from the apps' : 'Show in the apps'}</Submit>
                      </ActionForm>
                    </div>
                  ) : null}
                </details>
              </li>
            ))}
          </ul>
        </Sheet>

        {canEdit ? (
        <Sheet title="Add a service" className="self-start">
          <ActionForm action={createCategory} className="space-y-4 p-5">
            <Field label="Name in English">
              <input name="nameEn" className={input} placeholder="e.g. Waterproofing" required />
            </Field>
            <Field label="Name in Nepali">
              <input name="nameNe" className={input} placeholder="e.g. वाटरप्रुफिङ" lang="ne" required />
            </Field>
            <Field label="Icon" hint="An Ionicons name, as used in the mobile app.">
              <input name="icon" className={input} defaultValue="construct-outline" />
            </Field>
            <Submit className={`${btn.primary} w-full`}>Add service</Submit>
          </ActionForm>
        </Sheet>
        ) : null}
      </div>
    </>
  );
}
