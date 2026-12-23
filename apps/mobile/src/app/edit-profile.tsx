import { updateProfileSchema } from '@buildom/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { goBack } from '../lib/goBack';
import { api, mediaUrl } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { appendFile, pickImages } from '../lib/upload';
import { useApiForm } from '../lib/useApiForm';
import { Avatar, Button, ErrorBanner, Screen, Text, TextField, colors, spacing } from '../ui';

interface Me {
  fullName: string;
  email: string | null;
  avatarUrl: string | null;
}

export default function EditProfile() {
  const { t } = useI18n();
  const { user, updateUser } = useAuth();
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ['me'], queryFn: () => api<Me>('GET', '/me') });
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [email, setEmail] = useState('');
  const [uploading, setUploading] = useState(false);
  const { fieldErrors, formError, submitting, submit, setFormError } = useApiForm();

  useEffect(() => {
    if (me.data) {
      setFullName(me.data.fullName);
      setEmail(me.data.email ?? '');
    }
  }, [me.data]);

  const changePhoto = async () => {
    const [img] = await pickImages(1);
    if (!img) return;
    setUploading(true);
    try {
      const form = new FormData();
      await appendFile(form, 'file', img);
      await api('POST', '/me/avatar', { form });
      await qc.invalidateQueries({ queryKey: ['me'] });
    } catch {
      setFormError('common.somethingWrong');
    } finally {
      setUploading(false);
    }
  };

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('profile.edit') }} />
      <View style={{ alignItems: 'center', gap: spacing.sm }}>
        <Pressable onPress={changePhoto} accessibilityRole="button" accessibilityLabel={t('profile.changePhoto')}>
          <Avatar uri={mediaUrl(me.data?.avatarUrl)} name={fullName || '?'} size={96} />
        </Pressable>
        <Pressable onPress={changePhoto}>
          <Text variant="label" color={colors.primary}>
            {uploading ? t('worker.uploading') : t('profile.changePhoto')}
          </Text>
        </Pressable>
      </View>
      <ErrorBanner message={formError} />
      <TextField label={t('auth.fullName')} value={fullName} onChangeText={setFullName} error={fieldErrors.fullName} autoComplete="name" />
      <TextField label={t('profile.email')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" error={fieldErrors.email} />
      <TextField label={t('auth.phone')} value={(user?.phone ?? '').replace('+977', '')} prefix="+977" editable={false} />
      <Button
        title={t('common.save')}
        kind="accent"
        loading={submitting}
        onPress={() =>
          submit(updateProfileSchema, { fullName, email: email.trim() || null }, async (data) => {
            await api('PATCH', '/me', { body: data });
            if (data.fullName) updateUser({ fullName: data.fullName });
            await qc.invalidateQueries({ queryKey: ['me'] });
            goBack();
          })
        }
      />
    </Screen>
  );
}
