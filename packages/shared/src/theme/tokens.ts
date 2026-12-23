/**
 * Buildom design tokens, taken from the logo (navy #022F73, orange #FE7000).
 * Mobile (React Native) and web (Tailwind/CSS variables) both read these.
 */

export const palette = {
  navy: {
    50: '#EEF3FB',
    100: '#D6E1F3',
    200: '#ADC3E6',
    300: '#7B9DD3',
    400: '#4673BB',
    500: '#1F4F9C',
    600: '#0C3D85',
    700: '#022F73', // brand navy
    800: '#02225F', // logo shadow navy
    900: '#011844',
  },
  orange: {
    50: '#FFF4EB',
    100: '#FFE3CC',
    200: '#FFC599',
    300: '#FFA25C',
    400: '#FF8526',
    500: '#FE7000', // brand orange
    600: '#E06200',
    700: '#B84F00',
    800: '#8F3D00',
    900: '#662B00',
  },
  gray: {
    0: '#FFFFFF',
    50: '#F7F8FA',
    100: '#EEF0F4',
    200: '#E1E4EA',
    300: '#C9CED8',
    400: '#9AA2B1',
    500: '#6B7385',
    600: '#4D5466',
    700: '#363C4B',
    800: '#222733',
    900: '#12151C',
  },
  green: { 50: '#ECFDF3', 500: '#16A34A', 700: '#15803D' },
  red: { 50: '#FEF2F2', 500: '#DC2626', 700: '#B91C1C' },
  amber: { 50: '#FFFBEB', 500: '#F59E0B', 700: '#B45309' },
  blue: { 50: '#EFF6FF', 500: '#2563EB', 700: '#1D4ED8' },
} as const;

const semantic = {
  primary: palette.navy[700],
  primaryPressed: palette.navy[800],
  primarySoft: palette.navy[50],
  onPrimary: '#FFFFFF',

  accent: palette.orange[500],
  accentPressed: palette.orange[600],
  accentSoft: palette.orange[50],
  onAccent: '#FFFFFF',
  /** Orange text on white fails contrast at body size; use this for orange text. */
  accentText: palette.orange[700],

  background: palette.gray[50],
  surface: palette.gray[0],
  surfaceMuted: palette.gray[100],
  border: palette.gray[200],
  borderStrong: palette.gray[300],

  text: palette.gray[900],
  textMuted: palette.gray[500],
  textSubtle: palette.gray[400],
  textOnDark: '#FFFFFF',

  success: palette.green[500],
  successSoft: palette.green[50],
  successText: palette.green[700],
  danger: palette.red[500],
  dangerSoft: palette.red[50],
  dangerText: palette.red[700],
  warning: palette.amber[500],
  warningSoft: palette.amber[50],
  warningText: palette.amber[700],
  info: palette.blue[500],
  infoSoft: palette.blue[50],
  infoText: palette.blue[700],
} as const;
/**
 * Semantic roles. Components use these, never raw palette values. Read them while drawing,
 * not at import time: brand.ts repaints them with the colours staff chose.
 */
export const colors: Record<keyof typeof semantic, string> = { ...semantic };

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32, huge: 48 } as const;

export const radius = { sm: 6, md: 10, lg: 14, xl: 20, pill: 999 } as const;

/**
 * Poppins is close to the logo's geometric wordmark, and it ships Devanagari
 * glyphs, so English and Nepali text share one family.
 */
export const fonts = {
  regular: 'Poppins_400Regular',
  medium: 'Poppins_500Medium',
  semibold: 'Poppins_600SemiBold',
  bold: 'Poppins_700Bold',
  webFamily: "'Poppins', system-ui, -apple-system, 'Segoe UI', sans-serif",
} as const;

export const typography = {
  display: { fontSize: 28, lineHeight: 36, fontFamily: fonts.bold },
  h1: { fontSize: 22, lineHeight: 30, fontFamily: fonts.bold },
  h2: { fontSize: 18, lineHeight: 26, fontFamily: fonts.semibold },
  h3: { fontSize: 16, lineHeight: 24, fontFamily: fonts.semibold },
  body: { fontSize: 14, lineHeight: 22, fontFamily: fonts.regular },
  bodyStrong: { fontSize: 14, lineHeight: 22, fontFamily: fonts.medium },
  caption: { fontSize: 12, lineHeight: 18, fontFamily: fonts.regular },
  label: { fontSize: 13, lineHeight: 18, fontFamily: fonts.medium },
  button: { fontSize: 15, lineHeight: 20, fontFamily: fonts.semibold },
} as const;

export const shadows = {
  card: {
    shadowColor: palette.navy[900],
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  raised: {
    shadowColor: palette.navy[900],
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
} as const;

export const theme = { palette, colors, spacing, radius, fonts, typography, shadows } as const;
export type Theme = typeof theme;
