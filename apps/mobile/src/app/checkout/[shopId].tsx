import { createOrderSchema, deliveryFeeFor } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { clearCart, useCart } from '../../lib/cart';
import { useI18n } from '../../lib/i18n';
import { useContent } from '../../lib/content';
import { usePromo } from '../../lib/promo';
import { useProjects, useShop } from '../../lib/queries';
import type { MaterialOrder } from '../../lib/types';
import { useApiForm } from '../../lib/useApiForm';
import { useLocation } from '../../lib/useLocation';
import { Chip } from '../../ui/Chip';
import { ListEmpty } from '../../ui/ListEmpty';
import { LocationPicker, type LocationValue } from '../../ui/LocationPicker';
import { PromoField } from '../../ui/PromoField';
import { OrderTotals } from '../../ui/OrderTotals';
import { Button, Card, EmptyState, ErrorBanner, Row, Screen, Text, TextField, colors, spacing } from '../../ui';

export default function Checkout() {
  const params = useLocalSearchParams<{ shopId: string; projectId?: string }>();
  const { t } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const q = useShop(params.shopId);
  const cart = useCart(params.shopId);
  const projects = useProjects(user?.role === 'CUSTOMER');
  const location = useLocation();
  const [loc, setLoc] = useState<LocationValue>({ addressText: '' });
  const [projectId, setProjectId] = useState(params.projectId);
  const [note, setNote] = useState('');
  const { fieldErrors, formError, submitting, submit } = useApiForm();

  const { gateways } = useContent();

  const shop = q.data;
  const lines = (shop?.products ?? []).filter((p) => p.inStock && cart[p.id]).map((p) => ({ ...p, quantity: cart[p.id]! }));
  const itemsTotal = lines.reduce((s, l) => s + l.price * l.quantity, 0);
  const promo = usePromo('ORDERS', itemsTotal);
  const title = <Stack.Screen options={{ title: t('shop.checkout') }} />;
  if (!shop) return (<>{title}{q.isLoading ? <ActivityIndicator style={{ marginTop: spacing.huge }} color={colors.primary} /> : <ListEmpty query={q} icon="storefront-outline" message={t('errors.shopClosed')} />}</>);
  if (!lines.length) return (<>{title}<EmptyState icon="cube-outline" message={t('shop.emptyCart')} /></>);

  const deliveryFee = deliveryFeeFor(shop, itemsTotal);
  const total = itemsTotal + deliveryFee - promo.discount;

  const place = async () => {
    const order = await submit(
      createOrderSchema,
      {
        shopId: shop.id,
        items: lines.map((l) => ({ productId: l.id, quantity: l.quantity })),
        addressId: loc.addressId,
        addressText: loc.addressText.trim() || undefined,
        lat: loc.coords?.lat,
        lng: loc.coords?.lng,
        projectId,
        note: note.trim() || undefined,
        promoCode: promo.code,
        expectedTotal: total,
      },
      (data) => api<MaterialOrder>('POST', '/orders', { body: data }),
    );
    // On failure the usual reason is a changed price or stock, so show the shop's latest.
    if (!order) return void q.refetch();
    void qc.invalidateQueries({ queryKey: ['orders'] });
    void qc.invalidateQueries({ queryKey: ['project'] });
    router.dismissAll();
    router.push({ pathname: '/orders/[id]', params: { id: order.id } });
    clearCart(shop.id);
  };

  return (
    <Screen edges={['bottom']}>
      {title}
      <Card style={{ gap: spacing.md }}>
        <Text variant="h3">{shop.name}</Text>
        <OrderTotals items={lines} itemsTotal={itemsTotal} deliveryFee={deliveryFee} discount={promo.discount} total={total} />
        <PromoField promo={promo} />
      </Card>
      <View style={{ gap: spacing.sm }}>
        <Text variant="label">{t('shop.deliverTo')}</Text>
        <LocationPicker value={loc} onChange={setLoc} location={location} />
        {fieldErrors.addressText ? (
          <Text variant="caption" color={colors.dangerText}>
            {t(fieldErrors.addressText)}
          </Text>
        ) : null}
      </View>
      {projects.data?.length ? (
        <View style={{ gap: spacing.sm }}>
          <Text variant="label">{t('shop.forProject')}</Text>
          <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
            {projects.data.map((p) => (
              <Chip key={p.id} icon="business-outline" label={p.name} selected={projectId === p.id} onPress={() => setProjectId(projectId === p.id ? undefined : p.id)} />
            ))}
          </Row>
        </View>
      ) : null}
      <TextField label={t('shop.note')} placeholder={t('shop.notePlaceholder')} value={note} onChangeText={setNote} maxLength={500} multiline />
      <Text variant="caption" color={colors.textMuted}>
        {t(gateways.length ? 'online.shopNote' : 'shop.payNote')}
      </Text>
      <ErrorBanner message={formError} />
      <Button title={t('shop.place')} kind="accent" loading={submitting} disabled={!promo.ready} onPress={place} />
    </Screen>
  );
}
