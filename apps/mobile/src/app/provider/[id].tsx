import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Image, ScrollView, View } from 'react-native';
import { mediaUrl } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { useProvider } from '../../lib/queries';
import { HeartButton } from '../../ui/HeartButton';
import { Avatar, Badge, Button, Card, EmptyState, Rating, Row, Screen, Text, VerificationBadge, colors, radius, spacing } from '../../ui';

/** Public provider profile (req. 3.5). */
export default function ProviderProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, name, npr } = useI18n();
  const q = useProvider(id);
  const p = q.data;

  if (q.isLoading) return <ActivityIndicator style={{ marginTop: spacing.huge }} color={colors.primary} />;
  if (!p) return <EmptyState icon="person-outline" message={t('common.somethingWrong')} />;

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: p.companyName ?? p.fullName, headerRight: () => <HeartButton kind="workers" id={p.id} /> }} />
      <Card>
        <Row gap={spacing.lg}>
          <Avatar uri={mediaUrl(p.avatarUrl)} name={p.companyName ?? p.fullName} size={72} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Text variant="h2">{p.companyName ?? p.fullName}</Text>
            {p.companyName ? <Text>{p.fullName}</Text> : null}
            <Text color={colors.textMuted}>{p.categories.map(name).join(', ')}</Text>
            <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
              {p.providerType && p.providerType !== 'INDIVIDUAL' ? <Badge label={t(`provider.type.${p.providerType}`)} tone="accent" /> : null}
              <VerificationBadge level={p.verificationLevel} />
              <Badge label={t(p.isAvailable ? 'provider.available' : 'provider.unavailable')} tone={p.isAvailable ? 'success' : 'neutral'} />
              {p.acceptsEmergency ? <Badge label={t('provider.takesEmergency')} tone="danger" icon="flash" /> : null}
            </Row>
          </View>
        </Row>
        <Row style={{ justifyContent: 'space-around', marginTop: spacing.lg }}>
          <Stat label={t('provider.experience')} value={t('common.years', { count: p.experienceYears })} />
          <Stat label={t('provider.reviews', { count: p.ratingCount })} value={<Rating value={p.ratingAvg} />} />
          <Stat label={t('provider.jobsDoneLabel')} value={String(p.jobsCompleted)} />
        </Row>
      </Card>

      <Card style={{ gap: spacing.sm }}>
        {p.hourlyRate ? (
          <Row style={{ justifyContent: 'space-between' }}>
            <Text color={colors.textMuted}>{t('provider.rate')}</Text>
            <Text variant="bodyStrong" color={colors.primary}>
              {npr(p.hourlyRate)}
              {t('common.perHour')}
            </Text>
          </Row>
        ) : null}
        {(['halfDay', 'fullDay'] as const).map((k) =>
          p[`${k}Rate`] ? (
            <Row key={k} style={{ justifyContent: 'space-between' }}>
              <Text color={colors.textMuted}>{t(`worker.${k}Rate`)}</Text>
              <Text variant="bodyStrong" color={colors.primary}>
                {npr(p[`${k}Rate`]!)}
              </Text>
            </Row>
          ) : null,
        )}
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Text color={colors.textMuted}>{t('provider.hours')}</Text>
          <View style={{ alignItems: 'flex-end' }}>
            <Text variant="bodyStrong">{t('provider.hoursValue', { from: p.workStartHour, to: p.workEndHour })}</Text>
            {p.workDays.length < 7 ? (
              <Text variant="caption" color={colors.textMuted}>
                {p.workDays.map((d) => t(`worker.days.d${d}`)).join(', ')}
              </Text>
            ) : null}
          </View>
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text color={colors.textMuted}>{t('provider.serviceArea')}</Text>
          <Text variant="bodyStrong">
            {p.city ?? '–'} · {t('common.km', { value: p.serviceRadiusKm })}
          </Text>
        </Row>
        {p.teamSize ? <Fact label={t('worker.teamSize')} value={String(p.teamSize)} /> : null}
        {p.licenseNo ? <Fact label={t(p.providerType === 'CONTRACTOR' ? 'worker.registrationNo' : 'worker.licenseNo')} value={p.licenseNo} /> : null}
        {p.bio ? <Text style={{ marginTop: spacing.sm }}>{p.bio}</Text> : null}
        {p.specializations.length ? (
          <Row gap={spacing.xs} style={{ flexWrap: 'wrap', marginTop: spacing.xs }}>
            {p.specializations.map((s) => (
              <Badge key={s} label={s} tone="info" />
            ))}
          </Row>
        ) : null}
      </Card>

      {p.portfolio.length ? (
        <View style={{ gap: spacing.md }}>
          <Text variant="h2">{t('provider.portfolio')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md }}>
            {p.portfolio.map((item) => (
              <View key={item.id} style={{ width: 180, gap: spacing.xs }}>
                {item.mediaUrls[0] ? (
                  <Image source={{ uri: mediaUrl(item.mediaUrls[0]) }} style={{ width: 180, height: 130, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }} />
                ) : null}
                <Text variant="label" numberOfLines={1}>
                  {item.title}
                </Text>
              </View>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {p.recentReviews.length ? (
        <View style={{ gap: spacing.md }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="h2">{t('provider.reviews', { count: p.ratingCount })}</Text>
            {p.ratingCount > p.recentReviews.length ? (
              <Button title={t('common.seeAll')} kind="ghost" onPress={() => router.push({ pathname: '/reviews/[workerId]', params: { workerId: p.id } })} />
            ) : null}
          </Row>
          {p.recentReviews.map((r) => (
            <Card key={r.id} style={{ gap: spacing.xs }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="bodyStrong">{r.authorName}</Text>
                <Rating value={r.overall} />
              </Row>
              {r.comment ? <Text color={colors.textMuted}>{r.comment}</Text> : null}
            </Card>
          ))}
        </View>
      ) : null}

      <Button
        title={t('provider.requestBooking')}
        kind="accent"
        icon="calendar-outline"
        disabled={!p.isAvailable}
        onPress={() => router.push({ pathname: '/book/[workerId]', params: { workerId: p.id } })}
      />
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <View style={{ alignItems: 'center', gap: 2 }}>
      {typeof value === 'string' ? <Text variant="h3">{value}</Text> : value}
      <Text variant="caption" color={colors.textMuted}>
        {label}
      </Text>
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Text color={colors.textMuted}>{label}</Text>
      <Text variant="bodyStrong">{value}</Text>
    </Row>
  );
}
