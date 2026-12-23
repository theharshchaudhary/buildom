import type { Metadata } from 'next';
import { ActionForm, Submit } from '@/components/ActionForm';
import { PictureUpload } from '@/components/PictureUpload';
import { EditRow, Mover, Remove } from '@/components/forms';
import { Empty, PageHeader, Pill, Sheet, btn } from '@/components/ui';
import { api } from '@/lib/api';
import { audienceLabel } from '@/lib/audience';
import { mediaUrl } from '@/lib/brand';
import { runs } from '@/lib/format';
import { getContent } from '@/lib/staff';
import { BannerForm, type BannerRow } from './BannerForm';
import { moveBanner, removeBanner, removeBannerImage, setBannerImage } from './actions';

export const metadata: Metadata = { title: 'Home banners' };

/** The card as the phone app draws it. */
function Preview({ b }: { b: BannerRow }) {
  return (
    <div className="relative flex aspect-[2/1] w-full max-w-sm flex-col justify-end overflow-hidden rounded-2xl bg-navy-700 p-4 text-white">
      {b.imageUrl ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={mediaUrl(b.imageUrl)} alt="" className="absolute inset-0 size-full object-cover" />
          <span aria-hidden className="absolute inset-0 bg-black/45" />
        </>
      ) : null}
      <span className="relative font-[family-name:var(--font-display)] text-[17px] leading-snug font-semibold">{b.titleEn}</span>
      {b.textEn ? <span className="relative text-[14px]">{b.textEn}</span> : null}
    </div>
  );
}

export default async function BannersPage() {
  const [banners, { pages }] = await Promise.all([api<BannerRow[]>('GET', '/admin/banners'), getContent()]);
  return (
    <>
      <PageHeader title="Home banners" description="Cards at the top of the app's home screen, for offers and news. People swipe through them in this order." />
      <Sheet title="Your banners" className="mb-6">
        {banners.length === 0 ? (
          <Empty>No banners yet. Add the first one below.</Empty>
        ) : (
          <ul className="divide-y divide-rule">
            {banners.map((b, i) => {
              const state = runs(b);
              return (
                <li key={b.id}>
                  <EditRow
                    before={<Mover action={moveBanner} id={b.id} first={i === 0} last={i === banners.length - 1} what={b.titleEn} />}
                    summary={
                      <>
                        <span className="font-semibold">{b.titleEn}</span>
                        <Pill tone={state.tone}>{state.label}</Pill>
                        <span className="text-ink-muted">{audienceLabel(b.audience)}</span>
                      </>
                    }
                  >
                    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
                      <BannerForm banner={b} pages={pages} />
                      <div className="space-y-3">
                        <Preview b={b} />
                        <div className="flex flex-wrap gap-2">
                          <PictureUpload upload={setBannerImage.bind(null, b.id)} label={b.imageUrl ? 'Change picture' : 'Add a picture'} />
                          {b.imageUrl ? (
                            <ActionForm action={removeBannerImage}>
                              <input type="hidden" name="id" value={b.id} />
                              <Submit className={btn.quiet}>Remove picture</Submit>
                            </ActionForm>
                          ) : null}
                        </div>
                        <p className="text-[13px] text-ink-muted">Wide pictures work best, about twice as wide as tall.</p>
                        <Remove action={removeBanner} id={b.id} ask={`Delete the banner "${b.titleEn}"?`}>
                          Delete banner
                        </Remove>
                      </div>
                    </div>
                  </EditRow>
                </li>
              );
            })}
          </ul>
        )}
      </Sheet>
      <Sheet title="Add a banner">
        <div className="p-5">
          <BannerForm pages={pages} />
        </div>
      </Sheet>
    </>
  );
}
