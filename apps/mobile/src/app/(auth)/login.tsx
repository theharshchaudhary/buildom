import { loginSchema } from '@buildom/shared';
import { Link } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import type { AuthResponse } from '../../lib/types';
import { useApiForm } from '../../lib/useApiForm';
import { Button, ErrorBanner, Logo, Row, Screen, Text, TextField, colors, spacing } from '../../ui';

export default function Login() {
  const { t } = useI18n();
  const { signIn } = useAuth();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const { fieldErrors, formError, submitting, submit } = useApiForm();

  const onSubmit = () =>
    submit(loginSchema, { phone, password }, async (data) => {
      const res = await api<AuthResponse>('POST', '/auth/login', { body: data, auth: false });
      await signIn(res);
    });

  return (
    <Screen edges={['bottom']}>
      <View style={{ alignItems: 'center' }}>
        <Logo size={110} />
      </View>
      <View style={{ gap: spacing.xs }}>
        <Text variant="h1" color={colors.primary}>
          {t('auth.loginTitle')}
        </Text>
        <Text color={colors.textMuted}>{t('auth.loginSubtitle')}</Text>
      </View>
      <ErrorBanner message={formError} />
      <TextField
        testID="login-phone"
        label={t('auth.phone')}
        prefix="+977"
        placeholder={t('auth.phonePlaceholder')}
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        autoComplete="tel"
        maxLength={10}
        error={fieldErrors.phone}
      />
      <TextField
        testID="login-password"
        label={t('auth.password')}
        value={password}
        onChangeText={setPassword}
        secure
        autoComplete="current-password"
        error={fieldErrors.password}
      />
      <Link href="/forgot" style={{ alignSelf: 'flex-end' }}>
        <Text variant="label" color={colors.primary}>
          {t('auth.forgotPassword')}
        </Text>
      </Link>
      <Button title={t('auth.login')} loading={submitting} onPress={onSubmit} />
      <Row style={{ justifyContent: 'center' }}>
        <Text color={colors.textMuted}>{t('auth.noAccount')}</Text>
        <Link href="/signup" replace>
          <Text variant="bodyStrong" color={colors.accentText}>
            {t('auth.signUp')}
          </Text>
        </Link>
      </Row>
    </Screen>
  );
}
