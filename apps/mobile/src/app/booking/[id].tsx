import Ionicons from '@expo/vector-icons/Ionicons';
import type { BookingAction } from '@buildom/shared';
import { reviewSchema } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, View } from 'react-native';
import { api, ApiError, mediaUrl } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { confirm } from '../../lib/confirm';
import { useI18n } from '../../lib/i18n';
import { useBooking } from '../../lib/queries';
import { useApiForm } from '../../lib/useApiForm';
import { statusTone } from '../../ui/BookingCard';
import { BookingMoney } from '../../ui/BookingMoney';
import { Avatar, Badge, Button, Card, EmptyState, ErrorBanner, Row, Screen, Text, TextField, VerificationBadge, colors, spacing } from '../../ui';

/** Actions that end or contest the booking: ask first, and offer a reason. */
const NEEDS_CONFIRM: BookingAction[] = ['REJECT', 'CANCEL', 'DISPUTE'];
const BUTTON_KIND: Partial<Record<BookingAction, 'primary' | 'accent' | 'outline'>> = {
  ACCEPT: 'accent',
  START: 'accent',
  COMPLETE: 'accent',
  REJECT: 'outline',
  CANCEL: 'outline',
  DISPUTE: 'outline',
};

export default function BookingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { t, name, npr, locale } = useI18n();
  const qc = useQueryClient();
  const q = useBooking(id);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<BookingAction | null>(null);
  const [error, setError] = useState<string | null>(null);

  const b = q.data;
  const title = <Stack.Screen options={{ title: t('booking.details') }} />;
  if (q.isLoading) return (<>{title}<ActivityIndicator style={{ marginTop: spacing.huge }} color={colors.primary} /></>);
  if (!b) return (<>{title}<EmptyState icon="calendar-outline" message={t('common.somethingWrong')} /></>);

  const iAmWorker = user?.role === 'WORKER';
  const other = iAmWorker
    ? { label: t('booking.yourCustomer'), name: b.customer.fullName, phone: b.customer.phone, avatar: undefined, level: undefined }
    : { label: t('booking.youAreBooking'), name: b.worker.user.fullName, phone: b.worker.user.phone, avatar: mediaUrl(b.worker.user.avatarKey ? `/media/${b.worker.user.avatarKey.replace(/^public\//, '')}` : null), level: b.worker.verificationLevel };
  const fmt = (d: string) =>
    new Date(d).toLocaleString(locale === 'ne' ? 'ne-NP' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const actions = b.availableActions;
  const needsReason = actions.some((a) => NEEDS_CONFIRM.includes(a));

  const run = async (action: BookingAction) => {
    if (NEEDS_CONFIRM.includes(action)) {
      const ok = await confirm(t(`booking.action.${action}`), t('booking.confirmAction'), t('common.yes'), t('common.no'));
      if (!ok) return;
    }
    setBusy(action);
    setError(null);
    try {
      await api('POST', `/bookings/${b.id}/actions/${action}`, { body: reason.trim() ? { reason: reason.trim() } : {} });
      setReason('');
      await Promise.all([qc.invalidateQueries({ queryKey: ['booking', b.id] }), qc.invalidateQueries({ queryKey: ['bookings'] })]);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'common.somethingWrong');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('booking.details') }} />

      <View style={{ gap: spacing.sm }}>
        <Row gap={spacing.sm}>
          <Badge label={t(`booking.status.${b.status}`)} tone={statusTone[b.status]} />
          {b.isEmergency ? <Badge label={t('pay.emergencyBadge')} tone="danger" icon="flash" /> : null}
        </Row>
        <Text variant="h1">{b.job.title}</Text>
        <Text color={colors.textMuted}>{name(b.job.category)}</Text>
      </View>

      {b.status === 'REQUESTED' ? (
        <Card style={{ backgroundColor: colors.warningSoft }}>
          <Row gap={spacing.sm} style={{ alignItems: 'flex-start' }}>
            <Ionicons name="hourglass-outline" size={18} color={colors.warningText} />
            <Text color={colors.warningText} style={{ flex: 1 }}>
              {iAmWorker
                ? t('booking.newRequest', { time: fmt(b.respondBy) })
                : t('booking.waitingWorker', { name: b.worker.user.fullName.split(' ')[0], time: fmt(b.respondBy) })}
            </Text>
          </Row>
        </Card>
      ) : null}

      {/* The other person */}
      <Card>
        <Text variant="caption" color={colors.textMuted}>
          {other.label}
        </Text>
        <Row gap={spacing.md} style={{ marginTop: spacing.sm }}>
          <Avatar uri={other.avatar} name={other.name} size={48} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="h3">{other.name}</Text>
            {other.level ? <VerificationBadge level={other.level} /> : null}
          </View>
          {other.phone ? (
            <Pressable
              onPress={() => Linking.openURL(`tel:${other.phone}`)}
              accessibilityRole="button"
              accessibilityLabel={`${t('booking.call')} ${other.name}`}
              style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.success, alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name="call" size={22} color="#fff" />
            </Pressable>
          ) : null}
        </Row>
        {!other.phone ? (
          <Text variant="caption" color={colors.textMuted} style={{ marginTop: spacing.sm }}>
            {t('booking.contactHidden')}
          </Text>
        ) : null}
      </Card>

      <Button
        title={b.unreadMessages ? t('booking.newMessages', { count: b.unreadMessages }) : t('booking.chat')}
        kind={b.unreadMessages ? 'primary' : 'outline'}
        icon="chatbubble-ellipses-outline"
        onPress={() => router.push({ pathname: '/chat/[bookingId]', params: { bookingId: b.id, name: other.name } })}
      />

      {/* Details */}
      <Card style={{ gap: spacing.md }}>
        <Detail icon="calendar-outline" label={t('booking.whenLabel')} value={b.scheduledAt ? fmt(b.scheduledAt) : '—'} />
        <Detail icon="location-outline" label={t('booking.whereLabel')} value={b.job.addressText ?? '—'} />
        <Detail icon="cash-outline" label={t('booking.priceLabel')} value={[b.agreedAmount ? npr(b.agreedAmount) : '—', b.pricingModel === 'HOURLY' && b.hours ? t('pay.hoursCount', { count: b.hours }) : b.pricingModel === 'FIXED' ? null : t(`pay.${b.pricingModel}`)].filter(Boolean).join(', ')} />
        {b.emergencyFee ? (
          <Text variant="caption" color={colors.textMuted}>
            {t('pay.emergencyFee', { amount: npr(b.emergencyFee) })}
          </Text>
        ) : null}
        <Text color={colors.textMuted}>{b.job.description}</Text>
      </Card>

      <BookingMoney booking={b} iAmWorker={iAmWorker} />

      {/* Actions for whoever is looking */}
      {actions.length ? (
        <View style={{ gap: spacing.md }}>
          <ErrorBanner message={error} />
          {needsReason ? (
            <TextField label={t('booking.reason')} placeholder={t('booking.reasonPlaceholder')} value={reason} onChangeText={setReason} maxLength={500} />
          ) : null}
          {actions.map((a) => (
            <Button key={a} title={t(`booking.action.${a}`)} kind={BUTTON_KIND[a] ?? 'primary'} loading={busy === a} disabled={busy !== null && busy !== a} onPress={() => run(a)} />
          ))}
        </View>
      ) : null}

      {b.canReview ? <ReviewForm bookingId={b.id} onDone={() => qc.invalidateQueries({ queryKey: ['booking', b.id] })} /> : null}
      {b.review ? (
        <Card>
          <Row gap={spacing.sm}>
            <Ionicons name="star" size={18} color={colors.accent} />
            <Text variant="bodyStrong">
              {b.review.overall.toFixed(1)} · {t('review.thanks')}
            </Text>
          </Row>
        </Card>
      ) : null}

      <Button
        title={t('support.title')}
        kind="ghost"
        icon="help-buoy-outline"
        onPress={() => router.push({ pathname: '/support', params: { bookingId: b.id, title: b.job.title } })}
      />

      {!iAmWorker && ['COMPLETED', 'REJECTED', 'EXPIRED', 'CANCELLED'].includes(b.status) ? (
        <Button
          title={t('booking.bookAgain')}
          kind="outline"
          icon="repeat"
          onPress={() => router.push({ pathname: '/book/[workerId]', params: { workerId: b.worker.id, title: b.job.title, description: b.job.description } })}
        />
      ) : null}

      {/* History */}
      <View style={{ gap: spacing.sm }}>
        <Text variant="h2">{t('booking.history')}</Text>
        {b.events.map((e, i) => (
          <Row key={e.id} gap={spacing.md} style={{ alignItems: 'flex-start' }}>
            <View style={{ alignItems: 'center', width: 12 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, marginTop: 6, backgroundColor: i === b.events.length - 1 ? colors.primary : colors.borderStrong }} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong">{t(`booking.status.${e.toStatus}`)}</Text>
              <Text variant="caption" color={colors.textMuted}>
                {fmt(e.createdAt)}
              </Text>
              {e.note && e.actorRole !== 'SYSTEM' ? <Text variant="caption">“{e.note}”</Text> : null}
            </View>
          </Row>
        ))}
      </View>
    </Screen>
  );
}

