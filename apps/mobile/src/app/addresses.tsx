import Ionicons from '@expo/vector-icons/Ionicons';
import { addressSchema } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { api } from '../lib/api';
import { confirm } from '../lib/confirm';
import { useI18n } from '../lib/i18n';
import { useAddresses } from '../lib/queries';
import { useApiForm } from '../lib/useApiForm';
import { useLocation } from '../lib/useLocation';
import { Chip } from '../ui/Chip';
import { Badge, Button, Card, EmptyState, ErrorBanner, Row, Screen, Text, TextField, colors, spacing } from '../ui';

/** Customer's saved places (req. 3.1), used when booking or posting jobs. */
export default function Addresses() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const list = useAddresses();
  const location = useLocation();
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState('');
  const [line1, setLine1] = useState('');
  const [area, setArea] = useState('');
  const [city, setCity] = useState('Kathmandu');
  const [landmark, setLandmark] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const { fieldErrors, formError, submitting, submit } = useApiForm();
  const refresh = () => qc.invalidateQueries({ queryKey: ['addresses'] });

  const save = () =>
    submit(
      addressSchema,
      { label, line1, area: area.trim() || undefined, city, landmark: landmark.trim() || undefined, lat: coords?.lat, lng: coords?.lng },
      async (data) => {
        await api('POST', '/me/addresses', { body: data });
        await refresh();
        setAdding(false);
        setLabel('');
        setLine1('');
        setArea('');
        setLandmark('');
        setCoords(null);
      },
    );

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('address.title') }} />
      {(list.data ?? []).map((a) => (
        <Card key={a.id}>
          <Row gap={spacing.md} style={{ alignItems: 'flex-start' }}>
            <Ionicons name={a.isDefault ? 'home' : 'location-outline'} size={22} color={colors.primary} />
            <View style={{ flex: 1, gap: 2 }}>
              <Row gap={spacing.sm}>
                <Text variant="h3">{a.label}</Text>
                {a.isDefault ? <Badge label={t('address.isDefault')} tone="info" /> : null}
              </Row>
              <Text color={colors.textMuted}>{[a.line1, a.area, a.city].filter(Boolean).join(', ')}</Text>
              {!a.isDefault ? (
                <Pressable
                  onPress={async () => {
                    await api('PATCH', `/me/addresses/${a.id}`, {
                      body: { label: a.label, line1: a.line1, area: a.area ?? undefined, city: a.city, lat: a.lat ?? undefined, lng: a.lng ?? undefined, isDefault: true },
                    });
                    await refresh();
                  }}
                >
                  <Text variant="label" color={colors.primary} style={{ marginTop: spacing.xs }}>
                    {t('address.makeDefault')}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <Pressable
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t('common.delete')}
              onPress={async () => {
                if (!(await confirm(t('common.delete'), a.label, t('common.yes'), t('common.no')))) return;
                await api('DELETE', `/me/addresses/${a.id}`).catch(() => {});
                await refresh();
              }}
            >
              <Ionicons name="trash-outline" size={20} color={colors.textMuted} />
            </Pressable>
          </Row>
        </Card>
      ))}
      {list.data?.length === 0 && !adding ? <EmptyState icon="location-outline" message={t('address.empty')} /> : null}

      {adding ? (
        <Card style={{ gap: spacing.md }}>
          <ErrorBanner message={formError} />
          <TextField label={t('address.label')} placeholder={t('address.labelPlaceholder')} value={label} onChangeText={setLabel} error={fieldErrors.label ? 'errors.required' : undefined} maxLength={40} />
          <TextField label={t('address.line1')} placeholder={t('address.line1Placeholder')} value={line1} onChangeText={setLine1} error={fieldErrors.line1} maxLength={200} />
          <Row gap={spacing.md} style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <TextField label={t('address.area')} value={area} onChangeText={setArea} maxLength={100} />
            </View>
            <View style={{ flex: 1 }}>
              <TextField label={t('address.city')} value={city} onChangeText={setCity} error={fieldErrors.city ? 'errors.required' : undefined} maxLength={60} />
            </View>
          </Row>
          <TextField label={t('address.landmark')} value={landmark} onChangeText={setLandmark} maxLength={120} />
          <Row>
            <Chip
              icon={coords ? 'checkmark-circle' : 'locate-outline'}
              label={coords ? t('address.pinned') : t('job.useCurrentLocation')}
              selected={!!coords}
              onPress={async () => {
                if (coords) return setCoords(null);
                const c = location.coords ?? (await location.request());
                if (c) setCoords(c);
              }}
            />
          </Row>
          <Row gap={spacing.sm}>
            <Button title={t('common.cancel')} kind="outline" style={{ flex: 1 }} onPress={() => setAdding(false)} />
            <Button title={t('common.save')} kind="accent" style={{ flex: 1 }} loading={submitting} onPress={save} />
          </Row>
        </Card>
      ) : (
        <Button title={t('address.add')} kind="accent" icon="add-circle-outline" onPress={() => setAdding(true)} />
      )}
    </Screen>
  );
}
