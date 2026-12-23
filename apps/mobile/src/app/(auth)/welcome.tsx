import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/auth';
import { setWaiting } from '../../lib/guest';
import { useI18n } from '../../lib/i18n';
import { photos } from '../../lib/photos';
import { LanguageToggle } from '../../ui/LanguageToggle';
import { Button, Logo, Row, Text, colors, spacing } from '../../ui';

/** The first screen. Looking around needs no account. */
export default function Welcome() {
  const { t } = useI18n();
  const { explore } = useAuth();
  const open = (href: '/signup' | '/login') => {
    setWaiting(null);
    router.push(href);
  };
  return (
    <View style={{ flex: 1, backgroundColor: colors.primary }}>
      <StatusBar style="dark" />
      <Image source={photos.welcome} style={{ position: 'absolute', width: '100%', height: '68%' }} resizeMode="cover" />
      <LinearGradient colors={[`${colors.primary}00`, `${colors.primary}00`, colors.primary, colors.primary]} locations={[0, 0.3, 0.62, 1]} style={StyleSheet.absoluteFill} />
      <SafeAreaView style={{ flex: 1, padding: spacing.xl }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Logo size={84} />
          <LanguageToggle />
        </Row>
        <View style={{ marginTop: 'auto', gap: spacing.xxl }}>
          <View style={{ gap: spacing.sm }}>
            <Text variant="display" color={colors.textOnDark} style={{ fontSize: 32, lineHeight: 42 }}>
              {t('auth.welcomeTitle')}
            </Text>
            <Text color={colors.textOnDark} style={{ fontSize: 15, lineHeight: 24, opacity: 0.88 }}>
              {t('auth.welcomeBody')}
            </Text>
          </View>
          <View style={{ gap: spacing.md }}>
            <Button
              title={t('guest.explore')}
              kind="accent"
              onPress={() => {
                explore();
                router.replace('/customer/home');
              }}
            />
            <Pressable onPress={() => open('/signup')} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 50, borderRadius: 10, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.55)', alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? 'rgba(255,255,255,0.12)' : 'transparent' })}>
              <Text variant="button" color={colors.textOnDark}>
                {t('guest.create')}
              </Text>
            </Pressable>
            <Pressable onPress={() => open('/login')} accessibilityRole="button" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Text variant="bodyStrong" color={colors.textOnDark}>
                {t('auth.haveAccount')}
              </Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}
