import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useGo } from '../../lib/guest';
import { ActivityIndicator, FlatList, Pressable, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { setQuantity, useCart } from '../../lib/cart';
import { useI18n } from '../../lib/i18n';
import { useShop } from '../../lib/queries';
import type { Product } from '../../lib/types';
import { HeartButton } from '../../ui/HeartButton';
import { ListEmpty } from '../../ui/ListEmpty';
import { ProductImage } from '../../ui/ProductImage';
import { Button, Card, Rating, Row, Text, colors, radius, spacing, typography } from '../../ui';

/** One shop: pick quantities, then review the order. */
export default function ShopScreen() {
  const { id, productId, projectId } = useLocalSearchParams<{ id: string; productId?: string; projectId?: string }>();
  const { t, npr } = useI18n();
  const q = useShop(id);
  const cart = useCart(id);
  const go = useGo();
  const shop = q.data;
  if (!shop) {
    return (
      <>
        <Stack.Screen options={{ title: t('shop.shop') }} />
        {q.isLoading ? <ActivityIndicator style={{ marginTop: spacing.huge }} color={colors.primary} /> : <ListEmpty query={q} icon="storefront-outline" message={t('errors.shopClosed')} />}
      </>
    );
  }
  // The product the buyer tapped comes first.
  const products = [...shop.products].sort((a, b) => Number(b.id === productId) - Number(a.id === productId));
  const total = shop.products.reduce((s, p) => s + (p.inStock ? p.price * (cart[p.id] ?? 0) : 0), 0);

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: shop.name, headerRight: () => <HeartButton kind="shops" id={shop.id} /> }} />
      <FlatList
        data={products}
        keyExtractor={(p) => p.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: spacing.xl, gap: spacing.md }}
        ListHeaderComponent={
          <Card style={{ gap: spacing.xs }}>
            <Text>{[shop.addressText, shop.city].filter(Boolean).join(', ')}</Text>
            {shop.ratingCount ? (
              <Pressable onPress={() => router.push({ pathname: '/shop-reviews/[id]', params: { id: shop.id } })} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('shop.reviews')} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Rating value={shop.ratingAvg ?? 0} count={shop.ratingCount} />
                <Text variant="label" color={colors.primary}>
                  {t('shop.reviews')}
                </Text>
              </Pressable>
            ) : null}
            {shop.about ? <Text color={colors.textMuted}>{shop.about}</Text> : null}
            <Text color={colors.textMuted}>
              {t('shop.deliversWithin', { km: shop.deliveryKm })}. {t('shop.delivery')}: {shop.deliveryFee ? npr(shop.deliveryFee) : t('shop.free')}
            </Text>
            {shop.deliveryFee && shop.freeDeliveryFrom ? <Text color={colors.successText}>{t('shop.freeFrom', { amount: npr(shop.freeDeliveryFrom) })}</Text> : null}
          </Card>
        }
        renderItem={({ item }) => <ProductRow shopId={shop.id} p={item} quantity={cart[item.id] ?? 0} />}
        ListEmptyComponent={<ListEmpty query={q} icon="cube-outline" message={t('shop.noProducts')} />}
      />
      {total > 0 ? (
        <View style={{ padding: spacing.lg, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border }}>
          <Button
            title={t('shop.viewOrder', { amount: npr(total) })}
            kind="accent"
            onPress={() => go({ pathname: '/checkout/[shopId]', params: { shopId: shop.id, ...(projectId ? { projectId } : {}) } })}
          />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function ProductRow({ shopId, p, quantity }: { shopId: string; p: Product; quantity: number }) {
  const { t, npr } = useI18n();
  const set = (n: number) => setQuantity(shopId, p.id, n);
  return (
    <Card style={{ gap: spacing.md }}>
      <Row gap={spacing.md} style={{ alignItems: 'flex-start' }}>
        <ProductImage url={p.imageUrl} category={p.category} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong">{p.name}</Text>
          {p.description ? (
            <Text variant="caption" color={colors.textMuted}>
              {p.description}
            </Text>
          ) : null}
          <Text>
            <Text variant="h3" color={colors.primary}>
              {npr(p.price)}
            </Text>
            <Text variant="caption" color={colors.textMuted}>{` ${t('shop.perUnit', { unit: p.unit })}`}</Text>
          </Text>
          {p.minQuantity > 1 ? (
            <Text variant="caption" color={colors.textMuted}>
              {t('shop.minimum', { count: `${p.minQuantity} ${p.unit}` })}
            </Text>
          ) : null}
        </View>
      </Row>
      {!p.inStock ? (
        <Text variant="label" color={colors.textSubtle}>
          {t('shop.outOfStock')}
        </Text>
      ) : quantity === 0 ? (
        <Button title={t('shop.add')} kind="outline" icon="add" onPress={() => set(p.minQuantity)} />
      ) : (
        <Row gap={spacing.md} style={{ justifyContent: 'space-between' }}>
          <Row gap={spacing.sm}>
            <Step icon="remove" label={t('shop.less')} onPress={() => set(quantity <= p.minQuantity ? 0 : quantity - 1)} />
            <TextInput
              value={String(quantity)}
              onChangeText={(v) => set(Math.min(100_000, Number(v.replace(/\D/g, '')) || 1))}
              onBlur={() => quantity < p.minQuantity && set(p.minQuantity)}
              keyboardType="number-pad"
              selectTextOnFocus
              accessibilityLabel={t('shop.quantityOf', { name: p.name })}
              style={{ ...typography.bodyStrong, color: colors.text, width: 72, height: 44, textAlign: 'center', borderWidth: 1.5, borderColor: colors.border, borderRadius: radius.md, padding: 0 }}
            />
            <Step icon="add" label={t('shop.more')} onPress={() => set(quantity + 1)} />
          </Row>
          <Text variant="bodyStrong">{npr(p.price * quantity)}</Text>
        </Row>
      )}
    </Card>
  );
}

function Step({ icon, label, onPress }: { icon: 'add' | 'remove'; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.border : colors.primarySoft })}
    >
      <Ionicons name={icon} size={20} color={colors.primary} />
    </Pressable>
  );
}
