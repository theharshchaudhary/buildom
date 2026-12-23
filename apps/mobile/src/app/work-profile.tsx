import { PROVIDER_TYPES, workerProfileSchema, type ProviderType } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Switch, View } from 'react-native';
import { goBack } from '../lib/goBack';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useCategories, useWorkerSelf } from '../lib/queries';
import { useApiForm } from '../lib/useApiForm';
import { useLocation } from '../lib/useLocation';
import { Chip } from '../ui/Chip';
import { Button, Card, ErrorBanner, Row, Screen, Text, TextField, colors, spacing, type IconName } from '../ui';

const RADII = [5, 10, 15, 25];
const DAYS = [0, 1, 2, 3, 4, 5, 6];

/** Worker fills in what they do, where and for how much (req. 5.1 / 5.3). */
export default function WorkProfile() {
  const { t, name } = useI18n();
  const qc = useQueryClient();
  const categories = useCategories();
  const self = useWorkerSelf();
  const location = useLocation();

  const [providerType, setProviderType] = useState<ProviderType>('INDIVIDUAL');
  const [company, setCompany] = useState('');
  const [team, setTeam] = useState('');
  const [license, setLicense] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [experience, setExperience] = useState('');
  const [specs, setSpecs] = useState('');
  const [rate, setRate] = useState('');
  const [city, setCity] = useState('');
  const [base, setBase] = useState<{ lat: number; lng: number } | null>(null);
  const [radiusKm, setRadiusKm] = useState(10);
  const [available, setAvailable] = useState(true);
  const [bio, setBio] = useState('');
  const [halfDay, setHalfDay] = useState('');
  const [fullDay, setFullDay] = useState('');
  const [emergency, setEmergency] = useState(false);
  const [workDays, setWorkDays] = useState<number[]>(DAYS);
  const [startHour, setStartHour] = useState('7');
  const [endHour, setEndHour] = useState('20');
  const [loaded, setLoaded] = useState(false);
  const { fieldErrors, formError, submitting, submit } = useApiForm();

  // Prefill from the saved profile once.
  useEffect(() => {
    const p = self.data;
    if (!p || loaded) return;
    setProviderType(p.providerType ?? 'INDIVIDUAL');
    setCompany(p.companyName ?? '');
    setTeam(p.teamSize ? String(p.teamSize) : '');
    setLicense(p.licenseNo ?? '');
    setSkills(p.categoryIds);
    setExperience(p.experienceYears ? String(p.experienceYears) : '');
    setSpecs((p.specializations ?? []).join(', '));
    setRate(p.hourlyRate ? String(p.hourlyRate) : '');
    setCity(p.city ?? '');
    if (p.baseLat != null && p.baseLng != null) setBase({ lat: p.baseLat, lng: p.baseLng });
    setRadiusKm(p.serviceRadiusKm ?? 10);
    setAvailable(p.isAvailable);
    setBio(p.bio ?? '');
    setHalfDay(p.halfDayRate ? String(p.halfDayRate) : '');
    setFullDay(p.fullDayRate ? String(p.fullDayRate) : '');
    setEmergency(p.acceptsEmergency);
    setWorkDays(p.workDays);
    setStartHour(String(p.workStartHour));
    setEndHour(String(p.workEndHour));
    setLoaded(true);
  }, [self.data, loaded]);

  if (self.isLoading) return <ActivityIndicator style={{ marginTop: spacing.huge }} color={colors.primary} />;

  const toggle = (id: string) => setSkills((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const professional = providerType !== 'INDIVIDUAL';

  const onSave = () =>
    submit(
      workerProfileSchema,
      {
        providerType,
        companyName: (professional && company.trim()) || null,
        teamSize: providerType === 'CONTRACTOR' && team ? Number(team) : null,
        licenseNo: (professional && license.trim()) || null,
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
        halfDayRate: halfDay ? Number(halfDay) : null,
        fullDayRate: fullDay ? Number(fullDay) : null,
        acceptsEmergency: emergency,
        workDays,
        workStartHour: Number(startHour || 0),
        workEndHour: Number(endHour || 24),
      },
      async (data) => {
        await api('PUT', '/worker/profile', { body: data });
        await qc.invalidateQueries({ queryKey: ['worker-self'] });
        await qc.invalidateQueries({ queryKey: ['worker-feed'] });
        goBack();
      },
    );

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('worker.profileTitle') }} />
      <ErrorBanner message={formError} />

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">{t('worker.iAm')}</Text>
        <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
          {PROVIDER_TYPES.map((x) => (
            <Chip key={x} label={t(`provider.type.${x}`)} selected={providerType === x} onPress={() => setProviderType(x)} />
          ))}
        </Row>
      </View>
      {professional ? (
        <>
          <TextField label={t('worker.company')} placeholder={t('worker.companyPlaceholder')} value={company} onChangeText={setCompany} maxLength={100} error={fieldErrors.companyName} />
          <Row gap={spacing.md} style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 2 }}>
              <TextField label={t(providerType === 'CONTRACTOR' ? 'worker.registrationNo' : 'worker.licenseNo')} value={license} onChangeText={setLicense} maxLength={60} error={fieldErrors.licenseNo} />
            </View>
            {providerType === 'CONTRACTOR' ? (
              <View style={{ flex: 1 }}>
                <TextField label={t('worker.teamSize')} value={team} onChangeText={(v) => setTeam(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={4} error={fieldErrors.teamSize} />
              </View>
            ) : null}
          </Row>
          <Text variant="caption" color={colors.textMuted}>
            {t('worker.licenseHint')}
          </Text>
        </>
      ) : null}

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
        <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
          {[...new Set([...RADII, radiusKm])].sort((a, b) => a - b).map((r) => (
            <Chip key={r} label={t('common.km', { value: r })} selected={radiusKm === r} onPress={() => setRadiusKm(r)} />
          ))}
        </Row>
      </View>

      <Row gap={spacing.md} style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <TextField label={t('worker.halfDayRate')} prefix="Rs." value={halfDay} onChangeText={(v) => setHalfDay(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={7} />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label={t('worker.fullDayRate')} prefix="Rs." value={fullDay} onChangeText={(v) => setFullDay(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={7} />
        </View>
      </Row>

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">{t('worker.workDays')}</Text>
        <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
          {DAYS.map((d) => (
            <Chip key={d} label={t(`worker.days.d${d}`)} selected={workDays.includes(d)} onPress={() => setWorkDays((w) => (w.includes(d) ? w.filter((x) => x !== d) : [...w, d].sort()))} />
          ))}
        </Row>
        {fieldErrors.workDays ? (
          <Text variant="caption" color={colors.dangerText}>
            {t(fieldErrors.workDays)}
          </Text>
        ) : null}
        <Text variant="label">{t('worker.workHours')}</Text>
        <Row gap={spacing.md} style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <TextField label={t('worker.from')} value={startHour} onChangeText={(v) => setStartHour(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={2} />
          </View>
          <View style={{ flex: 1 }}>
            <TextField label={t('worker.until')} value={endHour} onChangeText={(v) => setEndHour(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={2} error={fieldErrors.workEndHour ? 'errors.workHours' : undefined} />
          </View>
        </Row>
      </View>

      <Card>
        <Row gap={spacing.md}>
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{t('worker.emergency')}</Text>
            <Text variant="caption" color={colors.textMuted}>
              {t('worker.emergencyHint')}
            </Text>
          </View>
          <Switch value={emergency} onValueChange={setEmergency} trackColor={{ true: colors.primary, false: colors.borderStrong }} thumbColor="#fff" />
        </Row>
      </Card>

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
