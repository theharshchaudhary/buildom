import { router } from 'expo-router';
import { View } from 'react-native';
import { useI18n } from '../../lib/i18n';
import { LanguageToggle } from '../../ui/LanguageToggle';
import { Button, Logo, Screen, Text, colors, spacing } from '../../ui';

export default function Welcome() {
  const { t } = useI18n();
  return (
    <Screen scroll={false}>
      <View style={{ alignItems: 'flex-end' }}>
        <LanguageToggle />
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xl }}>
        <Logo size={200} />
        <View style={{ gap: spacing.sm }}>
          <Text variant="display" color={colors.primary} style={{ textAlign: 'center' }}>
            {t('auth.welcomeTitle')}
          </Text>
          <Text color={colors.textMuted} style={{ textAlign: 'center' }}>
            {t('auth.welcomeBody')}
          </Text>
        </View>
      </View>
      <View style={{ gap: spacing.md }}>
        <Button title={t('auth.getStarted')} kind="accent" onPress={() => router.push('/signup')} />
        <Button title={t('auth.haveAccount')} kind="outline" onPress={() => router.push('/login')} />
      </View>
    </Screen>
  );
}
