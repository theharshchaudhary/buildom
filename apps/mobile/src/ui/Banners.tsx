import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { ImageBackground, Linking, Pressable, ScrollView, View } from 'react-native';
import type { Role } from '@buildom/shared';
import { useAuth } from '../lib/auth';
import { useContent } from '../lib/content';
import { useI18n } from '../lib/i18n';
import { bannerPhoto } from '../lib/photos';
import { LinearGradient } from 'expo-linear-gradient';
import { Text, colors, radius, spacing } from './index';

/** Screens that only make sense for some people. A banner for everyone must not lead others to them. */
const ONLY_FOR: Record<string, Role[]> = {
  '/post-job': ['CUSTOMER'],
  '/search': ['CUSTOMER'],
  '/projects': ['CUSTOMER'],
  '/materials': ['CUSTOMER', 'WORKER'],
};

/** Banners staff put up for this kind of user, side by side when there are several. */
export function Banners() {
  const { banners } = useContent();
  const { user } = useAuth();
  const { locale } = useI18n();
  const [width, setWidth] = useState(0);
  const mine = banners.filter((b) => b.audience === 'ALL' || b.audience === user?.role);
  if (!mine.length || !user) return null;
  const card = mine.length > 1 ? width * 0.88 : width;

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} scrollEnabled={mine.length > 1} snapToInterval={card + spacing.md} decelerationRate="fast" contentContainerStyle={{ gap: spacing.md }}>
          {mine.map((b) => {
            const allowed = ONLY_FOR[b.link];
            const open = !b.link || (allowed && !allowed.includes(user.role)) ? undefined : () => (b.link.startsWith('/') ? router.push(b.link as Href) : void Linking.openURL(b.link).catch(() => {}));
            const title = locale === 'ne' ? b.titleNe : b.titleEn;
            const text = locale === 'ne' ? b.textNe : b.textEn;
            return (
              <Pressable key={b.id} onPress={open} disabled={!open} accessibilityRole={open ? 'button' : undefined} accessibilityLabel={title}>
                <ImageBackground
                  source={bannerPhoto(b)}
                  resizeMode="cover"
                  style={{ width: card, height: card / 2, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.primary }}
                >
                  <LinearGradient colors={[`${colors.primary}22`, `${colors.primary}F0`]} style={{ flex: 1, justifyContent: 'flex-end', padding: spacing.lg }}>
                    <Text variant="h2" color="#FFFFFF" numberOfLines={2}>
                      {title}
                    </Text>
                    {text ? (
                      <Text color="#FFFFFF" numberOfLines={2}>
                        {text}
                      </Text>
                    ) : null}
                  </LinearGradient>
                </ImageBackground>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
}
