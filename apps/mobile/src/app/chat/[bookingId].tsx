import { useLocalSearchParams } from 'expo-router';
import { ChatScreen } from '../../ui/ChatScreen';

/** Messages about one booking, between its customer and worker. */
export default function BookingChat() {
  const { bookingId, name } = useLocalSearchParams<{ bookingId: string; name?: string }>();
  return <ChatScreen thread={`/bookings/${bookingId}`} name={name} empty="chat.empty" closed="chat.closed" />;
}
