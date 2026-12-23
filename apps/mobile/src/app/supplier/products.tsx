import { router } from 'expo-router';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useI18n } from '../../lib/i18n';
import { useMyShop } from '../../lib/queries';
import { ListEmpty } from '../../ui/ListEmpty';
import { ProductImage } from '../../ui/ProductImage';
import { ShopNotice } from '../../ui/ShopNotice';
import { Badge, Button, Text, colors, radius, shadows, spacing } from '../../ui';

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
        numColumns={2}
        columnWrapperStyle={{ gap: spacing.md }}
        renderItem={({ item: p }) => (
          <Pressable
            onPress={() => router.push({ pathname: '/product', params: { id: p.id } })}
            accessibilityRole="button"
            style={({ pressed }) => ({ flex: 1, maxWidth: '48.5%', backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm, opacity: pressed ? 0.85 : 1, ...shadows.card })}
          >
            <ProductImage url={p.imageUrl} category={p.category} size={104} wide />
            {p.hidden || !p.inStock ? (
              <View style={{ position: 'absolute', top: spacing.lg, left: spacing.lg }}>
                <Badge label={t(p.hidden ? 'shop.hidden' : 'shop.outOfStock')} tone={p.hidden ? 'danger' : 'warning'} />
              </View>
            ) : null}
            <Text variant="label" numberOfLines={2} style={{ flex: 1 }}>
              {p.name}
            </Text>
            <View>
              <Text variant="h3" color={colors.primary}>
                {npr(p.price)}
              </Text>
              <Text variant="caption" color={colors.textMuted}>
                {t('shop.perUnit', { unit: p.unit })}
              </Text>
            </View>
          </Pressable>
        )}
        ListEmptyComponent={<ListEmpty query={q} icon="pricetags-outline" message={t('shop.noOwnProducts')} />}
      />
    </SafeAreaView>
  );
}
