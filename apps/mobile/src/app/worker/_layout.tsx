import { RoleTabs } from '../../ui/TabsLayout';

export default function WorkerLayout() {
  return (
    <RoleTabs
      role="WORKER"
      tabs={[
        { name: 'jobs', titleKey: 'tabs.jobs', icon: 'briefcase-outline', iconActive: 'briefcase' },
        { name: 'bookings', titleKey: 'tabs.bookings', icon: 'calendar-outline', iconActive: 'calendar' },
        { name: 'earnings', titleKey: 'tabs.earnings', icon: 'wallet-outline', iconActive: 'wallet' },
        { name: 'account', titleKey: 'tabs.profile', icon: 'person-outline', iconActive: 'person' },
      ]}
    />
  );
}
