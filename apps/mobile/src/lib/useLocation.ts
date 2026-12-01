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

  const read = useCallback(async (): Promise<Coords | null> => {
    const pos = (await Location.getLastKnownPositionAsync()) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    if (!pos) return null;
    const c = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    setCoords(c);
    return c;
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

  /** Asks for permission if needed and returns the position, or null if refused. */
  const request = useCallback(async (): Promise<Coords | null> => {
    const p = await Location.requestForegroundPermissionsAsync();
    setStatus(p.granted ? 'granted' : 'denied');
    return p.granted ? read().catch(() => null) : null;
  }, [read]);

  return { coords, status, request };
}
