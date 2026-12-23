import { z } from 'zod';

/** NONE: paid as one amount. PROPOSED: the worker suggested stages. ACTIVE: the customer agreed. */
export const PLAN_STATUSES = ['NONE', 'PROPOSED', 'ACTIVE'] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

export const milestonePlanSchema = z.object({
  stages: z
    .array(z.object({ title: z.string().trim().min(2, 'errors.titleTooShort').max(80), amount: z.number().int().min(1, 'errors.required').max(100_000_000) }))
    .min(2, 'errors.planTooShort')
    .max(12),
});
export type MilestonePlanInput = z.infer<typeof milestonePlanSchema>;

export interface PlanStage {
  id: string;
  amount: number;
  /** Paid or waiting for the worker to confirm. */
  recorded: number;
}

/**
 * New stage amounts after the price of a booking changes. More money becomes `extra`,
 * a stage of its own; less money comes off the last stages, never below what is recorded.
 */
export function replan(stages: PlanStage[], newTotal: number): { amounts: Record<string, number>; extra: number } {
  const amounts = Object.fromEntries(stages.map((s) => [s.id, s.amount]));
  let cut = stages.reduce((t, s) => t + s.amount, 0) - newTotal;
  if (cut <= 0) return { amounts, extra: -cut };
  for (const s of [...stages].reverse()) {
    const off = Math.min(cut, s.amount - s.recorded);
    amounts[s.id] -= off;
    cut -= off;
    if (!cut) break;
  }
  return { amounts, extra: 0 };
}
