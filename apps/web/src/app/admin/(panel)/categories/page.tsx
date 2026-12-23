import type { Metadata } from 'next';
import { ActionForm, Submit } from '@/components/ActionForm';
import { PictureUpload } from '@/components/PictureUpload';
import { AppIcon, IconPicker } from '@/components/IconPicker';
import { Both, EditRow, Mover, Tick } from '@/components/forms';
import { PageHeader, Pill, Sheet, btn } from '@/components/ui';
import { api } from '@/lib/api';
import { mediaUrl } from '@/lib/brand';
import { getStaff } from '@/lib/staff';
import type { CategoryRow } from '@/lib/types';
import { createCategory, editCategory, moveCategory, removeCategoryImage, setCategoryImage } from './actions';

export const metadata: Metadata = { title: 'Services' };

export default async function CategoriesPage() {
  const [cats, { can }] = await Promise.all([api<CategoryRow[]>('GET', '/admin/categories'), getStaff()]);
  const canEdit = can('lists');

  return (
    <>
      <PageHeader title="Services" description={`What customers can book, in the order they see it. ${cats.filter((c) => c.active).length} of ${cats.length} are shown in the apps.`} />
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[2fr_1fr]">
        <Sheet>
          <ul className="divide-y divide-rule">
            {cats.map((c, i) => {
              const row = (
                <>
                  <AppIcon name={c.icon} className={`size-6 ${c.active ? 'text-navy-700' : 'text-ink-subtle'}`} />
                  <span className={`font-semibold ${c.active ? '' : 'text-ink-muted'}`}>{c.nameEn}</span>
                  <span lang="ne" className="text-ink-muted">
                    {c.nameNe}
                  </span>
                  {c.active ? null : <Pill>Hidden</Pill>}
                </>
              );
              return (
                <li key={c.id}>
                  {canEdit ? (
                    <EditRow before={<Mover action={moveCategory} id={c.id} first={i === 0} last={i === cats.length - 1} what={c.nameEn} />} summary={row}>
                      <ActionForm action={editCategory} className="space-y-4">
                        <input type="hidden" name="id" value={c.id} />
                        <Both name="name" label="Name" en={c.nameEn} ne={c.nameNe} max={80} />
                        <IconPicker value={c.icon} />
                        <Tick name="active" label="Show in the apps" hint="Hidden services keep their workers and past jobs." checked={c.active} />
                        <Submit className={btn.primary}>Save service</Submit>
                      </ActionForm>
                      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-rule pt-5">
                        {c.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={mediaUrl(c.imageUrl)} alt="" className="h-16 w-28 rounded-lg object-cover" />
                        ) : null}
                        <PictureUpload upload={setCategoryImage.bind(null, c.id)} label={c.imageUrl ? 'Change photo' : 'Add a photo'} />
                        {c.imageUrl ? (
                          <ActionForm action={removeCategoryImage}>
                            <input type="hidden" name="id" value={c.id} />
                            <Submit className={btn.quiet}>Remove photo</Submit>
                          </ActionForm>
                        ) : null}
                        <p className="basis-full text-[13px] text-ink-muted">Shown on workers who have no photos of their own work yet. Without one, the app uses its built-in photo.</p>
                      </div>
                    </EditRow>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3 px-5 py-3 text-[15px]">{row}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </Sheet>

        {canEdit ? (
          <Sheet title="Add a service">
            <ActionForm action={createCategory} clear className="space-y-4 p-5">
              <Both name="name" label="Name" max={80} placeholders={['e.g. Waterproofing', 'e.g. वाटरप्रुफिङ']} />
              <IconPicker />
              <Submit className={`${btn.primary} w-full`}>Add service</Submit>
            </ActionForm>
          </Sheet>
        ) : null}
      </div>
    </>
  );
}
