import { otpCodeSchema } from '@buildom/shared';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { z } from 'zod';
import { api, ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { getPendingSignup, setPendingSignup } from '../../lib/pendingSignup';
import type { AuthResponse, OtpSent } from '../../lib/types';
import { useApiForm } from '../../lib/useApiForm';
import { Button, ErrorBanner, Screen, Text, TextField, colors, spacing } from '../../ui';

/** Sign-up, step 2: enter the SMS code. Creates the account and logs in. */
export default function Verify() {
  const { t } = useI18n();
  const { signIn } = useAuth();
  const pending = getPendingSignup();
  const [code, setCode] = useState(pending?.devCode ?? '');
  const [cooldown, setCooldown] = useState(pending?.cooldownSeconds ?? 60);
  const { fieldErrors, formError, submitting, submit, setFormError } = useApiForm();

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  if (!pending) return <Redirect href="/signup" />;

  const onVerify = () =>
    submit(z.object({ code: otpCodeSchema }), { code }, async ({ code }) => {
      const { devCode: _d, cooldownSeconds: _c, ...details } = pending;
      const res = await api<AuthResponse>('POST', '/auth/signup/complete', { body: { ...details, code }, auth: false });
      setPendingSignup(null);
      await signIn(res); // (auth) layout redirects once the user is set
    });

  const onResend = async () => {
    try {
      const sent = await api<OtpSent>('POST', '/auth/signup/start', { body: { phone: pending.phone, referralCode: pending.referralCode }, auth: false });
      setPendingSignup({ ...pending, devCode: sent.devCode });
      if (sent.devCode) setCode(sent.devCode);
      setCooldown(sent.cooldownSeconds);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : 'common.somethingWrong');
    }
  };

  return (
    <Screen edges={['bottom']}>
      <View style={{ gap: spacing.xs }}>
        <Text variant="h1" color={colors.primary}>
          {t('auth.otpTitle')}
        </Text>
        <Text color={colors.textMuted}>{t('auth.otpSubtitle', { phone: pending.phone })}</Text>
      </View>
      <ErrorBanner message={formError} />
      <TextField
        value={code}
        onChangeText={(v) => setCode(v.replace(/\D/g, ''))}
        keyboardType="number-pad"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        maxLength={6}
        placeholder="000000"
        style={{ fontSize: 24, letterSpacing: 12, textAlign: 'center' }}
        error={fieldErrors.code}
        autoFocus
      />
      {pending.devCode ? (
        <Text variant="caption" color={colors.textMuted}>
          Dev mode: code filled in from the API.
        </Text>
      ) : null}
      <Button title={t('auth.verify')} kind="accent" loading={submitting} onPress={onVerify} />
      <Pressable onPress={onResend} disabled={cooldown > 0} style={{ alignSelf: 'center', padding: spacing.sm }}>
        <Text variant="bodyStrong" color={cooldown > 0 ? colors.textSubtle : colors.primary}>
          {cooldown > 0 ? t('auth.resendIn', { seconds: cooldown }) : t('auth.resend')}
        </Text>
      </Pressable>
    </Screen>
  );
}
