import { shopReviewSchema } from '@buildom/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import type { MaterialOrder } from '../lib/types';
import { useApiForm } from '../lib/useApiForm';
import { Stars } from './Stars';
import { Button, Card, ErrorBanner, Text, TextField, colors, spacing } from './index';

/** The buyer rates the shop once the order is delivered; afterwards both sides see the rating. */
export function OrderReview({ order: o, forShop }: { order: MaterialOrder; forShop: boolean }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const { formError, submitting, submit } = useApiForm();

  if (o.review) {
    return (
      <Card style={{ gap: spacing.sm }}>
        <Text variant="caption" color={colors.textMuted}>
          {t(forShop ? 'shop.theirRating' : 'shop.yourRating')}
        </Text>
        <Stars value={o.review.rating} size={20} />
        {o.review.comment ? <Text>{o.review.comment}</Text> : null}
      </Card>
    );
  }
  if (!o.canReview) return null;
  const send = () =>
    submit(shopReviewSchema, { rating, comment: comment.trim() || undefined }, async (data) => {
      await api('POST', `/orders/${o.id}/review`, { body: data });
      await qc.invalidateQueries({ queryKey: ['order', o.id] });
      for (const key of ['orders', 'shop', 'shop-reviews', 'products']) void qc.invalidateQueries({ queryKey: [key] });
    });
  return (
    <Card style={{ gap: spacing.md }}>
      <Text variant="h3">{t('shop.rate')}</Text>
      <Stars value={rating} onChange={setRating} />
      {rating > 0 ? (
        <>
          <TextField label={t('review.comment')} value={comment} onChangeText={setComment} multiline maxLength={1000} />
          <ErrorBanner message={formError} />
          <Button title={t('review.submit')} kind="accent" loading={submitting} onPress={send} />
        </>
      ) : null}
    </Card>
  );
}
