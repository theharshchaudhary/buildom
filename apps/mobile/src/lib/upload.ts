import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

export interface PickedImage {
  uri: string;
  name: string;
  type: string;
}

/** Lets the person choose photos from their gallery. Returns [] if they cancel or deny access. */
export async function pickImages(max = 1): Promise<PickedImage[]> {
  if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return [];
  }
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: max > 1,
    selectionLimit: max,
    quality: 0.7, // keeps uploads well under the API's 8 MB limit
  });
  if (res.canceled) return [];
  return res.assets.slice(0, max).map((a, i) => {
    const type = a.mimeType ?? 'image/jpeg';
    const ext = type.split('/')[1] ?? 'jpg';
    return { uri: a.uri, name: a.fileName ?? `photo-${Date.now()}-${i}.${ext}`, type };
  });
}

/** Adds a picked file to multipart form data, in the shape each platform's fetch expects. */
export async function appendFile(form: FormData, field: string, file: PickedImage) {
  if (Platform.OS === 'web') {
    const blob = await (await fetch(file.uri)).blob();
    form.append(field, blob, file.name);
  } else {
    // React Native's FormData accepts { uri, name, type } objects for files.
    form.append(field, { uri: file.uri, name: file.name, type: file.type } as unknown as Blob);
  }
}
