import { router } from 'expo-router';
import { useI18n } from '../../lib/i18n';
import { useWorkerSelf } from '../../lib/queries';
import { AccountScreen } from '../../ui/AccountScreen';
import { MenuGroup, MenuRow } from '../../ui/MenuRow';
import { Rating, Row, VerificationBadge, spacing } from '../../ui';

export default function WorkerAccount() {
  const { t } = useI18n();
  const self = useWorkerSelf();
  const p = self.data;
  const verified = p?.verificationStatus === 'APPROVED';
  return (
    <AccountScreen
      badge={
        p ? (
          <Row gap={spacing.sm} style={{ marginTop: 2 }}>
            <VerificationBadge level={p.verificationLevel} />
            {p.ratingCount ? <Rating value={p.ratingAvg} count={p.ratingCount} /> : null}
          </Row>
        ) : null
      }
    >
      <MenuGroup title={t('profile.sectionWork')}>
        <MenuRow icon="construct-outline" label={t('worker.profileTitle')} hint={p?.isAvailable ? t('worker.available') : undefined} onPress={() => router.push('/work-profile')} />
        <MenuRow
          icon="shield-checkmark-outline"
          label={t('worker.docsTitle')}
          hint={p ? t(`provider.level${p.verificationLevel}`) : undefined}
          tone={verified ? 'default' : 'attention'}
          onPress={() => router.push('/verification')}
        />
        <MenuRow icon="images-outline" label={t('worker.portfolioTitle')} hint={p?.portfolio.length ? `${p.portfolio.length}` : undefined} onPress={() => router.push('/portfolio')} />
        <MenuRow icon="pricetags-outline" label={t('worker.myQuotes')} onPress={() => router.push('/my-quotes')} last />
      </MenuGroup>
      <MenuGroup title={t('shop.materials')}>
        <MenuRow icon="storefront-outline" label={t('shop.materials')} onPress={() => router.push('/materials')} />
        <MenuRow icon="cube-outline" label={t('shop.myOrders')} onPress={() => router.push('/orders')} />
        <MenuRow icon="heart-outline" label={t('saved.title')} onPress={() => router.push('/saved')} last />
      </MenuGroup>
    </AccountScreen>
  );
}
