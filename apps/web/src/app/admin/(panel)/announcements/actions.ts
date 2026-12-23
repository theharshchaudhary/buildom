'use server';

import type { ActionResult } from '@/components/ActionForm';
import { api, describeError } from '@/lib/api';
import { both, change, on, text } from '@/lib/form';

export async function countPeople(audience: string, city: string): Promise<{ people: number; withEmail: number } | null> {
  try {
    return await api('GET', '/admin/announcements/audience', { query: { audience, city } });
  } catch (e) {
    describeError(e); // Lets a redirect to the login page through.
    return null;
  }
}

export async function sendAnnouncement(_: ActionResult, form: FormData): Promise<ActionResult> {
  let people = 0;
  const failed = await change(
    null,
    async () => {
      const a = await api<{ recipients: number }>('POST', '/admin/announcements', {
        body: { ...both(form, 'title', 'body'), audience: text(form, 'audience'), city: text(form, 'city'), push: on(form, 'push'), sms: on(form, 'sms'), email: on(form, 'email') },
      });
      people = a.recipients;
    },
    '/admin/announcements',
  );
  return failed ?? { ok: `Sent to ${people} ${people === 1 ? 'person' : 'people'}.` };
}
