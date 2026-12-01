import { useEffect, useRef, type ReactNode } from 'react';
import { View } from 'react-native';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { LanguageToggle } from './LanguageToggle';
import { Avatar, Button, Card, Row, Screen, Text, colors, spacing } from './index';

/** Account tab for both roles: identity, language, log out. Role-specific sections go in `children`. */
export function AccountScreen({ children }: { children?: ReactNode }) {
  const { user, signOut, updateUser } = useAuth();
  const { t, locale } = useI18n();

  // When the language is switched here, save it on the account too, so SMS and
  // notifications can use it later. Skips the first render.
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    updateUser({ locale });
    void api('PATCH', '/me', { body: { locale } }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);

  if (!user) return null;
  return (
    <Screen edges={['top']}>
      <Text variant="h1" color={colors.primary}>
        {t('tabs.profile')}
      </Text>
      <Card>
        <Row gap={spacing.lg}>
          <Avatar name={user.fullName} size={60} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="h2">{user.fullName}</Text>
            <Text color={colors.textMuted}>{user.phone}</Text>
          </View>
        </Row>
      </Card>
      {children}
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="bodyStrong">{t('common.language')}</Text>
          <LanguageToggle />
        </Row>
      </Card>
      <Button title={t('auth.logout')} kind="outline" icon="log-out-outline" onPress={signOut} />
    </Screen>
  );
}
