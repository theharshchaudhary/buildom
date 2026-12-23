import { DEFAULT_BRAND, brandColors, mix, type Brand } from '@buildom/shared';
import type { CSSProperties } from 'react';

/** Where the panel's pages can load an uploaded picture from. */
export const mediaUrl = (url: string) => url.replace(/^\/media\//, '/admin/media/');
export const logoSrc = (b: Pick<Brand, 'logoUrl'>) => (b.logoUrl ? mediaUrl(b.logoUrl) : '/logo.png');

/** The panel's shades, worked out from the two colours staff pick. Buildom's own colours are the ones in globals.css. */
export function brandStyle({ primary, accent }: Pick<Brand, 'primary' | 'accent'>): CSSProperties {
  const same = (a: string, b: string) => a.toUpperCase() === b.toUpperCase();
  const c = brandColors(primary, accent);
  const light = (n: number) => mix(primary, '#FFFFFF', n);
  const dark = (n: number) => mix(primary, '#000000', n);
  return {
    ...(same(primary, DEFAULT_BRAND.primary)
      ? {}
      : {
          '--color-navy-50': light(0.93),
          '--color-navy-100': light(0.83),
          '--color-navy-200': light(0.66),
          '--color-navy-300': light(0.45),
          '--color-navy-500': light(0.12),
          '--color-navy-700': primary,
          '--color-navy-800': dark(0.2),
          '--color-navy-900': dark(0.45),
        }),
    ...(same(accent, DEFAULT_BRAND.accent) ? {} : { '--color-hivis': accent, '--color-hivis-soft': c.accentSoft, '--color-hivis-ink': c.accentText }),
  } as CSSProperties;
}
