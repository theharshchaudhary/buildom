import { router, type Href } from 'expo-router';

export interface NotificationTarget {
  entityType: string | null;
  entityId: string | null;
}

/** The screen a notification leads to, in the list and when a push is tapped. */
export function targetPath({ entityType, entityId: id }: NotificationTarget): string | null {
  if (!id) return null;
  switch (entityType) {
    case 'Booking': return `/booking/${id}`;
    case 'Chat': return `/chat/${id}`;
    case 'Job': return `/job/${id}`;
    case 'Order': return `/orders/${id}`;
    case 'OrderChat': return `/order-chat/${id}`;
    case 'Shop': return '/shop-profile';
    case 'WorkerProfile': return '/verification';
    case 'Complaint': return '/support';
    case 'Referral': return '/invite';
    // Read in full in the list.
    case 'Announcement': return '/notifications';
    default: return null;
  }
}

export function openTarget(target: NotificationTarget) {
  const path = targetPath(target);
  if (path) router.push(path as Href);
}
