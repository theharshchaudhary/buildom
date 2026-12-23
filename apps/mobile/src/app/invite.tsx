import type { ReferralStatus } from '@buildom/shared';
import { useQuery } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { ActivityIndicator, Platform, Share, View } from 'react-native';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { ListEmpty } from '../ui/ListEmpty';
import { Badge, Button, Card, Row, Screen, Text, colors, spacing } from '../ui';

interface Referrals {
  code: string;
  reward: number;
  due: number;
  friends: { id: string; name: string; status: ReferralStatus; reward: number }[];
}
const TONE = { JOINED: 'neutral', EARNED: 'warning', PAID: 'success', REJECTED: 'neutral' } as const;

/** The person's own invitation code and the friends who used it. */
export default function Invite() {
  const { t, npr } = useI18n();
  const q = useQuery({ queryKey: ['referrals'], queryFn: () => api<Referrals>('GET', '/me/referrals') });
  const r = q.data;
  if (!r) {
    return (
      <>
        <Stack.Screen options={{ title: t('invite.title') }} />
        {q.isLoading ? <ActivityIndicator style={{ marginTop: spacing.huge }} color={colors.primary} /> : <ListEmpty query={q} icon="gift-outline" message={t('common.somethingWrong')} />}
      </>
    );
  }
  const share = () => {
    const message = t('invite.message', { code: r.code });
    // Desktop browsers have no share sheet; the code is on the screen to copy.
    void Share.share({ message }).catch(() => Platform.OS === 'web' && void globalThis.navigator?.clipboard?.writeText(message));
  };
  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('invite.title') }} />
      <Card style={{ gap: spacing.md, alignItems: 'center' }}>
        <Text style={{ textAlign: 'center' }}>{t('invite.body')}</Text>
        <View style={{ alignItems: 'center' }}>
          <Text variant="caption" color={colors.textMuted}>
            {t('invite.yourCode')}
          </Text>
          <Text variant="display" color={colors.primary} selectable style={{ letterSpacing: 6 }}>
            {r.code}
          </Text>
        </View>
        {r.reward > 0 ? (
          <Text color={colors.successText} style={{ textAlign: 'center' }}>
            {t('invite.reward', { amount: npr(r.reward) })}
          </Text>
        ) : null}
        <Button title={t('invite.share')} kind="accent" icon="share-social-outline" onPress={share} style={{ alignSelf: 'stretch' }} />
      </Card>
      {r.due > 0 ? (
        <Card>
          <Text variant="caption" color={colors.textMuted}>
            {t('invite.earned')}
          </Text>
          <Text variant="h2" color={colors.primary}>
            {npr(r.due)}
          </Text>
        </Card>
      ) : null}
      <Text variant="h3">{t('invite.friends')}</Text>
      {r.friends.length === 0 ? (
        <Text color={colors.textMuted}>{t('invite.none')}</Text>
      ) : (
        <Card style={{ gap: spacing.md }}>
          {r.friends.map((f) => (
            <Row key={f.id} style={{ justifyContent: 'space-between' }}>
              <Text variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
                {f.name}
              </Text>
              <Row gap={spacing.sm}>
                {f.reward > 0 && f.status !== 'REJECTED' ? <Text>{npr(f.reward)}</Text> : null}
                <Badge label={t(`invite.status.${f.status}`)} tone={TONE[f.status]} />
              </Row>
            </Row>
          ))}
        </Card>
      )}
    </Screen>
  );
}
