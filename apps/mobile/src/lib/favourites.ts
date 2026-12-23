import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import { useAuth } from './auth';
import type { ProviderCard } from './types';

export interface SavedShop {
  id: string;
  name: string;
  city: string | null;
  isOpen: boolean;
  ratingAvg: number;
  ratingCount: number;
  products: number;
}
export interface Favourites {
  workers: ProviderCard[];
  shops: SavedShop[];
}
const KEY = ['favourites'];

/** Shops sell, they don't save. */
export const useCanSave = () => {
  const role = useAuth().user?.role;
  return role === 'CUSTOMER' || role === 'WORKER';
};

export function useFavourites() {
  const enabled = useCanSave();
  return useQuery({ queryKey: KEY, queryFn: () => api<Favourites>('GET', '/favourites'), enabled });
}

export function useToggleFavourite(kind: 'workers' | 'shops', id: string) {
  const qc = useQueryClient();
  const saved = !!useFavourites().data?.[kind].some((x) => x.id === id);
  const change = useMutation({
    mutationFn: (save: boolean) => api(save ? 'POST' : 'DELETE', `/favourites/${kind}/${id}`),
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  });
  // The heart changes at once and goes back if saving failed.
  const shown = change.isPending ? change.variables : saved;
  return { saved: shown, toggle: () => change.mutate(!shown) };
}
