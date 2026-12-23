import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useWorkerSelf } from '../lib/queries';
import { appendFile, pickImages } from '../lib/upload';
import { Chip } from '../ui/Chip';
import { VerificationStatusCard } from '../ui/VerificationStatusCard';
import { Badge, Button, Card, ErrorBanner, Row, Screen, Text, colors, spacing } from '../ui';

const DOC_TYPES = ['CITIZENSHIP', 'NATIONAL_ID', 'PASSPORT', 'DRIVING_LICENSE', 'SKILL_CERTIFICATE', 'REFERENCE_LETTER', 'PROFESSIONAL_LICENSE', 'BUSINESS_REGISTRATION'] as const;
const ID_TYPES = ['CITIZENSHIP', 'NATIONAL_ID', 'PASSPORT', 'DRIVING_LICENSE'];

/** Worker uploads identity and skill documents, then sends the profile for review (req. 5.2). */
export default function Verification() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const self = useWorkerSelf();
  const [type, setType] = useState<(typeof DOC_TYPES)[number]>('CITIZENSHIP');
  const [busy, setBusy] = useState<'upload' | 'submit' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const p = self.data;

  const refresh = () => Promise.all(['worker-self', 'worker-feed'].map((k) => qc.invalidateQueries({ queryKey: [k] })));

  const upload = async () => {
    setError(null);
    const [img] = await pickImages(1);
    if (!img) return;
    setBusy('upload');
    try {
      const form = new FormData();
      form.append('type', type);
      await appendFile(form, 'file', img);
      await api('POST', '/worker/documents', { form });
      await refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'common.somethingWrong');
    } finally {
      setBusy(null);
    }
  };

  const send = async () => {
    setError(null);
    setBusy('submit');
    try {
      await api('POST', '/worker/verification/submit');
      setNotice('worker.submitted');
      await refresh();
    } catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      setError(code === 'ID_DOCUMENT_REQUIRED' ? 'worker.needIdFirst' : code === 'PROFILE_INCOMPLETE' ? 'worker.step1' : 'common.somethingWrong');
    } finally {
      setBusy(null);
    }
  };

  const hasId = p?.documents.some((d) => ID_TYPES.includes(d.type) && d.status !== 'REJECTED');
  const canSubmit = p && ['NOT_SUBMITTED', 'NEEDS_INFO', 'REJECTED'].includes(p.verificationStatus);

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('worker.docsTitle') }} />
      {p ? <VerificationStatusCard profile={p} /> : null}
      <Text color={colors.textMuted}>{t('worker.docsHint')}</Text>
      <ErrorBanner message={error} />
      {notice ? (
        <Card style={{ backgroundColor: colors.successSoft }}>
          <Text color={colors.successText}>{t(notice)}</Text>
        </Card>
      ) : null}

      {p?.documents.length ? (
        <Card style={{ gap: spacing.md }}>
          {p.documents.map((d) => (
            <Row key={d.id} gap={spacing.md}>
              <Ionicons name="document-text-outline" size={22} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{t(`worker.docTypes.${d.type}`)}</Text>
                {d.reviewNote ? (
                  <Text variant="caption" color={colors.textMuted}>
                    {d.reviewNote}
                  </Text>
                ) : null}
              </View>
              <Badge label={t(`worker.docStatus.${d.status}`)} tone={d.status === 'ACCEPTED' ? 'success' : d.status === 'REJECTED' ? 'danger' : 'warning'} />
            </Row>
          ))}
        </Card>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">{t('worker.docType')}</Text>
        <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
          {DOC_TYPES.map((d) => (
            <Chip key={d} label={t(`worker.docTypes.${d}`)} selected={type === d} onPress={() => setType(d)} />
          ))}
        </Row>
      </View>
      <Button title={busy === 'upload' ? t('worker.uploading') : t('worker.uploadDoc')} kind="outline" icon="cloud-upload-outline" loading={busy === 'upload'} onPress={upload} />

      {canSubmit ? (
        <Button title={t('worker.submitVerification')} kind="accent" icon="shield-checkmark-outline" disabled={!hasId} loading={busy === 'submit'} onPress={send} />
      ) : null}
    </Screen>
  );
}
