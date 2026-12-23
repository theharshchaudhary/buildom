import { shopSchema, workerProfileSchema } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { Alert } from 'react-native';
import type { ZodTypeAny } from 'zod';
import { api } from './api';
import { useI18n } from './i18n';
import { useMyShop, useWorkerSelf } from './queries';

const orLeaveOut = <T>(v: T | null | undefined) => v ?? undefined;

/** Shows the change at once, saves the whole record, and puts it back if that fails. */
function useSave(key: string, path: string, schema: ZodTypeAny, form: Href) {
  const qc = useQueryClient();
  const { t } = useI18n();
  return async (record: object, change: object) => {
    const parsed = schema.safeParse({ ...record, ...change });
    // Something is still missing: they have to fill it in first.
    if (!parsed.success) return router.push(form);
    qc.setQueryData([key], (old: object | undefined) => (old ? { ...old, ...change } : old));
    try {
      await api('PUT', path, { body: parsed.data });
    } catch (e) {
      Alert.alert(t(e instanceof Error && e.message === 'common.offline' ? 'common.offline' : 'common.somethingWrong'));
    } finally {
      await qc.invalidateQueries({ queryKey: [key] });
    }
  };
}

/** A worker taking new work, or not. */
export function useAvailability() {
  const p = useWorkerSelf().data;
  const save = useSave('worker-self', '/worker/profile', workerProfileSchema, '/work-profile');
  return (isAvailable: boolean) =>
    p && void save({ ...p, bio: orLeaveOut(p.bio), hourlyRate: orLeaveOut(p.hourlyRate), city: orLeaveOut(p.city), baseLat: orLeaveOut(p.baseLat), baseLng: orLeaveOut(p.baseLng) }, { isAvailable });
}

/** A shop taking orders, or closed for now. */
export function useShopOpen() {
  const s = useMyShop().data;
  const save = useSave('my-shop', '/shop', shopSchema, '/shop-profile');
  return (isOpen: boolean) =>
    s && void save({ ...s, about: orLeaveOut(s.about), panNo: orLeaveOut(s.panNo), city: orLeaveOut(s.city), addressText: orLeaveOut(s.addressText), lat: orLeaveOut(s.lat), lng: orLeaveOut(s.lng) }, { isOpen });
}
