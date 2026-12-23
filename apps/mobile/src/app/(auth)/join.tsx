import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, View } from 'react-native';
import { waitingReason } from '../../lib/guest';
import { useI18n } from '../../lib/i18n';
import { photos } from '../../lib/photos';
import { Button, Row, Screen, Text, colors, radius, spacing } from '../../ui';

/** Shown when a guest wants something that needs an account. What they were doing opens again afterwards. */
export default function Join() {
  const { t } = useI18n();
  const [why] = useState(waitingReason);
  return (
    <Screen edges={['bottom']} style={{ gap: spacing.xxl }}>
      <Image source={photos.fix} style={{ width: '100%', height: 190, borderRadius: radius.xl }} resizeMode="cover" />
      <View style={{ gap: spacing.sm }}>
        <Text variant="display" color={colors.primary}>
          {t(`guest.why.${why}`)}
        </Text>
        <Text color={colors.textMuted}>{t('guest.body')}</Text>
      </View>
      <View style={{ gap: spacing.md }}>
        {(['free', 'price', 'talk'] as const).map((k) => (
          <Row key={k} gap={spacing.md}>
            <Ionicons name="checkmark-circle" size={22} color={colors.accent} />
            <Text style={{ flex: 1 }}>{t(`guest.${k}`)}</Text>
          </Row>
        ))}
      </View>
      <View style={{ gap: spacing.md, marginTop: 'auto' }}>
        <Button title={t('guest.create')} kind="accent" onPress={() => router.push('/signup')} />
        <Button title={t('auth.haveAccount')} kind="outline" onPress={() => router.push('/login')} />
        <Button title={t('guest.notNow')} kind="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>
    </Screen>
  );
}
