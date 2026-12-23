import type { OrderAction } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, View } from 'react-native';
import { api, ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { confirm } from '../../lib/confirm';
import { setQuantity } from '../../lib/cart';
import { useContent } from '../../lib/content';
import { useI18n } from '../../lib/i18n';
import { useList } from '../../lib/lists';
import { useOnlinePayment } from '../../lib/online';
import { useOrder } from '../../lib/queries';
import type { MaterialOrder, Shop } from '../../lib/types';
import { Chip } from '../../ui/Chip';
import { OrderReview } from '../../ui/OrderReview';
import { ListEmpty } from '../../ui/ListEmpty';
import { OrderBadge, orderNumber } from '../../ui/OrderCard';
import { OrderTotals } from '../../ui/OrderTotals';
import { PayOnlineButtons, PayOnlineStatus } from '../../ui/PayOnline';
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
  const [method, setMethod] = useState('CASH');
  const [busy, setBusy] = useState<OrderAction | 'PAID' | 'AGAIN' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const methods = useList('PAYMENT_METHOD');
  const { gateways } = useContent();
  const online = useOnlinePayment(id, () => {
    void qc.invalidateQueries({ queryKey: ['order', id] });
    void qc.invalidateQueries({ queryKey: ['orders'] });
    void qc.invalidateQueries({ queryKey: ['project'] });
  });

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
  /** Fills the basket with what is still for sale, then lets the buyer look it over at today's prices. */
  const orderAgain = async () => {
    setBusy('AGAIN');
    setError(null);
    try {
      const shop = await api<Shop>('GET', `/shops/${o.shop.id}`, { auth: false });
      for (const i of o.items) {
        const p = shop.products.find((x) => x.id === i.productId && x.inStock);
        if (p) setQuantity(shop.id, p.id, Math.max(i.quantity, p.minQuantity));
      }
      router.push({ pathname: '/shop/[id]', params: { id: shop.id } });
    } catch (e) {
      setError(e instanceof ApiError && e.status === 0 ? e.message : 'errors.shopClosed');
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
          {!ended && o.status !== 'PLACED' ? <Badge label={o.paidAt ? `${t('shop.paid')}${o.paidMethod ? ` · ${o.paidOnline ? t('online.viaApp', { name: methods.label(o.paidMethod) }) : methods.label(o.paidMethod)}` : ''}` : t('shop.notPaid')} tone={o.paidAt ? 'success' : 'warning'} /> : null}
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
        <OrderTotals items={o.items} itemsTotal={o.itemsTotal} deliveryFee={o.deliveryFee} discount={o.discount} total={o.total} />
        {forShop && o.discount ? (
          <Text variant="caption" color={colors.successText} style={{ marginTop: spacing.sm }}>
            {t('promo.covered', { amount: npr(o.discount) })}
          </Text>
        ) : null}
        {(o.refunds ?? []).map((r) => (
          <Row key={r.id} style={{ justifyContent: 'space-between', marginTop: spacing.md }}>
            <Text color={colors.textMuted}>{`${methods.label(r.method)}, ${npr(r.amount)}`}</Text>
            <Badge label={t(r.done ? 'online.refundDone' : 'online.refundDue')} tone={r.done ? 'success' : 'warning'} />
          </Row>
        ))}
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

      {!forShop && (online.pending || online.result) ? <PayOnlineStatus flow={online} /> : null}
      {o.canPay && gateways.length && !online.pending ? (
        <Card style={{ gap: spacing.md }}>
          <Text variant="h3">{t('online.title')}</Text>
          <PayOnlineButtons flow={online} input={{ orderId: o.id }} amount={o.total} />
        </Card>
      ) : null}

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
            {methods.choices().map((m) => (
              <Chip key={m.key} icon={m.icon} label={m.label} selected={method === m.key} onPress={() => setMethod(m.key)} />
            ))}
          </Row>
          <Button title={`${t('shop.markPaid')}, ${npr(o.total)}`} loading={busy === 'PAID'} disabled={!!busy && busy !== 'PAID'} onPress={() => send('PAID', 'paid', { method })} />
        </Card>
      ) : null}
      {!forShop && !ended && !o.paidAt ? (
        <Text variant="caption" color={colors.textMuted}>
          {t(gateways.length ? 'online.shopNote' : 'shop.payNote')}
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
      {!forShop && (ended || o.status === 'DELIVERED') ? <Button title={t('saved.orderAgain')} kind="outline" icon="repeat" loading={busy === 'AGAIN'} disabled={!!busy && busy !== 'AGAIN'} onPress={orderAgain} /> : null}
      {!forShop ? <Button title={t('shop.problem')} kind="ghost" onPress={() => router.push('/support')} /> : null}
    </Screen>
  );
}
