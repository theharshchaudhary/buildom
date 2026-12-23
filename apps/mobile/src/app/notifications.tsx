import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { ListEmpty } from '../ui/ListEmpty';
import { Text, colors, radius, spacing, type IconName } from '../ui';

interface Notification {
  id: string;
  event: string;
  titleKey: string;
  bodyKey: string;
  params: Record<string, string | number> | null;
  entityType: string | null;
  entityId: string | null;
  readAt: string | null;
  createdAt: string;
}

const ICON: Record<string, IconName> = {
  Booking: 'calendar-outline',
  Chat: 'chatbubble-ellipses-outline',
  Job: 'briefcase-outline',
  Order: 'cube-outline',
  Shop: 'storefront-outline',
  WorkerProfile: 'shield-checkmark-outline',
  Complaint: 'chatbox-ellipses-outline',
};

function target(n: Notification): Href | null {
  if (!n.entityId) return null;
  if (n.entityType === 'Booking') return { pathname: '/booking/[id]', params: { id: n.entityId } };
  if (n.entityType === 'Chat') return { pathname: '/chat/[bookingId]', params: { bookingId: n.entityId } };
  if (n.entityType === 'Job') return { pathname: '/job/[id]', params: { id: n.entityId } };
  if (n.entityType === 'Order') return { pathname: '/orders/[id]', params: { id: n.entityId } };
  if (n.entityType === 'Shop') return '/shop-profile';
  if (n.entityType === 'WorkerProfile') return '/verification';
  if (n.entityType === 'Complaint') return '/support';
  return null;
}

/** In-app notifications. Push delivery comes later; these are the same events. */
export default function Notifications() {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['notifications'], queryFn: () => api<Notification[]>('GET', '/me/notifications') });

  // Show this visit's unread dots, but clear them on the server (and the home bell) right away.
  const hasUnread = (q.data ?? []).some((n) => !n.readAt);
  useEffect(() => {
    if (!hasUnread) return;
    void api('POST', '/me/notifications/read-all').then(() =>
      qc.setQueryData<{ readAt: string | null }[]>(['notifications-bell'], (old) => old?.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() }))),
    );
  }, [hasUnread, qc]);

  const open = async (n: Notification) => {
    if (!n.readAt) {
      void api('POST', `/me/notifications/${n.id}/read`).then(() => qc.invalidateQueries({ queryKey: ['notifications'] }));
    }
    const href = target(n);
    if (href) router.push(href);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: t('profile.notifications') }} />
      <FlatList
        data={q.data ?? []}
        keyExtractor={(n) => n.id}
        contentContainerStyle={{ padding: spacing.xl, gap: spacing.sm, flexGrow: 1 }}
        renderItem={({ item: n }) => {
          const params = (n.params ?? {}) as Record<string, string | number>;
          return (
            <Pressable
              onPress={() => open(n)}
              style={({ pressed }) => ({
                flexDirection: 'row',
                gap: spacing.md,
                padding: spacing.lg,
                borderRadius: radius.lg,
                backgroundColor: pressed ? colors.surfaceMuted : n.readAt ? colors.surface : colors.primarySoft,
              })}
            >
              <Ionicons name={ICON[n.entityType ?? ''] ?? 'notifications-outline'} size={22} color={colors.primary} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyStrong">{t(n.titleKey, params)}</Text>
                <Text variant="caption" color={colors.textMuted}>
                  {t(n.bodyKey, params)}
                </Text>
                <Text variant="caption" color={colors.textSubtle}>
                  {new Date(n.createdAt).toLocaleString(locale === 'ne' ? 'ne-NP' : 'en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                </Text>
              </View>
              {!n.readAt ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent, marginTop: 6 }} /> : null}
            </Pressable>
          );
        }}
        ListEmptyComponent={<ListEmpty query={q} icon="notifications-off-outline" message={t('profile.noNotifications')} />}
      />
    </View>
  );
}
