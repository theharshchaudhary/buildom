import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, View } from 'react-native';
import { mediaUrl } from '../lib/api';
import { useList } from '../lib/lists';
import { colors, radius } from './index';

/** The product's photo, or its category icon. */
export function ProductImage({ url, category, size = 64 }: { url: string | null; category: string; size?: number }) {
  const icon = useList('MATERIAL').icon(category);
  const box = { width: size, height: size, borderRadius: radius.md };
  if (url) return <Image source={{ uri: mediaUrl(url) }} style={{ ...box, backgroundColor: colors.surfaceMuted }} />;
  return (
    <View style={{ ...box, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={size * 0.42} color={colors.primary} />
    </View>
  );
}
