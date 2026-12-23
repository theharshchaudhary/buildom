import Ionicons from '@expo/vector-icons/Ionicons';
import { PROVIDER_TYPES, type ProviderType } from '@buildom/shared';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, View } from 'react-native';
import { useI18n } from '../lib/i18n';
import { useCategories, useProviders, type ProviderQuery } from '../lib/queries';
import { useLocation } from '../lib/useLocation';
import { ProviderCardView } from '../ui/ProviderCardView';
import { ListEmpty } from '../ui/ListEmpty';
import { Text, TextField, colors, radius, spacing } from '../ui';

const SORTS: NonNullable<ProviderQuery['sort']>[] = ['best', 'rating', 'distance', 'price', 'experience'];
const SORT_LABEL: Record<string, { en: string; ne: string }> = {
  best: { en: 'Best match', ne: 'उत्तम मेल' },
  rating: { en: 'Top rated', ne: 'उच्च मूल्याङ्कन' },
  distance: { en: 'Nearest', ne: 'नजिकको' },
  price: { en: 'Lowest rate', ne: 'कम दर' },
  experience: { en: 'Most experienced', ne: 'बढी अनुभवी' },
};

/** Worker search with category chips, sort and quick filters (req. 3.4). */
export default function Search() {
  const params = useLocalSearchParams<{ categoryId?: string; type?: ProviderType }>();
  const { t, name, locale } = useI18n();
  const { coords } = useLocation();
  const categories = useCategories();
  const [categoryId, setCategoryId] = useState(params.categoryId);
  const [type, setType] = useState(params.type);
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<NonNullable<ProviderQuery['sort']>>('best');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  // Debounce typing.
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 350);
    return () => clearTimeout(id);
  }, [text]);

  const results = useProviders({
    type,
    categoryId,
    q: q || undefined,
    sort: sort === 'distance' && !coords ? 'best' : sort,
    availableOnly: availableOnly || undefined,
    verifiedOnly: verifiedOnly || undefined,
    ...(coords ?? {}),
  });

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: t('common.search') }} />
      <View style={{ paddingHorizontal: spacing.xl, gap: spacing.md, paddingBottom: spacing.md }}>
        <TextField value={text} onChangeText={setText} placeholder={t('home.searchPlaceholder')} autoFocus={!categoryId && !type} returnKeyType="search" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          <Chip label={t('common.all')} active={!categoryId} onPress={() => setCategoryId(undefined)} />
          {(categories.data ?? []).map((c) => (
            <Chip key={c.id} label={name(c)} active={categoryId === c.id} onPress={() => setCategoryId(c.id)} />
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          {SORTS.filter((s) => s !== 'distance' || coords).map((s) => (
            <Chip key={s} label={SORT_LABEL[s][locale]} active={sort === s} onPress={() => setSort(s)} icon="swap-vertical" />
          ))}
          {PROVIDER_TYPES.slice(1).map((x) => (
            <Chip key={x} label={t(`provider.type.${x}`)} active={type === x} onPress={() => setType(type === x ? undefined : x)} />
          ))}
          <Chip label={t('provider.available')} active={availableOnly} onPress={() => setAvailableOnly((v) => !v)} icon="time-outline" />
          <Chip label={t('provider.level3')} active={verifiedOnly} onPress={() => setVerifiedOnly((v) => !v)} icon="shield-checkmark-outline" />
        </ScrollView>
      </View>
      <FlatList
        data={results.data?.items ?? []}
        keyExtractor={(p) => p.id}
        renderItem={({ item }) => <ProviderCardView p={item} />}
        contentContainerStyle={{ padding: spacing.xl, paddingTop: 0, gap: spacing.md }}
        ListEmptyComponent={<ListEmpty query={results} icon="search-outline" message={t('provider.noResults')} />}
      />
    </View>
  );
}

function Chip({ label, active, onPress, icon }: { label: string; active: boolean; onPress: () => void; icon?: 'swap-vertical' | 'time-outline' | 'shield-checkmark-outline' }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: spacing.md,
        paddingVertical: 6,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: active ? colors.primary : colors.border,
        backgroundColor: active ? colors.primarySoft : colors.surface,
      }}
    >
      {icon ? <Ionicons name={icon} size={13} color={active ? colors.primary : colors.textMuted} /> : null}
      <Text variant="label" color={active ? colors.primary : colors.textMuted}>
        {label}
      </Text>
    </Pressable>
  );
}

