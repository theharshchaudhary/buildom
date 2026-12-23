import type { Locale } from '@buildom/shared';

/**
 * Sign-up details held in memory between the details screen and the OTP screen.
 * Kept out of route params so the password never lands in a URL or history.
 */
export interface PendingSignup {
  phone: string;
  fullName: string;
  password: string;
  role: 'CUSTOMER' | 'WORKER' | 'SUPPLIER';
  locale: Locale;
  referralCode?: string;
  devCode?: string;
  cooldownSeconds: number;
}

let pending: PendingSignup | null = null;
export const setPendingSignup = (p: PendingSignup | null) => {
  pending = p;
};
export const getPendingSignup = () => pending;
