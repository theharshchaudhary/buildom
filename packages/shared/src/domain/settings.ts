/**
 * Business rules staff can change from the admin panel, without a deploy.
 * The API validates and stores overrides; anything not overridden uses `default`.
 * Only add a setting here once some code actually reads it.
 */
export interface NumberSetting {
  type: 'number';
  group: SettingGroup;
  label: string;
  hint: string;
  default: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
}
export interface BooleanSetting {
  type: 'boolean';
  group: SettingGroup;
  label: string;
  hint: string;
  default: boolean;
}
export type SettingGroup = 'Home screen' | 'Accounts' | 'Bookings' | 'Quotes' | 'Pricing' | 'Payments' | 'Verification' | 'Invitations';
export type SettingDefinition = NumberSetting | BooleanSetting;

export const SETTINGS = {
  homeSlides: {
    type: 'boolean',
    group: 'Home screen',
    label: 'Show the built-in slides',
    hint: 'The big photo cards at the top of the app: finding a worker, planning a house, buying materials. Your own banners always come first. Their words are under Wording.',
    default: true,
  },
  signupsOpen: {
    type: 'boolean',
    group: 'Accounts',
    label: 'Accept new sign-ups',
    hint: 'When off, nobody can create an account. Existing people can still log in.',
    default: true,
  },
  providerResponseHours: {
    type: 'number',
    group: 'Bookings',
    label: 'Time to accept a request',
    hint: 'A booking request expires if the worker has not answered by then.',
    default: 24,
    min: 1,
    max: 168,
    unit: 'hours',
  },
  customerCancelCutoffHours: {
    type: 'number',
    group: 'Bookings',
    label: 'Customer cancellation cut-off',
    hint: 'How long before the start time customers can still cancel a confirmed booking. 0 means any time.',
    default: 0,
    min: 0,
    max: 168,
    unit: 'hours',
  },
  workerCancelCutoffHours: {
    type: 'number',
    group: 'Bookings',
    label: 'Worker cancellation cut-off',
    hint: 'How long before the start time workers can still cancel a confirmed booking. 0 means any time.',
    default: 0,
    min: 0,
    max: 168,
    unit: 'hours',
  },
  emergencyResponseMinutes: {
    type: 'number',
    group: 'Bookings',
    label: 'Time to accept an emergency',
    hint: 'Emergency requests expire much faster, so the customer can try someone else.',
    default: 30,
    min: 5,
    max: 240,
    unit: 'minutes',
  },
  emergencyFeePercent: {
    type: 'number',
    group: 'Pricing',
    label: 'Emergency surcharge',
    hint: 'Added to the price of emergency bookings. 0 means no surcharge.',
    default: 0,
    min: 0,
    max: 200,
    unit: 'percent',
  },
  commissionPercent: {
    type: 'number',
    group: 'Pricing',
    label: 'Buildom commission',
    hint: 'Share of the agreed price a worker owes Buildom when a job is completed. Applies to jobs completed from now on. 0 means no commission.',
    default: 0,
    min: 0,
    max: 50,
    unit: 'percent',
  },
  materialCommissionPercent: {
    type: 'number',
    group: 'Pricing',
    label: 'Buildom commission on materials',
    hint: 'Share of the materials total a shop owes Buildom when an order is delivered. The delivery charge is left out. Applies to orders delivered from now on. 0 means no commission.',
    default: 0,
    min: 0,
    max: 50,
    unit: 'percent',
  },
  milestoneMinAmount: {
    type: 'number',
    group: 'Payments',
    label: 'Paying in stages starts from',
    hint: 'Workers can split bookings of at least this price into stages the customer pays one by one. 0 allows it for every booking.',
    default: 50_000,
    min: 0,
    max: 100_000_000,
    unit: 'rupees',
  },
  holdOnlineUntilDone: {
    type: 'boolean',
    group: 'Payments',
    label: 'Hold in-app payments until the work is done',
    hint: 'When on, money paid by eSewa or Khalti in the app is only due to the worker after the job, or the paid stage, is finished, and to a shop after delivery. When off, it is due at once.',
    default: true,
  },
  referralReward: {
    type: 'number',
    group: 'Invitations',
    label: 'Reward for inviting a friend',
    hint: 'Owed to the person who invited, once their friend finishes a first job or order. Staff pay it and mark it under Invitations. 0 means no reward.',
    default: 0,
    min: 0,
    max: 100_000,
    unit: 'rupees',
  },
  buildCostBasic: {
    type: 'number',
    group: 'Pricing',
    label: 'Building cost, basic finish',
    hint: 'Used for the rough estimate customers see when they plan a project. 0 hides this choice.',
    default: 2500,
    min: 0,
    max: 100_000,
    unit: 'rupees per sq ft',
  },
  buildCostStandard: {
    type: 'number',
    group: 'Pricing',
    label: 'Building cost, standard finish',
    hint: 'Used for the rough estimate customers see when they plan a project. 0 hides this choice.',
    default: 3300,
    min: 0,
    max: 100_000,
    unit: 'rupees per sq ft',
  },
  buildCostPremium: {
    type: 'number',
    group: 'Pricing',
    label: 'Building cost, premium finish',
    hint: 'Used for the rough estimate customers see when they plan a project. 0 hides this choice.',
    default: 4500,
    min: 0,
    max: 100_000,
    unit: 'rupees per sq ft',
  },
  quoteValidDays: {
    type: 'number',
    group: 'Quotes',
    label: 'Quotes expire after',
    hint: 'Applies to new quotes where the worker gave no end date. 0 means they never expire.',
    default: 0,
    min: 0,
    max: 90,
    unit: 'days',
  },
  minHourlyRate: {
    type: 'number',
    group: 'Pricing',
    label: 'Lowest hourly rate',
    hint: 'Workers cannot set a rate below this. 0 means no lower limit.',
    default: 0,
    min: 0,
    max: 100_000,
    unit: 'rupees',
  },
  maxHourlyRate: {
    type: 'number',
    group: 'Pricing',
    label: 'Highest hourly rate',
    hint: 'Workers cannot set a rate above this. 0 means no upper limit.',
    default: 0,
    min: 0,
    max: 100_000,
    unit: 'rupees',
  },
  trustedMinJobs: {
    type: 'number',
    group: 'Verification',
    label: 'Jobs needed for Buildom Trusted',
    hint: 'Completed jobs a skill-verified worker needs before staff can mark them Trusted.',
    default: 5,
    min: 0,
    max: 500,
    unit: 'jobs',
  },
  trustedMinRating: {
    type: 'number',
    group: 'Verification',
    label: 'Rating needed for Buildom Trusted',
    hint: 'Lowest average rating for Trusted workers.',
    default: 4,
    min: 0,
    max: 5,
    step: 0.1,
    unit: 'out of 5',
  },
} as const satisfies Record<string, SettingDefinition>;

export type SettingKey = keyof typeof SETTINGS;
export type SettingValues = {
  [K in SettingKey]: (typeof SETTINGS)[K]['type'] extends 'boolean' ? boolean : number;
};

export const SETTING_KEYS = Object.keys(SETTINGS) as SettingKey[];

export const defaultSettings = (): SettingValues =>
  Object.fromEntries(SETTING_KEYS.map((k) => [k, SETTINGS[k].default])) as SettingValues;

/** Why a value is not allowed for a setting, or null when it is fine. */
export function settingProblem(key: SettingKey, value: unknown): string | null {
  const def: SettingDefinition = SETTINGS[key];
  if (def.type === 'boolean') return typeof value === 'boolean' ? null : `${def.label} must be on or off.`;
  if (typeof value !== 'number' || !Number.isFinite(value)) return `${def.label} must be a number.`;
  if (value < def.min || value > def.max) return `${def.label} must be between ${def.min} and ${def.max}.`;
  if (!def.step && !Number.isInteger(value)) return `${def.label} must be a whole number.`;
  return null;
}
