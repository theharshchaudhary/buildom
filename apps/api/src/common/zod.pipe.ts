import { PipeTransform } from '@nestjs/common';
import type { ZodTypeAny, infer as ZodInfer } from 'zod';
import { badRequest } from './errors';

/** Validates a body/query with a shared zod schema. Field errors are i18n keys. */
export class ZodPipe<S extends ZodTypeAny> implements PipeTransform<unknown, ZodInfer<S>> {
  constructor(private readonly schema: S) {}

  transform(value: unknown): ZodInfer<S> {
    const r = this.schema.safeParse(value);
    if (r.success) return r.data;
    const fields: Record<string, string> = {};
    for (const issue of r.error.issues) {
      const key = issue.path.join('.') || '_';
      fields[key] ??= issue.message;
    }
    throw badRequest('VALIDATION_FAILED', 'common.somethingWrong', fields);
  }
}

export const zod = <S extends ZodTypeAny>(schema: S) => new ZodPipe(schema);
