import { View } from 'react-native';
import { useI18n } from '../lib/i18n';
import { Row, Text, colors, spacing } from './index';

export function OrderTotals({ items, itemsTotal, deliveryFee, discount, total }: { items: { id: string; name: string; unit: string; price: number; quantity: number }[]; itemsTotal: number; deliveryFee: number; discount?: number; total: number }) {
  const { t, npr } = useI18n();
  return (
    <View style={{ gap: spacing.sm }}>
      {items.map((i) => (
        <Row key={i.id} gap={spacing.md} style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Text>{i.name}</Text>
            <Text variant="caption" color={colors.textMuted}>
              {`${i.quantity.toLocaleString('en-IN')} ${i.unit} × ${npr(i.price)}`}
            </Text>
          </View>
          <Text>{npr(i.price * i.quantity)}</Text>
        </Row>
      ))}
      <View style={{ height: 1, backgroundColor: colors.border }} />
      <Line label={t('shop.itemsTotal')} value={npr(itemsTotal)} />
      <Line label={t('shop.delivery')} value={deliveryFee ? npr(deliveryFee) : t('shop.free')} />
      {discount ? <Line label={t('promo.discount')} value={`− ${npr(discount)}`} /> : null}
      <Row style={{ justifyContent: 'space-between' }}>
        <Text variant="h3">{t('shop.total')}</Text>
        <Text variant="h2" color={colors.primary}>
          {npr(total)}
        </Text>
      </Row>
    </View>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Text color={colors.textMuted}>{label}</Text>
      <Text>{value}</Text>
    </Row>
  );
}
