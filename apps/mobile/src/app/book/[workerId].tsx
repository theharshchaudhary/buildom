import { directBookingSchema, isWithinWorkingHours, priceBooking, type PricingModel } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { api } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { usePromo } from '../../lib/promo';
import { useProvider, usePublicConfig } from '../../lib/queries';
import type { Booking } from '../../lib/types';
import { useApiForm } from '../../lib/useApiForm';
import { useLocation } from '../../lib/useLocation';
import { Chip } from '../../ui/Chip';
import { LocationPicker, type LocationValue } from '../../ui/LocationPicker';
import { PriceLines, PromoField } from '../../ui/PromoField';
import { Avatar, Button, ErrorBanner, Row, Screen, Text, TextField, VerificationBadge, colors, spacing } from '../../ui';
import { mediaUrl } from '../../lib/api';

/** Start hours for each part of the day, in the phone's local time (Nepal time for real users). */
const SLOTS = [
  { key: 'MORNING', hour: 9, labelKey: 'job.morning', time: '09:00' },
  { key: 'AFTERNOON', hour: 13, labelKey: 'job.afternoon', time: '13:00' },
  { key: 'EVENING', hour: 17, labelKey: 'job.evening', time: '17:00' },
] as const;
const DAYS_AHEAD = 7;
const HOURS = [1, 2, 3, 4, 5, 6, 8];

