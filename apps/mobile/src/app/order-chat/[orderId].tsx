import { useLocalSearchParams } from 'expo-router';
import { ChatScreen } from '../../ui/ChatScreen';

/** Messages about one material order, between the buyer and the shop. */
export default function OrderChat() {
  const { orderId, name } = useLocalSearchParams<{ orderId: string; name?: string }>();
  return <ChatScreen thread={`/orders/${orderId}`} name={name} empty="chat.emptyOrder" closed="chat.closedOrder" />;
}
