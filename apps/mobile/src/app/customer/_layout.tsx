import { RoleTabs } from '../../ui/TabsLayout';

export default function CustomerLayout() {
  return (
    <RoleTabs
      role="CUSTOMER"
      tabs={[
        { name: 'home', titleKey: 'tabs.home', icon: 'home-outline', iconActive: 'home' },
        { name: 'jobs', titleKey: 'tabs.myJobs', icon: 'briefcase-outline', iconActive: 'briefcase' },
        { name: 'bookings', titleKey: 'tabs.bookings', icon: 'calendar-outline', iconActive: 'calendar' },
        { name: 'account', titleKey: 'tabs.profile', icon: 'person-outline', iconActive: 'person' },
      ]}
    />
  );
}
