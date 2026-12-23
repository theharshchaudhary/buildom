import { updateProfileSchema } from '@buildom/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { goBack } from '../lib/goBack';
import { api, mediaUrl } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { usePublicConfig } from '../lib/queries';
import { appendFile, pickImages } from '../lib/upload';
import { useApiForm } from '../lib/useApiForm';
import { EmailField } from '../ui/EmailField';
import { Avatar, Button, ErrorBanner, Row, Screen, Text, TextField, colors, spacing } from '../ui';

interface Me {
  fullName: string;
  email: string | null;
  avatarUrl: string | null;
  emailVerifiedAt?: string | null;
  emailUpdates?: boolean;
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

  const [emailUpdates, setEmailUpdates] = useState(true);
  const canEmail = usePublicConfig().data?.email === true;

  // Fill in the form once. A later refresh must not undo what is being typed.
  const filled = useRef(false);
  useEffect(() => {
    if (me.data && !filled.current) {
      filled.current = true;
      setEmailUpdates(me.data.emailUpdates ?? true);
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
      <EmailField value={email} onChange={setEmail} saved={me.data?.email ?? null} confirmed={!!me.data?.emailVerifiedAt} error={fieldErrors.email} />
      {canEmail && email.trim() ? (
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={{ flex: 1 }}>{t('profile.emailUpdates')}</Text>
          <Switch value={emailUpdates} onValueChange={setEmailUpdates} accessibilityLabel={t('profile.emailUpdates')} trackColor={{ true: colors.primary, false: colors.borderStrong }} thumbColor="#fff" />
        </Row>
      ) : null}
      <TextField label={t('auth.phone')} value={(user?.phone ?? '').replace('+977', '')} prefix="+977" editable={false} />
      <Button
        title={t('common.save')}
        kind="accent"
        loading={submitting}
        onPress={() =>
          submit(updateProfileSchema, { fullName, email: email.trim() || null, ...(canEmail ? { emailUpdates } : {}) }, async (data) => {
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
