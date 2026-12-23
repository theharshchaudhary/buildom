import { PAYMENT_METHODS, type OrderAction, type PaymentMethod } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, View } from 'react-native';
import { api, ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { confirm } from '../../lib/confirm';
import { useI18n } from '../../lib/i18n';
import { useOrder } from '../../lib/queries';
import type { MaterialOrder } from '../../lib/types';
import { Chip } from '../../ui/Chip';
import { OrderReview } from '../../ui/OrderReview';
import { ListEmpty } from '../../ui/ListEmpty';
import { OrderBadge, orderNumber } from '../../ui/OrderCard';
import { OrderTotals } from '../../ui/OrderTotals';
import { Badge, Button, Card, ErrorBanner, Row, Screen, Text, TextField, colors, spacing } from '../../ui';

const ENDS: OrderAction[] = ['REJECT', 'CANCEL'];

/** One material order, for the buyer and for the shop. */
export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, npr, locale } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const q = useOrder(id);
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [busy, setBusy] = useState<OrderAction | 'PAID' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const o = q.data;
  if (!o) {
    return (
      <>
        <Stack.Screen options={{ title: t('shop.order') }} />
        {q.isLoading ? <ActivityIndicator style={{ marginTop: spacing.huge }} color={colors.primary} /> : <ListEmpty query={q} icon="cube-outline" message={t('common.somethingWrong')} />}
      </>
    );
  }
  const forShop = user?.role === 'SUPPLIER';
  const phone = forShop ? o.buyer.phone : o.shop.phone;
  const ended = o.status === 'REJECTED' || o.status === 'CANCELLED';
  const canEnd = o.availableActions.some((a) => ENDS.includes(a));

  const send = async (what: OrderAction | 'PAID', path: string, body: object) => {
    setBusy(what);
    setError(null);
    try {
      qc.setQueryData(['order', id], await api<MaterialOrder>('POST', `/orders/${id}/${path}`, { body }));
      void qc.invalidateQueries({ queryKey: ['orders'] });
      void qc.invalidateQueries({ queryKey: ['project'] });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'common.somethingWrong');
      void q.refetch();
    } finally {
      setBusy(null);
    }
  };
  const act = async (a: OrderAction) => {
    if (ENDS.includes(a) && !(await confirm(t(`shop.action.${a}`), t('booking.confirmAction'), t('common.yes'), t('common.no')))) return;
    await send(a, `actions/${a}`, ENDS.includes(a) && reason.trim() ? { reason: reason.trim() } : {});
  };

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('shop.orderNo', { number: orderNumber(o.id) }) }} />
      <Card style={{ gap: spacing.sm }}>
        <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
          <OrderBadge status={o.status} forShop={forShop} />
          {!ended && o.status !== 'PLACED' ? <Badge label={o.paidAt ? `${t('shop.paid')}${o.paidMethod ? ` · ${t(`money.methods.${o.paidMethod}`)}` : ''}` : t('shop.notPaid')} tone={o.paidAt ? 'success' : 'warning'} /> : null}
        </Row>
        <Text variant="caption" color={colors.textMuted}>
          {t(forShop ? 'shop.customer' : 'shop.shop')}
        </Text>
        <Text variant="h2">{forShop ? o.buyer.fullName : o.shop.name}</Text>
        {!forShop && o.shop.addressText ? <Text color={colors.textMuted}>{[o.shop.addressText, o.shop.city].filter(Boolean).join(', ')}</Text> : null}
        {phone && !ended ? <Button title={t('booking.call')} kind="outline" icon="call-outline" onPress={() => Linking.openURL(`tel:${phone}`)} /> : null}
        {!ended || o.unreadMessages ? (
          <Button
            title={o.unreadMessages ? t('booking.newMessages', { count: o.unreadMessages }) : t('booking.chat')}
            kind={o.unreadMessages ? 'primary' : 'outline'}
            icon="chatbubble-ellipses-outline"
            onPress={() => router.push({ pathname: '/order-chat/[orderId]', params: { orderId: o.id, name: forShop ? o.buyer.fullName : o.shop.name } })}
          />
        ) : null}
        {!phone && !ended ? (
          <Text variant="caption" color={colors.textMuted}>
            {t('shop.phoneLater')}
          </Text>
        ) : null}
        {o.statusReason ? <Text color={colors.dangerText}>{o.statusReason}</Text> : null}
      </Card>

      <Card>
        <OrderTotals items={o.items} itemsTotal={o.itemsTotal} deliveryFee={o.deliveryFee} total={o.total} />
        {o.commissionAmount ? (
          <Row style={{ justifyContent: 'space-between', marginTop: spacing.md }}>
            <Text color={colors.textMuted}>{t('shop.commission')}</Text>
            <Row gap={spacing.sm}>
              <Text color={colors.textMuted}>{npr(o.commissionAmount)}</Text>
              <Badge label={t(o.commissionPaidAt ? 'shop.paid' : 'shop.notPaid')} tone={o.commissionPaidAt ? 'success' : 'warning'} />
            </Row>
          </Row>
        ) : null}
      </Card>

      <OrderReview order={o} forShop={forShop} />

      <Card style={{ gap: spacing.sm }}>
        <Text variant="caption" color={colors.textMuted}>
          {t('shop.deliverTo')}
        </Text>
        <Text>{o.addressText ?? t('booking.locationAdded')}</Text>
        {forShop && o.lat !== null && o.lng !== null ? (
          <Button title={t('shop.openMap')} kind="outline" icon="map-outline" onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${o.lat},${o.lng}`)} />
        ) : null}
        {o.note ? <Text color={colors.textMuted}>{o.note}</Text> : null}
        {o.project ? <Text color={colors.textMuted}>{o.project.name}</Text> : null}
        <Text variant="caption" color={colors.textSubtle}>
          {new Date(o.createdAt).toLocaleString(locale === 'ne' ? 'ne-NP' : 'en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
        </Text>
      </Card>

      <ErrorBanner message={error} />
      {o.availableActions.filter((a) => !ENDS.includes(a)).map((a, i) => (
        <Button key={a} title={t(`shop.action.${a}`)} kind={i === 0 ? 'accent' : 'outline'} loading={busy === a} disabled={!!busy && busy !== a} onPress={() => act(a)} />
      ))}
      {o.canMarkPaid ? (
        <Card style={{ gap: spacing.md }}>
          <Text variant="label">{t('shop.howPaid')}</Text>
          <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
            {PAYMENT_METHODS.map((m) => (
              <Chip key={m} label={t(`money.methods.${m}`)} selected={method === m} onPress={() => setMethod(m)} />
            ))}
          </Row>
          <Button title={`${t('shop.markPaid')}, ${npr(o.total)}`} loading={busy === 'PAID'} disabled={!!busy && busy !== 'PAID'} onPress={() => send('PAID', 'paid', { method })} />
        </Card>
      ) : null}
      {!forShop && !ended && !o.paidAt ? (
        <Text variant="caption" color={colors.textMuted}>
          {t('shop.payNote')}
        </Text>
      ) : null}
      {canEnd ? (
        <View style={{ gap: spacing.md }}>
          <TextField label={t('booking.reason')} placeholder={t('booking.reasonPlaceholder')} value={reason} onChangeText={setReason} maxLength={500} />
          {o.availableActions.filter((a) => ENDS.includes(a)).map((a) => (
            <Button key={a} title={t(`shop.action.${a}`)} kind="outline" loading={busy === a} disabled={!!busy && busy !== a} onPress={() => act(a)} />
          ))}
        </View>
      ) : null}
      {!forShop ? <Button title={t('shop.problem')} kind="ghost" onPress={() => router.push('/support')} /> : null}
    </Screen>
  );
}
