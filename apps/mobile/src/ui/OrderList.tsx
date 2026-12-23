import { useState, type ReactNode } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useI18n } from '../lib/i18n';
import { useOrders } from '../lib/queries';
import { Chip } from './Chip';
import { ListEmpty } from './ListEmpty';
import { OrderCard } from './OrderCard';
import { Row, colors, spacing } from './index';

/** Material orders, active or past, for the buyer or the shop. */
export function OrderList({ forShop, header }: { forShop?: boolean; header?: ReactNode }) {
  const { t } = useI18n();
  const [scope, setScope] = useState<'active' | 'past'>('active');
  const q = useOrders(scope);
  return (
    <FlatList
      data={q.data ?? []}
      keyExtractor={(o) => o.id}
      renderItem={({ item }) => <OrderCard order={item} forShop={forShop} />}
      contentContainerStyle={{ padding: spacing.xl, gap: spacing.md, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={colors.primary} />}
      ListHeaderComponent={
        <View style={{ gap: spacing.lg }}>
          {header}
          <Row gap={spacing.sm}>
            <Chip label={t('shop.active')} selected={scope === 'active'} onPress={() => setScope('active')} />
            <Chip label={t('shop.past')} selected={scope === 'past'} onPress={() => setScope('past')} />
          </Row>
        </View>
      }
      ListEmptyComponent={<ListEmpty query={q} icon="cube-outline" message={t(forShop ? 'shop.noShopOrders' : 'shop.noOrders')} />}
    />
  );
}
