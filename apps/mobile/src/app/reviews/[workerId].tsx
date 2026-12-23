import { useInfiniteQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { FlatList, View } from 'react-native';
import { api } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { ListEmpty } from '../../ui/ListEmpty';
import { Card, Rating, Row, Text, colors, spacing } from '../../ui';

const SCORES = ['quality', 'timeliness', 'professionalism', 'communication', 'value'] as const;
type Review = { id: string; overall: number; comment: string | null; authorName: string; createdAt: string } & Record<(typeof SCORES)[number], number>;
const PAGE = 20;

/** Every visible review of a worker, with the five scores behind each one. */
export default function Reviews() {
  const { workerId } = useLocalSearchParams<{ workerId: string }>();
  const { t, locale } = useI18n();
  const q = useInfiniteQuery({
    queryKey: ['reviews', workerId],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api<{ total: number; items: Review[] }>('GET', `/providers/${workerId}/reviews`, { query: { page: pageParam }, auth: false }),
    getNextPageParam: (last, pages) => (pages.length * PAGE < last.total ? pages.length + 1 : undefined),
  });
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: t('provider.allReviews') }} />
      <FlatList
        data={q.data?.pages.flatMap((p) => p.items) ?? []}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ padding: spacing.xl, gap: spacing.md }}
        onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && void q.fetchNextPage()}
        renderItem={({ item: r }) => (
          <Card style={{ gap: spacing.sm }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <View>
                <Text variant="bodyStrong">{r.authorName}</Text>
                <Text variant="caption" color={colors.textMuted}>
                  {new Date(r.createdAt).toLocaleDateString(locale === 'ne' ? 'ne-NP' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                </Text>
              </View>
              <Rating value={r.overall} />
            </Row>
            {r.comment ? <Text>{r.comment}</Text> : null}
            <Row gap={spacing.md} style={{ flexWrap: 'wrap' }}>
              {SCORES.map((s) => (
                <Text key={s} variant="caption" color={colors.textMuted}>
                  {t(`review.${s}`)} {r[s]}/5
                </Text>
              ))}
            </Row>
          </Card>
        )}
        ListEmptyComponent={<ListEmpty query={q} icon="star-outline" message={t('provider.noReviews')} />}
      />
    </View>
  );
}
