import Ionicons from '@expo/vector-icons/Ionicons';
import { signupCompleteSchema } from '@buildom/shared';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { api } from '../../lib/api';
import { useContent } from '../../lib/content';
import { useI18n } from '../../lib/i18n';
import { setPendingSignup } from '../../lib/pendingSignup';
import type { OtpSent } from '../../lib/types';
import { useApiForm } from '../../lib/useApiForm';
import { Button, ErrorBanner, Row, Screen, Text, TextField, colors, radius, spacing, type IconName } from '../../ui';

const detailsSchema = signupCompleteSchema.omit({ code: true });

/**
 * Sign-up, step 1: role, name, phone and password. Step 2 (verify.tsx) checks
 * the SMS code and creates the account.
 */
export default function Signup() {
  const { t, locale } = useI18n();
  const wanted = useLocalSearchParams<{ role?: string }>().role;
  const [role, setRole] = useState<'CUSTOMER' | 'WORKER' | 'SUPPLIER'>(wanted === 'WORKER' || wanted === 'SUPPLIER' ? wanted : 'CUSTOMER');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const { fieldErrors, formError, submitting, submit } = useApiForm();

  const onSubmit = () =>
    submit(detailsSchema, { role, fullName, phone, password, locale, referralCode }, async (data) => {
      const sent = await api<OtpSent>('POST', '/auth/signup/start', { body: { phone: data.phone, referralCode: data.referralCode }, auth: false });
      setPendingSignup({ ...data, devCode: sent.devCode, cooldownSeconds: sent.cooldownSeconds });
      router.push('/verify');
    });

  return (
    <Screen edges={['bottom']}>
      <View style={{ gap: spacing.xs }}>
        <Text variant="h1" color={colors.primary}>
          {t('auth.signupTitle')}
        </Text>
        <Text color={colors.textMuted}>{t('auth.signupSubtitle')}</Text>
      </View>

      <ErrorBanner message={formError} />

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">{t('auth.iWantTo')}</Text>
        <Row gap={spacing.md}>
          <RoleOption
            icon="search-outline"
            title={t('auth.roleCustomer')}
            hint={t('auth.roleCustomerHint')}
            selected={role === 'CUSTOMER'}
            onPress={() => setRole('CUSTOMER')}
          />
          <RoleOption
            icon="hammer-outline"
            title={t('auth.roleWorker')}
            hint={t('auth.roleWorkerHint')}
            selected={role === 'WORKER'}
            onPress={() => setRole('WORKER')}
          />
        </Row>
        <Row>
          <RoleOption
            icon="storefront-outline"
            title={t('auth.roleSupplier')}
            hint={t('auth.roleSupplierHint')}
            selected={role === 'SUPPLIER'}
            onPress={() => setRole('SUPPLIER')}
          />
        </Row>
      </View>

      <TextField
        label={t('auth.fullName')}
        placeholder={t('auth.fullNamePlaceholder')}
        value={fullName}
        onChangeText={setFullName}
        autoComplete="name"
        error={fieldErrors.fullName}
      />
      <TextField
        label={t('auth.phone')}
        prefix="+977"
        placeholder={t('auth.phonePlaceholder')}
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        autoComplete="tel"
        maxLength={10}
        error={fieldErrors.phone}
      />
      <TextField
        label={t('auth.createPassword')}
        placeholder={t('auth.passwordPlaceholder')}
        value={password}
        onChangeText={setPassword}
        secure
        autoComplete="new-password"
        error={fieldErrors.password}
      />
      <TextField
        label={t('auth.referralCode')}
        value={referralCode}
        onChangeText={setReferralCode}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={20}
        error={fieldErrors.referralCode}
      />
      <Text variant="caption" color={colors.textMuted}>
        {t('auth.referralHint')}
      </Text>

      <Agreement />
      <Button title={t('auth.sendCode')} kind="accent" loading={submitting} onPress={onSubmit} />
      <Row style={{ justifyContent: 'center' }}>
        <Text color={colors.textMuted}>{t('auth.haveAccount')}</Text>
        <Link href="/login" replace>
          <Text variant="bodyStrong" color={colors.primary}>
            {t('auth.login')}
          </Text>
        </Link>
      </Row>
    </Screen>
  );
}

/** Links to the terms and the privacy policy, once staff have published both. */
function Agreement() {
  const { t, locale } = useI18n();
  const { pages } = useContent();
  const terms = pages.find((p) => p.slug === 'terms');
  const privacy = pages.find((p) => p.slug === 'privacy');
  if (!terms || !privacy) return null;
  // Splitting on the marks keeps the order of the words in each language.
  const parts = t('contact.agree', { terms: '\u0001', privacy: '\u0002' }).split(/([\u0001\u0002])/);
  return (
    <Text variant="caption" color={colors.textMuted}>
      {parts.map((part, i) => {
        const page = part === '\u0001' ? terms : part === '\u0002' ? privacy : null;
        return page ? (
          <Link key={i} href={{ pathname: '/page/[slug]', params: { slug: page.slug } }}>
            <Text variant="label" color={colors.primary}>
              {locale === 'ne' ? page.titleNe : page.titleEn}
            </Text>
          </Link>
        ) : (
          part
        );
      })}
    </Text>
  );
}

function RoleOption({
  icon,
  title,
  hint,
  selected,
  onPress,
}: {
  icon: IconName;
  title: string;
  hint: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      style={{
        flex: 1,
        gap: spacing.xs,
        padding: spacing.md,
        borderRadius: radius.lg,
        borderWidth: 1.5,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: selected ? colors.primarySoft : colors.surface,
      }}
    >
      <Ionicons name={icon} size={22} color={selected ? colors.primary : colors.textMuted} />
      <Text variant="bodyStrong" color={selected ? colors.primary : colors.text}>
        {title}
      </Text>
      <Text variant="caption" color={colors.textMuted}>
        {hint}
      </Text>
    </Pressable>
  );
}
