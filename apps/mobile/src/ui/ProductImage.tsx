import Ionicons from '@expo/vector-icons/Ionicons';
import type { ProductCategory } from '@buildom/shared';
import { Image, View } from 'react-native';
import { mediaUrl } from '../lib/api';
import { colors, radius, type IconName } from './index';

export const PRODUCT_ICON: Record<ProductCategory, IconName> = {
  CEMENT: 'cube-outline',
  STEEL: 'reorder-three-outline',
  BRICKS: 'grid-outline',
  SAND: 'layers-outline',
  TIMBER: 'leaf-outline',
  ROOFING: 'home-outline',
  TILES: 'apps-outline',
  PAINT: 'color-palette-outline',
  PLUMBING: 'water-outline',
  ELECTRICAL: 'flash-outline',
  TOOLS: 'hammer-outline',
  OTHER: 'ellipsis-horizontal',
};

/** The product's photo, or its category icon. */
export function ProductImage({ url, category, size = 64 }: { url: string | null; category: ProductCategory; size?: number }) {
  const box = { width: size, height: size, borderRadius: radius.md };
  if (url) return <Image source={{ uri: mediaUrl(url) }} style={{ ...box, backgroundColor: colors.surfaceMuted }} />;
  return (
    <View style={{ ...box, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={PRODUCT_ICON[category]} size={size * 0.42} color={colors.primary} />
    </View>
  );
}
