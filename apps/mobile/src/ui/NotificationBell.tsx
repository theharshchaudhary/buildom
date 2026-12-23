import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { LIVE_MS } from '../lib/queries';
import { colors } from './index';

/** Opens notifications; an orange dot means something is unread. */
export function NotificationBell({ onDark = false }: { onDark?: boolean }) {
  const { t } = useI18n();
  const notes = useQuery({
    queryKey: ['notifications-bell'],
    queryFn: () => api<{ readAt: string | null }[]>('GET', '/me/notifications'),
    refetchInterval: LIVE_MS,
  });
  const unread = (notes.data ?? []).some((n) => !n.readAt);
  return (
    <Pressable
      onPress={() => router.push('/notifications')}
      accessibilityRole="button"
      accessibilityLabel={t('profile.notifications')}
      hitSlop={8}
      style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: onDark ? 'rgba(255,255,255,0.12)' : colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}
    >
      <Ionicons name="notifications-outline" size={22} color={onDark ? colors.textOnDark : colors.primary} />
      {unread ? (
        <View style={{ position: 'absolute', top: 9, right: 10, width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent, borderWidth: 1.5, borderColor: onDark ? colors.primary : colors.surface }} />
      ) : null}
    </Pressable>
  );
}
