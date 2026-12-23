import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { GuestScreen } from '../../ui/GuestScreen';
import { BookingsScreen } from '../../ui/BookingsScreen';

export default function CustomerBookings() {
  const { t } = useI18n();
  if (!useAuth().user) return <GuestScreen title={t('tabs.bookings')} icon="calendar" message={t('guest.bookings')} steps="bookings" />;
  return <BookingsScreen viewer="CUSTOMER" />;
}
