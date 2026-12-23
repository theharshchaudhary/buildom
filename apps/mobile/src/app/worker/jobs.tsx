import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/auth';
import { useRefreshContent } from '../../lib/content';
import { useI18n } from '../../lib/i18n';
import { useAvatar, useBookings, useWorkerFeed, useWorkerSelf, type WorkerSelf } from '../../lib/queries';
import type { Booking } from '../../lib/types';
import { useAvailability } from '../../lib/useOpen';
import { Banners } from '../../ui/Banners';
import { BookingCard, DateTile } from '../../ui/BookingCard';
import { ListEmpty } from '../../ui/ListEmpty';
import { Counts, OpenSwitch, TopPanel } from '../../ui/Panel';
import { JobCard } from '../../ui/JobCard';
import { VerificationStatusCard } from '../../ui/VerificationStatusCard';
import { Card, Row, Text, colors, radius, spacing } from '../../ui';

const ID_TYPES = ['CITIZENSHIP', 'NATIONAL_ID', 'PASSPORT', 'DRIVING_LICENSE'];

/** Worker home: a setup checklist until verified, then matching open jobs. */
export default function WorkerJobs() {
  const { t } = useI18n();
  const { user } = useAuth();
  const self = useWorkerSelf();
  const avatar = useAvatar();
  const refreshContent = useRefreshContent();
  const feed = useWorkerFeed();
  const setAvailable = useAvailability();
  const active = useBookings('active').data ?? [];
  const requests = active.filter((b) => b.status === 'REQUESTED');
  const agreed = active.filter((b) => b.status === 'CONFIRMED' || b.status === 'IN_PROGRESS');
  const today = new Date().setHours(0, 0, 0, 0);
  const next = agreed.filter((b) => b.scheduledAt && Date.parse(b.scheduledAt) >= today).sort((a, b) => a.scheduledAt!.localeCompare(b.scheduledAt!))[0];
  const p = self.data;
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
            <TopPanel name={user?.fullName ?? ''} avatar={avatar} title={t('home.greeting', { name: user?.fullName.split(' ')[0] ?? '' })} place={p?.city}>
              {verified && p ? (
                <>
                  <OpenSwitch on={p.isAvailable} label={t(p.isAvailable ? 'worker.available' : 'worker.notAvailable')} offHint={t('worker.notAvailableHint')} onChange={setAvailable} />
                  <Counts
                    items={[
                      { label: t('worker.newRequests'), value: String(requests.length), alert: requests.length > 0 },
                      { label: t('worker.upcoming'), value: String(agreed.length) },
                      { label: t('worker.rating'), value: p.ratingCount ? p.ratingAvg.toFixed(1) : t('worker.noRating') },
                    ]}
                  />
                </>
              ) : !verified && !feed.isError ? (
                <Text color={colors.textMuted}>{t('worker.getStarted')}</Text>
              ) : null}
            </TopPanel>
            {next ? <NextJob booking={next} /> : null}
            {requests.length ? (
              <>
                <Text variant="h2">{t('booking.needsAnswer')}</Text>
                {requests.map((b) => (
                  <BookingCard key={b.id} booking={b} viewer="WORKER" />
                ))}
              </>
            ) : null}
            <Banners />
            {verified ? (
              <Text variant="h2" style={{ marginTop: spacing.sm }}>
                {t('job.nearYou')}
              </Text>
            ) : null}
            {self.data && !verified ? <Setup profile={self.data} /> : null}
          </View>
        }
        renderItem={({ item }) => <JobCard job={item} forWorker />}
        ListEmptyComponent={verified || feed.isError ? <ListEmpty query={feed} icon="briefcase-outline" message={t('job.noOpenJobs')} /> : undefined}
      />
    </SafeAreaView>
  );
}

/** The soonest agreed job: when, what and where, ready to open. */
function NextJob({ booking: b }: { booking: Booking }) {
  const { t, locale } = useI18n();
  const at = new Date(b.scheduledAt!).toLocaleTimeString(locale === 'ne' ? 'ne-NP' : 'en-GB', { hour: 'numeric', minute: '2-digit' });
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })}
      accessibilityRole="button"
      style={({ pressed }) => ({ backgroundColor: pressed ? colors.primaryPressed : colors.primary, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md })}
    >
      <Text variant="label" color={colors.textOnDark}>
        {t('worker.nextJob')}
      </Text>
      <Row gap={spacing.md}>
        <DateTile at={b.scheduledAt!} onDark />
        <View style={{ flex: 1 }}>
          <Text variant="h3" color={colors.textOnDark} numberOfLines={1}>
            {b.job.title}
          </Text>
          <Text variant="caption" color={colors.textOnDark} numberOfLines={1}>
            {[at, b.customer.fullName].join(', ')}
          </Text>
          {b.job.addressText ? (
            <Text variant="caption" color={colors.textOnDark} numberOfLines={1}>
              {b.job.addressText}
            </Text>
          ) : null}
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.textOnDark} />
      </Row>
    </Pressable>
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
