import { directBookingSchema, isWithinWorkingHours, priceBooking, type PricingModel } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { usePromo } from '../../lib/promo';
import { useAddresses, useProvider, usePublicConfig } from '../../lib/queries';
import type { Booking } from '../../lib/types';
import { useApiForm } from '../../lib/useApiForm';
import { useLocation } from '../../lib/useLocation';
import { Chip } from '../../ui/Chip';
import { LocationPicker, type LocationValue } from '../../ui/LocationPicker';
import { PriceLines, PromoField } from '../../ui/PromoField';
import { Avatar, Button, ErrorBanner, Row, Text, TextField, VerificationBadge, colors, radius, spacing, themed, type IconName } from '../../ui';
import { mediaUrl } from '../../lib/api';

/** Start hours for each part of the day, in the phone's local time (Nepal time for real users). */
const SLOTS = [
  { key: 'MORNING', hour: 9, labelKey: 'job.morning', time: '09:00', icon: 'partly-sunny-outline' },
  { key: 'AFTERNOON', hour: 13, labelKey: 'job.afternoon', time: '13:00', icon: 'sunny-outline' },
  { key: 'EVENING', hour: 17, labelKey: 'job.evening', time: '17:00', icon: 'moon-outline' },
] as const;
const DAYS_AHEAD = 7;
const MAX_HOURS = 12;
/** What each step asks for. A problem the server finds takes people back to its step. */
const STEPS = [
  { title: 'booking.whatNeeded', fields: ['categoryId', 'title', 'description'] },
  { title: 'booking.stepWhen', fields: ['addressText', 'addressId', 'lat', 'scheduledAt'] },
  { title: 'booking.stepPrice', fields: ['budgetMax', 'hours', 'promoCode'] },
];
const LAST = STEPS.length - 1;

