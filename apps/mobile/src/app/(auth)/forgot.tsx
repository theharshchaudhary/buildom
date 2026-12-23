import { passwordResetCompleteSchema, passwordResetStartSchema } from '@buildom/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { api } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import type { OtpSent } from '../../lib/types';
import { useApiForm } from '../../lib/useApiForm';
import { Button, ErrorBanner, Screen, Text, TextField, colors, spacing } from '../../ui';

/** Password reset: phone → code by SMS or email + new password. */
export default function Forgot() {
  const { t } = useI18n();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState<'sms' | 'email' | null>(null);
  const { fieldErrors, formError, submitting, submit } = useApiForm();

  const onSend = () =>
    submit(passwordResetStartSchema, { phone }, async (data) => {
      const res = await api<OtpSent>('POST', '/auth/password-reset/start', { body: data, auth: false });
      if (res.devCode) setCode(res.devCode);
      setSent(res.via ?? 'sms');
    });

  const onReset = () =>
    submit(passwordResetCompleteSchema, { phone, code, password }, async (data) => {
      await api('POST', '/auth/password-reset/complete', { body: data, auth: false });
      Alert.alert(t('auth.resetDone'));
      router.replace('/login');
    });

  return (
    <Screen edges={['bottom']}>
      <View style={{ gap: spacing.xs }}>
        <Text variant="h1" color={colors.primary}>
          {t('auth.resetTitle')}
        </Text>
        <Text color={colors.textMuted}>{t('auth.resetSubtitle')}</Text>
      </View>
      <ErrorBanner message={formError} />
      <TextField
        label={t('auth.phone')}
        prefix="+977"
        placeholder={t('auth.phonePlaceholder')}
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        maxLength={10}
        editable={!sent}
        error={fieldErrors.phone}
      />
      {sent ? (
        <>
          <Text color={colors.textMuted}>{t(sent === 'email' ? 'auth.codeByEmail' : 'auth.codeBySms')}</Text>
          <TextField
            label={t('auth.otpTitle')}
            value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, ''))}
            keyboardType="number-pad"
            autoComplete="sms-otp"
            maxLength={6}
            error={fieldErrors.code}
          />
          <TextField
            label={t('auth.newPassword')}
            placeholder={t('auth.passwordPlaceholder')}
            value={password}
            onChangeText={setPassword}
            secure
            autoComplete="new-password"
            error={fieldErrors.password}
          />
          <Button title={t('common.save')} loading={submitting} onPress={onReset} />
        </>
      ) : (
        <Button title={t('auth.sendCode')} loading={submitting} onPress={onSend} />
      )}
    </Screen>
  );
}
