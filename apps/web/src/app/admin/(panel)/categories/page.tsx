import type { Metadata } from 'next';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Field, PageHeader, Pill, Sheet, btn, input, td, th } from '@/components/ui';
import { api } from '@/lib/api';
import type { CategoryRow } from '@/lib/types';
import { createCategory, toggleCategory } from './actions';

export const metadata: Metadata = { title: 'Services' };

export default async function CategoriesPage() {
  const cats = await api<CategoryRow[]>('GET', '/admin/categories');
  const shown = cats.filter((c) => c.active).length;

  return (
    <>
      <PageHeader
        title="Services"
        description={`${shown} of ${cats.length} services are shown in the apps. Hidden ones are kept ready for expansion. Only administrators can change these.`}
      />
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Sheet className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-[15px]">
            <thead>
              <tr>
                <th className={th}>Service</th>
                <th className={th}>Nepali</th>
                <th className={th}>In the apps</th>
                <th className={th}>
                  <span className="sr-only">Change</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {cats.map((c) => (
                <tr key={c.id} className={c.active ? '' : 'text-ink-muted'}>
                  <td className={`${td} font-semibold`}>{c.nameEn}</td>
                  <td className={td} lang="ne">
                    {c.nameNe}
                  </td>
                  <td className={td}>{c.active ? <Pill tone="ok">Shown</Pill> : <Pill>Hidden</Pill>}</td>
                  <td className={`${td} text-right`}>
                    <ActionForm action={toggleCategory}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="active" value={String(!c.active)} />
                      <Submit className={btn.quiet} pendingLabel="…">
                        {c.active ? 'Hide' : 'Show'}
                      </Submit>
                    </ActionForm>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Sheet>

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
      </div>
    </>
  );
}