/** Customer books a specific worker. Creates a request the worker must accept (req. 3.6 / 3.8). */
export default function RequestBooking() {
  const { workerId, ...again } = useLocalSearchParams<{ workerId: string; title?: string; description?: string }>();
  const { t, name, npr, locale } = useI18n();
  const qc = useQueryClient();
  const provider = useProvider(workerId);
  const location = useLocation();
  const addresses = useAddresses();

  const [categoryId, setCategoryId] = useState<string>();
  const [title, setTitle] = useState(again.title ?? '');
  const [description, setDescription] = useState(again.description ?? '');
  const [dayIndex, setDayIndex] = useState<number>();
  const [slot, setSlot] = useState<(typeof SLOTS)[number]['key']>();
  const [loc, setLoc] = useState<LocationValue>({ addressText: '' });
  const [budget, setBudget] = useState('');
  const { fieldErrors, formError, submitting, submit, check, clear } = useApiForm();
  const [step, setStep] = useState(0);
  const [whenMissing, setWhenMissing] = useState(false);
  const [model, setModel] = useState<PricingModel>('FIXED');
  const [hours, setHours] = useState(2);
  const [emergency, setEmergency] = useState(false);
  const rules = usePublicConfig().data;

  // Back goes one step back, and only leaves from the first one.
  usePreventRemove(step > 0 && !submitting, ({ data, repeat }) => {
    // Being sent elsewhere, for example to log in again, is not going back.
    if (data.action.type === 'REPLACE') repeat();
    else setStep((n) => n - 1);
  });
  useEffect(() => {
    const wrong = STEPS.findIndex((x) => x.fields.some((f) => fieldErrors[f]));
    if (wrong >= 0) setStep(wrong);
  }, [fieldErrors]);

  const days = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return Array.from({ length: DAYS_AHEAD }, (_, i) => new Date(start.getTime() + i * 86400_000));
  }, []);
  const say = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString(locale === 'ne' ? 'ne-NP' : 'en-GB', o);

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

  const coords = loc.coords ? { lat: loc.coords.lat, lng: loc.coords.lng } : {};
  const values = {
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
  };

  const next = () => {
    const missing = step === 1 && !readyWhen;
    setWhenMissing(missing);
    if (check(directBookingSchema, values, STEPS[step].fields) && !missing) setStep(step + 1);
  };
  const send = () =>
    submit(directBookingSchema, values, async (data) => {
      const booking = await api<Booking>('POST', '/bookings/direct', { body: data });
      await qc.invalidateQueries({ queryKey: ['bookings'] });
      router.replace({ pathname: '/booking/[id]', params: { id: booking.id } });
    });

  const rateOf = (m: PricingModel) =>
    m === 'FIXED' ? t('booking.fixedHint') : m === 'HOURLY' ? t('booking.rateHint', { amount: npr(p.hourlyRate ?? 0) }) : t('booking.dayHint', { amount: npr((m === 'HALF_DAY' ? p.halfDayRate : p.fullDayRate) ?? 0) });
  const address = addresses.data?.find((x) => x.id === loc.addressId);
  const category = p.categories.find((c) => c.id === chosenCategory);
  const toPay = price?.total ? price.total - promo.discount : null;

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.surface }}>
      <Stack.Screen options={{ title: t('booking.requestTitle') }} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
        <ScrollView key={step} style={{ backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.xl, gap: spacing.xl }} keyboardShouldPersistTaps="handled">
          <View style={{ gap: spacing.md }}>
            <Row gap={spacing.sm}>
              {STEPS.map((x, i) => (
                <View key={x.title} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= step ? colors.accent : colors.border }} />
              ))}
            </Row>
            <View>
              <Text variant="caption" color={colors.textMuted}>
                {t('booking.step', { n: step + 1, total: STEPS.length })}
              </Text>
              <Text variant="h1" color={colors.primary}>
                {t(STEPS[step].title)}
              </Text>
            </View>
          </View>
          <ErrorBanner message={formError} />

          {step === 0 ? (
            <>
              <Row gap={spacing.md} style={styles.card}>
                <Avatar uri={mediaUrl(p.avatarUrl)} name={p.fullName} size={52} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="h3" numberOfLines={1}>
                    {p.fullName}
                  </Text>
                  <VerificationBadge level={p.verificationLevel} />
                  {rules ? (
                    <Text variant="caption" color={colors.textMuted}>
                      {t('booking.requestIntro', { name: p.fullName.split(' ')[0], hours: rules.providerResponseHours })}
                    </Text>
                  ) : null}
                </View>
              </Row>
              {p.categories.length > 1 ? (
                <Section label={t('job.category')} error={fieldErrors.categoryId ? 'errors.required' : undefined}>
                  <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
                    {p.categories.map((c) => (
                      <Chip
                        key={c.id}
                        label={name(c)}
                        selected={chosenCategory === c.id}
                        onPress={() => {
                          clear('categoryId');
                          setCategoryId(c.id);
                        }}
                      />
                    ))}
                  </Row>
                </Section>
              ) : null}
              <TextField
                label={t('booking.titleLabel')}
                placeholder={t('booking.whatNeededPlaceholder')}
                value={title}
                onChangeText={(v) => {
                  clear('title');
                  setTitle(v);
                }}
                error={fieldErrors.title}
                maxLength={120}
              />
              <TextField
                label={t('job.description')}
                placeholder={t('job.descriptionPlaceholder')}
                value={description}
                onChangeText={(v) => {
                  clear('description');
                  setDescription(v);
                }}
                multiline
                numberOfLines={5}
                style={{ minHeight: 120, textAlignVertical: 'top' }}
                error={fieldErrors.description}
                maxLength={3000}
              />
            </>
          ) : null}

          {step === 1 ? (
            <>
              {p.acceptsEmergency ? (
                <Row gap={spacing.md} style={[styles.card, emergency ? { borderColor: colors.danger, backgroundColor: colors.dangerSoft } : null]}>
                  <View style={[styles.round, { backgroundColor: colors.dangerSoft }]}>
                    <Ionicons name="flash" size={20} color={colors.dangerText} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyStrong">{t('pay.emergency')}</Text>
                    <Text variant="caption" color={colors.textMuted}>
                      {t('pay.emergencyHint', { minutes: rules?.emergencyResponseMinutes ?? 30 })}
                    </Text>
                  </View>
                  <Switch value={emergency} onValueChange={setEmergency} accessibilityLabel={t('pay.emergency')} trackColor={{ true: colors.danger, false: colors.borderStrong }} thumbColor="#fff" />
                </Row>
              ) : null}
              {emergency ? null : (
                <Section label={t('booking.when')} error={whenMissing && !readyWhen ? 'booking.pickTime' : undefined}>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -spacing.xl }} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.xl }}>
                    {days.map((d, i) => {
                      const on = dayIndex === i;
                      const closed = SLOTS.every((x) => slotClosed(i, x.hour));
                      return (
                        <Pressable
                          key={i}
                          disabled={closed}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: on, disabled: closed }}
                          accessibilityLabel={i === 0 ? t('booking.today') : i === 1 ? t('booking.tomorrow') : say(d, { weekday: 'long', day: 'numeric', month: 'long' })}
                          onPress={() => {
                            setDayIndex(i);
                            if (slot && slotClosed(i, SLOTS.find((x) => x.key === slot)!.hour)) setSlot(undefined);
                          }}
                          style={[styles.day, on ? styles.on : null, closed ? { opacity: 0.4 } : null]}
                        >
                          <Text variant="caption" color={on ? colors.onPrimary : colors.textMuted}>
                            {i === 0 ? t('booking.today') : say(d, { weekday: 'short' })}
                          </Text>
                          <Text variant="h2" color={on ? colors.onPrimary : colors.text}>
                            {say(d, { day: 'numeric' })}
                          </Text>
                          <Text variant="caption" color={on ? colors.onPrimary : colors.textMuted}>
                            {say(d, { month: 'short' })}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                  <Row gap={spacing.sm}>
                    {SLOTS.map((x) => {
                      const on = slot === x.key;
                      const closed = dayIndex === undefined || slotClosed(dayIndex, x.hour);
                      return (
                        <Pressable
                          key={x.key}
                          disabled={closed}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: on, disabled: closed }}
                          accessibilityLabel={`${t(x.labelKey)}, ${x.time}`}
                          onPress={() => setSlot(x.key)}
                          style={[styles.slot, on ? styles.on : null, closed ? { opacity: 0.4 } : null]}
                        >
                          <Ionicons name={x.icon} size={22} color={on ? colors.onPrimary : colors.accentText} />
                          <Text variant="label" color={on ? colors.onPrimary : colors.text}>
                            {t(x.labelKey)}
                          </Text>
                          <Text variant="caption" color={on ? colors.onPrimary : colors.textMuted}>
                            {x.time}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </Row>
                </Section>
              )}
              <Section label={t('job.location')} error={fieldErrors.addressText}>
                <LocationPicker
                  value={loc}
                  onChange={(v) => {
                    clear('addressText');
                    setLoc(v);
                  }}
                  location={location}
                />
              </Section>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <Section label={t('pay.label')}>
                {models.map((m) => {
                  const on = model === m;
                  return (
                    <Pressable
                      key={m}
                      onPress={() => setModel(m)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={t(`pay.${m}`)}
                      style={[styles.card, { gap: spacing.md }, on ? { borderColor: colors.primary } : null]}
                    >
                      <Row gap={spacing.md}>
                        <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? colors.primary : colors.textSubtle} />
                        <View style={{ flex: 1 }}>
                          <Text variant="bodyStrong">{t(`pay.${m}`)}</Text>
                          <Text variant="caption" color={colors.textMuted}>
                            {rateOf(m)}
                          </Text>
                        </View>
                      </Row>
                      {on && m === 'HOURLY' ? (
                        <Row style={{ justifyContent: 'space-between' }}>
                          <Text variant="label" style={{ flex: 1 }}>
                            {t('pay.hours')}
                          </Text>
                          <Step icon="remove" label={t('shop.less')} disabled={hours <= 1} onPress={() => setHours(hours - 1)} />
                          <Text variant="h3" style={{ minWidth: 70, textAlign: 'center' }}>
                            {t('pay.hoursCount', { count: hours })}
                          </Text>
                          <Step icon="add" label={t('shop.more')} disabled={hours >= MAX_HOURS} onPress={() => setHours(hours + 1)} />
                        </Row>
                      ) : null}
                      {on && m === 'FIXED' ? (
                        <TextField
                          label={t('booking.yourBudget')}
                          prefix="Rs."
                          value={budget}
                          onChangeText={(v) => setBudget(v.replace(/\D/g, ''))}
                          keyboardType="number-pad"
                          maxLength={8}
                          error={fieldErrors.budgetMax}
                        />
                      ) : null}
                    </Pressable>
                  );
                })}
              </Section>
              {price?.total ? <PromoField promo={promo} /> : null}

              <View style={[styles.card, { gap: spacing.md }]}>
                <Text variant="h3">{t('booking.checkTitle')}</Text>
                <Line icon="construct-outline" title={title} text={category ? name(category) : undefined} onEdit={() => setStep(0)} />
                <Line
                  icon={emergency ? 'flash-outline' : 'calendar-outline'}
                  title={emergency ? t('pay.emergency') : scheduledAt ? say(scheduledAt, { weekday: 'long', day: 'numeric', month: 'long' }) : ''}
                  text={emergency ? undefined : SLOTS.filter((x) => x.key === slot).map((x) => `${t(x.labelKey)}, ${x.time}`)[0]}
                  onEdit={() => setStep(1)}
                />
                <Line
                  icon="location-outline"
                  title={address?.label ?? (loc.addressText.trim() || t('booking.locationAdded'))}
                  text={address ? [address.line1, address.area, address.city].filter(Boolean).join(', ') : undefined}
                  onEdit={() => setStep(1)}
                />
                {price?.emergencyFee ? (
                  <Text variant="caption" color={colors.textMuted}>
                    {t('pay.emergencyFee', { amount: npr(price.emergencyFee) })}
                  </Text>
                ) : null}
                {price?.total ? <PriceLines price={price.total} discount={promo.discount} /> : null}
              </View>
            </>
          ) : null}
        </ScrollView>

        <Row gap={spacing.lg} style={styles.bar}>
          {step === LAST ? (
            <View style={{ flex: 1 }}>
              <Text variant="caption" color={colors.textMuted}>
                {t(toPay === null ? 'booking.priceLabel' : promo.discount ? 'promo.toPay' : 'pay.estimate')}
              </Text>
              <Text variant={toPay === null ? 'label' : 'h2'} color={colors.primary}>
                {toPay === null ? t('booking.priceLater') : npr(toPay)}
              </Text>
            </View>
          ) : null}
          {step === LAST ? (
            <Button title={t('booking.sendRequest')} kind="accent" loading={submitting} disabled={!promo.ready} onPress={send} style={{ flex: 1.4 }} />
          ) : (
            <Button title={t('common.next')} kind="accent" onPress={next} style={{ flex: 1 }} />
          )}
        </Row>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** One line of the summary; tapping goes back to change it. */
