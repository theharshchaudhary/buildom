import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/auth';
import { useRefreshContent } from '../../lib/content';
import { useI18n } from '../../lib/i18n';
import { useBookings, useWorkerFeed, useWorkerSelf, type WorkerSelf } from '../../lib/queries';
import { Banners } from '../../ui/Banners';
import { BookingCard } from '../../ui/BookingCard';
import { ListEmpty } from '../../ui/ListEmpty';
import { NotificationBell } from '../../ui/NotificationBell';
import { JobCard } from '../../ui/JobCard';
import { VerificationStatusCard } from '../../ui/VerificationStatusCard';
import { Card, Text, colors, radius, spacing } from '../../ui';

const ID_TYPES = ['CITIZENSHIP', 'NATIONAL_ID', 'PASSPORT', 'DRIVING_LICENSE'];

/** Worker home: a setup checklist until verified, then matching open jobs. */
export default function WorkerJobs() {
  const { t } = useI18n();
  const { user } = useAuth();
  const self = useWorkerSelf();
  const refreshContent = useRefreshContent();
  const feed = useWorkerFeed();
  const requests = (useBookings('active').data ?? []).filter((b) => b.status === 'REQUESTED');
  const verified = feed.data?.verified ?? false;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        data={verified ? (feed.data?.items ?? []) : []}
        keyExtractor={(j) => j.id}
        contentContainerStyle={{ padding: spacing.xl, gap: spacing.md, flexGrow: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={feed.isRefetching}
            onRefresh={() => {
              void feed.refetch();
              void self.refetch();
              void refreshContent();
            }}
            tintColor={colors.primary}
          />
        }
        ListHeaderComponent={
          <View style={{ gap: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md }}>
              <View style={{ flex: 1 }}>
                <Text variant="h1" color={colors.primary}>
                  {t('home.greeting', { name: user?.fullName.split(' ')[0] ?? '' })}
                </Text>
                {!verified && !feed.isError ? <Text color={colors.textMuted}>{t('worker.getStarted')}</Text> : null}
              </View>
              <NotificationBell />
            </View>
            <Banners />
            {requests.length ? (
              <>
                <Text variant="h2">{t('booking.needsAnswer')}</Text>
                {requests.map((b) => (
                  <BookingCard key={b.id} booking={b} viewer="WORKER" />
                ))}
              </>
            ) : null}
            {verified ? <Text variant="h2">{t('job.nearYou')}</Text> : null}
            {self.data && !verified ? <Setup profile={self.data} /> : null}
          </View>
        }
        renderItem={({ item }) => <JobCard job={item} showDescription />}
        ListEmptyComponent={verified || feed.isError ? <ListEmpty query={feed} icon="briefcase-outline" message={t('job.noOpenJobs')} /> : undefined}
      />
    </SafeAreaView>
  );
}

function Setup({ profile: p }: { profile: WorkerSelf }) {
  const { t } = useI18n();
  const profileDone = p.categoryIds.length > 0 && !!p.city;
  const idDone = p.documents.some((d) => ID_TYPES.includes(d.type) && d.status !== 'REJECTED');
  const sent = ['PENDING', 'APPROVED'].includes(p.verificationStatus);
  const steps: { label: string; done: boolean; href: Href }[] = [
    { label: t('worker.step1'), done: profileDone, href: '/work-profile' },
    { label: t('worker.step2'), done: idDone, href: '/verification' },
    { label: t('worker.step3'), done: sent, href: '/verification' },
  ];
  const next = steps.findIndex((s) => !s.done);

  return (
    <View style={{ gap: spacing.md }}>
      {p.verificationStatus !== 'NOT_SUBMITTED' ? <VerificationStatusCard profile={p} /> : null}
      {!sent ? (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {steps.map((s, i) => (
            <Pressable
              key={s.label}
              onPress={() => router.push(s.href)}
              accessibilityRole="button"
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                padding: spacing.lg,
                backgroundColor: pressed ? colors.surfaceMuted : i === next ? colors.accentSoft : colors.surface,
                borderBottomWidth: i < steps.length - 1 ? 1 : 0,
                borderBottomColor: colors.border,
              })}
            >
              <View
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: radius.pill,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: s.done ? colors.success : i === next ? colors.accent : colors.surfaceMuted,
                }}
              >
                {s.done ? (
                  <Ionicons name="checkmark" size={16} color="#fff" />
                ) : (
                  <Text variant="label" color={i === next ? '#fff' : colors.textMuted}>
                    {String(i + 1)}
                  </Text>
                )}
              </View>
              <Text variant="bodyStrong" color={s.done ? colors.textMuted : colors.text} style={{ flex: 1, textDecorationLine: s.done ? 'line-through' : 'none' }}>
                {s.label}
              </Text>
              {!s.done ? <Ionicons name="chevron-forward" size={18} color={i === next ? colors.accentText : colors.textSubtle} /> : null}
            </Pressable>
          ))}
        </Card>
      ) : null}
    </View>
  );
}
