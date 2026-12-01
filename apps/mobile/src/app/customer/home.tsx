import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useBookings, useCategories, useProviders } from '../../lib/queries';
import { useLocation } from '../../lib/useLocation';
import { BookingCard } from '../../ui/BookingCard';
import { ProviderCardView } from '../../ui/ProviderCardView';
import { Badge, Card, EmptyState, Row, Text, colors, radius, shadows, spacing, type IconName } from '../../ui';

/** Customer home: Build / Fix / Manage, service categories, top-rated nearby, active bookings. */
export default function Home() {
  const { user } = useAuth();
  const { t, name } = useI18n();
  const { coords, status, request } = useLocation();
  const categories = useCategories();
  const top = useProviders({ sort: 'best', pageSize: 6, ...(coords ?? {}) });
  const active = useBookings('active');
  const firstName = user?.fullName.split(' ')[0] ?? '';
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const notes = useQuery({ queryKey: ['notifications-bell'], queryFn: () => api<{ readAt: string | null }[]>('GET', '/me/notifications') });
  const unread = (notes.data ?? []).some((n) => !n.readAt);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* White status bar icons over the navy header, only while this tab is showing. */}
      {focused ? <StatusBar style="light" /> : null}
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxxl }}>
        {/* Header band */}
        <View style={styles.header}>
          <SafeAreaView edges={['top']}>
            <View style={{ padding: spacing.xl, gap: spacing.lg }}>
              <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <View style={{ gap: 2, flex: 1 }}>
                  <Text variant="h1" color={colors.textOnDark}>
                    {t('home.greeting', { name: firstName })}
                  </Text>
                  <Text color={colors.primarySoft}>{t('home.whereTo')}</Text>
                </View>
                <Pressable onPress={() => router.push('/notifications')} accessibilityRole="button" accessibilityLabel={t('profile.notifications')} hitSlop={8} style={styles.bell}>
                  <Ionicons name="notifications-outline" size={22} color={colors.textOnDark} />
                  {unread ? <View style={styles.dot} /> : null}
                </Pressable>
              </Row>
              <Pressable onPress={() => router.push('/search')} style={styles.search} accessibilityRole="search">
                <Ionicons name="search" size={18} color={colors.textMuted} />
                <Text color={colors.textSubtle}>{t('home.searchPlaceholder')}</Text>
              </Pressable>
            </View>
          </SafeAreaView>
        </View>

        <View style={{ paddingHorizontal: spacing.xl, gap: spacing.xxl, marginTop: -spacing.xxl }}>
          {/* Build / Fix / Manage */}
          <Row gap={spacing.md} style={{ alignItems: 'stretch' }}>
            <EntryCard icon="business-outline" title={t('home.build')} hint={t('home.buildHint')} soon={t('home.comingSoon')} />
            <EntryCard icon="construct" title={t('home.fix')} hint={t('home.fixHint')} highlight onPress={() => router.push('/post-job')} />
            <EntryCard icon="clipboard-outline" title={t('home.manage')} hint={t('home.manageHint')} soon={t('home.comingSoon')} />
          </Row>

          {/* Post a job */}
          <Pressable onPress={() => router.push('/post-job')} accessibilityRole="button" style={styles.postJob}>
            <View style={styles.postIcon}>
              <Ionicons name="megaphone" size={22} color={colors.onAccent} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="h3" color={colors.primary}>
                {t('home.postJob')}
              </Text>
              <Text variant="caption" color={colors.textMuted}>
                {t('home.postJobHint')}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.primary} />
          </Pressable>

          {/* Categories */}
          <View style={{ gap: spacing.md }}>
            <Text variant="h2">{t('home.categories')}</Text>
            <View style={styles.grid}>
              {(categories.data ?? []).map((c) => (
                <Pressable
                  key={c.id}
                  style={styles.cat}
                  onPress={() => router.push({ pathname: '/search', params: { categoryId: c.id } })}
                  accessibilityRole="button"
                >
                  <View style={styles.catIcon}>
                    <Ionicons name={c.icon as IconName} size={24} color={colors.primary} />
                  </View>
                  <Text variant="caption" style={{ textAlign: 'center' }} numberOfLines={2}>
                    {name(c)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Top rated */}
          <View style={{ gap: spacing.md }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="h2">{t('home.topRated')}</Text>
              <Pressable onPress={() => router.push('/search')}>
                <Text variant="label" color={colors.primary}>
                  {t('common.seeAll')}
                </Text>
              </Pressable>
            </Row>
            {status !== 'granted' ? (
              <Pressable onPress={request}>
                <Row style={styles.locationHint}>
                  <Ionicons name="location-outline" size={16} color={colors.primary} />
                  <Text variant="caption" color={colors.primary}>
                    {t('job.useCurrentLocation')}
                  </Text>
                </Row>
              </Pressable>
            ) : null}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md, paddingVertical: 4 }}>
              {(top.data?.items ?? []).map((p) => (
                <ProviderCardView key={p.id} p={p} compact />
              ))}
            </ScrollView>
            {top.data && top.data.items.length === 0 ? <EmptyState icon="people-outline" message={t('provider.noResults')} /> : null}
          </View>

          {/* Active bookings */}
          <View style={{ gap: spacing.md }}>
            <Text variant="h2">{t('home.activeBookings')}</Text>
            {(active.data ?? []).slice(0, 3).map((b) => (
              <BookingCard key={b.id} booking={b} viewer="CUSTOMER" />
            ))}
            {active.data?.length === 0 ? (
              <Card>
                <Text color={colors.textMuted}>{t('home.noActiveBookings')}</Text>
              </Card>
            ) : null}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function EntryCard({
  icon,
  title,
  hint,
  highlight,
  soon,
  onPress,
}: {
  icon: IconName;
  title: string;
  hint: string;
  highlight?: boolean;
  soon?: string;
  onPress?: () => void;
}) {
  const fg = highlight ? colors.onAccent : colors.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={[styles.entry, { backgroundColor: highlight ? colors.accent : colors.surface }]}
      accessibilityRole="button"
      accessibilityState={{ disabled: !onPress }}
    >
      <Ionicons name={icon} size={26} color={fg} />
      <Text variant="h3" color={fg}>
        {title}
      </Text>
      <Text variant="caption" color={highlight ? colors.onAccent : colors.textMuted} numberOfLines={2}>
        {hint}
      </Text>
      {soon ? (
        <View style={{ marginTop: 'auto' }}>
          <Badge label={soon} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: colors.primary,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
    paddingBottom: spacing.xxl,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    height: 48,
  },
  entry: {
    flex: 1,
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.lg,
    minHeight: 130,
    ...shadows.card,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.lg },
  cat: { width: '25%', alignItems: 'center', gap: spacing.xs, paddingHorizontal: 2 },
  catIcon: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bell: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 9, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent, borderWidth: 1.5, borderColor: colors.primary },
  postJob: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accent + '55',
  },
  postIcon: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  locationHint: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
});
