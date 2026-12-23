import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, Submit } from '@/components/ActionForm';
import { LevelPill, Pill, Sheet, VerificationPill, btn, textarea } from '@/components/ui';
import { ApiError, api } from '@/lib/api';
import { date, npr, phone, sentence } from '@/lib/format';
import type { UserDetail, VerificationDoc } from '@/lib/types';
import type { SettingValues } from '@buildom/shared';
import { decide, reviewDocument } from '../actions';

export const metadata: Metadata = { title: 'Review worker' };

export default async function ReviewWorkerPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  let user: UserDetail;
  try {
    user = await api<UserDetail>('GET', `/admin/users/${userId}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  const w = user.workerProfile;
  if (!w) notFound();
  const rules = await api<SettingValues>('GET', '/admin/settings');
  const bar = `skill verification, ${rules.trustedMinJobs}+ completed jobs, a ${rules.trustedMinRating.toFixed(1)}+ rating and no complaints`;

  const idDocs = w.documents.filter((d) => ['CITIZENSHIP', 'NATIONAL_ID', 'PASSPORT', 'DRIVING_LICENSE'].includes(d.type));
  const trustedReady =
    w.verificationLevel >= 3 && w.jobsCompleted >= rules.trustedMinJobs && w.ratingAvg >= rules.trustedMinRating && user._count.complaintsAgainst === 0;
  const age = w.dateOfBirth ? Math.floor((Date.now() - new Date(w.dateOfBirth).getTime()) / (365.25 * 86400_000)) : null;

  return (
    <>
      <nav className="mb-3 text-[14px]">
        <Link href="/admin/verifications" className="font-semibold text-navy-700 hover:underline">
          Verification queue
        </Link>
      </nav>
      <header className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="text-[26px] font-semibold">{user.fullName}</h1>
        <VerificationPill status={w.verificationStatus} />
        <LevelPill level={w.verificationLevel} />
      </header>

      <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
        {/* Left: the evidence */}
        <div className="space-y-6">
          {w.documents.length === 0 ? (
            <Sheet>
              <p className="px-5 py-8 text-ink-muted">This worker has not uploaded any documents. Ask for more information.</p>
            </Sheet>
          ) : (
            w.documents.map((d) => <DocumentReview key={d.id} doc={d} userId={user.id} />)
          )}
        </div>

        {/* Right: who they say they are, and the decision */}
        <div className="space-y-6 xl:sticky xl:top-6 xl:self-start">
          <Sheet title="What the worker told us">
            <dl className="divide-y divide-rule text-[15px]">
              {[
                ['Works as', sentence(w.providerType === 'INDIVIDUAL' ? 'WORKER' : w.providerType)],
                ...(w.companyName ? [['Company', w.companyName]] : []),
                ...(w.licenseNo ? [['Licence no.', `${w.licenseNo} (check it against the certificate)`]] : []),
                ...(w.teamSize ? [['Team size', String(w.teamSize)]] : []),
                ['Mobile', phone(user.phone)],
                ['Age', age !== null ? `${age} (born ${date(w.dateOfBirth)})` : 'Not given'],
                ['Based in', w.city ? `${w.city}, works within ${w.serviceRadiusKm} km` : 'Not given'],
                ['Skills', w.skills.map((s) => s.category.nameEn).join(', ') || 'None chosen'],
                ['Specialisations', w.specializations.join(', ') || '—'],
                ['Experience', `${w.experienceYears} years`],
                ['Expected rate', w.hourlyRate ? `${npr(w.hourlyRate)} per hour` : 'Not given'],
                ['Joined', date(user.createdAt)],
                ['Track record', `${w.jobsCompleted} jobs completed, ${w.ratingCount ? `${w.ratingAvg.toFixed(1)} average from ${w.ratingCount} reviews` : 'no reviews yet'}`],
                ['Complaints against', String(user._count.complaintsAgainst)],
              ].map(([k, v]) => (
                <div key={k} className="grid grid-cols-[9rem_1fr] gap-3 px-5 py-2.5">
                  <dt className="text-ink-muted">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            {w.bio ? <p className="border-t border-rule px-5 py-3 text-[15px] text-ink-muted">{w.bio}</p> : null}
          </Sheet>

          <Sheet title="Decision">
            <ActionForm action={decide} className="space-y-4 p-5">
              <input type="hidden" name="workerId" value={w.id} />
              <input type="hidden" name="userId" value={user.id} />
              <input type="hidden" name="who" value={user.fullName} />
              {idDocs.length === 0 ? (
                <p className="rounded-md bg-warn-soft px-3 py-2 text-[14px] text-warn">No identity document uploaded. Approval is not advised.</p>
              ) : null}
              <fieldset className="space-y-2">
                <legend className="mb-2 text-[14px] font-semibold">Outcome</legend>
                <Choice value="L2" title="Approve: ID verified" hint="Identity matches the document. The worker can now be found and quote." defaultChecked={w.verificationLevel < 2} />
                <Choice value="L3" title="Approve: skill verified" hint="Identity checked, and skill proven by certificate, references or a trial job." defaultChecked={w.verificationLevel === 2} />
                <Choice
                  value="L4"
                  title="Approve: Buildom Trusted"
                  hint={
                    trustedReady
                      ? `Meets the bar: ${bar}.`
                      : `Not yet eligible: needs ${bar}.`
                  }
                  disabled={!trustedReady}
                  defaultChecked={w.verificationLevel >= 3 && trustedReady}
                />
                <Choice value="NEEDS_INFO" title="Ask for more information" hint="The worker is told what to fix and can resubmit." />
                <Choice value="REJECT" title="Reject" hint="Resets the worker to Registered. Use for fake or mismatched identity." danger />
              </fieldset>
              <label className="block space-y-1.5">
                <span className="block text-[14px] font-semibold">Note to the worker</span>
                <textarea name="note" rows={3} className={textarea} placeholder="Required when asking for information or rejecting, e.g. “Upload the back of your citizenship card.”" />
              </label>
              <Submit className={`${btn.primary} w-full`} pendingLabel="Saving decision…">
                Save decision
              </Submit>
            </ActionForm>
          </Sheet>
        </div>
      </div>
    </>
  );
}

function Choice({
  value,
  title,
  hint,
  defaultChecked,
  disabled,
  danger,
}: {
  value: string;
  title: string;
  hint: string;
  defaultChecked?: boolean;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <label
      className={`flex gap-3 rounded-md border border-rule p-3 has-[:checked]:border-navy-700 has-[:checked]:bg-navy-50 ${
        disabled ? 'cursor-not-allowed opacity-55' : 'cursor-pointer hover:bg-concrete/50'
      }`}
    >
      <input type="radio" name="choice" value={value} defaultChecked={defaultChecked} disabled={disabled} required className="mt-1 accent-navy-700" />
      <span>
        <span className={`block font-semibold ${danger ? 'text-bad' : 'text-ink'}`}>{title}</span>
        <span className="block text-[14px] text-ink-muted">{hint}</span>
      </span>
    </label>
  );
}

function DocumentReview({ doc, userId }: { doc: VerificationDoc; userId: string }) {
  const src = `/admin/documents/${doc.id}`;
  const isPdf = doc.mimeType === 'application/pdf';
  const tone = doc.status === 'ACCEPTED' ? 'ok' : doc.status === 'REJECTED' ? 'bad' : 'hivis';
  return (
    <Sheet title={sentence(doc.type)} aside={<Pill tone={tone}>{doc.status === 'PENDING' ? 'Not checked' : sentence(doc.status)}</Pill>}>
      <div className="bg-concrete-deep p-3">
        {isPdf ? (
          <a href={src} target="_blank" rel="noreferrer" className={btn.secondary}>
            Open PDF in a new tab
          </a>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- private, streamed per request; next/image would cache it
          <a href={src} target="_blank" rel="noreferrer" title="Open full size">
            <img src={src} alt={`${sentence(doc.type)} uploaded by the worker`} className="mx-auto max-h-[520px] w-auto rounded-sm bg-white object-contain" />
          </a>
        )}
      </div>
      <div className="px-5 py-3 text-[14px] text-ink-muted">
        Uploaded {date(doc.createdAt)}
        {doc.reviewNote ? <span className="block text-ink">Note: {doc.reviewNote}</span> : null}
      </div>
      <ActionForm action={reviewDocument} className="flex flex-wrap items-end gap-2 border-t border-rule px-5 py-3">
        <input type="hidden" name="docId" value={doc.id} />
        <input type="hidden" name="userId" value={userId} />
        <label className="min-w-56 flex-1">
          <span className="sr-only">Note about this document</span>
          <input name="note" className="h-10 w-full rounded-md border border-rule px-3 text-[15px]" placeholder="Note (needed to reject)" />
        </label>
        <Submit className={btn.secondary} name="status" value="ACCEPTED" pendingLabel="Saving…">
          Accept document
        </Submit>
        <Submit className={btn.danger} name="status" value="REJECTED" pendingLabel="Saving…">
          Reject document
        </Submit>
      </ActionForm>
    </Sheet>
  );
}
