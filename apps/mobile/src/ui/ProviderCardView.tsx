import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Image, Pressable, View } from 'react-native';
import { mediaUrl } from '../lib/api';
import { useGo } from '../lib/guest';
import { useI18n } from '../lib/i18n';
import { servicePhoto } from '../lib/photos';
import type { ProviderCard } from '../lib/types';
import { Avatar, Badge, Rating, Row, Text, VerificationBadge, colors, radius, shadows, spacing } from './index';

/** A worker's own photo, or one of their kind of work. */
export const coverPhoto = (p: ProviderCard) => {
  if (p.coverUrl) return { uri: mediaUrl(p.coverUrl) };
  if (p.providerType === 'CONTRACTOR') return servicePhoto(p.categories.find((c) => c.slug === 'building-contractor') ?? { slug: 'building-contractor' });
  if (p.providerType === 'ENGINEER' || p.providerType === 'ARCHITECT') return servicePhoto({ slug: 'engineering' });
  return servicePhoto(p.categories[0]);
};

/** A worker, to compare and book. `compact` is the taller card for sideways rows. */
export function ProviderCardView({ p, compact = false }: { p: ProviderCard; compact?: boolean }) {
  const { t, name, npr } = useI18n();
  const go = useGo();
  const who = p.companyName ?? p.fullName;
  const trade = p.providerType && p.providerType !== 'INDIVIDUAL' ? t(`provider.type.${p.providerType}`) : p.categories.map(name).join(', ');
  const open = () => router.push({ pathname: '/provider/[id]', params: { id: p.id } });
  const facts = [t('common.years', { count: p.experienceYears }), p.distanceKm !== null ? t('common.km', { value: p.distanceKm }) : p.city].filter(Boolean).join(', ');

  const rating = p.ratingCount ? <Rating value={p.ratingAvg} count={p.ratingCount} /> : <Badge label={t('provider.new')} tone="neutral" />;
  const foot = (
    <Row style={{ justifyContent: 'space-between' }}>
      <View style={{ flex: 1 }}>
        {p.hourlyRate ? (
          <Text numberOfLines={1}>
            <Text variant="h3" color={colors.primary}>
              {npr(p.hourlyRate)}
            </Text>
            <Text variant="caption" color={colors.textMuted}>
              {t('common.perHour')}
            </Text>
          </Text>
        ) : (
          <Text variant="caption" color={colors.textMuted}>
            {t('provider.askPrice')}
          </Text>
        )}
      </View>
      <Pressable
        onPress={() => (p.isAvailable ? go({ pathname: '/book/[workerId]', params: { workerId: p.id } }) : open())}
        accessibilityRole="button"
        accessibilityLabel={`${t(p.isAvailable ? 'provider.book' : 'provider.view')}, ${who}`}
        hitSlop={6}
        style={({ pressed }) => ({ height: 38, paddingHorizontal: spacing.lg, borderRadius: 19, justifyContent: 'center', backgroundColor: p.isAvailable ? (pressed ? colors.accentPressed : colors.accent) : colors.surfaceMuted })}
      >
        <Text variant="label" color={p.isAvailable ? colors.onAccent : colors.text}>
          {t(p.isAvailable ? 'provider.book' : 'provider.view')}
        </Text>
      </Pressable>
    </Row>
  );

  if (compact)
    return (
      <View style={{ width: 236, backgroundColor: colors.surface, borderRadius: radius.lg, ...shadows.card }}>
        <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={who}>
          <Image source={coverPhoto(p)} style={{ width: 236, height: 122, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, backgroundColor: colors.surfaceMuted }} resizeMode="cover" />
          <View style={{ position: 'absolute', left: spacing.md, top: 92, borderRadius: 32, borderWidth: 3, borderColor: colors.surface, backgroundColor: colors.surface }}>
            <Avatar uri={mediaUrl(p.avatarUrl)} name={who} size={54} />
          </View>
          <View style={{ paddingHorizontal: spacing.md, gap: 2 }}>
            <View style={{ height: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' }}>
              <VerificationBadge level={p.verificationLevel} />
            </View>
            <Text variant="h3" numberOfLines={1}>
              {who}
            </Text>
            <Text variant="caption" color={colors.textMuted} numberOfLines={1}>
              {trade}
            </Text>
            <Row gap={spacing.sm} style={{ marginTop: spacing.xs }}>
              {rating}
              <Text variant="caption" color={colors.textMuted} numberOfLines={1} style={{ flex: 1 }}>
                {facts}
              </Text>
            </Row>
          </View>
        </Pressable>
        <View style={{ padding: spacing.md }}>{foot}</View>
      </View>
    );

  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md, gap: spacing.md, ...shadows.card }}>
      <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={who} style={({ pressed }) => ({ flexDirection: 'row', gap: spacing.md, opacity: pressed ? 0.85 : 1 })}>
        <View>
          <Image source={coverPhoto(p)} style={{ width: 104, height: 104, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }} resizeMode="cover" />
          <View style={{ position: 'absolute', right: -8, bottom: -6, borderRadius: 22, borderWidth: 2.5, borderColor: colors.surface, backgroundColor: colors.surface }}>
            <Avatar uri={mediaUrl(p.avatarUrl)} name={who} size={38} />
          </View>
        </View>
        <View style={{ flex: 1, gap: 2, paddingLeft: spacing.xs }}>
          <Row gap={spacing.xs}>
            <Text variant="h3" numberOfLines={1} style={{ flexShrink: 1 }}>
              {who}
            </Text>
            {p.verificationLevel >= 2 ? <Ionicons name={p.verificationLevel >= 4 ? 'shield-checkmark' : 'checkmark-circle'} size={17} color={p.verificationLevel >= 4 ? colors.accent : colors.primary} accessibilityLabel={t(p.verificationLevel >= 4 ? 'provider.trusted' : 'provider.verified')} /> : null}
          </Row>
          <Text variant="caption" color={colors.textMuted} numberOfLines={1}>
            {trade}
          </Text>
          <Row gap={spacing.sm} style={{ marginTop: 2 }}>
            {rating}
            {p.jobsCompleted ? (
              <Text variant="caption" color={colors.textMuted}>
                {t('provider.jobsDone', { count: p.jobsCompleted })}
              </Text>
            ) : null}
          </Row>
          <Text variant="caption" color={colors.textMuted} numberOfLines={1}>
            {facts}
          </Text>
        </View>
      </Pressable>
      <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md }}>{foot}</View>
    </View>
  );
}
