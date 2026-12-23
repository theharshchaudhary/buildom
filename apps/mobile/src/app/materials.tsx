import { PRODUCT_CATEGORIES, type ProductCategory } from '@buildom/shared';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, View } from 'react-native';
import { useI18n } from '../lib/i18n';
import { useProducts } from '../lib/queries';
import { useLocation } from '../lib/useLocation';
import { Chip } from '../ui/Chip';
import { ListEmpty } from '../ui/ListEmpty';
import { PRODUCT_ICON, ProductImage } from '../ui/ProductImage';
import { Card, Rating, Row, Text, TextField, colors, spacing } from '../ui';

/** Building materials from every approved shop. Tapping one opens its shop, where the order is made. */
export default function Materials() {
  const params = useLocalSearchParams<{ projectId?: string }>();
  const { t, npr } = useI18n();
  const { coords } = useLocation();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState<ProductCategory>();
  const [cheapest, setCheapest] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 350);
    return () => clearTimeout(id);
  }, [text]);
  const list = useProducts({ q: q || undefined, category, sort: cheapest ? 'price' : 'new', ...(coords ?? {}) });

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: t('shop.materials') }} />
      <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
        <View style={{ paddingHorizontal: spacing.xl }}>
          <TextField value={text} onChangeText={setText} placeholder={t('shop.searchPlaceholder')} returnKeyType="search" />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.xl }}>
          <Chip label={t('shop.lowestPrice')} icon="arrow-down" selected={cheapest} onPress={() => setCheapest((v) => !v)} />
          {PRODUCT_CATEGORIES.map((c) => (
            <Chip key={c} label={t(`shop.category.${c}`)} icon={PRODUCT_ICON[c]} selected={category === c} onPress={() => setCategory(category === c ? undefined : c)} />
          ))}
        </ScrollView>
      </View>
      <FlatList
        data={list.data?.pages.flatMap((p) => p.items) ?? []}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: spacing.xl, paddingTop: spacing.sm, gap: spacing.md, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={list.isRefetching && !list.isFetchingNextPage} onRefresh={() => void list.refetch()} tintColor={colors.primary} />}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
        }}
        ListFooterComponent={list.isLoading || list.isFetchingNextPage ? <ActivityIndicator color={colors.primary} /> : undefined}
        renderItem={({ item: p }) => (
          <Card onPress={() => router.push({ pathname: '/shop/[id]', params: { id: p.shop.id, productId: p.id, ...(params.projectId ? { projectId: params.projectId } : {}) } })}>
            <Row gap={spacing.md}>
              <ProductImage url={p.imageUrl} category={p.category} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyStrong" numberOfLines={2}>
                  {p.name}
                </Text>
                <Text>
                  <Text variant="h3" color={colors.primary}>
                    {npr(p.price)}
                  </Text>
                  <Text variant="caption" color={colors.textMuted}>{` ${t('shop.perUnit', { unit: p.unit })}`}</Text>
                </Text>
                <Text variant="caption" color={colors.textMuted} numberOfLines={1}>
                  {[p.shop.name, p.shop.city, p.distanceKm !== null ? t('common.km', { value: p.distanceKm }) : null].filter(Boolean).join(' · ')}
                </Text>
                {p.shop.ratingCount ? <Rating value={p.shop.ratingAvg ?? 0} count={p.shop.ratingCount} /> : null}
                {p.delivers === false ? (
                  <Text variant="caption" color={colors.warningText}>
                    {t('shop.tooFar')}
                  </Text>
                ) : null}
              </View>
            </Row>
          </Card>
        )}
        ListEmptyComponent={<ListEmpty query={list} icon="cube-outline" message={t('shop.noProducts')} />}
      />
    </View>
  );
}
