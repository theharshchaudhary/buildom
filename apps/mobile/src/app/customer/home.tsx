import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { useQueryClient } from '@tanstack/react-query';
import { useBookings, useCategories, useProviders } from '../../lib/queries';
import { useRefreshContent } from '../../lib/content';
import { useLocation } from '../../lib/useLocation';
import { Banners } from '../../ui/Banners';
import { BookingCard } from '../../ui/BookingCard';
import { ListEmpty } from '../../ui/ListEmpty';
import { NotificationBell } from '../../ui/NotificationBell';
import { ProviderCardView } from '../../ui/ProviderCardView';
import { Card, Row, Text, colors, radius, shadows, spacing, themed, type IconName } from '../../ui';

const PROFESSIONALS = [
  { type: 'CONTRACTOR', icon: 'business-outline' },
  { type: 'ENGINEER', icon: 'calculator-outline' },
  { type: 'ARCHITECT', icon: 'easel-outline' },
] as const;

/** Customer home: Build / Fix / Manage, service categories, top-rated nearby, active bookings. */
export default function Home() {
  const { user } = useAuth();
  const { t, name } = useI18n();
  const { coords, status, request } = useLocation();
  const categories = useCategories();
  const top = useProviders({ sort: 'best', pageSize: 6, ...(coords ?? {}) });
  const active = useBookings('active');
  const firstName = user?.fullName.split(' ')[0] ?? '';
  const qc = useQueryClient();
  const refreshContent = useRefreshContent();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([qc.invalidateQueries(), refreshContent()]);
    setRefreshing(false);
  };
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* White status bar icons over the navy header, only while this tab is showing. */}
      {focused ? <StatusBar style="light" /> : null}
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}
      >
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
                <NotificationBell onDark />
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
            <EntryCard icon="business-outline" title={t('home.build')} hint={t('home.buildHint')} onPress={() => router.push({ pathname: '/post-job', params: { kind: 'build' } })} />
            <EntryCard icon="construct" title={t('home.fix')} hint={t('home.fixHint')} highlight onPress={() => router.push('/post-job')} />
            <EntryCard icon="clipboard-outline" title={t('home.manage')} hint={t('home.manageHint')} onPress={() => router.push('/projects')} />
          </Row>

          <Banners />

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

          {/* Contractors, engineers, architects */}
          <View style={{ gap: spacing.md }}>
            <Text variant="h2">{t('home.professionals')}</Text>
            <Row gap={spacing.md} style={{ alignItems: 'stretch' }}>
              {PROFESSIONALS.map((p) => (
                <Pressable key={p.type} style={styles.pro} accessibilityRole="button" onPress={() => router.push({ pathname: '/search', params: { type: p.type } })}>
                  <Ionicons name={p.icon} size={24} color={colors.primary} />
                  <Text variant="label" style={{ textAlign: 'center' }}>
                    {t(`home.${p.type}`)}
                  </Text>
                </Pressable>
              ))}
            </Row>
          </View>

          {/* Building materials */}
          <Pressable onPress={() => router.push('/materials')} accessibilityRole="button" style={styles.materials}>
            <View style={styles.catIcon}>
              <Ionicons name="cube-outline" size={24} color={colors.primary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="h3" color={colors.primary}>
                {t('shop.materials')}
              </Text>
              <Text variant="caption" color={colors.textMuted}>
                {t('shop.materialsHint')}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.primary} />
          </Pressable>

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
            {!top.data?.items.length ? <ListEmpty query={top} icon="people-outline" message={t('provider.noResults')} /> : null}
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
  onPress,
}: {
  icon: IconName;
  title: string;
  hint: string;
  highlight?: boolean;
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
    </Pressable>
  );
}

const styles = themed(() => StyleSheet.create({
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
    minHeight: 112,
    ...shadows.card,
  },
  pro: { flex: 1, alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg, paddingHorizontal: spacing.xs, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  materials: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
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
}));
