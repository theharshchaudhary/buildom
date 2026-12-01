import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { useI18n } from '../lib/i18n';
import { pickImages, type PickedImage } from '../lib/upload';
import { Text, colors, radius, spacing } from './index';

const SIZE = 84;

/** Row of picked photos with remove buttons and an add tile. */
export function PhotoPicker({ value, onChange, max = 6 }: { value: PickedImage[]; onChange: (v: PickedImage[]) => void; max?: number }) {
  const { t } = useI18n();
  const add = async () => {
    const picked = await pickImages(max - value.length);
    if (picked.length) onChange([...value, ...picked].slice(0, max));
  };
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
      {value.map((p, i) => (
        <View key={p.uri}>
          <Image source={{ uri: p.uri }} style={{ width: SIZE, height: SIZE, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }} />
          <Pressable
            onPress={() => onChange(value.filter((_, j) => j !== i))}
            accessibilityRole="button"
            accessibilityLabel={t('common.delete')}
            hitSlop={8}
            style={{ position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="close" size={14} color="#fff" />
          </Pressable>
        </View>
      ))}
      {value.length < max ? (
        <Pressable
          onPress={add}
          accessibilityRole="button"
          style={{
            width: SIZE,
            height: SIZE,
            borderRadius: radius.md,
            borderWidth: 1.5,
            borderStyle: 'dashed',
            borderColor: colors.borderStrong,
            backgroundColor: colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 2,
          }}
        >
          <Ionicons name="camera-outline" size={24} color={colors.primary} />
          <Text variant="caption" color={colors.primary}>
            {t('job.addPhoto')}
          </Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}
