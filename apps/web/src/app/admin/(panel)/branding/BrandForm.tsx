'use client';

import { DEFAULT_BRAND, HEX, brandColors, brandProblem, type Brand } from '@buildom/shared';
import { useState } from 'react';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Logo } from '@/components/Logo';
import { PictureUpload } from '@/components/PictureUpload';
import { Both } from '@/components/forms';
import { Banner, Field, Sheet, btn, input } from '@/components/ui';
import { logoSrc } from '@/lib/brand';
import { removeLogo, saveBrand, setLogo } from './actions';

function Colour({ name, label, hint, value, onChange }: { name: string; label: string; hint: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={name} className="block text-[14px] font-semibold">
        {label}
      </label>
      <span className="flex gap-2">
        <input type="color" aria-label={`Pick the ${label.toLowerCase()}`} value={HEX.test(value) ? value : '#000000'} onChange={(e) => onChange(e.target.value.toUpperCase())} className="h-10 w-14 shrink-0 cursor-pointer rounded-md border border-rule bg-white p-1" />
        <input id={name} name={name} value={value} onChange={(e) => onChange(e.target.value.trim().toUpperCase())} required pattern="#[0-9A-Fa-f]{6}" maxLength={7} spellCheck={false} className={`${input} tabular-nums`} />
      </span>
      <p className="text-[13px] text-ink-muted">{hint}</p>
    </div>
  );
}

export function BrandForm({ brand }: { brand: Brand }) {
  const [primary, setPrimary] = useState(brand.primary);
  const [accent, setAccent] = useState(brand.accent);
  const [name, setName] = useState(brand.appName);
  const valid = HEX.test(primary) && HEX.test(accent);
  const problem = valid ? brandProblem(primary, accent) : 'Write colours like #022F73.';
  const c = valid ? brandColors(primary, accent) : null;
  const own = primary === DEFAULT_BRAND.primary && accent === DEFAULT_BRAND.accent;

  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[1fr_20rem]">
      <div className="space-y-4">
        <Sheet title="Logo">
          <div className="flex flex-wrap items-center gap-5 p-5">
            <Logo src={logoSrc(brand)} className="size-20 rounded-xl border border-rule bg-white p-1.5" />
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <PictureUpload upload={setLogo} label={brand.logoUrl ? 'Change logo' : 'Upload a logo'} width={512} png />
                {brand.logoUrl ? (
                  <ActionForm action={removeLogo}>
                    <Submit className={btn.quiet} ask="Go back to the built-in logo?">
                      Use the built-in logo
                    </Submit>
                  </ActionForm>
                ) : null}
              </div>
              <p className="max-w-md text-[13px] text-ink-muted">A square PNG with a clear background works best. The icon on a phone&apos;s home screen is part of the app file, so that one only changes with a new version of the app.</p>
            </div>
          </div>
        </Sheet>
        <ActionForm action={saveBrand} className="space-y-4">
          <Sheet title="Name and colours">
            <div className="space-y-5 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="App name in English">
                  <input name="appName" value={name} onChange={(e) => setName(e.target.value)} required maxLength={30} className={input} />
                </Field>
                <Field label="App name in Nepali">
                  <input name="appNameNe" defaultValue={brand.appNameNe} required maxLength={30} lang="ne" className={input} />
                </Field>
              </div>
              <Both name="tagline" label="Tagline" en={brand.taglineEn} ne={brand.taglineNe} max={80} optional />
              <div className="grid gap-4 sm:grid-cols-2">
                <Colour name="primary" label="Main colour" hint="Headers, links and this panel." value={primary} onChange={setPrimary} />
                <Colour name="accent" label="Button colour" hint="The main button on each screen." value={accent} onChange={setAccent} />
              </div>
              {problem ? <Banner tone="bad">{problem}</Banner> : null}
              {own ? null : (
                <button type="button" className={btn.quiet} onClick={() => { setPrimary(DEFAULT_BRAND.primary); setAccent(DEFAULT_BRAND.accent); }}>
                  Use the original colours
                </button>
              )}
            </div>
          </Sheet>
          <Sheet title="Contact details">
            <div className="space-y-4 p-5">
              <p className="text-[15px] text-ink-muted">Shown under Help and support in the app. Leave anything empty to hide it.</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Phone">
                  <input name="phone" type="tel" defaultValue={brand.phone} maxLength={20} placeholder="98XXXXXXXX" className={input} />
                </Field>
                <Field label="WhatsApp number">
                  <input name="whatsapp" type="tel" defaultValue={brand.whatsapp} maxLength={20} placeholder="98XXXXXXXX" className={input} />
                </Field>
                <Field label="Email">
                  <input name="email" type="email" defaultValue={brand.email} className={input} />
                </Field>
                <Field label="Facebook page">
                  <input name="facebook" type="url" defaultValue={brand.facebook} placeholder="https://" className={input} />
                </Field>
              </div>
              <Field label="Address">
                <input name="address" defaultValue={brand.address} maxLength={200} className={input} />
              </Field>
              <Both name="hours" label="Opening hours" en={brand.hoursEn} ne={brand.hoursNe} max={100} optional placeholders={['Sunday to Friday, 9 to 6', 'आइतबारदेखि शुक्रबार, ९ देखि ६']} />
            </div>
          </Sheet>
          <Submit className={btn.primary} disabled={!!problem}>
            Save
          </Submit>
        </ActionForm>
      </div>

      {/* A stand-in for the app's home screen, painted with the colours above. */}
      <div aria-hidden className="mx-auto w-full max-w-72 xl:sticky xl:top-8">
        <p className="mb-2 text-center text-[14px] font-semibold text-ink-muted">In the app</p>
        <div className="overflow-hidden rounded-[2rem] border-8 border-ink bg-white">
          <div className="space-y-1 px-4 pt-6 pb-5" style={{ background: c?.primary, color: c?.onPrimary }}>
            <span className="flex items-center gap-2 font-semibold">
              <Logo src={logoSrc(brand)} className="size-8 rounded-full bg-white p-0.5" /> {name || ' '}
            </span>
            <p className="pt-2 text-[17px] font-semibold">What do you need today?</p>
          </div>
          <div className="space-y-3 p-4">
            <span className="flex gap-2">
              {[1, 2, 3].map((i) => (
                <span key={i} className="h-14 flex-1 rounded-xl" style={{ background: c?.primarySoft }} />
              ))}
            </span>
            <span className="block rounded-xl py-3 text-center font-semibold" style={{ background: c?.accent, color: c?.onAccent }}>
              Post a job
            </span>
            <span className="block text-center font-semibold" style={{ color: c?.accentText }}>
              See all
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
