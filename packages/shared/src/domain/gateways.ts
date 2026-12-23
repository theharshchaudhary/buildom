import type { ChannelField } from './channels';

/** Ways to pay inside the app. Staff switch them on and enter their merchant details in the admin panel. */
export const GATEWAYS = ['ESEWA', 'KHALTI'] as const;
export type Gateway = (typeof GATEWAYS)[number];

export interface GatewayDefinition {
  label: string;
  about: string;
  /** NPR. The provider refuses less. */
  minAmount: number;
  fields: Record<string, ChannelField & { options?: readonly { value: string; label: string }[] }>;
}
const mode = {
  label: 'Mode',
  hint: 'Test mode uses play money. Switch to live when your merchant account is approved.',
  required: true,
  default: 'test',
  options: [
    { value: 'test', label: 'Test, no real money' },
    { value: 'live', label: 'Live, real money' },
  ],
} as const;

export const GATEWAY_DEFS = {
  ESEWA: {
    label: 'eSewa',
    about: 'Needs an eSewa merchant account. eSewa gives you a product code and a secret key.',
    minAmount: 10,
    fields: {
      mode,
      productCode: { label: 'Product code', hint: 'Also called merchant code. For testing, eSewa uses EPAYTEST.', required: true },
      secretKey: { label: 'Secret key', hint: 'From eSewa. Test and live have different keys.', secret: true, required: true },
    },
  },
  KHALTI: {
    label: 'Khalti',
    about: 'Needs a Khalti merchant account. Test keys come from develop-admin.khalti.com, live keys from admin.khalti.com.',
    minAmount: 10,
    fields: {
      mode,
      secretKey: { label: 'Live secret key', hint: 'Khalti calls it live_secret_key, even for a test account.', secret: true, required: true },
    },
  },
} as const satisfies Record<Gateway, GatewayDefinition>;

/** STARTED: sent to the provider. PAID only after the provider's own server says so. */
export const ONLINE_STATUSES = ['STARTED', 'PAID', 'FAILED', 'REFUNDED'] as const;
export type OnlineStatus = (typeof ONLINE_STATUSES)[number];
