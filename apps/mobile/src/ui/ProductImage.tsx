import { Image, View } from 'react-native';
import { mediaUrl } from '../lib/api';
import { useList } from '../lib/lists';
import { ServiceIcon } from './ServiceIcon';
import { colors, radius } from './index';

/** The product's photo, or its category icon. `wide` fills the width of its card. */
export function ProductImage({ url, category, size = 64, wide = false }: { url: string | null; category: string; size?: number; wide?: boolean }) {
  const icon = useList('MATERIAL').icon(category);
  const box = { width: wide ? ('100%' as const) : size, height: size, borderRadius: radius.md };
  if (url) return <Image source={{ uri: mediaUrl(url) }} style={{ ...box, backgroundColor: colors.surfaceMuted }} />;
  return (
    <View style={{ ...box, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
      <ServiceIcon name={icon} size={Math.round(size * 0.42)} />
    </View>
  );
}
