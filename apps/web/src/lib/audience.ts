import type { Audience } from '@buildom/shared';

export const AUDIENCE_OPTIONS: { value: Audience; label: string }[] = [
  { value: 'ALL', label: 'Everyone' },
  { value: 'CUSTOMER', label: 'Customers' },
  { value: 'WORKER', label: 'Workers' },
  { value: 'SUPPLIER', label: 'Material shops' },
];
export const audienceLabel = (a: Audience) => AUDIENCE_OPTIONS.find((o) => o.value === a)!.label;
