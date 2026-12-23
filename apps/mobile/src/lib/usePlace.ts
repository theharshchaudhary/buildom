import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import type { Coords } from './useLocation';

/** The name of the area someone is in, from the phone's own maps. Null until known, or when the phone can't say. */
export function usePlace(coords: Coords | null) {
  const [place, setPlace] = useState<string | null>(null);
  useEffect(() => {
    if (!coords || Platform.OS === 'web') return;
    let current = true;
    Location.reverseGeocodeAsync({ latitude: coords.lat, longitude: coords.lng })
      .then(([a]) => {
        const parts = [a?.district ?? a?.name, a?.city ?? a?.subregion].filter((x, i, all) => !!x && all.indexOf(x) === i);
        if (current) setPlace(parts.join(', ') || null);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [coords]);
  return place;
}
