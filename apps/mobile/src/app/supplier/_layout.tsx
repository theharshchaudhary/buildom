import { RoleTabs } from '../../ui/TabsLayout';

export default function SupplierLayout() {
  return (
    <RoleTabs
      role="SUPPLIER"
      tabs={[
        { name: 'orders', titleKey: 'tabs.orders', icon: 'cube-outline', iconActive: 'cube' },
        { name: 'products', titleKey: 'tabs.products', icon: 'pricetags-outline', iconActive: 'pricetags' },
        { name: 'account', titleKey: 'tabs.profile', icon: 'person-outline', iconActive: 'person' },
      ]}
    />
  );
}
