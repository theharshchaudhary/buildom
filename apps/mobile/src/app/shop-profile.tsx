import { shopSchema } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Switch, View } from 'react-native';
import { api } from '../lib/api';
import { goBack } from '../lib/goBack';
import { useI18n } from '../lib/i18n';
import { useMyShop } from '../lib/queries';
import type { MyShop } from '../lib/types';
import { useApiForm } from '../lib/useApiForm';
import { useLocation } from '../lib/useLocation';
import { Chip } from '../ui/Chip';
import { ListEmpty } from '../ui/ListEmpty';
import { MoneyInput } from '../ui/MoneyInput';
import { Button, Card, ErrorBanner, Row, Screen, Text, TextField, colors, spacing } from '../ui';

export default function ShopProfile() {
  const { t } = useI18n();
  const q = useMyShop();
  return (
    <>
      <Stack.Screen options={{ title: t('shop.profileTitle') }} />
      {q.data ? <Form shop={q.data} /> : q.isLoading ? <ActivityIndicator style={{ marginTop: spacing.huge }} color={colors.primary} /> : <ListEmpty query={q} icon="storefront-outline" message={t('common.somethingWrong')} />}
    </>
  );
}

function Form({ shop }: { shop: MyShop }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const location = useLocation();
  // A new shop is named after its owner until they fill this in.
  const [name, setName] = useState(shop.status === 'DRAFT' ? '' : shop.name);
  const [about, setAbout] = useState(shop.about ?? '');
  const [pan, setPan] = useState(shop.panNo ?? '');
  const [city, setCity] = useState(shop.city ?? '');
  const [address, setAddress] = useState(shop.addressText ?? '');
  const [coords, setCoords] = useState(shop.lat !== null && shop.lng !== null ? { lat: shop.lat, lng: shop.lng } : null);
  const [km, setKm] = useState(String(shop.deliveryKm));
  const [fee, setFee] = useState(String(shop.deliveryFee));
  const [freeFrom, setFreeFrom] = useState(shop.freeDeliveryFrom ? String(shop.freeDeliveryFrom) : '');
  const [isOpen, setIsOpen] = useState(shop.isOpen);
  const { fieldErrors, formError, submitting, submit } = useApiForm();

  const save = () =>
    submit(
      shopSchema,
      { name, about, panNo: pan, city, addressText: address, ...(coords ?? {}), deliveryKm: Number(km), deliveryFee: Number(fee), freeDeliveryFrom: Number(freeFrom) || null, isOpen },
      async (data) => {
        qc.setQueryData(['my-shop'], await api<MyShop>('PUT', '/shop', { body: data }));
        goBack();
      },
    );

  return (
    <Screen edges={['bottom']}>
      {shop.statusNote ? (
        <Card style={{ backgroundColor: colors.dangerSoft }}>
          <Text>{shop.statusNote}</Text>
        </Card>
      ) : null}
      <Row style={{ justifyContent: 'space-between' }} gap={spacing.lg}>
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong">{t('shop.open')}</Text>
          <Text variant="caption" color={colors.textMuted}>
            {t('shop.openHint')}
          </Text>
        </View>
        <Switch value={isOpen} onValueChange={setIsOpen} accessibilityLabel={t('shop.open')} trackColor={{ true: colors.primary, false: colors.borderStrong }} thumbColor="#fff" />
      </Row>
      <TextField label={t('shop.name')} placeholder={t('shop.namePlaceholder')} value={name} onChangeText={setName} maxLength={120} error={fieldErrors.name} />
      <View style={{ gap: spacing.xs }}>
        <TextField label={t('shop.pan')} value={pan} onChangeText={(v) => setPan(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={9} error={fieldErrors.panNo} />
        <Text variant="caption" color={colors.textMuted}>
          {t('shop.panHint')}
        </Text>
      </View>
      <TextField label={t('shop.address')} value={address} onChangeText={setAddress} maxLength={250} error={fieldErrors.addressText} />
      <TextField label={t('worker.city')} value={city} onChangeText={setCity} maxLength={60} error={fieldErrors.city} />
      <Row>
        <Chip
          icon={coords ? 'checkmark-circle' : 'locate-outline'}
          label={t(coords ? 'worker.baseSet' : 'shop.pinShop')}
          selected={!!coords}
          onPress={async () => setCoords(coords ? null : await location.request())}
        />
      </Row>
      <TextField label={t('shop.deliveryKm')} value={km} onChangeText={(v) => setKm(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={3} error={fieldErrors.deliveryKm} />
      <MoneyInput label={t('shop.deliveryFee')} value={fee} onChange={setFee} error={fieldErrors.deliveryFee} />
      <MoneyInput label={t('shop.freeDeliveryFrom')} value={freeFrom} onChange={setFreeFrom} error={fieldErrors.freeDeliveryFrom} />
      <TextField label={t('shop.about')} placeholder={t('shop.aboutPlaceholder')} value={about} onChangeText={setAbout} multiline style={{ minHeight: 72, textAlignVertical: 'top' }} maxLength={1000} />
      <ErrorBanner message={formError} />
      <Button title={t('shop.save')} kind="accent" loading={submitting} onPress={save} />
    </Screen>
  );
}
