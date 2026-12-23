import { Stack, router } from 'expo-router';
import { FlatList, View } from 'react-native';
import { useI18n } from '../lib/i18n';
import { useMyQuotes } from '../lib/queries';
import { ListEmpty } from '../ui/ListEmpty';
import { Badge, Card, Row, Text, colors, spacing } from '../ui';

/** Worker's sent quotes and where each one stands. */
export default function MyQuotes() {
  const { t, npr, name } = useI18n();
  const q = useMyQuotes();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: t('worker.myQuotes') }} />
      <FlatList
        data={q.data ?? []}
        keyExtractor={(x) => x.id}
        contentContainerStyle={{ padding: spacing.xl, gap: spacing.md, flexGrow: 1 }}
        renderItem={({ item }) => (
          <Card onPress={() => router.push({ pathname: '/job/[id]', params: { id: item.job.id } })}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="h3" numberOfLines={1}>
                  {item.job.title}
                </Text>
                <Text variant="caption" color={colors.textMuted}>
                  {name(item.job.category)}
                </Text>
              </View>
              <Text variant="h3" color={colors.primary}>
                {npr(item.amount)}
              </Text>
            </Row>
            <View style={{ marginTop: spacing.sm }}>
              <Badge
                label={t(`worker.quoteStatus.${item.status}`)}
                tone={item.status === 'ACCEPTED' ? 'success' : item.status === 'SUBMITTED' ? 'warning' : 'neutral'}
              />
              {item.status === 'SUBMITTED' && item.counterAmount ? (
                <Text color={colors.warningText} style={{ marginTop: spacing.sm }}>
                  {t('money.customerSuggests', { amount: npr(item.counterAmount) })}
                </Text>
              ) : null}
            </View>
          </Card>
        )}
        ListEmptyComponent={<ListEmpty query={q} icon="pricetags-outline" message={t('worker.noQuotes')} />}
      />
    </View>
  );
}
