import type { ListKind } from '@buildom/shared';
import type { IconName } from '../ui';
import { useContent } from './content';
import { useI18n } from './i18n';

/** The choices staff set up for one list: material categories, project types or payment methods. */
export function useList(kind: ListKind) {
  const { lists, gateways } = useContent();
  const { name } = useI18n();
  const all = lists.filter((i) => i.list === kind);
  const find = (key: string | null | undefined) => all.find((i) => i.key === key);
  return {
    /** What people can pick. `keep` stays in the list even if staff hid it since. */
    choices: (keep?: string) => all.filter((i) => i.active || i.key === keep).map((i) => ({ key: i.key, label: name(i), icon: i.icon as IconName })),
    label: (key: string) => {
      const item = find(key);
      return item ? name(item) : (gateways.find((g) => g.key === key)?.label ?? key);
    },
    icon: (key: string) => (find(key)?.icon ?? 'cube-outline') as IconName,
  };
}
