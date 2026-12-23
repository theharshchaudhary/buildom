import { useInfiniteQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { FlatList } from 'react-native';
import { api } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import type { Paged } from '../../lib/types';
import { ListEmpty } from '../../ui/ListEmpty';
import { Stars } from '../../ui/Stars';
import { Card, Row, Text, colors, spacing } from '../../ui';

interface Review {
  id: string;
  rating: number;
  comment: string | null;
  authorName: string;
  createdAt: string;
}

/** Every visible rating of a shop. */
export default function ShopReviews() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const q = useInfiniteQuery({
    queryKey: ['shop-reviews', id],
    queryFn: ({ pageParam }) => api<Paged<Review>>('GET', `/shops/${id}/reviews`, { query: { page: pageParam }, auth: false }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
  });
  return (
    <>
      <Stack.Screen options={{ title: t('shop.reviews') }} />
      <FlatList
        data={q.data?.pages.flatMap((p) => p.items) ?? []}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ padding: spacing.xl, gap: spacing.md, flexGrow: 1 }}
        onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && void q.fetchNextPage()}
        renderItem={({ item: r }) => (
          <Card style={{ gap: spacing.xs }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="bodyStrong">{r.authorName}</Text>
              <Stars value={r.rating} size={16} />
            </Row>
            {r.comment ? <Text>{r.comment}</Text> : null}
            <Text variant="caption" color={colors.textMuted}>
              {new Date(r.createdAt).toLocaleDateString(locale === 'ne' ? 'ne-NP' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
            </Text>
          </Card>
        )}
        ListEmptyComponent={<ListEmpty query={q} icon="star-outline" message={t('shop.noReviews')} />}
      />
    </>
  );
}
