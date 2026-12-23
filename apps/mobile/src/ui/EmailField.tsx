import { emailConfirmSchema, emailStartSchema } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { usePublicConfig } from '../lib/queries';
import { useApiForm } from '../lib/useApiForm';
import { Badge, Button, ErrorBanner, Text, TextField, colors, spacing } from './index';

/** Email with a code to confirm it, once the server can send email. */
export function EmailField({ value, onChange, saved, confirmed, error }: { value: string; onChange: (v: string) => void; saved: string | null; confirmed: boolean; error?: string }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const canConfirm = usePublicConfig().data?.email === true;
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const { fieldErrors, formError, submitting, submit } = useApiForm();
  const email = value.trim().toLowerCase();
  const isConfirmed = confirmed && email === saved;

  const start = () =>
    submit(emailStartSchema, { email }, async (data) => {
      await api('POST', '/me/email/start', { body: data });
      setCode('');
      setSentTo(data.email);
    });
  const finish = () =>
    submit(emailConfirmSchema, { email, code }, async (data) => {
      await api('POST', '/me/email/confirm', { body: data });
      setSentTo(null);
      await qc.invalidateQueries({ queryKey: ['me'] });
    });

  return (
    <View style={{ gap: spacing.sm }}>
      <TextField label={t('profile.email')} value={value} onChangeText={onChange} keyboardType="email-address" autoCapitalize="none" autoComplete="email" error={error ?? fieldErrors.email} />
      <ErrorBanner message={formError} />
      {isConfirmed ? <Badge label={t('profile.emailConfirmed')} tone="success" icon="checkmark-circle" /> : null}
      {canConfirm && email && !isConfirmed ? (
        sentTo === email ? (
          <>
            <Text color={colors.textMuted}>{t('profile.emailCode', { email })}</Text>
            <TextField value={code} onChangeText={(v) => setCode(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={6} placeholder="000000" accessibilityLabel={t('auth.otpTitle')} error={fieldErrors.code} />
            <Button title={t('auth.verify')} loading={submitting} onPress={finish} />
          </>
        ) : (
          <Button title={t('profile.emailConfirm')} kind="outline" icon="mail-outline" loading={submitting} onPress={start} />
        )
      ) : null}
    </View>
  );
}
