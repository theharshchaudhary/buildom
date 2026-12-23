import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { useFavourites, type SavedShop } from '../lib/favourites';
import { useI18n } from '../lib/i18n';
import type { ProviderCard } from '../lib/types';
import { Chip } from '../ui/Chip';
import { HeartButton } from '../ui/HeartButton';
import { ListEmpty } from '../ui/ListEmpty';
import { ProviderCardView } from '../ui/ProviderCardView';
import { Badge, Button, Card, Rating, Row, Text, colors, spacing } from '../ui';

type Item = { kind: 'workers'; worker: ProviderCard } | { kind: 'shops'; shop: SavedShop };

/** Workers and shops this person saved with the heart. */
export default function Saved() {
  const { t } = useI18n();
  const q = useFavourites();
  // Only customers book workers.
  const books = useAuth().user?.role === 'CUSTOMER';
  const [kind, setKind] = useState<'workers' | 'shops'>(books ? 'workers' : 'shops');
  const items: Item[] = kind === 'workers' ? (q.data?.workers ?? []).map((worker) => ({ kind: 'workers', worker })) : (q.data?.shops ?? []).map((shop) => ({ kind: 'shops', shop }));
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: t('saved.title') }} />
      <FlatList
        data={items}
        keyExtractor={(i) => (i.kind === 'workers' ? i.worker.id : i.shop.id)}
        contentContainerStyle={{ padding: spacing.xl, gap: spacing.md, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={colors.primary} />}
        ListHeaderComponent={
          books ? <Row gap={spacing.sm}>
            <Chip icon="people-outline" label={t('saved.workers')} selected={kind === 'workers'} onPress={() => setKind('workers')} />
            <Chip icon="storefront-outline" label={t('saved.shops')} selected={kind === 'shops'} onPress={() => setKind('shops')} />
          </Row> : undefined
        }
        renderItem={({ item }) => (item.kind === 'workers' ? <SavedWorker p={item.worker} /> : <SavedShopCard s={item.shop} />)}
        ListEmptyComponent={<ListEmpty query={q} icon="heart-outline" message={t(kind === 'workers' ? 'saved.emptyWorkers' : 'saved.emptyShops')} />}
      />
    </View>
  );
}

function SavedWorker({ p }: { p: ProviderCard }) {
  const { t } = useI18n();
  return (
    <View style={{ gap: spacing.sm }}>
      <ProviderCardView p={p} />
      <Row gap={spacing.sm}>
        <Button title={t('provider.requestBooking')} kind="outline" icon="calendar-outline" style={{ flex: 1 }} disabled={!p.isAvailable} onPress={() => router.push({ pathname: '/book/[workerId]', params: { workerId: p.id } })} />
        <HeartButton kind="workers" id={p.id} />
      </Row>
    </View>
  );
}

function SavedShopCard({ s }: { s: SavedShop }) {
  const { t } = useI18n();
  return (
    <Row gap={spacing.sm}>
      <View style={{ flex: 1 }}>
        <Card onPress={s.isOpen ? () => router.push({ pathname: '/shop/[id]', params: { id: s.id } }) : undefined} style={{ gap: 2 }}>
          <Text variant="h3">{s.name}</Text>
          {s.city ? <Text color={colors.textMuted}>{s.city}</Text> : null}
          {s.ratingCount ? <Rating value={s.ratingAvg} count={s.ratingCount} /> : null}
          {!s.isOpen ? <Badge label={t('saved.closed')} tone="neutral" /> : null}
        </Card>
      </View>
      <HeartButton kind="shops" id={s.id} />
    </Row>
  );
}
