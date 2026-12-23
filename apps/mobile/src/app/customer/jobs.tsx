import { router } from 'expo-router';
import { FlatList, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { GuestScreen } from '../../ui/GuestScreen';
import { useMyJobs } from '../../lib/queries';
import { JobCard } from '../../ui/JobCard';
import { ListEmpty } from '../../ui/ListEmpty';
import { Steps } from '../../ui/Steps';
import { Button, Text, colors, spacing } from '../../ui';

/** Customer's posted jobs, with how many quotes each has. */
export default function MyJobs() {
  const { t } = useI18n();
  if (!useAuth().user) return <GuestScreen title={t('tabs.myJobs')} icon="briefcase" message={t('guest.jobs')} steps="jobs" />;
  return <Jobs />;
}

function Jobs() {
  const { t } = useI18n();
  const q = useMyJobs();
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        data={q.data ?? []}
        keyExtractor={(j) => j.id}
        renderItem={({ item }) => <JobCard job={item} />}
        contentContainerStyle={{ padding: spacing.xl, gap: spacing.md, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={colors.primary} />}
        ListHeaderComponent={
          <View style={{ gap: spacing.md, marginBottom: spacing.xs }}>
            <Text variant="h1" color={colors.primary}>
              {t('tabs.myJobs')}
            </Text>
            <Button title={t('home.postJob')} kind="accent" icon="add-circle-outline" onPress={() => router.push('/post-job')} />
          </View>
        }
        ListEmptyComponent={
          <ListEmpty query={q} icon="briefcase-outline" message={t('job.empty')}>
            <Steps of="jobs" />
          </ListEmpty>
        }
      />
    </SafeAreaView>
  );
}
