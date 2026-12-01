import { useState } from 'react';
import type { ZodTypeAny } from 'zod';
import { ApiError } from './api';

/**
 * Form helper: validates with a shared zod schema before sending, then maps
 * API field errors back onto the form. Errors are i18n keys.
 */
export function useApiForm() {
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit<S extends ZodTypeAny, R>(schema: S, values: unknown, send: (data: S['_output']) => Promise<R>) {
    setFormError(null);
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const i of parsed.error.issues) errs[i.path.join('.')] ??= i.message;
      setFieldErrors(errs);
      return undefined;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      return await send(parsed.data);
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.fields) setFieldErrors(e.fields);
        setFormError(e.fields ? null : e.message);
      } else {
        setFormError('common.somethingWrong');
      }
      return undefined;
    } finally {
      setSubmitting(false);
    }
  }

  return { fieldErrors, formError, submitting, submit, setFormError };
}
