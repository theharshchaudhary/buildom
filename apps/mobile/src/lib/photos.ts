import type { ImageSourcePropType } from 'react-native';
import { mediaUrl } from './api';

/** Photos that come with the app. All are CC0 or public domain; staff can replace a service's photo in the admin panel. */
const SERVICE: Record<string, ImageSourcePropType> = {
  plumbing: require('../../assets/photos/plumbing.jpg'),
  electrical: require('../../assets/photos/electrical.jpg'),
  carpentry: require('../../assets/photos/carpentry.jpg'),
  welding: require('../../assets/photos/welding.jpg'),
  masonry: require('../../assets/photos/masonry.jpg'),
  painting: require('../../assets/photos/painting.jpg'),
  'tile-work': require('../../assets/photos/tile-work.jpg'),
  'general-maintenance': require('../../assets/photos/general-maintenance.jpg'),
  'building-contractor': require('../../assets/photos/building-contractor.jpg'),
  engineering: require('../../assets/photos/engineering.jpg'),
  architecture: require('../../assets/photos/engineering.jpg'),
};
const ANY = require('../../assets/photos/tools.jpg') as ImageSourcePropType;

export const photos = {
  welcome: require('../../assets/photos/welcome.jpg') as ImageSourcePropType,
  fix: require('../../assets/photos/hero-fix.jpg') as ImageSourcePropType,
  build: require('../../assets/photos/hero-build.jpg') as ImageSourcePropType,
  materials: require('../../assets/photos/hero-materials.jpg') as ImageSourcePropType,
};

/** For a banner staff gave no picture: one that fits where it leads. */
export const bannerPhoto = (b: { imageUrl: string | null; link: string }): ImageSourcePropType =>
  b.imageUrl ? { uri: mediaUrl(b.imageUrl) } : b.link === '/materials' ? photos.materials : b.link === '/projects' ? photos.build : photos.fix;

/** A photo of this kind of work. */
export const servicePhoto = (s?: { slug: string; imageUrl?: string | null }): ImageSourcePropType =>
  s?.imageUrl ? { uri: mediaUrl(s.imageUrl) } : ((s && SERVICE[s.slug]) ?? ANY);
