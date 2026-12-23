import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { FlatList, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { ListEmpty } from '../../ui/ListEmpty';
import { Card, Row, Text, colors, radius, spacing } from '../../ui';

interface Earnings {
  totalEarnings: number;
  completedJobs: number;
  received?: number;
  commissionDue?: number;
  payoutDue?: number;
  onHold?: number;
  items: { id: string; agreedAmount: number | null; discount?: number; paidAmount?: number; completedAt: string; job: { title: string; category: { nameEn: string; nameNe: string } } }[];
}

/** What the worker earned, what customers have paid, and what is owed to Buildom. */
export default function EarningsTab() {
  const { t, npr, name, locale } = useI18n();
  const q = useQuery({ queryKey: ['earnings'], queryFn: () => api<Earnings>('GET', '/worker/earnings') });
  const e = q.data;
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        data={e?.items ?? []}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: spacing.xl, gap: spacing.md, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={colors.primary} />}
        ListHeaderComponent={
          <View style={{ gap: spacing.md }}>
            <Text variant="h1" color={colors.primary}>
              {t('worker.earningsTitle')}
            </Text>
            <View style={{ backgroundColor: colors.primary, borderRadius: radius.xl, padding: spacing.xl, gap: spacing.lg }}>
              <View>
                <Text color={colors.primarySoft}>{t('worker.totalEarned')}</Text>
                <Text variant="display" color={colors.textOnDark} style={{ fontSize: 34, lineHeight: 44 }}>
                  {npr(e?.totalEarnings ?? 0)}
                </Text>
              </View>
              <Row gap={spacing.sm}>
                <Ionicons name="checkmark-done" size={18} color={colors.accent} />
                <Text color={colors.textOnDark}>
                  {t('provider.jobsDone', { count: e?.completedJobs ?? 0 })}
                </Text>
              </Row>
            </View>
            {e?.received !== undefined ? (
              <Row gap={spacing.md}>
                <Figure label={t('money.receivedTotal')} value={npr(e.received)} />
                {e.commissionDue ? <Figure label={t('money.commissionDue')} value={npr(e.commissionDue)} /> : null}
              </Row>
            ) : null}
            {e?.payoutDue ? (
              <Row>
                <Figure label={t('money.payoutDue')} value={npr(e.payoutDue)} />
              </Row>
            ) : null}
            {e?.onHold ? <Text color={colors.textMuted}>{t('online.held', { amount: npr(e.onHold) })}</Text> : null}
            <Text variant="caption" color={colors.textMuted}>
              {t('worker.earningsNote')}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <Card onPress={() => router.push({ pathname: '/booking/[id]', params: { id: item.id } })}>
            <Row style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong" numberOfLines={1}>
                  {item.job.title}
                </Text>
                <Text variant="caption" color={colors.textMuted}>
                  {name(item.job.category)}, {new Date(item.completedAt).toLocaleDateString(locale === 'ne' ? 'ne-NP' : 'en-GB', { day: 'numeric', month: 'short' })}
                </Text>
                {item.agreedAmount && item.paidAmount !== undefined && item.paidAmount < item.agreedAmount - (item.discount ?? 0) ? (
                  <Text variant="caption" color={colors.warningText}>
                    {t('money.unpaid', { amount: npr(item.agreedAmount - (item.discount ?? 0) - item.paidAmount) })}
                  </Text>
                ) : null}
              </View>
              <Text variant="h3" color={colors.successText}>
                {item.agreedAmount ? npr(item.agreedAmount) : '—'}
              </Text>
            </Row>
          </Card>
        )}
        ListEmptyComponent={<ListEmpty query={q} icon="wallet-outline" message={t('worker.earningsEmpty')} />}
      />
    </SafeAreaView>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <Card style={{ flex: 1 }}>
      <Text variant="caption" color={colors.textMuted}>
        {label}
      </Text>
      <Text variant="h2" color={colors.primary}>
        {value}
      </Text>
    </Card>
  );
}
