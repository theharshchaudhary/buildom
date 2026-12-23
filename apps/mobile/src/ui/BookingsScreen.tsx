import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useI18n } from '../lib/i18n';
import { useBookings } from '../lib/queries';
import { BookingCard } from './BookingCard';
import { ListEmpty } from './ListEmpty';
import { Steps } from './Steps';
import { Button, Row, Text, colors, radius, spacing } from './index';

/** Upcoming / past bookings list, shared by the customer and worker tabs. */
export function BookingsScreen({ viewer }: { viewer: 'CUSTOMER' | 'WORKER' }) {
  const { t } = useI18n();
  const [scope, setScope] = useState<'active' | 'past'>('active');
  const q = useBookings(scope);
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ padding: spacing.xl, paddingBottom: spacing.md, gap: spacing.md }}>
        <Text variant="h1" color={colors.primary}>
          {t('tabs.bookings')}
        </Text>
        <Row gap={spacing.sm}>
          {(['active', 'past'] as const).map((s) => (
            <Pressable
              key={s}
              onPress={() => setScope(s)}
              accessibilityRole="tab"
              accessibilityState={{ selected: scope === s }}
              style={{
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.sm,
                borderRadius: radius.pill,
                backgroundColor: scope === s ? colors.primary : colors.surface,
                borderWidth: 1,
                borderColor: scope === s ? colors.primary : colors.border,
              }}
            >
              <Text variant="label" color={scope === s ? colors.onPrimary : colors.textMuted}>
                {t(s === 'active' ? 'booking.upcoming' : 'booking.past')}
              </Text>
            </Pressable>
          ))}
        </Row>
      </View>
      <FlatList
        data={q.data ?? []}
        keyExtractor={(b) => b.id}
        renderItem={({ item }) => <BookingCard booking={item} viewer={viewer} />}
        contentContainerStyle={{ padding: spacing.xl, paddingTop: 0, gap: spacing.md }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={colors.primary} />}
        ListEmptyComponent={
          <ListEmpty query={q} icon="calendar-outline" message={t('booking.empty')}>
            {viewer === 'CUSTOMER' ? (
              <View style={{ gap: spacing.lg }}>
                <Button title={t('booking.findWorker')} kind="accent" icon="search" onPress={() => router.push('/search')} />
                <Steps of="bookings" />
              </View>
            ) : null}
          </ListEmpty>
        }
      />
    </SafeAreaView>
  );
}
