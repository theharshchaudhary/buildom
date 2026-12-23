import { productSchema } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Image, Switch, View } from 'react-native';
import { api } from '../lib/api';
import { confirm } from '../lib/confirm';
import { goBack } from '../lib/goBack';
import { useI18n } from '../lib/i18n';
import { useList } from '../lib/lists';
import { useMyShop } from '../lib/queries';
import type { Product } from '../lib/types';
import { appendFile, pickImages, type PickedImage } from '../lib/upload';
import { useApiForm } from '../lib/useApiForm';
import { Chip } from '../ui/Chip';
import { ListEmpty } from '../ui/ListEmpty';
import { MoneyInput } from '../ui/MoneyInput';
import { ProductImage } from '../ui/ProductImage';
import { Button, ErrorBanner, Row, Screen, Text, TextField, colors, spacing } from '../ui';

/** Add a product, or edit one when `id` is given. */
export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t } = useI18n();
  const q = useMyShop();
  const product = q.data?.products.find((p) => p.id === id);
  return (
    <>
      <Stack.Screen options={{ title: t(id ? 'shop.editProduct' : 'shop.addProduct') }} />
      {!id || product ? <Form product={product} /> : q.isLoading ? <ActivityIndicator style={{ marginTop: spacing.huge }} color={colors.primary} /> : <ListEmpty query={q} icon="pricetags-outline" message={t('common.pageMissing')} />}
    </>
  );
}

function Form({ product }: { product?: Product }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const categories = useList('MATERIAL').choices(product?.category);
  const [category, setCategory] = useState(product?.category ?? categories[0]?.key ?? '');
  const [name, setName] = useState(product?.name ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [unit, setUnit] = useState(product?.unit ?? '');
  const [price, setPrice] = useState(product ? String(product.price) : '');
  const [min, setMin] = useState(String(product?.minQuantity ?? 1));
  const [inStock, setInStock] = useState(product?.inStock ?? true);
  const [photo, setPhoto] = useState<PickedImage>();
  /** Set once saved, so a failed photo upload can be retried without adding the product twice. */
  const [savedId, setSavedId] = useState(product?.id);
  const { fieldErrors, formError, submitting, submit, setFormError } = useApiForm();

  const save = () =>
    submit(productSchema, { category, name, description, unit, price: Number(price), minQuantity: Number(min), inStock }, async (data) => {
      const p = savedId ? await api<Product>('PATCH', `/shop/products/${savedId}`, { body: data }) : await api<Product>('POST', '/shop/products', { body: data });
      setSavedId(p.id);
      if (photo) {
        const form = new FormData();
        await appendFile(form, 'file', photo);
        await api('POST', `/shop/products/${p.id}/photo`, { form });
      }
      await qc.invalidateQueries({ queryKey: ['my-shop'] });
      goBack();
    });
  const remove = async () => {
    if (!product || !(await confirm(t('shop.deleteProduct'), product.name, t('common.delete'), t('common.cancel')))) return;
    try {
      await api('DELETE', `/shop/products/${product.id}`);
      goBack();
      await qc.invalidateQueries({ queryKey: ['my-shop'] });
    } catch {
      setFormError('common.somethingWrong');
    }
  };
  const choosePhoto = async () => {
    const [first] = await pickImages(1);
    if (first) setPhoto(first);
  };

  return (
    <Screen edges={['bottom']}>
      <Row gap={spacing.lg}>
        {photo ? <Image source={{ uri: photo.uri }} style={{ width: 84, height: 84, borderRadius: 12 }} /> : <ProductImage url={product?.imageUrl ?? null} category={category} size={84} />}
        <Button title={t(photo || product?.imageUrl ? 'profile.changePhoto' : 'job.addPhoto')} kind="outline" icon="camera-outline" style={{ flex: 1 }} onPress={choosePhoto} />
      </Row>
      <TextField label={t('shop.productName')} placeholder={t('shop.productPlaceholder')} value={name} onChangeText={setName} maxLength={120} error={fieldErrors.name} />
      <View style={{ gap: spacing.sm }}>
        <Text variant="label">{t('shop.productCategory')}</Text>
        <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
          {categories.map((c) => (
            <Chip key={c.key} label={c.label} icon={c.icon} selected={category === c.key} onPress={() => setCategory(c.key)} />
          ))}
        </Row>
      </View>
      <Row gap={spacing.md} style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <MoneyInput label={t('shop.price')} value={price} onChange={setPrice} error={fieldErrors.price} />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label={t('shop.unit')} placeholder={t('shop.unitPlaceholder')} value={unit} onChangeText={setUnit} maxLength={20} error={fieldErrors.unit} />
        </View>
      </Row>
      <TextField label={t('shop.minQuantity')} value={min} onChangeText={(v) => setMin(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={6} error={fieldErrors.minQuantity} />
      <TextField label={t('shop.productAbout')} placeholder={t('shop.productAboutPlaceholder')} value={description} onChangeText={setDescription} multiline maxLength={1000} />
      <Row style={{ justifyContent: 'space-between' }}>
        <Text variant="bodyStrong">{t('shop.inStock')}</Text>
        <Switch value={inStock} onValueChange={setInStock} accessibilityLabel={t('shop.inStock')} trackColor={{ true: colors.primary, false: colors.borderStrong }} thumbColor="#fff" />
      </Row>
      <ErrorBanner message={formError} />
      <Button title={t('common.save')} kind="accent" loading={submitting} onPress={save} />
      {product ? <Button title={t('shop.deleteProduct')} kind="ghost" onPress={remove} /> : null}
    </Screen>
  );
}
