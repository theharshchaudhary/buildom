import { complaintSchema, ComplaintType } from '@buildom/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useApiForm } from '../lib/useApiForm';
import { Chip } from '../ui/Chip';
import { Badge, Button, Card, ErrorBanner, Row, Screen, Text, TextField, colors, spacing } from '../ui';

interface Complaint {
  id: string;
  type: ComplaintType;
  subject: string;
  status: 'OPEN' | 'INVESTIGATING' | 'ESCALATED' | 'RESOLVED' | 'CLOSED';
  resolution: string | null;
  createdAt: string;
}

const TYPES = Object.values(ComplaintType);
const TONE = { OPEN: 'warning', INVESTIGATING: 'info', ESCALATED: 'danger', RESOLVED: 'success', CLOSED: 'neutral' } as const;

/** Report a problem and follow what happens to it (req. 3.9). Opened from a booking, it is linked to it. */
export default function Support() {
  const { bookingId, title: bookingTitle } = useLocalSearchParams<{ bookingId?: string; title?: string }>();
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const mine = useQuery({ queryKey: ['complaints'], queryFn: () => api<Complaint[]>('GET', '/complaints/mine') });
  const [writing, setWriting] = useState(!!bookingId);
  const [type, setType] = useState<ComplaintType>(bookingId ? 'POOR_QUALITY' : 'OTHER');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [sent, setSent] = useState(false);
  const { fieldErrors, formError, submitting, submit } = useApiForm();

  const send = () =>
    submit(complaintSchema, { bookingId, type, subject, description }, async (data) => {
      await api('POST', '/complaints', { body: data });
      await qc.invalidateQueries({ queryKey: ['complaints'] });
      setWriting(false);
      setSent(true);
      setSubject('');
      setDescription('');
    });

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('support.title') }} />
      {sent ? (
        <Card style={{ backgroundColor: colors.successSoft }}>
          <Text color={colors.successText}>{t('support.sent')}</Text>
        </Card>
      ) : null}

      {writing ? (
        <Card style={{ gap: spacing.md }}>
          <Text variant="h2">{t('support.newComplaint')}</Text>
          {bookingTitle ? <Text color={colors.textMuted}>{t('support.aboutBooking', { title: bookingTitle })}</Text> : null}
          <ErrorBanner message={formError} />
          <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
            {TYPES.map((x) => (
              <Chip key={x} label={t(`support.type.${x}`)} selected={type === x} onPress={() => setType(x)} />
            ))}
          </Row>
          <TextField label={t('support.subject')} placeholder={t('support.subjectPlaceholder')} value={subject} onChangeText={setSubject} error={fieldErrors.subject ? 'errors.titleTooShort' : undefined} maxLength={120} />
          <TextField
            label={t('support.whatHappened')}
            value={description}
            onChangeText={setDescription}
            multiline
            style={{ minHeight: 110, textAlignVertical: 'top' }}
            error={fieldErrors.description ? 'errors.descriptionTooShort' : undefined}
            maxLength={3000}
          />
          <Row gap={spacing.sm}>
            <Button title={t('common.cancel')} kind="outline" style={{ flex: 1 }} onPress={() => setWriting(false)} />
            <Button title={t('support.send')} kind="accent" style={{ flex: 1 }} loading={submitting} onPress={send} />
          </Row>
        </Card>
      ) : (
        <Button title={t('support.newComplaint')} kind="accent" icon="chatbox-ellipses-outline" onPress={() => { setSent(false); setWriting(true); }} />
      )}

      {mine.data?.length ? <Text variant="h2">{t('support.myComplaints')}</Text> : null}
      {(mine.data ?? []).map((c) => (
        <Card key={c.id} style={{ gap: spacing.sm }}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Text variant="h3">{c.subject}</Text>
              <Text variant="caption" color={colors.textMuted}>
                {t(`support.type.${c.type}`)}, {new Date(c.createdAt).toLocaleDateString(locale === 'ne' ? 'ne-NP' : 'en-GB', { day: 'numeric', month: 'short' })}
              </Text>
            </View>
            <Badge label={t(`support.status.${c.status}`)} tone={TONE[c.status]} />
          </Row>
          {c.resolution ? (
            <View style={{ backgroundColor: colors.surfaceMuted, padding: spacing.md, borderRadius: 8 }}>
              <Text variant="caption" color={colors.textMuted}>
                {t('support.response')}
              </Text>
              <Text>{c.resolution}</Text>
            </View>
          ) : null}
        </Card>
      ))}
      <Text variant="h2">{t('support.faqTitle')}</Text>
      {[1, 2, 3, 4].map((n) => (
        <Card key={n} style={{ gap: spacing.xs }}>
          <Text variant="bodyStrong">{t(`support.faq.q${n}`)}</Text>
          <Text color={colors.textMuted}>{t(`support.faq.a${n}`)}</Text>
        </Card>
      ))}
    </Screen>
  );
}
