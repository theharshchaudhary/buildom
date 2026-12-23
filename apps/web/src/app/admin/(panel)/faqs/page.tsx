import type { FaqInput } from '@buildom/shared';
import type { Metadata } from 'next';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Both, Choice, EditRow, Mover, Remove, Tick } from '@/components/forms';
import { Empty, Field, PageHeader, Pill, Sheet, btn } from '@/components/ui';
import { api } from '@/lib/api';
import { AUDIENCE_OPTIONS, audienceLabel } from '@/lib/audience';
import { moveFaq, removeFaq, saveFaq } from './actions';

export const metadata: Metadata = { title: 'Help questions' };

type Faq = FaqInput & { id: string };

function FaqForm({ faq: f }: { faq?: Faq }) {
  return (
    <ActionForm action={saveFaq.bind(null, f?.sortOrder ?? 10_000)} clear={!f} className="space-y-4">
      <input type="hidden" name="id" value={f?.id ?? ''} />
      <Both name="question" label="Question" en={f?.questionEn} ne={f?.questionNe} max={200} />
      <Both name="answer" label="Answer" en={f?.answerEn} ne={f?.answerNe} rows={4} max={3000} />
      <div className="max-w-xs">
        <Field label="Who sees it">
          <Choice name="audience" options={AUDIENCE_OPTIONS} value={f?.audience} />
        </Field>
      </div>
      <Tick name="active" label="Show in the app" checked={f?.active ?? true} />
      <Submit className={btn.primary}>{f ? 'Save question' : 'Add question'}</Submit>
    </ActionForm>
  );
}

export default async function FaqsPage() {
  const faqs = await api<Faq[]>('GET', '/admin/faqs');
  return (
    <>
      <PageHeader title="Help questions" description="Questions and answers on the app's Help and support screen, in this order." />
      <Sheet title="Questions" className="mb-6">
        {faqs.length === 0 ? (
          <Empty>No questions yet. Add the first one below.</Empty>
        ) : (
          <ul className="divide-y divide-rule">
            {faqs.map((f, i) => (
              <li key={f.id}>
                <EditRow
                  before={<Mover action={moveFaq} id={f.id} first={i === 0} last={i === faqs.length - 1} what={f.questionEn} />}
                  summary={
                    <>
                      <span className="font-semibold">{f.questionEn}</span>
                      {f.audience === 'ALL' ? null : <Pill tone="navy">{audienceLabel(f.audience)}</Pill>}
                      {f.active ? null : <Pill>Hidden</Pill>}
                    </>
                  }
                >
                  <FaqForm faq={f} />
                  <Remove action={removeFaq} id={f.id} ask="Delete this question?" />
                </EditRow>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
      <Sheet title="Add a question">
        <div className="p-5">
          <FaqForm />
        </div>
      </Sheet>
    </>
  );
}
