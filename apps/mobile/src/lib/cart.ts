import { useSyncExternalStore } from 'react';

/** What the buyer has picked, per shop: { shopId: { productId: quantity } }. Lives until the app closes. */
type Picked = Record<string, number>;
const NOTHING: Picked = {};
let carts: Record<string, Picked> = {};
const listeners = new Set<() => void>();

function save(next: typeof carts) {
  carts = next;
  listeners.forEach((l) => l());
}

export const setQuantity = (shopId: string, productId: string, quantity: number) => {
  const { [productId]: _old, ...rest } = carts[shopId] ?? NOTHING;
  save({ ...carts, [shopId]: quantity > 0 ? { ...rest, [productId]: quantity } : rest });
};
export const clearCart = (shopId: string) => save({ ...carts, [shopId]: NOTHING });
/** For sign-out: the next person on this phone starts empty. */
export const clearCarts = () => save({});

export const useCart = (shopId: string) =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => carts[shopId] ?? NOTHING,
    () => NOTHING,
  );
