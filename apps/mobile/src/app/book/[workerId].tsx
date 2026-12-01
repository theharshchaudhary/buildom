import { directBookingSchema } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { api } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { useAddresses, useProvider } from '../../lib/queries';
import type { Booking } from '../../lib/types';
import { useApiForm } from '../../lib/useApiForm';
import { useLocation } from '../../lib/useLocation';
import { Chip } from '../../ui/Chip';
import { Avatar, Button, ErrorBanner, Row, Screen, Text, TextField, VerificationBadge, colors, spacing } from '../../ui';
import { mediaUrl } from '../../lib/api';

/** Start hours for each part of the day, in the phone's local time (Nepal time for real users). */
const SLOTS = [
  { key: 'MORNING', hour: 9, labelKey: 'job.morning', time: '9:00' },
  { key: 'AFTERNOON', hour: 13, labelKey: 'job.afternoon', time: '1:00' },
  { key: 'EVENING', hour: 17, labelKey: 'job.evening', time: '5:00' },
] as const;
const DAYS_AHEAD = 7;

/** Customer books a specific worker. Creates a request the worker must accept (req. 3.6 / 3.8). */
export default function RequestBooking() {
  const { workerId } = useLocalSearchParams<{ workerId: string }>();
  const { t, name, locale } = useI18n();
  const qc = useQueryClient();
  const provider = useProvider(workerId);
  const addresses = useAddresses();
  const location = useLocation();

  const [categoryId, setCategoryId] = useState<string>();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dayIndex, setDayIndex] = useState<number>();
  const [slot, setSlot] = useState<(typeof SLOTS)[number]['key']>();
  const [addressId, setAddressId] = useState<string>();
  const [addressText, setAddressText] = useState('');
  const [useGps, setUseGps] = useState(false);
  const [budget, setBudget] = useState('');
  const { fieldErrors, formError, submitting, submit } = useApiForm();
  const [whenMissing, setWhenMissing] = useState(false);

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
  if (!p) return <ActivityIndicator style={{ marginTop: spacing.huge }} color={colors.primary} />;
  const chosenCategory = categoryId ?? (p.categories.length === 1 ? p.categories[0].id : undefined);

  const onSubmit = () => {
    // Validate every field in one go; a missing day/time is reported next to the time picker.
    setWhenMissing(!scheduledAt);
    const coords = useGps && location.coords ? { lat: location.coords.lat, lng: location.coords.lng } : {};
    return submit(
      directBookingSchema,
      {
        targetWorkerId: p.id,
        categoryId: chosenCategory ?? '',
        title,
        description,
        addressId,
        addressText: addressText.trim() || undefined,
        ...coords,
        scheduledAt: scheduledAt ?? new Date(Date.now() + 86400_000),
        preferredDate: scheduledAt,
        preferredTimeSlot: slot,
        budgetMax: budget ? Number(budget.replace(/\D/g, '')) : undefined,
      },
      async (data) => {
        if (!scheduledAt) return;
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
      <Text color={colors.textMuted}>{t('booking.requestIntro', { name: p.fullName.split(' ')[0] })}</Text>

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

      <Section label={t('booking.when')} error={whenMissing && !scheduledAt ? 'booking.pickTime' : undefined}>
        <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
          {days.map((d, i) => (
            <Chip
              key={i}
              label={dayLabel(d, i)}
              selected={dayIndex === i}
              disabled={SLOTS.every((s) => slotInPast(i, s.hour))}
              onPress={() => {
                setDayIndex(i);
                if (slot && slotInPast(i, SLOTS.find((s) => s.key === slot)!.hour)) setSlot(undefined);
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
              disabled={dayIndex === undefined || slotInPast(dayIndex, s.hour)}
              onPress={() => setSlot(s.key)}
            />
          ))}
        </Row>
      </Section>

      <Section label={t('job.location')} error={fieldErrors.addressText}>
        {addresses.data?.length ? (
          <Row gap={spacing.sm} style={{ flexWrap: 'wrap', marginBottom: spacing.sm }}>
            {addresses.data.map((a) => (
              <Chip
                key={a.id}
                icon="home-outline"
                label={a.label}
                sublabel={a.area ?? a.city}
                selected={addressId === a.id}
                onPress={() => setAddressId(addressId === a.id ? undefined : a.id)}
              />
            ))}
          </Row>
        ) : null}
        <Chip
          icon={useGps && location.coords ? 'checkmark-circle' : 'locate-outline'}
          label={useGps && location.coords ? t('booking.locationAdded') : t('job.useCurrentLocation')}
          selected={useGps && !!location.coords}
          onPress={async () => {
            if (useGps) return setUseGps(false);
            if (!location.coords) await location.request();
            setUseGps(true); // shows as added once coordinates arrive
          }}
        />
        <View style={{ marginTop: spacing.sm }}>
          <TextField placeholder={t('job.enterAddress')} value={addressText} onChangeText={setAddressText} maxLength={250} />
        </View>
      </Section>

      <TextField
        label={t('booking.yourBudget')}
        prefix="Rs."
        value={budget}
        onChangeText={(v) => setBudget(v.replace(/\D/g, ''))}
        keyboardType="number-pad"
        maxLength={8}
        error={fieldErrors.budgetMax}
      />

      <Button title={t('booking.sendRequest')} kind="accent" icon="paper-plane-outline" loading={submitting} onPress={onSubmit} />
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
