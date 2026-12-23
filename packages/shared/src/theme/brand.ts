import { colors, palette } from './tokens';

/** Colours worked out from the two staff pick in the admin panel. */
export const HEX = /^#[0-9A-Fa-f]{6}$/;

type Rgb = [number, number, number];
const parse = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const format = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
/** `amount` of `b` mixed into `a`, 0 to 1. */
export const mix = (a: string, b: string, amount: number) => {
  const [x, y] = [parse(a), parse(b)];
  return format(x.map((v, i) => v + (y[i] - v) * amount) as Rgb);
};
const luminance = (hex: string) => {
  const [r, g, b] = parse(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
/** Darker until white-background text in it is readable. */
const readable = (hex: string) => {
  let c = hex;
  for (let i = 0; i < 20 && contrast(c, '#FFFFFF') < 4.5; i++) c = mix(c, '#000000', 0.08);
  return c;
};

/** Why a pair of colours can't be used, or null. White text sits on both. */
export function brandProblem(primary: string, accent: string): string | null {
  if (contrast(primary, '#FFFFFF') < 4.5) return 'The main colour is too light: white text on it would be hard to read. Pick a darker one.';
  if (contrast(accent, '#FFFFFF') < 2.5) return 'The button colour is too light: white text on it would be hard to read. Pick a darker one.';
  return null;
}

export function brandColors(primary: string, accent: string) {
  // The logo's own colours keep their hand-picked shades.
  const own = primary.toUpperCase() === palette.navy[700];
  const ownAccent = accent.toUpperCase() === palette.orange[500];
  return {
    primary: primary.toUpperCase(),
    primaryPressed: own ? palette.navy[800] : mix(primary, '#000000', 0.25),
    primarySoft: own ? palette.navy[50] : mix(primary, '#FFFFFF', 0.92),
    onPrimary: '#FFFFFF',
    accent: accent.toUpperCase(),
    accentPressed: ownAccent ? palette.orange[600] : mix(accent, '#000000', 0.12),
    accentSoft: ownAccent ? palette.orange[50] : mix(accent, '#FFFFFF', 0.92),
    onAccent: '#FFFFFF',
    accentText: ownAccent ? palette.orange[700] : readable(accent),
  };
}

let version = 0;
/** Goes up each time the colours change, so cached styles know to rebuild. */
export const themeVersion = () => version;

/** Repaints the shared `colors`. Returns whether anything changed; the app then has to draw again. */
export function applyBrandColors(primary: string, accent: string): boolean {
  if (brandProblem(primary, accent)) return false;
  const next = brandColors(primary, accent);
  if ((Object.keys(next) as (keyof typeof next)[]).every((k) => colors[k] === next[k])) return false;
  Object.assign(colors, next);
  version += 1;
  return true;
}
