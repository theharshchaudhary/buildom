import Ionicons from '@expo/vector-icons/Ionicons';
import { portfolioItemSchema } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { api, mediaUrl } from '../lib/api';
import { confirm } from '../lib/confirm';
import { useI18n } from '../lib/i18n';
import { useWorkerSelf } from '../lib/queries';
import { appendFile, type PickedImage } from '../lib/upload';
import { useApiForm } from '../lib/useApiForm';
import { PhotoPicker } from '../ui/PhotoPicker';
import { Button, Card, EmptyState, ErrorBanner, Row, Screen, Text, TextField, colors, radius, spacing } from '../ui';

/** Worker's past work with photos, shown on their public profile (req. 5.3). */
export default function Portfolio() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const self = useWorkerSelf();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<PickedImage[]>([]);
  const { fieldErrors, formError, submitting, submit } = useApiForm();
  const items = self.data?.portfolio ?? [];

  const save = () =>
    submit(portfolioItemSchema, { title, description: description.trim() || undefined }, async (data) => {
      const form = new FormData();
      form.append('title', data.title);
      if (data.description) form.append('description', data.description);
      for (const p of photos) await appendFile(form, 'files', p);
      await api('POST', '/worker/portfolio', { form });
      await qc.invalidateQueries({ queryKey: ['worker-self'] });
      setAdding(false);
      setTitle('');
      setDescription('');
      setPhotos([]);
    });

  const remove = async (id: string) => {
    if (!(await confirm(t('common.delete'), t('booking.confirmAction'), t('common.yes'), t('common.no')))) return;
    await api('DELETE', `/worker/portfolio/${id}`).catch(() => {});
    await qc.invalidateQueries({ queryKey: ['worker-self'] });
  };

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('worker.portfolioTitle') }} />
      {adding ? (
        <Card style={{ gap: spacing.md }}>
          <ErrorBanner message={formError} />
          <TextField label={t('worker.workTitle')} placeholder={t('worker.workTitlePlaceholder')} value={title} onChangeText={setTitle} error={fieldErrors.title} maxLength={120} />
          <TextField label={t('worker.workDescription')} value={description} onChangeText={setDescription} multiline style={{ minHeight: 72, textAlignVertical: 'top' }} maxLength={1000} />
          <PhotoPicker value={photos} onChange={setPhotos} />
          <Row gap={spacing.sm}>
            <Button title={t('common.cancel')} kind="outline" style={{ flex: 1 }} onPress={() => setAdding(false)} />
            <Button title={t('common.save')} kind="accent" style={{ flex: 1 }} loading={submitting} onPress={save} />
          </Row>
        </Card>
      ) : (
        <Button title={t('worker.addWork')} kind="accent" icon="add-circle-outline" onPress={() => setAdding(true)} />
      )}

      {items.length === 0 && !adding ? <EmptyState icon="images-outline" message={t('worker.portfolioEmpty')} /> : null}
      {items.map((p) => (
        <Card key={p.id} style={{ gap: spacing.sm }}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Text variant="h3">{p.title}</Text>
              {p.description ? <Text color={colors.textMuted}>{p.description}</Text> : null}
            </View>
            <Pressable onPress={() => remove(p.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.delete')}>
              <Ionicons name="trash-outline" size={20} color={colors.textMuted} />
            </Pressable>
          </Row>
          {p.mediaUrls.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
              {p.mediaUrls.map((u) => (u ? <Image key={u} source={{ uri: mediaUrl(u) }} style={{ width: 120, height: 90, borderRadius: radius.md }} /> : null))}
            </ScrollView>
          ) : null}
        </Card>
      ))}
    </Screen>
  );
}
