import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/auth';
import { useRefreshContent } from '../../lib/content';
import { useGo } from '../../lib/guest';
import { useI18n } from '../../lib/i18n';
import { useBookings, useCategories, useProducts, useProviders } from '../../lib/queries';
import { useLocation } from '../../lib/useLocation';
import { usePlace } from '../../lib/usePlace';
import { Hero } from '../../ui/Hero';
import { HouseEstimator } from '../../ui/HouseEstimator';
import { ListEmpty } from '../../ui/ListEmpty';
import { NotificationBell } from '../../ui/NotificationBell';
import { ProductImage } from '../../ui/ProductImage';
import { ProviderCardView } from '../../ui/ProviderCardView';
import { ServiceIcon } from '../../ui/ServiceIcon';
import { statusTone } from '../../ui/BookingCard';
import { Badge, Logo, Row, Text, colors, radius, shadows, spacing, themed } from '../../ui';

const PROFESSIONALS = [
  { type: 'CONTRACTOR', icon: 'business-outline' },
  { type: 'ENGINEER', icon: 'calculator-outline' },
  { type: 'ARCHITECT', icon: 'easel-outline' },
] as const;
const PROMISES = [
  { key: 'checked', icon: 'shield-checkmark-outline' },
  { key: 'price', icon: 'pricetag-outline' },
  { key: 'reviews', icon: 'star-outline' },
  { key: 'help', icon: 'headset-outline' },
] as const;
/** Two rows of four, with "More" as the last one when there are others. */
const TILES = 8;

