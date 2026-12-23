import { createProjectSchema } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { useList } from '../../lib/lists';
import { usePublicConfig } from '../../lib/queries';
import type { ProjectDetail } from '../../lib/types';
import { useApiForm } from '../../lib/useApiForm';
import { Chip } from '../../ui/Chip';
import { MoneyInput } from '../../ui/MoneyInput';
import { Button, Card, ErrorBanner, Row, Screen, Text, TextField, colors, spacing } from '../../ui';

const FINISHES = ['Basic', 'Standard', 'Premium'] as const;

export default function NewProject() {
  const { t, npr } = useI18n();
  const qc = useQueryClient();
  const config = usePublicConfig().data;
  // Filled in when they come from the house on the home screen.
  const from = useLocalSearchParams<{ area?: string; budget?: string }>();
  const [name, setName] = useState('');
  const types = useList('PROJECT_TYPE').choices();
  const [type, setType] = useState(types[0]?.key ?? '');
  const [address, setAddress] = useState('');
  const [area, setArea] = useState(from.area ?? '');
  const [budget, setBudget] = useState(from.budget ?? '');
  const { fieldErrors, formError, submitting, submit } = useApiForm();

  // Only a new house can be priced by floor area. Staff set the rates; 0 hides one.
  const estimates =
    type === 'NEW_BUILD' && Number(area) > 0
      ? FINISHES.map((f) => ({ f, total: Number(area) * (config?.[`buildCost${f}`] ?? 0) })).filter((e) => e.total > 0)
      : [];

  const save = () =>
    submit(
      createProjectSchema,
      { name, type, addressText: address.trim() || undefined, areaSqft: area ? Number(area) : undefined, budget: budget ? Number(budget) : undefined },
      async (data) => {
        const p = await api<ProjectDetail>('POST', '/projects', { body: data });
        await qc.invalidateQueries({ queryKey: ['projects'] });
        router.replace({ pathname: '/projects/[id]', params: { id: p.id } });
      },
    );

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('project.new') }} />
      <ErrorBanner message={formError} />
      <TextField label={t('project.name')} placeholder={t('project.namePlaceholder')} value={name} onChangeText={setName} maxLength={120} error={fieldErrors.name} />
      <View style={{ gap: spacing.sm }}>
        <Text variant="label">{t('project.typeLabel')}</Text>
        <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
          {types.map((x) => (
            <Chip key={x.key} icon={x.icon} label={x.label} selected={type === x.key} onPress={() => setType(x.key)} />
          ))}
        </Row>
      </View>
      <TextField label={t('project.where')} placeholder={t('address.line1Placeholder')} value={address} onChangeText={setAddress} maxLength={250} />
      <TextField label={t('project.area')} value={area} onChangeText={(v) => setArea(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={7} error={fieldErrors.areaSqft} />
      {estimates.length ? (
        <Card style={{ gap: spacing.sm }}>
          <Text variant="h3">{t('project.roughCost')}</Text>
          <Text variant="caption" color={colors.textMuted}>
            {t('project.roughCostHint')}
          </Text>
          {estimates.map((e) => (
            <Row key={e.f} style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <Text>{t(`project.finish${e.f}`)}</Text>
                <Text variant="bodyStrong" color={colors.primary}>
                  {npr(e.total)}
                </Text>
              </View>
              <Button title={t('project.useAsBudget')} kind="ghost" onPress={() => setBudget(String(e.total))} />
            </Row>
          ))}
        </Card>
      ) : null}
      <MoneyInput label={t('project.budget')} value={budget} onChange={setBudget} error={fieldErrors.budget} />
      <Button title={t('project.create')} kind="accent" loading={submitting} onPress={save} />
    </Screen>
  );
}