function Detail({ icon, label, value }: { icon: 'calendar-outline' | 'location-outline' | 'cash-outline'; label: string; value: string }) {
  return (
    <Row gap={spacing.md} style={{ alignItems: 'flex-start' }}>
      <Ionicons name={icon} size={20} color={colors.primary} style={{ marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        <Text variant="caption" color={colors.textMuted}>
          {label}
        </Text>
        <Text variant="bodyStrong">{value}</Text>
      </View>
    </Row>
  );
}

const CRITERIA = ['quality', 'timeliness', 'professionalism', 'communication', 'value'] as const;

function ReviewForm({ bookingId, onDone }: { bookingId: string; onDone: () => void }) {
  const { t } = useI18n();
  const [scores, setScores] = useState<Record<(typeof CRITERIA)[number], number>>({
    quality: 0,
    timeliness: 0,
    professionalism: 0,
    communication: 0,
    value: 0,
  });
  const [comment, setComment] = useState('');
  const { formError, submitting, submit } = useApiForm();

  return (
    <Card style={{ gap: spacing.md, borderWidth: 1.5, borderColor: colors.accent }}>
      <Text variant="h2">{t('review.title')}</Text>
      {CRITERIA.map((c) => (
        <View key={c} style={{ gap: 4 }}>
          <Text variant="label">{t(`review.${c}`)}</Text>
          <Row gap={spacing.xs}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} onPress={() => setScores((s) => ({ ...s, [c]: n }))} hitSlop={4} accessibilityRole="button" accessibilityLabel={`${t(`review.${c}`)} ${n}`}>
                <Ionicons name={n <= scores[c] ? 'star' : 'star-outline'} size={30} color={n <= scores[c] ? colors.accent : colors.borderStrong} />
              </Pressable>
            ))}
          </Row>
        </View>
      ))}
      <TextField label={t('review.comment')} value={comment} onChangeText={setComment} multiline maxLength={1000} style={{ minHeight: 72, textAlignVertical: 'top' }} />
      <ErrorBanner message={formError} />
      <Button
        title={t('review.submit')}
        kind="accent"
        loading={submitting}
        disabled={Object.values(scores).some((s) => s === 0)}
        onPress={() =>
          submit(reviewSchema, { ...scores, comment: comment.trim() || undefined }, async (data) => {
            await api('POST', `/bookings/${bookingId}/review`, { body: data });
            onDone();
          })
        }
      />
    </Card>
  );
}