/** Customer home, also what people see before they have an account. */
export default function Home() {
  const { user } = useAuth();
  const { t, name, npr } = useI18n();
  const go = useGo();
  const { coords, status, request } = useLocation();
  const place = usePlace(coords);
  const categories = useCategories().data ?? [];
  const top = useProviders({ sort: 'best', pageSize: 6, ...(coords ?? {}) });
  // Nobody close by: show the best ones anywhere rather than an empty row.
  const anywhere = useProviders({ sort: 'best', pageSize: 6 });
  const nearby = !!top.data?.items.length;
  const workers = (nearby ? top.data?.items : anywhere.data?.items) ?? [];
  const materials = (useProducts({ sort: 'new', ...(coords ?? {}) }).data?.pages[0]?.items ?? []).slice(0, 8);
  const booking = (useBookings('active', !!user).data ?? [])[0];
  const qc = useQueryClient();
  const refreshContent = useRefreshContent();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([qc.invalidateQueries(), refreshContent()]);
    setRefreshing(false);
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScrollView
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={{ paddingBottom: spacing.xxxl, gap: spacing.xxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}
      >
        <View style={styles.top}>
          <Row gap={spacing.md}>
            {user ? null : <Logo size={46} />}
            <View style={{ flex: 1 }}>
              <Text variant="h2" color={colors.primary} numberOfLines={1}>
                {user ? t('home.greeting', { name: user.fullName.split(' ')[0] }) : t('home.greetingGuest')}
              </Text>
              <Pressable onPress={() => void request()} disabled={!!coords} hitSlop={8} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' }}>
                <Ionicons name="location" size={14} color={colors.accent} />
                <Text variant="caption" color={colors.textMuted} numberOfLines={1}>
                  {coords ? (place ?? t('home.nearYou')) : t(status === 'denied' ? 'home.locationOff' : 'home.setLocation')}
                </Text>
              </Pressable>
            </View>
            {user ? (
              <NotificationBell />
            ) : (
              <Pressable onPress={() => router.push('/login')} accessibilityRole="button" style={({ pressed }) => ({ height: 42, paddingHorizontal: spacing.lg, borderRadius: 21, justifyContent: 'center', backgroundColor: pressed ? colors.border : colors.primarySoft })}>
                <Text variant="label" color={colors.primary}>
                  {t('auth.login')}
                </Text>
              </Pressable>
            )}
          </Row>
          <Pressable onPress={() => router.push('/search')} style={styles.search} accessibilityRole="search">
            <Ionicons name="search" size={20} color={colors.primary} />
            <Text color={colors.textMuted} style={{ flex: 1 }}>
              {t('home.searchPlaceholder')}
            </Text>
          </Pressable>
          {booking ? (
            <Pressable onPress={() => router.push({ pathname: '/booking/[id]', params: { id: booking.id } })} accessibilityRole="button" style={styles.booking}>
              <ServiceIcon name={booking.job.category.icon} size={24} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong" numberOfLines={1}>
                  {booking.job.title}
                </Text>
                <Text variant="caption" color={colors.textMuted} numberOfLines={1}>
                  {booking.worker.user.fullName}
                </Text>
              </View>
              <Badge label={t(`booking.status.${booking.status}`)} tone={statusTone[booking.status]} />
              <Ionicons name="chevron-forward" size={18} color={colors.textSubtle} />
            </Pressable>
          ) : null}
          <Hero />
        </View>

        <Section title={t('home.categories')} onAll={() => router.push('/search')}>
          <View style={styles.grid}>
            {categories.slice(0, categories.length > TILES ? TILES - 1 : TILES).map((c) => (
              <Tile key={c.id} icon={c.icon} label={name(c)} onPress={() => router.push({ pathname: '/search', params: { categoryId: c.id } })} />
            ))}
            {categories.length > TILES ? <Tile icon="apps-outline" label={t('home.more')} onPress={() => router.push('/search')} /> : null}
          </View>
        </Section>

        <Section title={t(coords && nearby ? 'home.topRated' : 'home.topRatedAll')} onAll={() => router.push('/search')} wide>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
            {workers.map((p) => (
              <ProviderCardView key={p.id} p={p} compact />
            ))}
          </ScrollView>
          {!workers.length ? <ListEmpty query={anywhere} icon="people-outline" message={t('provider.noResults')} /> : null}
        </Section>

        <View style={{ paddingHorizontal: spacing.xl }}>
          <HouseEstimator />
        </View>

        <Pressable onPress={() => go('/post-job')} accessibilityRole="button" style={styles.post}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="h2" color={colors.onAccent}>
              {t('home.askAll')}
            </Text>
            <Text color={colors.onAccent}>{t('home.postJobHint')}</Text>
          </View>
          <View style={styles.postIcon}>
            <Ionicons name="megaphone" size={24} color={colors.accent} />
          </View>
        </Pressable>

        {materials.length ? (
          <Section title={t('shop.materials')} onAll={() => router.push('/materials')} wide>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
              {materials.map((m) => (
                <Pressable key={m.id} onPress={() => router.push({ pathname: '/shop/[id]', params: { id: m.shop.id, productId: m.id } })} accessibilityRole="button" style={styles.product}>
                  <ProductImage url={m.imageUrl} category={m.category} size={76} />
                  <Text variant="label" numberOfLines={2} style={{ height: 36 }}>
                    {m.name}
                  </Text>
                  <View>
                    <Text variant="h3" color={colors.primary}>
                      {npr(m.price)}
                    </Text>
                    <Text variant="caption" color={colors.textMuted}>
                      {t('shop.perUnit', { unit: m.unit })}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </Section>
        ) : null}

        <Section title={t('home.professionals')}>
          <Row gap={spacing.md} style={{ alignItems: 'stretch' }}>
            {PROFESSIONALS.map((p) => (
              <Pressable key={p.type} style={styles.pro} accessibilityRole="button" onPress={() => router.push({ pathname: '/search', params: { type: p.type } })}>
                <ServiceIcon name={p.icon} />
                <Text variant="label" style={{ textAlign: 'center' }}>
                  {t(`home.${p.type}`)}
                </Text>
              </Pressable>
            ))}
          </Row>
        </Section>

        <View style={styles.promises}>
          {PROMISES.map((p) => (
            <Row key={p.key} gap={spacing.md} style={{ width: '47%', alignItems: 'flex-start' }}>
              <Ionicons name={p.icon} size={22} color={colors.primary} />
              <Text variant="label" style={{ flex: 1 }}>
                {t(`home.promise.${p.key}`)}
              </Text>
            </Row>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** `wide` content runs to the edge of the screen. */
function Section({ title, onAll, wide, children }: { title: string; onAll?: () => void; wide?: boolean; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <View style={{ gap: spacing.md, paddingHorizontal: wide ? 0 : spacing.xl }}>
      <Row style={{ justifyContent: 'space-between', paddingHorizontal: wide ? spacing.xl : 0 }}>
        <Text variant="h2" style={{ flex: 1 }}>
          {title}
        </Text>
        {onAll ? (
          <Pressable onPress={onAll} hitSlop={10} accessibilityRole="button" accessibilityLabel={`${t('common.seeAll')}, ${title}`}>
            <Text variant="label" color={colors.accentText}>
              {t('common.seeAll')}
            </Text>
          </Pressable>
        ) : null}
      </Row>
      {children}
    </View>
  );
}

function Tile({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.tile, pressed ? { backgroundColor: colors.primarySoft } : null]}>
      <ServiceIcon name={icon} />
      <Text variant="caption" numberOfLines={2} style={{ textAlign: 'center', fontFamily: 'Poppins_500Medium', fontSize: 11, lineHeight: 15 }}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = themed(() => StyleSheet.create({
  top: { backgroundColor: colors.surface, paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.lg, gap: spacing.lg, borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl },
  search: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surfaceMuted, borderRadius: radius.lg, paddingHorizontal: spacing.lg, height: 52 },
  booking: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1.5, borderColor: colors.primary, borderRadius: radius.lg, padding: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.md },
  tile: { width: '23%', minHeight: 92, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: 3, paddingVertical: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface },
  rail: { gap: spacing.md, paddingHorizontal: spacing.xl, paddingBottom: spacing.sm },
  post: { marginHorizontal: spacing.xl, flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.xl, borderRadius: radius.xl, backgroundColor: colors.primary },
  postIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  product: { width: 136, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm, ...shadows.card },
  pro: { flex: 1, alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg, paddingHorizontal: spacing.xs, borderRadius: radius.lg, backgroundColor: colors.surface },
  promises: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.lg, marginHorizontal: spacing.xl, paddingTop: spacing.xl, borderTopWidth: 1, borderTopColor: colors.border },
}));
