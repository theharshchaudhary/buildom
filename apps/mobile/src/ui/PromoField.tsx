import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';
import { useI18n } from '../lib/i18n';
import type { PromoState } from '../lib/promo';
import { Button, Row, Text, TextField, colors, radius, spacing } from './index';

/** Enter a promo code, or see the festival discount that applies by itself. */
export function PromoField({ promo: p }: { promo: PromoState }) {
  const { t, npr, name } = useI18n();
  return (
    <View style={{ gap: spacing.sm }}>
      {p.promo ? (
        <Row gap={spacing.sm} style={{ backgroundColor: colors.successSoft, borderRadius: radius.md, padding: spacing.md }}>
          <Ionicons name="pricetag" size={18} color={colors.successText} />
          <Text color={colors.successText} style={{ flex: 1 }}>
            {t('promo.applied', { name: name(p.promo), amount: npr(p.promo.discount) })}
          </Text>
          {p.applied ? (
            <Pressable onPress={p.remove} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('promo.remove')}>
              <Ionicons name="close" size={20} color={colors.successText} />
            </Pressable>
          ) : null}
        </Row>
      ) : null}
      {!p.applied ? (
        <Row gap={spacing.sm} style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <TextField label={t('promo.have')} placeholder={t('promo.placeholder')} value={p.text} onChangeText={p.setText} autoCapitalize="characters" autoCorrect={false} maxLength={20} error={p.error} />
          </View>
          <Button title={t('promo.apply')} kind="outline" disabled={!p.text.trim()} onPress={p.apply} style={{ marginTop: 24 }} />
        </Row>
      ) : null}
    </View>
  );
}

/** Price, discount and what is left to pay. */
export function PriceLines({ price, discount }: { price: number; discount: number }) {
  const { t, npr } = useI18n();
  if (!discount) return null;
  return (
    <View style={{ gap: spacing.xs }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text color={colors.textMuted}>{t('promo.discount')}</Text>
        <Text color={colors.successText}>− {npr(discount)}</Text>
      </Row>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text variant="bodyStrong">{t('promo.toPay')}</Text>
        <Text variant="h2" color={colors.primary}>
          {npr(price - discount)}
        </Text>
      </Row>
    </View>
  );
}
