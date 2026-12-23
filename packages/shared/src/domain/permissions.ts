/**
 * What staff may do in the admin panel. Administrators can do everything.
 * Everyone else on the team has a staff role, and each role is a set of these.
 * Managing staff and roles is not on the list: only administrators can, so nobody
 * can give themselves more access.
 */
export const PERMISSIONS = {
  'verify': { group: 'Daily work', label: 'Check workers', hint: 'See identity documents and approve or reject workers' },
  'complaints': { group: 'Daily work', label: 'Handle complaints', hint: 'Read and answer problem reports' },
  'work.view': { group: 'Daily work', label: 'See jobs, bookings and projects', hint: '' },
  'work.act': { group: 'Daily work', label: 'Cancel bookings and settle disputes', hint: '' },
  'messages.read': { group: 'Daily work', label: 'Read private chats', hint: 'Every look is written to the audit log' },
  'people.view': { group: 'People and shops', label: 'See people', hint: 'Names, phone numbers and history' },
  'people.manage': { group: 'People and shops', label: 'Suspend people and reset passwords', hint: 'Never for other staff' },
  'shops': { group: 'People and shops', label: 'Check shops and orders', hint: 'Approve shops, hide products, see material orders' },
  'reviews': { group: 'People and shops', label: 'Hide reviews', hint: '' },
  'money.view': { group: 'Money', label: 'See payments and commission', hint: '' },
  'money.manage': { group: 'Money', label: 'Settle money', hint: 'Mark commission, payouts, refunds and invitation rewards as paid' },
  'reports': { group: 'Money', label: 'See reports', hint: '' },
  'promos': { group: 'Marketing', label: 'Discounts and promo codes', hint: 'Buildom pays for these, so choose carefully' },
  'announce': { group: 'Marketing', label: 'Send announcements', hint: 'Messages many people at once' },
  'content': { group: 'App content', label: 'Edit wording, pages, help and banners', hint: '' },
  'lists': { group: 'App content', label: 'Edit services, categories and other lists', hint: '' },
  'brand': { group: 'App content', label: 'Change logo, colours and contact details', hint: '' },
  'rules': { group: 'Settings', label: 'Change business rules', hint: 'Commission, time limits and prices' },
  'integrations': { group: 'Settings', label: 'Set up payments, SMS, email and push', hint: 'Decides where money and sign-in codes go. Only for people you trust like an administrator' },
  'audit': { group: 'Settings', label: 'See the audit log', hint: '' },
} as const satisfies Record<string, { group: string; label: string; hint: string }>;
export type Permission = keyof typeof PERMISSIONS;
export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as Permission[];
export const PERMISSION_GROUPS = [...new Set(PERMISSION_KEYS.map((k) => PERMISSIONS[k].group))];

/** What operations staff could do before roles were editable. */
export const OPERATIONS_PERMISSIONS: Permission[] = ['verify', 'complaints', 'work.view', 'messages.read', 'people.view', 'shops', 'money.view', 'reports', 'audit'];
