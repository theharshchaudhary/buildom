import Ionicons from '@expo/vector-icons/Ionicons';
import { createQuoteSchema, priceChangeSchema } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Image, ScrollView, View } from 'react-native';
import { api, ApiError, mediaUrl } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { confirm } from '../../lib/confirm';
import { useI18n } from '../../lib/i18n';
import { PriceLines, PromoField } from '../../ui/PromoField';
import { usePromo } from '../../lib/promo';
import { useJob, useJobQuotes, useMyQuotes } from '../../lib/queries';
import type { Booking, Job, JobQuote } from '../../lib/types';
import { useApiForm } from '../../lib/useApiForm';
import { MoneyInput } from '../../ui/MoneyInput';
import { jobTone } from '../../ui/JobCard';
import { Avatar, Badge, Button, Card, EmptyState, ErrorBanner, Rating, Row, Screen, Text, TextField, VerificationBadge, colors, radius, spacing } from '../../ui';


export default function JobScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { t, name, npr, locale } = useI18n();
  const job = useJob(id);
  const isOwner = !!user && job.data?.customerId === user.id;
  const quotes = useJobQuotes(id, isOwner);
  const myQuotes = useMyQuotes(user?.role === 'WORKER');

  const title = <Stack.Screen options={{ title: t('job.details') }} />;
  if (job.isLoading) return (<>{title}<ActivityIndicator style={{ marginTop: spacing.huge }} color={colors.primary} /></>);
  const j = job.data;
  if (!j) return (<>{title}<EmptyState icon="briefcase-outline" message={t('common.somethingWrong')} /></>);

  const budget =
    j.budgetMin && j.budgetMax ? `${npr(j.budgetMin)} – ${npr(j.budgetMax)}` : j.budgetMax ? npr(j.budgetMax) : j.budgetMin ? npr(j.budgetMin) : '—';
  const when = j.preferredDate
    ? `${new Date(j.preferredDate).toLocaleDateString(locale === 'ne' ? 'ne-NP' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}${j.preferredTimeSlot !== 'ANY' ? `, ${t(`job.${j.preferredTimeSlot.toLowerCase()}`)}` : ''}`
    : t('job.anyTime');
  const activeBooking = j.bookings?.find((b) => ['REQUESTED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'DISPUTED'].includes(b.status));

  return (
    <Screen edges={['bottom']}>
      {title}
      <View style={{ gap: spacing.sm }}>
        <Badge label={t(`job.status.${j.status}`)} tone={jobTone[j.status]} />
        <Text variant="h1">{j.title}</Text>
        <Text color={colors.textMuted}>{name(j.category)}</Text>
      </View>

      {j.attachmentUrls.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          {j.attachmentUrls.map((u) =>
            u ? <Image key={u} source={{ uri: mediaUrl(u) }} style={{ width: 160, height: 120, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }} /> : null,
          )}
        </ScrollView>
      ) : null}

      <Card style={{ gap: spacing.md }}>
        <Text>{j.description}</Text>
        <Info icon="location-outline" label={isOwner ? t('booking.whereLabel') : t('job.area')} value={j.addressText ?? '—'} />
        <Info icon="calendar-outline" label={t('booking.whenLabel')} value={when} />
        <Info icon="cash-outline" label={t('job.budgetLabel')} value={budget} />
      </Card>

      {activeBooking && isOwner ? (
        <Button title={t('booking.details')} icon="calendar-outline" onPress={() => router.push({ pathname: '/booking/[id]', params: { id: activeBooking.id } })} />
      ) : null}

      {isOwner ? <OwnerQuotes job={j} quotes={quotes.data ?? []} loading={quotes.isLoading} hasActiveBooking={!!activeBooking} /> : null}
      {user?.role === 'WORKER' ? <WorkerQuote job={j} mine={myQuotes.data?.find((q) => q.job.id === j.id)} /> : null}
    </Screen>
  );
}

