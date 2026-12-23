import { router } from 'expo-router';
import { FlatList, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useI18n } from '../../lib/i18n';
import { useMyShop } from '../../lib/queries';
import { ListEmpty } from '../../ui/ListEmpty';
import { ProductImage } from '../../ui/ProductImage';
import { ShopNotice } from '../../ui/ShopNotice';
import { Badge, Button, Card, Row, Text, colors, spacing } from '../../ui';

export default function SupplierProducts() {
  const { t, npr } = useI18n();
  const q = useMyShop();
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        data={q.data?.products ?? []}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: spacing.xl, gap: spacing.md, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={colors.primary} />}
        ListHeaderComponent={
          <View style={{ gap: spacing.md }}>
            <Text variant="h1" color={colors.primary}>
              {t('tabs.products')}
            </Text>
            <ShopNotice />
            <Button title={t('shop.addProduct')} kind="accent" icon="add-circle-outline" onPress={() => router.push('/product')} />
          </View>
        }
        renderItem={({ item: p }) => (
          <Card onPress={() => router.push({ pathname: '/product', params: { id: p.id } })}>
            <Row gap={spacing.md}>
              <ProductImage url={p.imageUrl} category={p.category} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyStrong" numberOfLines={2}>
                  {p.name}
                </Text>
                <Text color={colors.textMuted}>
                  {npr(p.price)} {t('shop.perUnit', { unit: p.unit })}
                </Text>
                {p.hidden ? <Badge label={t('shop.hidden')} tone="danger" /> : !p.inStock ? <Badge label={t('shop.outOfStock')} tone="warning" /> : null}
              </View>
            </Row>
          </Card>
        )}
        ListEmptyComponent={<ListEmpty query={q} icon="pricetags-outline" message={t('shop.noOwnProducts')} />}
      />
    </SafeAreaView>
  );
}
