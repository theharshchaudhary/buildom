import { Stack, router } from 'expo-router';
import { FlatList, RefreshControl, View } from 'react-native';
import { useI18n } from '../../lib/i18n';
import { useList } from '../../lib/lists';
import { useProjects } from '../../lib/queries';
import { ListEmpty } from '../../ui/ListEmpty';
import { ProgressBar } from '../../ui/ProgressBar';
import { Badge, Button, Card, Row, Text, colors, spacing } from '../../ui';

const projectTone = { PLANNING: 'info', ACTIVE: 'accent', DONE: 'success' } as const;

/** The customer's building projects. */
export default function Projects() {
  const { t, npr } = useI18n();
  const q = useProjects();
  const types = useList('PROJECT_TYPE');
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: t('project.title') }} />
      <FlatList
        data={q.data ?? []}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: spacing.xl, gap: spacing.md, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={colors.primary} />}
        ListHeaderComponent={<Button title={t('project.new')} kind="accent" icon="add-circle-outline" onPress={() => router.push('/projects/new')} />}
        renderItem={({ item: p }) => (
          <Card onPress={() => router.push({ pathname: '/projects/[id]', params: { id: p.id } })} style={{ gap: spacing.sm }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="h3" style={{ flex: 1 }} numberOfLines={1}>
                {p.name}
              </Text>
              <Badge label={t(`project.status.${p.status}`)} tone={projectTone[p.status]} />
            </Row>
            <Text variant="caption" color={colors.textMuted} numberOfLines={1}>
              {[types.label(p.type), p.addressText].filter(Boolean).join(' · ')}
            </Text>
            <ProgressBar value={p.stagesDone} of={p.stageCount} />
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="caption" color={colors.textMuted}>
                {t('project.stagesDone', { done: p.stagesDone, total: p.stageCount })}
              </Text>
              <Text variant="label" color={colors.primary}>
                {p.budget ? t('project.spentOf', { spent: npr(p.spent), total: npr(p.budget) }) : npr(p.spent)}
              </Text>
            </Row>
          </Card>
        )}
        ListEmptyComponent={<ListEmpty query={q} icon="business-outline" message={t('project.empty')} />}
      />
    </View>
  );
}