/** Customer books a specific worker. Creates a request the worker must accept (req. 3.6 / 3.8). */
export default function RequestBooking() {
  const { workerId, ...again } = useLocalSearchParams<{ workerId: string; title?: string; description?: string }>();
  const { t, name, npr, locale } = useI18n();
  const qc = useQueryClient();
  const provider = useProvider(workerId);
  const location = useLocation();

  const [categoryId, setCategoryId] = useState<string>();
  const [title, setTitle] = useState(again.title ?? '');
  const [description, setDescription] = useState(again.description ?? '');
  const [dayIndex, setDayIndex] = useState<number>();
  const [slot, setSlot] = useState<(typeof SLOTS)[number]['key']>();
  const [loc, setLoc] = useState<LocationValue>({ addressText: '' });
  const [budget, setBudget] = useState('');
  const { fieldErrors, formError, submitting, submit } = useApiForm();
  const [whenMissing, setWhenMissing] = useState(false);
  const [model, setModel] = useState<PricingModel>('FIXED');
  const [hours, setHours] = useState(2);
  const [emergency, setEmergency] = useState(false);
  const rules = usePublicConfig().data;

  const days = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return Array.from({ length: DAYS_AHEAD }, (_, i) => new Date(start.getTime() + i * 86400_000));
  }, []);
  const dayLabel = (d: Date, i: number) =>
    i === 0 ? t('booking.today') : i === 1 ? t('booking.tomorrow') : d.toLocaleDateString(locale === 'ne' ? 'ne-NP' : 'en-GB', { weekday: 'short', day: 'numeric' });

  const scheduledAt = (() => {
    if (dayIndex === undefined || !slot) return undefined;
    const d = new Date(days[dayIndex]);
    d.setHours(SLOTS.find((s) => s.key === slot)!.hour, 0, 0, 0);
    return d;
  })();
  const slotInPast = (i: number, hour: number) => {
    const d = new Date(days[i]);
    d.setHours(hour, 0, 0, 0);
    return d.getTime() < Date.now() + 30 * 60_000;
  };

  const p = provider.data;
  /** Too soon, or outside the worker's days and hours. */
  const slotClosed = (i: number, hour: number) => {
    const d = new Date(days[i]);
    d.setHours(hour, 0, 0, 0);
    return slotInPast(i, hour) || (!!p && !isWithinWorkingHours(p, d));
  };
  const chosen = p ? priceBooking(p, { model, hours, fixedAmount: budget ? Number(budget) : undefined, emergencyPercent: emergency ? (rules?.emergencyFeePercent ?? 0) : 0 }) : null;
  const promo = usePromo('BOOKINGS', chosen?.total);
  if (!p) return <ActivityIndicator style={{ marginTop: spacing.huge }} color={colors.primary} />;
  const chosenCategory = categoryId ?? (p.categories.length === 1 ? p.categories[0].id : undefined);

  const fixedAmount = budget ? Number(budget) : undefined;
  const models = (['FIXED', 'HOURLY', 'HALF_DAY', 'FULL_DAY'] as const).filter((m) => priceBooking(p, { model: m, hours: 1 }) !== null);
  const price = chosen;
  const readyWhen = emergency || !!scheduledAt;

  const onSubmit = () => {
    // Validate every field in one go; a missing day/time is reported next to the time picker.
    setWhenMissing(!readyWhen);
    const coords = loc.coords ? { lat: loc.coords.lat, lng: loc.coords.lng } : {};
    return submit(
      directBookingSchema,
      {
        targetWorkerId: p.id,
        categoryId: chosenCategory ?? '',
        title,
        description,
        addressId: loc.addressId,
        addressText: loc.addressText.trim() || undefined,
        ...coords,
        scheduledAt: scheduledAt ?? new Date(Date.now() + 86400_000),
        preferredDate: scheduledAt,
        preferredTimeSlot: slot,
        budgetMax: model === 'FIXED' ? fixedAmount : undefined,
        pricingModel: model,
        hours: model === 'HOURLY' ? hours : undefined,
        isEmergency: emergency,
        promoCode: price?.total ? promo.code : undefined,
      },
      async (data) => {
        if (!readyWhen) return;
        const booking = await api<Booking>('POST', '/bookings/direct', { body: data });
        await qc.invalidateQueries({ queryKey: ['bookings'] });
        router.replace({ pathname: '/booking/[id]', params: { id: booking.id } });
      },
    );
  };

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('booking.requestTitle') }} />

      <Row gap={spacing.md}>
        <Avatar uri={mediaUrl(p.avatarUrl)} name={p.fullName} size={48} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="h3">{p.fullName}</Text>
          <VerificationBadge level={p.verificationLevel} />
        </View>
      </Row>
      {!emergency && rules ? (
        <Text color={colors.textMuted}>{t('booking.requestIntro', { name: p.fullName.split(' ')[0], hours: rules.providerResponseHours })}</Text>
      ) : null}

      <ErrorBanner message={formError} />

      {p.categories.length > 1 ? (
        <Section label={t('job.category')} error={fieldErrors.categoryId ? 'errors.required' : undefined}>
          <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
            {p.categories.map((c) => (
              <Chip key={c.id} label={name(c)} selected={chosenCategory === c.id} onPress={() => setCategoryId(c.id)} />
            ))}
          </Row>
        </Section>
      ) : null}

      <TextField
        label={t('booking.whatNeeded')}
        placeholder={t('booking.whatNeededPlaceholder')}
        value={title}
        onChangeText={setTitle}
        error={fieldErrors.title}
        maxLength={120}
      />
      <TextField
        label={t('job.description')}
        placeholder={t('job.descriptionPlaceholder')}
        value={description}
        onChangeText={setDescription}
        multiline
        numberOfLines={4}
        style={{ minHeight: 96, textAlignVertical: 'top' }}
        error={fieldErrors.description}
        maxLength={3000}
      />

      <Section label={t('booking.when')} error={whenMissing && !readyWhen ? 'booking.pickTime' : undefined}>
        {p.acceptsEmergency ? (
          <Row style={{ flexWrap: 'wrap' }}>
            <Chip icon="flash-outline" label={t('pay.emergency')} selected={emergency} onPress={() => setEmergency((v) => !v)} />
          </Row>
        ) : null}
        {emergency ? (
          <Text variant="caption" color={colors.textMuted}>
            {t('pay.emergencyHint', { minutes: rules?.emergencyResponseMinutes ?? 30 })}
          </Text>
        ) : (
          <>
        <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
          {days.map((d, i) => (
            <Chip
              key={i}
              label={dayLabel(d, i)}
              selected={dayIndex === i}
              disabled={SLOTS.every((s) => slotClosed(i, s.hour))}
              onPress={() => {
                setDayIndex(i);
                if (slot && slotClosed(i, SLOTS.find((s) => s.key === slot)!.hour)) setSlot(undefined);
              }}
            />
          ))}
        </Row>
        <Row gap={spacing.sm} style={{ flexWrap: 'wrap', marginTop: spacing.sm }}>
          {SLOTS.map((s) => (
            <Chip
              key={s.key}
              icon="time-outline"
              label={t(s.labelKey)}
              sublabel={s.time}
              selected={slot === s.key}
              disabled={dayIndex === undefined || slotClosed(dayIndex, s.hour)}
              onPress={() => setSlot(s.key)}
            />
          ))}
        </Row>
          </>
        )}
      </Section>

      <Section label={t('job.location')} error={fieldErrors.addressText}>
        <LocationPicker value={loc} onChange={setLoc} location={location} />
      </Section>

      {models.length > 1 ? (
        <Section label={t('pay.label')}>
          <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
            {models.map((m) => (
              <Chip key={m} label={t(`pay.${m}`)} selected={model === m} onPress={() => setModel(m)} />
            ))}
          </Row>
        </Section>
      ) : null}
      {model === 'HOURLY' ? (
        <Section label={t('pay.hours')}>
          <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
            {HOURS.map((h) => (
              <Chip key={h} label={String(h)} selected={hours === h} onPress={() => setHours(h)} />
            ))}
          </Row>
        </Section>
      ) : null}
      {model === 'FIXED' ? <TextField
        label={t('booking.yourBudget')}
        prefix="Rs."
        value={budget}
        onChangeText={(v) => setBudget(v.replace(/\D/g, ''))}
        keyboardType="number-pad"
        maxLength={8}
        error={fieldErrors.budgetMax}
      /> : null}

      {price?.total ? (
        <View style={{ gap: 2 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="bodyStrong">{t('pay.estimate')}</Text>
            <Text variant="h2" color={colors.primary}>
              {npr(price.total)}
            </Text>
          </Row>
          {price.emergencyFee ? (
            <Text variant="caption" color={colors.textMuted}>
              {t('pay.emergencyFee', { amount: npr(price.emergencyFee) })}
            </Text>
          ) : null}
          <PriceLines price={price.total} discount={promo.discount} />
          <View style={{ marginTop: spacing.md }}>
            <PromoField promo={promo} />
          </View>
        </View>
      ) : null}

      <Button title={t('booking.sendRequest')} kind="accent" icon="paper-plane-outline" loading={submitting} disabled={!promo.ready} onPress={onSubmit} />
    </Screen>
  );
}

function Section({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="label">{label}</Text>
      {children}
      {error ? (
        <Text variant="caption" color={colors.dangerText}>
          {t(error)}
        </Text>
      ) : null}
    </View>
  );
}
