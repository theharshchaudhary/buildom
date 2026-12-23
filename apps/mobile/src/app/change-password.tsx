import { changePasswordSchema } from '@buildom/shared';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { goBack } from '../lib/goBack';
import { useI18n } from '../lib/i18n';
import type { AuthResponse } from '../lib/types';
import { useApiForm } from '../lib/useApiForm';
import { Button, ErrorBanner, Screen, Text, TextField, colors } from '../ui';

export default function ChangePassword() {
  const { t } = useI18n();
  const { signIn } = useAuth();
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const { fieldErrors, formError, submitting, submit } = useApiForm();
  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('profile.changePassword') }} />
      <Text color={colors.textMuted}>{t('profile.changePasswordHint')}</Text>
      <ErrorBanner message={formError} />
      <TextField label={t('profile.currentPassword')} value={currentPassword} onChangeText={setCurrent} secure autoComplete="current-password" error={fieldErrors.currentPassword} />
      <TextField label={t('auth.newPassword')} placeholder={t('auth.passwordPlaceholder')} value={newPassword} onChangeText={setNew} secure autoComplete="new-password" error={fieldErrors.newPassword} />
      <Button
        title={t('profile.changePassword')}
        kind="accent"
        loading={submitting}
        onPress={() =>
          submit(changePasswordSchema, { currentPassword, newPassword }, async (data) => {
            // Every session ends, including this one, so carry on with the new tokens.
            await signIn(await api<AuthResponse>('POST', '/me/password', { body: data }));
            goBack();
          })
        }
      />
    </Screen>
  );
}
