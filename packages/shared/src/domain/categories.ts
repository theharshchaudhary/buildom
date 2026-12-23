/**
 * The service categories the API seeds into the database. Admins can edit
 * them afterwards, so treat this list as the starting data, not a constant.
 * `icon` names come from the Ionicons set (bundled with Expo, also on web).
 */
export interface CategorySeed {
  slug: string;
  nameEn: string;
  nameNe: string;
  icon: string;
  /** false = expansion category, created but hidden until admins enable it. */
  active: boolean;
}

export const MVP_CATEGORIES: CategorySeed[] = [
  { slug: 'plumbing', nameEn: 'Plumbing', nameNe: 'प्लम्बिङ', icon: 'water-outline', active: true },
  { slug: 'electrical', nameEn: 'Electrical', nameNe: 'बिजुली', icon: 'flash-outline', active: true },
  { slug: 'carpentry', nameEn: 'Carpentry', nameNe: 'सिकर्मी', icon: 'hammer-outline', active: true },
  { slug: 'welding', nameEn: 'Welding', nameNe: 'वेल्डिङ', icon: 'flame-outline', active: true },
  { slug: 'masonry', nameEn: 'Masonry', nameNe: 'डकर्मी', icon: 'cube-outline', active: true },
  { slug: 'painting', nameEn: 'Painting', nameNe: 'रङरोगन', icon: 'color-palette-outline', active: true },
  { slug: 'tile-work', nameEn: 'Tile work', nameNe: 'टायल काम', icon: 'grid-outline', active: true },
  { slug: 'general-maintenance', nameEn: 'General maintenance', nameNe: 'सामान्य मर्मत', icon: 'construct-outline', active: true },
];

export const EXPANSION_CATEGORIES: CategorySeed[] = [
  { slug: 'ac-cooling', nameEn: 'AC & cooling', nameNe: 'एसी तथा कुलिङ', icon: 'snow-outline', active: false },
  { slug: 'sanitary', nameEn: 'Sanitary', nameNe: 'सेनिटरी', icon: 'water-outline', active: false },
  { slug: 'glass-aluminium', nameEn: 'Glass & aluminium', nameNe: 'सिसा तथा एल्मुनियम', icon: 'albums-outline', active: false },
  { slug: 'roofing', nameEn: 'Roofing', nameNe: 'छाना', icon: 'home-outline', active: false },
  { slug: 'flooring', nameEn: 'Flooring', nameNe: 'फ्लोरिङ', icon: 'layers-outline', active: false },
  { slug: 'cleaning', nameEn: 'Cleaning', nameNe: 'सरसफाइ', icon: 'sparkles-outline', active: false },
  { slug: 'locksmith', nameEn: 'Locksmith', nameNe: 'ताला मर्मत', icon: 'key-outline', active: false },
  { slug: 'appliance-repair', nameEn: 'Appliance repair', nameNe: 'उपकरण मर्मत', icon: 'tv-outline', active: false },
  { slug: 'gardening', nameEn: 'Gardening', nameNe: 'बगैँचा', icon: 'leaf-outline', active: false },
  { slug: 'internet-cctv', nameEn: 'Internet & CCTV', nameNe: 'इन्टरनेट तथा सीसीटीभी', icon: 'videocam-outline', active: false },
];

/** Whole-project work, for contractors, engineers and architects. */
export const PROFESSIONAL_CATEGORIES: CategorySeed[] = [
  { slug: 'building-contractor', nameEn: 'House building', nameNe: 'घर निर्माण', icon: 'business-outline', active: true },
  { slug: 'engineering', nameEn: 'Engineering', nameNe: 'इन्जिनियरिङ', icon: 'calculator-outline', active: true },
  { slug: 'architecture', nameEn: 'House design', nameNe: 'घर डिजाइन', icon: 'easel-outline', active: true },
];

export const ALL_CATEGORY_SEEDS = [...MVP_CATEGORIES, ...EXPANSION_CATEGORIES, ...PROFESSIONAL_CATEGORIES];
