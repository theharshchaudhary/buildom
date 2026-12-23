/**
 * Ways to reach people outside the app. Staff turn them on, enter their
 * credentials and choose what goes where under Settings in the admin panel.
 */
export const CHANNELS = ['push', 'sms', 'email'] as const;
export type Channel = (typeof CHANNELS)[number];

export interface ChannelField {
  label: string;
  hint?: string;
  /** Secrets are stored encrypted and never sent back to the panel. */
  secret?: boolean;
  type?: 'text' | 'number' | 'json' | 'email';
  required?: boolean;
  default?: string;
}
export interface ChannelDefinition {
  label: string;
  provider: string;
  about: string;
  fields: Record<string, ChannelField>;
  /** What the test form asks for. */
  testLabel: string;
}

export const CHANNEL_DEFS = {
  push: {
    label: 'Push notifications',
    provider: 'Firebase',
    about: 'Shows on the phone even when the app is closed. Free. Needs a Firebase project with an Android app named com.buildom.app.',
    testLabel: 'Mobile number of someone logged in to the app',
    fields: {
      googleServices: {
        label: 'google-services.json',
        hint: 'Firebase console, Project settings, General, Your apps. Open the file and paste all of it.',
        type: 'json',
        required: true,
      },
      serviceAccount: {
        label: 'Service account key',
        hint: 'Firebase console, Project settings, Service accounts, Generate new private key. Paste all of the file.',
        type: 'json',
        secret: true,
        required: true,
      },
    },
  },
  sms: {
    label: 'SMS',
    provider: 'Aakash SMS',
    about: 'Sends sign-up and password codes, and any updates you choose below. Every text uses Aakash credit.',
    testLabel: 'Mobile number',
    fields: {
      authToken: { label: 'Auth token', hint: 'From your Aakash SMS account.', secret: true, required: true },
      dailyLimit: {
        label: 'Most texts in 24 hours',
        hint: 'Stops a mistake or an attacker from using up your credit. 0 means no limit.',
        type: 'number',
        default: '500',
      },
    },
  },
  email: {
    label: 'Email',
    provider: 'SMTP',
    about: 'Goes only to people who confirmed their email address in the app.',
    testLabel: 'Email address',
    fields: {
      host: { label: 'SMTP server', hint: 'For example smtp.gmail.com', required: true },
      port: { label: 'Port', hint: 'Usually 587 or 465', type: 'number', default: '587', required: true },
      user: { label: 'Username', hint: 'Often the full email address. Leave empty if the server needs no login.' },
      password: { label: 'Password', hint: 'Gmail needs an app password, not your normal one.', secret: true },
      fromEmail: { label: 'Send from', type: 'email', required: true },
      fromName: { label: 'Sender name', default: 'Buildom' },
    },
  },
} as const satisfies Record<Channel, ChannelDefinition>;

/** Groups of updates. A group's events are matched by the part before the dot. */
export const UPDATE_GROUPS = {
  bookings: { label: 'Bookings', hint: 'Requests, acceptance, price changes, start and finish', prefixes: ['booking', 'review'] },
  jobs: { label: 'Jobs and quotes', hint: 'New jobs nearby, quotes and counter-offers', prefixes: ['job', 'quote'] },
  payments: { label: 'Payments', hint: 'Payment recorded, confirmed or refused, refunds and payouts', prefixes: ['payment', 'payout'] },
  orders: { label: 'Material orders', hint: 'Order placed, accepted, sent, delivered and paid', prefixes: ['order'] },
  messages: { label: 'Chat messages', hint: 'One per unread conversation', prefixes: ['message'] },
  account: { label: 'Account', hint: 'Verification, shop approval, reports and invitations', prefixes: ['verification', 'shop', 'complaint', 'referral'] },
} as const satisfies Record<string, { label: string; hint: string; prefixes: readonly string[] }>;
export type UpdateGroup = keyof typeof UPDATE_GROUPS;
export const UPDATE_GROUP_KEYS = Object.keys(UPDATE_GROUPS) as UpdateGroup[];

export type ChannelRoutes = Record<UpdateGroup, Record<Channel, boolean>>;

/** SMS costs money per text, so nothing but codes uses it until staff choose to. */
export const defaultRoutes = (): ChannelRoutes =>
  Object.fromEntries(UPDATE_GROUP_KEYS.map((g) => [g, { push: true, sms: false, email: g !== 'messages' && g !== 'jobs' }])) as ChannelRoutes;

export function groupOf(event: string): UpdateGroup | null {
  const prefix = event.split('.')[0];
  return UPDATE_GROUP_KEYS.find((g) => (UPDATE_GROUPS[g].prefixes as readonly string[]).includes(prefix)) ?? null;
}
