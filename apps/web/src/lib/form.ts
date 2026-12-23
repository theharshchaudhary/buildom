import 'server-only';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/components/ActionForm';
import { describeError } from './api';

/** Reading form fields, and running one change against the API. */
export const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
export const on = (f: FormData, k: string) => ['true', 'on'].includes(String(f.get(k)));
/** An empty box is null; anything that is not a number becomes NaN, which the API refuses. */
export const num = (f: FormData, k: string) => (text(f, k) === '' ? null : Number(text(f, k)));
export const both = <K extends string>(f: FormData, ...names: K[]) =>
  Object.fromEntries(names.flatMap((n) => [[`${n}En`, text(f, `${n}En`)], [`${n}Ne`, text(f, `${n}Ne`)]])) as Record<`${K}En` | `${K}Ne`, string>;
/** A date and time typed as Nepal time. */
export const when = (f: FormData, k: string) => (text(f, k) ? `${text(f, k)}:00+05:45` : null);

export async function change(done: string | null, run: () => Promise<unknown>, ...paths: string[]): Promise<ActionResult> {
  try {
    await run();
  } catch (e) {
    return { error: describeError(e) };
  }
  if (paths.length) for (const p of paths) revalidatePath(p);
  else revalidatePath('/admin', 'layout');
  return done ? { ok: done } : null;
}

/** Puts one row above or below its neighbour. `save` writes a row's new position. */
export async function reorder<T extends { id: string; sortOrder: number }>(rows: T[], id: string, up: boolean, save: (row: T, sortOrder: number) => Promise<unknown>) {
  const from = rows.findIndex((r) => r.id === id);
  const to = from + (up ? -1 : 1);
  if (from < 0 || to < 0 || to >= rows.length) return;
  const next = [...rows];
  [next[from], next[to]] = [next[to], next[from]];
  for (const [i, r] of next.entries()) if (r.sortOrder !== (i + 1) * 10) await save(r, (i + 1) * 10);
}