function Info({ icon, label, value }: { icon: 'location-outline' | 'calendar-outline' | 'cash-outline'; label: string; value: string }) {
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

/** Customer: compare quotes, accept one (creates a booking the worker confirms), or cancel the job. */
function OwnerQuotes({ job, quotes, loading, hasActiveBooking }: { job: Job; quotes: JobQuote[]; loading: boolean; hasActiveBooking: boolean }) {
  const { t, npr } = useI18n();
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const open = quotes.filter((q) => q.status === 'SUBMITTED');

  const [picked, setPicked] = useState<string | null>(null);
  const promo = usePromo('BOOKINGS', open.find((q) => q.id === picked)?.amount);

  const accept = async (q: JobQuote) => {
    setBusy(q.id);
    setError(null);
    try {
      const booking = await api<Booking>('POST', `/quotes/${q.id}/accept`, { body: { amount: q.amount, promoCode: promo.code } });
      await Promise.all(['job', 'job-quotes', 'my-jobs', 'bookings'].map((k) => qc.invalidateQueries({ queryKey: [k] })));
      router.push({ pathname: '/booking/[id]', params: { id: booking.id } });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'common.somethingWrong');
      void qc.invalidateQueries({ queryKey: ['job-quotes'] });
    } finally {
      setBusy(null);
    }
  };
  const cancelJob = async () => {
    if (!(await confirm(t('job.cancelJob'), t('booking.confirmAction'), t('common.yes'), t('common.no')))) return;
    setBusy('cancel');
    try {
      await api('POST', `/jobs/${job.id}/cancel`);
      await Promise.all(['job', 'my-jobs'].map((k) => qc.invalidateQueries({ queryKey: [k] })));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'common.somethingWrong');
    } finally {
      setBusy(null);
    }
  };

  if (job.status !== 'OPEN') return null;
  return (
    <View style={{ gap: spacing.md }}>
      <Text variant="h2">
        {t('job.quotes')} {open.length ? `(${open.length})` : ''}
      </Text>
      <ErrorBanner message={error} />
      {loading ? <ActivityIndicator color={colors.primary} /> : null}
      {!loading && open.length === 0 ? (
        <Card>
          <Row gap={spacing.sm}>
            <Ionicons name="hourglass-outline" size={18} color={colors.textMuted} />
            <Text color={colors.textMuted} style={{ flex: 1 }}>
              {t('job.noQuotes')}
            </Text>
          </Row>
        </Card>
      ) : null}
      {open.map((q) => (
        <Card key={q.id} style={{ gap: spacing.md }}>
          <Row gap={spacing.md}>
            <Avatar uri={mediaUrl(q.worker.avatarUrl)} name={q.worker.fullName} size={44} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="h3">{q.worker.fullName}</Text>
              <Row gap={spacing.sm}>
                <Rating value={q.worker.ratingAvg} count={q.worker.ratingCount} />
                <VerificationBadge level={q.worker.verificationLevel} />
              </Row>
            </View>
            <Text variant="h2" color={colors.primary}>
              {npr(q.amount)}
            </Text>
          </Row>
          {q.message ? <Text color={colors.textMuted}>“{q.message}”</Text> : null}
          <Text variant="caption" color={colors.textMuted}>
            {t('common.years', { count: q.worker.experienceYears })} · {t('provider.jobsDone', { count: q.worker.jobsCompleted })}
            {q.estimatedDuration ? ` · ${q.estimatedDuration}` : ''}
          </Text>
          {q.counterAmount ? <Text color={colors.warningText}>{t('money.suggested', { amount: npr(q.counterAmount) })}</Text> : null}
          {q.counterDeclined ? <Text color={colors.textMuted}>{t('money.keepsPrice')}</Text> : null}
          {picked === q.id ? (
            <View style={{ gap: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md }}>
              <Text color={colors.textMuted}>{t('job.acceptNote')}</Text>
              <PromoField promo={promo} />
              <PriceLines price={q.amount} discount={promo.discount} />
              <Row gap={spacing.sm}>
                <Button title={t('common.cancel')} kind="outline" style={{ flex: 1 }} disabled={busy !== null} onPress={() => setPicked(null)} />
                <Button title={t('job.acceptQuote')} kind="accent" style={{ flex: 1 }} loading={busy === q.id} disabled={!promo.ready || hasActiveBooking} onPress={() => accept(q)} />
              </Row>
            </View>
          ) : (
          <Row gap={spacing.sm}>
            <Button title={t('provider.portfolio')} kind="outline" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/provider/[id]', params: { id: q.worker.id } })} />
            <Button title={t('job.acceptQuote')} kind="accent" style={{ flex: 1 }} disabled={hasActiveBooking || busy !== null} onPress={() => setPicked(q.id)} />
          </Row>
          )}
          {!hasActiveBooking ? <PriceEdit label={t('money.suggest')} send={t('money.suggestSend')} path={`/quotes/${q.id}/counter`} refresh={['job-quotes']} /> : null}
        </Card>
      ))}
      {!hasActiveBooking ? <Button title={t('job.cancelJob')} kind="ghost" loading={busy === 'cancel'} onPress={cancelJob} /> : null}
    </View>
  );
}