function Line({ icon, title, text, onEdit }: { icon: IconName; title: string; text?: string; onEdit: () => void }) {
  const { t } = useI18n();
  return (
    <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel={`${t('common.edit')}, ${title}`}>
      <Row gap={spacing.md}>
        <View style={styles.round}>
          <Ionicons name={icon} size={18} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong" numberOfLines={2}>
            {title}
          </Text>
          {text ? (
            <Text variant="caption" color={colors.textMuted} numberOfLines={2}>
              {text}
            </Text>
          ) : null}
        </View>
        <Text variant="label" color={colors.accentText}>
          {t('common.edit')}
        </Text>
      </Row>
    </Pressable>
  );
}

function Step({ icon, label, disabled, onPress }: { icon: IconName; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={[styles.round, disabled ? { opacity: 0.4 } : null]}>
      <Ionicons name={icon} size={20} color={colors.primary} />
    </Pressable>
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

const styles = themed(() =>
  StyleSheet.create({
    card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.border, padding: spacing.lg },
    round: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
    day: { width: 66, alignItems: 'center', paddingVertical: spacing.md, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface },
    slot: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: spacing.md, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface },
    on: { backgroundColor: colors.primary, borderColor: colors.primary },
    bar: { backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, paddingHorizontal: spacing.xl, paddingVertical: spacing.md },
  }),
);
