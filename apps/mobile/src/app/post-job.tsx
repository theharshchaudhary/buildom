import Ionicons from '@expo/vector-icons/Ionicons';
import { createJobSchema } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useCategories } from '../lib/queries';
import type { Job } from '../lib/types';
import { appendFile, type PickedImage } from '../lib/upload';
import { useApiForm } from '../lib/useApiForm';
import { useLocation } from '../lib/useLocation';
import { Chip } from '../ui/Chip';
import { LocationPicker, type LocationValue } from '../ui/LocationPicker';
import { PhotoPicker } from '../ui/PhotoPicker';
import { Button, ErrorBanner, Row, Screen, Text, TextField, colors, radius, spacing, type IconName } from '../ui';

const SLOTS = [
  { key: 'MORNING', labelKey: 'job.morning' },
  { key: 'AFTERNOON', labelKey: 'job.afternoon' },
  { key: 'EVENING', labelKey: 'job.evening' },
  { key: 'ANY', labelKey: 'job.anyTime' },
] as const;

/** Trades offered under "Build" on the home screen. */
const BUILD = ['building-contractor', 'engineering', 'architecture', 'masonry', 'tile-work', 'painting', 'carpentry', 'welding', 'roofing', 'flooring', 'glass-aluminium'];

/** Customer posts a job to matching verified workers, who reply with quotes (req. 3.6). */
export default function PostJob() {
  const params = useLocalSearchParams<{ categoryId?: string; kind?: string; projectId?: string; address?: string }>();
  const { t, name, locale } = useI18n();
  const qc = useQueryClient();
  const categories = useCategories();
  const building = params.kind === 'build';
  const location = useLocation();

  const [categoryId, setCategoryId] = useState(params.categoryId);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<PickedImage[]>([]);
  const [dayIndex, setDayIndex] = useState<number>();
  const [slot, setSlot] = useState<(typeof SLOTS)[number]['key']>('ANY');
  const [loc, setLoc] = useState<LocationValue>({ addressText: params.address ?? '' });
  const [budgetMin, setBudgetMin] = useState('');
  const [budgetMax, setBudgetMax] = useState('');
  const { fieldErrors, formError, submitting, submit } = useApiForm();

  const days = useMemo(() => {
    const start = new Date();
    start.setHours(12, 0, 0, 0);
    return Array.from({ length: 7 }, (_, i) => new Date(start.getTime() + i * 86400_000));
  }, []);
  const dayLabel = (d: Date, i: number) =>
    i === 0 ? t('booking.today') : i === 1 ? t('booking.tomorrow') : d.toLocaleDateString(locale === 'ne' ? 'ne-NP' : 'en-GB', { weekday: 'short', day: 'numeric' });
  const num = (v: string) => (v ? Number(v) : undefined);

  const onSubmit = () =>
    submit(
      createJobSchema,
      {
        categoryId: categoryId ?? '',
        title,
        description,
        addressId: loc.addressId,
        addressText: loc.addressText.trim() || undefined,
        lat: loc.coords?.lat,
        lng: loc.coords?.lng,
        preferredDate: dayIndex === undefined ? undefined : days[dayIndex],
        preferredTimeSlot: slot,
        budgetMin: num(budgetMin),
        budgetMax: num(budgetMax),
        projectId: params.projectId,
      },
      async (data) => {
        const job = await api<Job>('POST', '/jobs', { body: data });
        if (photos.length) {
          const form = new FormData();
          for (const p of photos) await appendFile(form, 'files', p);
          await api('POST', `/jobs/${job.id}/attachments`, { form });
        }
        if (params.projectId) void qc.invalidateQueries({ queryKey: ['project'] });
        await qc.invalidateQueries({ queryKey: ['my-jobs'] });
        router.replace({ pathname: '/job/[id]', params: { id: job.id } });
      },
    );

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t(building ? 'job.buildTitle' : 'job.postTitle') }} />
      <Text color={colors.textMuted}>{t('home.postJobHint')}</Text>
      <ErrorBanner message={formError} />

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">{t('job.category')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {(categories.data ?? []).filter((c) => !building || BUILD.includes(c.slug)).map((c) => {
            const on = categoryId === c.id;
            return (
              <Pressable
                key={c.id}
                onPress={() => setCategoryId(c.id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={{
                  width: '31%',
                  flexGrow: 1,
                  alignItems: 'center',
                  gap: 4,
                  paddingVertical: spacing.md,
                  borderRadius: radius.md,
                  borderWidth: 1.5,
                  borderColor: on ? colors.primary : colors.border,
                  backgroundColor: on ? colors.primarySoft : colors.surface,
                }}
              >
                <Ionicons name={c.icon as IconName} size={22} color={on ? colors.primary : colors.textMuted} />
                <Text variant="caption" color={on ? colors.primary : colors.text} numberOfLines={1}>
                  {name(c)}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {fieldErrors.categoryId ? (
          <Text variant="caption" color={colors.dangerText}>
            {t('errors.required')}
          </Text>
        ) : null}
      </View>

      <TextField label={t('job.title')} placeholder={t('job.titlePlaceholder')} value={title} onChangeText={setTitle} error={fieldErrors.title} maxLength={120} />
      <TextField
        label={t('job.description')}
        placeholder={t('job.descriptionPlaceholder')}
        value={description}
        onChangeText={setDescription}
        multiline
        style={{ minHeight: 96, textAlignVertical: 'top' }}
        error={fieldErrors.description}
        maxLength={3000}
      />

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">{t('job.photos')}</Text>
        <PhotoPicker value={photos} onChange={setPhotos} />
        <Text variant="caption" color={colors.textMuted}>
          {t('job.photosHint')}
        </Text>
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">{t('job.location')}</Text>
        <LocationPicker value={loc} onChange={setLoc} location={location} />
        {fieldErrors.addressText ? (
          <Text variant="caption" color={colors.dangerText}>
            {t(fieldErrors.addressText)}
          </Text>
        ) : null}
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">{t('job.whenOptional')}</Text>
        <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
          {days.map((d, i) => (
            <Chip key={i} label={dayLabel(d, i)} selected={dayIndex === i} onPress={() => setDayIndex(dayIndex === i ? undefined : i)} />
          ))}
        </Row>
        <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
          {SLOTS.map((s) => (
            <Chip key={s.key} icon="time-outline" label={t(s.labelKey)} selected={slot === s.key} onPress={() => setSlot(s.key)} />
          ))}
        </Row>
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">{t('job.budget')}</Text>
        <Row gap={spacing.md} style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <TextField prefix="Rs." placeholder={t('job.budgetFrom')} value={budgetMin} onChangeText={(v) => setBudgetMin(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={8} />
          </View>
          <View style={{ flex: 1 }}>
            <TextField prefix="Rs." placeholder={t('job.budgetTo')} value={budgetMax} onChangeText={(v) => setBudgetMax(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={8} error={fieldErrors.budgetMax} />
          </View>
        </Row>
      </View>

      <Button title={t('job.post')} kind="accent" icon="megaphone-outline" loading={submitting} onPress={onSubmit} />
    </Screen>
  );
}
