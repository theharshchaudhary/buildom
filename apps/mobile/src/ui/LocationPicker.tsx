import { View } from 'react-native';
import { useI18n } from '../lib/i18n';
import { useAddresses } from '../lib/queries';
import type { Coords } from '../lib/useLocation';
import { Chip } from './Chip';
import { Row, TextField, spacing } from './index';

export interface LocationValue {
  addressId?: string;
  addressText: string;
  coords?: Coords;
}

/** Saved address, current GPS position, or a typed address. Any combination works. */
export function LocationPicker({
  value,
  onChange,
  location,
}: {
  value: LocationValue;
  onChange: (v: LocationValue) => void;
  location: { coords: Coords | null; request: () => Promise<Coords | null> };
}) {
  const { t } = useI18n();
  const addresses = useAddresses();
  const gpsOn = !!value.coords;
  return (
    <View style={{ gap: spacing.sm }}>
      {addresses.data?.length ? (
        <Row gap={spacing.sm} style={{ flexWrap: 'wrap' }}>
          {addresses.data.map((a) => (
            <Chip
              key={a.id}
              icon="home-outline"
              label={a.label}
              sublabel={a.area ?? a.city}
              selected={value.addressId === a.id}
              onPress={() => onChange({ ...value, addressId: value.addressId === a.id ? undefined : a.id })}
            />
          ))}
        </Row>
      ) : null}
      <Row>
        <Chip
          icon={gpsOn ? 'checkmark-circle' : 'locate-outline'}
          label={gpsOn ? t('booking.locationAdded') : t('job.useCurrentLocation')}
          selected={gpsOn}
          onPress={async () => {
            if (gpsOn) return onChange({ ...value, coords: undefined });
            const c = location.coords ?? (await location.request());
            if (c) onChange({ ...value, coords: c });
          }}
        />
      </Row>
      <TextField
        placeholder={t('job.enterAddress')}
        value={value.addressText}
        onChangeText={(addressText) => onChange({ ...value, addressText })}
        maxLength={250}
      />
    </View>
  );
}
