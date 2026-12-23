import AsyncStorage from '@react-native-async-storage/async-storage';
import type { OnlineStatus, PayOnlineInput } from '@buildom/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { api } from './api';

const CHECK_MS = 5000;
/** Kept on the phone, so coming back from eSewa or Khalti still works if Android closed the app meanwhile. */
const keyFor = (targetId: string) => `buildom.pay.${targetId}`;

export interface PendingPayment {
  id: string;
  url: string;
  name: string;
}
export type PayResult = 'paid' | 'failed' | null;

/** Paying for one booking or order in the app: opens the provider's page, then asks our server how it went. */
export function useOnlinePayment(targetId: string, onPaid: () => void) {
  const [pending, setPending] = useState<PendingPayment | null>(null);
  const [result, setResult] = useState<PayResult>(null);
  const done = useRef(onPaid);
  done.current = onPaid;

  useEffect(() => {
    void AsyncStorage.getItem(keyFor(targetId)).then((v) => v && setPending(JSON.parse(v) as PendingPayment)).catch(() => {});
  }, [targetId]);

  const forget = useCallback(() => {
    setPending(null);
    void AsyncStorage.removeItem(keyFor(targetId)).catch(() => {});
  }, [targetId]);

  const id = pending?.id;
  const check = useCallback(async () => {
    if (!id) return;
    try {
      const { status } = await api<{ status: OnlineStatus }>('GET', `/pay/online/${id}`);
      if (status === 'STARTED') return;
      forget();
      setResult(status === 'FAILED' ? 'failed' : 'paid');
      done.current();
    } catch {
      // No connection: the next check tries again.
    }
  }, [id, forget]);

  useEffect(() => {
    if (!id) return;
    void check();
    const timer = setInterval(() => AppState.currentState === 'active' && void check(), CHECK_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void check());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [id, check]);

  /** Throws the API's error when the payment can't be started. */
  const start = async (input: PayOnlineInput, name: string) => {
    setResult(null);
    const { id: made, url } = await api<{ id: string; url: string }>('POST', '/pay/online', { body: input });
    const next = { id: made, url, name };
    setPending(next);
    await AsyncStorage.setItem(keyFor(targetId), JSON.stringify(next)).catch(() => {});
    await Linking.openURL(url).catch(() => {});
  };

  return { pending, result, start, check, forget, clearResult: () => setResult(null) };
}
export type OnlinePaymentFlow = ReturnType<typeof useOnlinePayment>;
