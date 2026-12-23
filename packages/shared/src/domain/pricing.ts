/** Direct booking prices and working hours. The API decides; the app uses the same code to preview. */

export const PricingModel = {
  FIXED: 'FIXED', // one price for the job, from the customer's budget or a quote
  HOURLY: 'HOURLY',
  HALF_DAY: 'HALF_DAY',
  FULL_DAY: 'FULL_DAY',
} as const;
export type PricingModel = (typeof PricingModel)[keyof typeof PricingModel];

export interface WorkerRates {
  hourlyRate?: number | null;
  halfDayRate?: number | null;
  fullDayRate?: number | null;
}

export interface PriceInput {
  model: PricingModel;
  hours?: number;
  fixedAmount?: number | null;
  /** Percentage added for an emergency visit; 0 otherwise. */
  emergencyPercent?: number;
}

export interface Price {
  base: number | null;
  emergencyFee: number;
  total: number | null;
}

/** Null when the worker has not set the rate this model needs. A fixed job may have no price yet. */
export function priceBooking(rates: WorkerRates, input: PriceInput): Price | null {
  let base: number | null;
  if (input.model === 'HOURLY') {
    if (!rates.hourlyRate || !input.hours) return null;
    base = rates.hourlyRate * input.hours;
  } else if (input.model === 'HALF_DAY') {
    if (!rates.halfDayRate) return null;
    base = rates.halfDayRate;
  } else if (input.model === 'FULL_DAY') {
    if (!rates.fullDayRate) return null;
    base = rates.fullDayRate;
  } else {
    base = input.fixedAmount ?? null;
  }
  const emergencyFee = base === null ? 0 : Math.round((base * (input.emergencyPercent ?? 0)) / 100);
  return { base, emergencyFee, total: base === null ? null : base + emergencyFee };
}

const NEPAL_OFFSET_MS = (5 * 60 + 45) * 60_000;

/** Weekday (0 = Sunday) and decimal hour in Nepal, whatever timezone the server or phone is in. */
export function nepalDayAndHour(at: Date): { day: number; hour: number } {
  const d = new Date(at.getTime() + NEPAL_OFFSET_MS);
  return { day: d.getUTCDay(), hour: d.getUTCHours() + d.getUTCMinutes() / 60 };
}

export interface WorkingHours {
  workDays: number[];
  workStartHour: number;
  workEndHour: number;
}

export function isWithinWorkingHours(w: WorkingHours, at: Date): boolean {
  const { day, hour } = nepalDayAndHour(at);
  return w.workDays.includes(day) && hour >= w.workStartHour && hour < w.workEndHour;
}