/** Worker: send one quote per job, or see/withdraw the one already sent. */
function WorkerQuote({ job, mine }: { job: Job; mine?: { id: string; amount: number; counterAmount?: number | null; status: string } }) {
  const { t, npr } = useI18n();
  const qc = useQueryClient();
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');
  const [duration, setDuration] = useState('');
  const { fieldErrors, formError, submitting, submit } = useApiForm();
  const refresh = () => Promise.all(['my-quotes', 'worker-feed'].map((k) => qc.invalidateQueries({ queryKey: [k] })));

  if (mine) {
    return (
      <Card style={{ gap: spacing.sm, borderWidth: 1.5, borderColor: colors.primary }}>
        <Text variant="h3">{t('job.youQuoted', { amount: npr(mine.amount) })}</Text>
        <Badge label={t(`worker.quoteStatus.${mine.status}`)} tone={mine.status === 'ACCEPTED' ? 'success' : mine.status === 'SUBMITTED' ? 'warning' : 'neutral'} />
        {mine.status === 'SUBMITTED' && mine.counterAmount ? <CounterOffer quoteId={mine.id} amount={mine.counterAmount} /> : null}
        {mine.status === 'SUBMITTED' ? <PriceEdit label={t('money.changeMine')} send={t('common.save')} path={`/quotes/${mine.id}/price`} refresh={['my-quotes']} /> : null}
        {mine.status === 'SUBMITTED' ? (
          <Button
            title={t('job.withdraw')}
            kind="ghost"
            onPress={async () => {
              if (!(await confirm(t('job.withdraw'), t('booking.confirmAction'), t('common.yes'), t('common.no')))) return;
              await api('POST', `/quotes/${mine.id}/withdraw`).catch(() => {});
              await refresh();
            }}
          />
        ) : null}
      </Card>
    );
  }
  if (job.status !== 'OPEN') return null;

  return (
    <Card style={{ gap: spacing.md }}>
      <Text variant="h2">{t('job.sendQuote')}</Text>
      <ErrorBanner message={formError} />
      <TextField label={t('job.quoteAmount')} prefix="Rs." value={amount} onChangeText={(v) => setAmount(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={9} error={fieldErrors.amount ? 'errors.required' : undefined} />
      <TextField label={t('job.duration')} placeholder={t('job.durationPlaceholder')} value={duration} onChangeText={setDuration} maxLength={60} />
      <TextField label={t('job.quoteMessage')} placeholder={t('job.quoteMessagePlaceholder')} value={message} onChangeText={setMessage} multiline style={{ minHeight: 72, textAlignVertical: 'top' }} maxLength={1000} />
      <Button
        title={t('job.sendQuote')}
        kind="accent"
        icon="paper-plane-outline"
        loading={submitting}
        onPress={() =>
          submit(createQuoteSchema, { amount: amount ? Number(amount) : 0, message: message.trim() || undefined, estimatedDuration: duration.trim() || undefined }, async (data) => {
            await api('POST', `/jobs/${job.id}/quotes`, { body: data });
            await refresh();
          })
        }
      />
    </Card>
  );
}

/** A button that opens a one-field price form. */
function PriceEdit({ label, send, path, refresh }: { label: string; send: string; path: string; refresh: string[] }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const { fieldErrors, formError, submitting, submit } = useApiForm();
  if (!open) return <Button title={label} kind="ghost" onPress={() => setOpen(true)} />;
  return (
    <View style={{ gap: spacing.md }}>
      <ErrorBanner message={formError} />
      <MoneyInput label={label} value={amount} onChange={setAmount} error={fieldErrors.amount} />
      <Row gap={spacing.sm}>
        <Button title={t('common.cancel')} kind="outline" style={{ flex: 1 }} onPress={() => setOpen(false)} />
        <Button
          title={send}
          style={{ flex: 1 }}
          loading={submitting}
          onPress={() =>
            submit(priceChangeSchema, { amount: Number(amount) }, async (data) => {
              await api('POST', path, { body: data });
              await Promise.all(refresh.map((k) => qc.invalidateQueries({ queryKey: [k] })));
              setAmount('');
              setOpen(false);
            })
          }
        />
      </Row>
    </View>
  );
}

/** Worker: answer the customer's suggested price. */
function CounterOffer({ quoteId, amount }: { quoteId: string; amount: number }) {
  const { t, npr } = useI18n();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const answer = async (path: string, body?: object) => {
    setBusy(true);
    setError(null);
    try {
      await api('POST', `/quotes/${quoteId}/${path}`, body ? { body } : {});
      await qc.invalidateQueries({ queryKey: ['my-quotes'] });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'common.somethingWrong');
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.warningSoft }}>
      <Text color={colors.warningText}>{t('money.customerSuggests', { amount: npr(amount) })}</Text>
      <ErrorBanner message={error} />
      <Row gap={spacing.sm}>
        <Button title={t('money.keepMine')} kind="outline" style={{ flex: 1 }} disabled={busy} onPress={() => answer('counter/decline')} />
        <Button title={t('money.accept', { amount: npr(amount) })} kind="accent" style={{ flex: 1 }} disabled={busy} onPress={() => answer('price', { amount })} />
      </Row>
    </View>
  );
}
