/** Audit actions in plain words. Unknown ones fall back to the raw action name. */
export function describeAction(action: string): string {
  const map: Record<string, string> = {
    'auth.signup': 'signed up',
    'auth.password_reset': 'reset their password',
    'auth.password_changed': 'changed their password',
    'settings.update': 'changed a rule',
    'verification.document_uploaded': 'uploaded a verification document',
    'verification.submitted': 'sent their profile for verification',
    'verification.document_viewed': 'viewed an identity document',
    'verification.document_accepted': 'accepted a document',
    'verification.document_rejected': 'rejected a document',
    'verification.approve': 'approved a worker',
    'verification.reject': 'rejected a worker',
    'verification.needs_info': 'asked a worker for more information',
    'complaint.created': 'reported a problem',
    'complaint.open': 'reopened a complaint',
    'complaint.investigating': 'started investigating a complaint',
    'complaint.escalated': 'escalated a complaint',
    'complaint.resolved': 'resolved a complaint',
    'complaint.closed': 'closed a complaint',
    'category.create': 'added a service',
    'category.update': 'edited a service',
    'review.hide': 'hid a review',
    'booking.messages_viewed': 'read the messages on a booking',
    'booking.cancel': 'cancelled a booking',
    'booking.resolve_completed': 'resolved a dispute as completed',
    'booking.resolve_cancelled': 'resolved a dispute as cancelled',
    'user.status.active': 'reactivated an account',
    'user.status.suspended': 'suspended an account',
    'user.status.restricted': 'restricted an account',
  };
  return map[action] ?? action;
}
