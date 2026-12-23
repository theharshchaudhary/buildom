import { promoCodeField, type PromoQuote } from '@buildom/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api, ApiError } from './api';

/**
 * The discount on a price: the code someone applied, or else a festival discount that needs none.
 * The server works it out again when the booking or order is made.
 */
export function usePromo(kind: 'BOOKINGS' | 'ORDERS', price: number | null | undefined) {
  const [text, setText] = useState('');
  const [code, setCode] = useState<string>();
  const [typed, setTyped] = useState(false);
  // Someone typing a budget should not ask the server at every digit.
  const [amount, setAmount] = useState(price || 0);
  useEffect(() => {
    const id = setTimeout(() => setAmount(price || 0), 400);
    return () => clearTimeout(id);
  }, [price]);

  const q = useQuery({
    queryKey: ['promo', kind, amount, code],
    queryFn: () => api<{ promo: PromoQuote | null }>('POST', '/promos/check', { body: { for: kind, amount, code } }),
    enabled: amount > 0,
    retry: false,
    staleTime: 0,
  });
  const settled = amount === (price || 0) && !q.isFetching;
  const promo = settled ? (q.data?.promo ?? null) : null;
  const refused = !!code && q.isError;

  return {
    text,
    setText: (v: string) => {
      setText(v.toUpperCase());
      setTyped(false);
      // A refused code is dropped as soon as it is edited.
      if (refused) setCode(undefined);
    },
    promo,
    /** Only a code that works is sent along. */
    code: refused ? undefined : code,
    /** False while the discount for this price is still being worked out. */
    ready: !amount && !price ? true : settled,
    discount: promo?.discount ?? 0,
    error: refused ? (q.error instanceof ApiError ? (q.error.fields?.promoCode ?? q.error.message) : 'common.somethingWrong') : typed ? 'errors.promoInvalid' : undefined,
    applied: !!code && !refused,
    apply: () => {
      const parsed = promoCodeField.safeParse(text);
      setTyped(!parsed.success);
      if (parsed.success) {
        if (parsed.data === code) void q.refetch();
        setCode(parsed.data);
      }
    },
    remove: () => {
      setCode(undefined);
      setText('');
    },
  };
}
export type PromoState = ReturnType<typeof usePromo>;
