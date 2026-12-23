import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useRef, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { api, mediaUrl } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useContent } from '../lib/content';
import { useI18n } from '../lib/i18n';
import { LanguageToggle } from './LanguageToggle';
import { MenuGroup, MenuRow } from './MenuRow';
import { Counts } from './Panel';
import { Avatar, Screen, Text, colors, radius, shadows, spacing } from './index';

interface Me {
  fullName: string;
  phone: string;
  avatarUrl: string | null;
}

/** Account tab for both roles. Role-specific rows go in `children` as a MenuGroup. */
export function AccountScreen({ children, badge, counts }: { children?: ReactNode; badge?: ReactNode; counts?: { label: string; value: string }[] }) {
  const { user, signOut, updateUser } = useAuth();
  const { t, locale } = useI18n();
  const { brand } = useContent();
  const tagline = locale === 'ne' ? brand.taglineNe : brand.taglineEn;
  const me = useQuery({ queryKey: ['me'], queryFn: () => api<Me>('GET', '/me') });

  // When the language is switched here, save it on the account too (skip first render).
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
  const phone = user.phone.replace(/^\+977(\d{3})(\d{3})(\d{4})$/, '$1-$2-$3');

  return (
    <Screen edges={['top']}>
      <View style={{ backgroundColor: colors.surface, borderRadius: radius.xl, ...shadows.card }}>
        <Pressable
          onPress={() => router.push('/edit-profile')}
          accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg, backgroundColor: colors.primary, borderRadius: radius.xl, padding: spacing.xl }}
        >
          <Avatar uri={mediaUrl(me.data?.avatarUrl)} name={user.fullName} size={64} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="h2" color={colors.textOnDark}>
              {user.fullName}
            </Text>
            <Text color={colors.textOnDark}>{phone}</Text>
            {badge}
          </View>
          <View style={{ height: 34, paddingHorizontal: spacing.md, borderRadius: 17, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' }}>
            <Text variant="label" color={colors.textOnDark}>
              {t('common.edit')}
            </Text>
          </View>
        </Pressable>
        {counts?.length ? (
          <View style={{ paddingVertical: spacing.lg, paddingHorizontal: spacing.md }}>
            <Counts items={counts} />
          </View>
        ) : null}
      </View>

      {children}

      <MenuGroup title={t('profile.sectionAccount')}>
        <MenuRow icon="notifications-outline" label={t('profile.notifications')} onPress={() => router.push('/notifications')} />
        {user.role === 'CUSTOMER' ? <MenuRow icon="location-outline" label={t('address.title')} onPress={() => router.push('/addresses')} /> : null}
        <MenuRow icon="gift-outline" label={t('invite.title')} onPress={() => router.push('/invite')} />
        <MenuRow icon="lock-closed-outline" label={t('profile.changePassword')} onPress={() => router.push('/change-password')} />
        <MenuRow icon="help-buoy-outline" label={t('support.title')} onPress={() => router.push('/support')} />
        <MenuRow icon="language-outline" label={t('common.language')} right={<LanguageToggle />} last />
      </MenuGroup>

      <MenuGroup>
        <MenuRow icon="log-out-outline" label={t('auth.logout')} tone="danger" onPress={signOut} last />
      </MenuGroup>
      <Text variant="caption" color={colors.textSubtle} style={{ textAlign: 'center' }}>
        {[t('common.appName'), tagline].filter(Boolean).join(' · ')}
      </Text>
    </Screen>
  );
}
