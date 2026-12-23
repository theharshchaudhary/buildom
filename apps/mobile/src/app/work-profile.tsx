import { workerProfileSchema } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Switch, View } from 'react-native';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useCategories, useWorkerSelf } from '../lib/queries';
import { useApiForm } from '../lib/useApiForm';
import { useLocation } from '../lib/useLocation';
import { Chip } from '../ui/Chip';
import { Button, Card, ErrorBanner, Row, Screen, Text, TextField, colors, spacing, type IconName } from '../ui';

const RADII = [5, 10, 15, 25];

/** Worker fills in what they do, where and for how much (req. 5.1 / 5.3). */
export default function WorkProfile() {
  const { t, name } = useI18n();
  const qc = useQueryClient();
  const categories = useCategories();
  const self = useWorkerSelf();
  const location = useLocation();

  const [skills, setSkills] = useState<string[]>([]);
  const [experience, setExperience] = useState('');
  const [specs, setSpecs] = useState('');
  const [rate, setRate] = useState('');
  const [city, setCity] = useState('');
  const [base, setBase] = useState<{ lat: number; lng: number } | null>(null);
  const [radiusKm, setRadiusKm] = useState(10);
  const [available, setAvailable] = useState(true);
  const [bio, setBio] = useState('');
  const [loaded, setLoaded] = useState(false);
  const { fieldErrors, formError, submitting, submit } = useApiForm();

  // Prefill from the saved profile once.
  useEffect(() => {
    const p = self.data;
    if (!p || loaded) return;
    setSkills(p.categoryIds);
    setExperience(p.experienceYears ? String(p.experienceYears) : '');
    setSpecs((p.specializations ?? []).join(', '));
    setRate(p.hourlyRate ? String(p.hourlyRate) : '');
    setCity(p.city ?? '');
    if (p.baseLat != null && p.baseLng != null) setBase({ lat: p.baseLat, lng: p.baseLng });
    setRadiusKm(p.serviceRadiusKm ?? 10);
    setAvailable(p.isAvailable);
    setBio(p.bio ?? '');
    setLoaded(true);
  }, [self.data, loaded]);

  if (self.isLoading) return <ActivityIndicator style={{ marginTop: spacing.huge }} color={colors.primary} />;

  const toggle = (id: string) => setSkills((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const onSave = () =>
    submit(
      workerProfileSchema,
      {
        categoryIds: skills,
        experienceYears: experience ? Number(experience) : 0,
        specializations: specs.split(',').map((s) => s.trim()).filter(Boolean),
        hourlyRate: rate ? Number(rate) : undefined,
        city,
        baseLat: base?.lat,
        baseLng: base?.lng,
        serviceRadiusKm: radiusKm,
        isAvailable: available,
        bio: bio.trim() || undefined,
      },
      async (data) => {
        await api('PUT', '/worker/profile', { body: data });
        await qc.invalidateQueries({ queryKey: ['worker-self'] });
        await qc.invalidateQueries({ queryKey: ['worker-feed'] });
        router.back();
      },
    );

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('worker.profileTitle') }} />
      <ErrorBanner message={formError} />

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">{t('worker.skills')}</Text>
        <Text variant="caption" color={colors.textMuted}>
          {t('worker.skillsHint')}
        </Text>
        <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
          {(categories.data ?? []).map((c) => (
            <Chip key={c.id} icon={c.icon as IconName} label={name(c)} selected={skills.includes(c.id)} onPress={() => toggle(c.id)} />
          ))}
        </Row>
        {fieldErrors.categoryIds ? (
          <Text variant="caption" color={colors.dangerText}>
            {t(fieldErrors.categoryIds)}
          </Text>
        ) : null}
      </View>

      <Row gap={spacing.md} style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <TextField label={t('worker.experience')} value={experience} onChangeText={(v) => setExperience(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={2} />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label={t('worker.rate')} prefix="Rs." value={rate} onChangeText={(v) => setRate(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={6} error={fieldErrors.hourlyRate} />
        </View>
      </Row>
      <TextField label={t('worker.specializations')} placeholder={t('worker.specializationsPlaceholder')} value={specs} onChangeText={setSpecs} />

      <View style={{ gap: spacing.sm }}>
        <TextField label={t('worker.city')} placeholder="Kathmandu" value={city} onChangeText={setCity} error={fieldErrors.city ? 'errors.required' : undefined} />
        <Text variant="label">{t('worker.base')}</Text>
        <Row>
          <Chip
            icon={base ? 'checkmark-circle' : 'locate-outline'}
            label={base ? t('worker.baseSet') : t('job.useCurrentLocation')}
            selected={!!base}
            onPress={async () => {
              const c = location.coords ?? (await location.request());
              if (c) setBase(c);
            }}
          />
        </Row>
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">{t('worker.radius')}</Text>
        <Row gap={spacing.sm}>
          {RADII.map((r) => (
            <Chip key={r} label={t('common.km', { value: r })} selected={radiusKm === r} onPress={() => setRadiusKm(r)} />
          ))}
        </Row>
      </View>

      <Card>
        <Row gap={spacing.md}>
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{t('worker.available')}</Text>
            <Text variant="caption" color={colors.textMuted}>
              {t('worker.availableHint')}
            </Text>
          </View>
          <Switch value={available} onValueChange={setAvailable} trackColor={{ true: colors.primary, false: colors.borderStrong }} thumbColor="#fff" />
        </Row>
      </Card>

      <TextField label={t('worker.bio')} placeholder={t('worker.bioPlaceholder')} value={bio} onChangeText={setBio} multiline style={{ minHeight: 80, textAlignVertical: 'top' }} maxLength={1000} />

      <Button title={t('worker.save')} kind="accent" icon="checkmark" loading={submitting} onPress={onSave} />
    </Screen>
  );
}
