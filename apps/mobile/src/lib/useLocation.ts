import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';

export interface Coords {
  lat: number;
  lng: number;
}

/**
 * Device location, used only when permission is already granted or the user
 * taps to allow it. Manual addresses remain the fallback.
 */
export function useLocation() {
  const [coords, setCoords] = useState<Coords | null>(null);
  const [status, setStatus] = useState<'unknown' | 'granted' | 'denied'>('unknown');

  const read = useCallback(async () => {
    const pos = (await Location.getLastKnownPositionAsync()) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    if (pos) setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
  }, []);

  useEffect(() => {
    Location.getForegroundPermissionsAsync()
      .then(async (p) => {
        if (p.granted) {
          setStatus('granted');
          await read();
        } else if (!p.canAskAgain) setStatus('denied');
      })
      .catch(() => {});
  }, [read]);

  const request = useCallback(async () => {
    const p = await Location.requestForegroundPermissionsAsync();
    setStatus(p.granted ? 'granted' : 'denied');
    if (p.granted) await read();
  }, [read]);

  return { coords, status, request };
}
