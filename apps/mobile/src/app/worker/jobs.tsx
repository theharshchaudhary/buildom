import Ionicons from '@expo/vector-icons/Ionicons';
import { FlatList, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useI18n } from '../../lib/i18n';
import { useWorkerFeed, useWorkerSelf } from '../../lib/queries';
import { Card, EmptyState, Row, Text, colors, radius, spacing, type IconName } from '../../ui';
import { VerificationStatusCard } from '../../ui/VerificationStatusCard';

/** Worker home: verification status until approved, then the feed of matching open jobs. */
export default function WorkerJobs() {
  const { t, name, npr } = useI18n();
  const self = useWorkerSelf();
  const feed = useWorkerFeed();
  const verified = feed.data?.verified ?? false;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        data={verified ? feed.data?.items ?? [] : []}
        keyExtractor={(j) => j.id}
        contentContainerStyle={{ padding: spacing.xl, gap: spacing.md }}
        refreshControl={
          <RefreshControl
            refreshing={feed.isRefetching}
            onRefresh={() => {
              feed.refetch();
              self.refetch();
            }}
            tintColor={colors.primary}
          />
        }
        ListHeaderComponent={
          <View style={{ gap: spacing.md }}>
            <Text variant="h1" color={colors.primary}>
              {t('tabs.jobs')}
            </Text>
            {self.data && !verified ? <VerificationStatusCard profile={self.data} /> : null}
          </View>
        }
        renderItem={({ item: j }) => (
          <Card style={{ gap: spacing.sm }}>
            <Row gap={spacing.md} style={{ alignItems: 'flex-start' }}>
              <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={j.category.icon as IconName} size={20} color={colors.primary} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="h3">{j.title}</Text>
                <Text variant="caption" color={colors.textMuted}>
                  {name(j.category)}
                  {j.addressText ? ` · ${j.addressText}` : ''}
                  {j.distanceKm !== null ? ` · ${t('common.km', { value: j.distanceKm })}` : ''}
                </Text>
              </View>
            </Row>
            <Text numberOfLines={2} color={colors.textMuted}>
              {j.description}
            </Text>
            {j.budgetMax ? (
              <Text variant="label" color={colors.primary}>
                {npr(j.budgetMax)}
              </Text>
            ) : null}
          </Card>
        )}
        ListEmptyComponent={verified && !feed.isLoading ? <EmptyState icon="briefcase-outline" message={t('job.noOpenJobs')} /> : undefined}
      />
    </SafeAreaView>
  );
}
