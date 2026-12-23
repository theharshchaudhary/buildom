import { LinearGradient } from 'expo-linear-gradient';
import type { Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Image, Linking, Pressable, ScrollView, View, type ImageSourcePropType, type ScrollViewInstance } from 'react-native';
import { useContent } from '../lib/content';
import { useGo } from '../lib/guest';
import { useI18n } from '../lib/i18n';
import { bannerPhoto, photos } from '../lib/photos';
import { usePublicConfig } from '../lib/queries';
import { Row, Text, colors, radius, spacing } from './index';

interface Slide {
  key: string;
  photo?: ImageSourcePropType;
  title: string;
  text: string;
  actions: { label: string; href: Href }[];
  /** For staff banners: the whole card is the button. */
  link?: string;
}

const HEIGHT = 218;
const TURN_MS = 6000;

/** The big cards at the top of the home screen: staff banners first, then the app's own. They turn by themselves until touched. */
export function Hero() {
  const { t, locale } = useI18n();
  const go = useGo();
  const { banners } = useContent();
  const own = usePublicConfig().data?.homeSlides !== false;
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState(0);
  const [still, setStill] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);

  const slides: Slide[] = banners
    .filter((b) => b.audience === 'ALL' || b.audience === 'CUSTOMER')
    .map((b) => ({ key: b.id, photo: bannerPhoto(b), title: locale === 'ne' ? b.titleNe : b.titleEn, text: locale === 'ne' ? b.textNe : b.textEn, actions: [], link: b.link }));
  if (own)
    slides.push(
      { key: 'fix', photo: photos.fix, title: t('hero.fixTitle'), text: t('hero.fixText'), actions: [{ label: t('hero.fixGo'), href: '/search' }, { label: t('home.postJob'), href: '/post-job' }] },
      { key: 'build', photo: photos.build, title: t('hero.buildTitle'), text: t('hero.buildText'), actions: [{ label: t('hero.buildGo'), href: '/post-job?kind=build' }, { label: t('hero.buildPlan'), href: '/projects' }] },
      { key: 'materials', photo: photos.materials, title: t('hero.materialsTitle'), text: t('hero.materialsText'), actions: [{ label: t('hero.materialsGo'), href: '/materials' }] },
    );
  const count = slides.length;

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => reduce && setStill(true));
  }, []);
  useEffect(() => {
    if (still || count < 2 || !width) return;
    const id = setTimeout(() => {
      const next = (at + 1) % count;
      scroll.current?.scrollTo({ x: next * width, animated: true });
      setAt(next);
    }, TURN_MS);
    return () => clearTimeout(id);
  }, [at, count, still, width]);

  if (!count) return null;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ gap: spacing.md }}>
      <ScrollView
        ref={scroll}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEnabled={count > 1}
        onTouchStart={() => setStill(true)}
        onMomentumScrollEnd={(e) => width && setAt(Math.round(e.nativeEvent.contentOffset.x / width))}
        style={{ height: HEIGHT, borderRadius: radius.xl, backgroundColor: colors.primary }}
      >
        {width
          ? slides.map((s) => {
              const link = s.link;
              return (
                <Pressable
                  key={s.key}
                  disabled={!link}
                  onPress={() => link && (link.startsWith('/') ? go(link as Href) : void Linking.openURL(link).catch(() => {}))}
                  accessibilityRole={link ? 'button' : undefined}
                  accessibilityLabel={link ? s.title : undefined}
                  style={{ width, height: HEIGHT, backgroundColor: colors.primary }}
                >
                  {s.photo ? <Image source={s.photo} style={{ position: 'absolute', right: 0, width: width * 0.74, height: HEIGHT }} resizeMode="cover" /> : null}
                  <LinearGradient colors={[colors.primary, colors.primary, `${colors.primary}B0`, `${colors.primary}00`]} locations={[0, 0.27, 0.5, 0.82]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ position: 'absolute', width, height: HEIGHT }} />
                  <View style={{ flex: 1, padding: spacing.xl, justifyContent: 'space-between' }}>
                    <View style={{ width: '66%', gap: spacing.xs }}>
                      <Text variant="display" color="#FFFFFF" numberOfLines={3} style={{ fontSize: 22, lineHeight: 34 }}>
                        {s.title}
                      </Text>
                      <Text color="#FFFFFF" numberOfLines={2} style={{ fontSize: 13, lineHeight: 19, opacity: 0.9 }}>
                        {s.text}
                      </Text>
                    </View>
                    <Row gap={spacing.sm}>
                      {link ? (
                        <View style={{ height: 42, paddingHorizontal: spacing.lg, borderRadius: 21, justifyContent: 'center', backgroundColor: colors.accent }}>
                          <Text variant="label" color="#FFFFFF">
                            {t('hero.open')}
                          </Text>
                        </View>
                      ) : null}
                      {s.actions.map((a, i) => (
                        <Pressable
                          key={a.label}
                          onPress={() => go(a.href)}
                          accessibilityRole="button"
                          style={({ pressed }) => ({
                            height: 42,
                            paddingHorizontal: spacing.lg,
                            borderRadius: 21,
                            justifyContent: 'center',
                            backgroundColor: i ? (pressed ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.14)') : pressed ? colors.accentPressed : colors.accent,
                            borderWidth: i ? 1 : 0,
                            borderColor: 'rgba(255,255,255,0.65)',
                          })}
                        >
                          <Text variant="label" color="#FFFFFF">
                            {a.label}
                          </Text>
                        </Pressable>
                      ))}
                    </Row>
                  </View>
                </Pressable>
              );
            })
          : null}
      </ScrollView>
      {count > 1 ? (
        <Row gap={6} style={{ justifyContent: 'center' }}>
          {slides.map((s, i) => (
            <View key={s.key} style={{ width: i === at ? 20 : 6, height: 6, borderRadius: 3, backgroundColor: i === at ? colors.accent : colors.borderStrong }} />
          ))}
        </Row>
      ) : null}
    </View>
  );
}
