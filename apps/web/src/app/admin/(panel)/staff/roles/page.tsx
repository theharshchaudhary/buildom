import { PERMISSIONS, PERMISSION_GROUPS, PERMISSION_KEYS, type Permission } from '@buildom/shared';
import type { Metadata } from 'next';
import { ActionForm, Submit } from '@/components/ActionForm';
import { EditRow, Remove } from '@/components/forms';
import { Empty, Field, PageHeader, Sheet, btn, input } from '@/components/ui';
import { api } from '@/lib/api';
import { addRole, removeRole, saveRole } from './actions';

export const metadata: Metadata = { title: 'Staff roles' };

interface Role {
  id: string;
  name: string;
  permissions: Permission[];
  members: number;
}

function RoleFields({ role }: { role?: Role }) {
  return (
    <>
      <Field label="Name">
        <input name="name" defaultValue={role?.name} required minLength={2} maxLength={40} placeholder="e.g. Customer support" className={`${input} max-w-sm`} />
      </Field>
      <div className="grid gap-x-8 gap-y-5 md:grid-cols-2">
        {PERMISSION_GROUPS.map((g) => (
          <fieldset key={g}>
            <legend className="mb-2 text-[14px] font-semibold text-navy-900">{g}</legend>
            <div className="space-y-2">
              {PERMISSION_KEYS.filter((k) => PERMISSIONS[k].group === g).map((k) => (
                <label key={k} className="flex cursor-pointer items-start gap-3 text-[15px]">
                  <input type="checkbox" name="can" value={k} defaultChecked={role?.permissions.includes(k)} className="mt-0.5 size-5 shrink-0 accent-navy-700" />
                  <span>
                    {PERMISSIONS[k].label}
                    {PERMISSIONS[k].hint ? <span className="block text-[13px] text-ink-muted">{PERMISSIONS[k].hint}</span> : null}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
    </>
  );
}

export default async function RolesPage() {
  const roles = await api<Role[]>('GET', '/admin/roles');
  return (
    <>
      <PageHeader title="Staff roles" description="What each kind of staff member may see and do. Administrators can do everything, and only they can manage staff and roles." />
      <Sheet title="Roles" className="mb-6">
        {roles.length === 0 ? (
          <Empty>No roles yet. Add the first one below.</Empty>
        ) : (
          <ul className="divide-y divide-rule">
            {roles.map((r) => (
              <li key={r.id}>
                <EditRow
                  summary={
                    <>
                      <span className="font-semibold">{r.name}</span>
                      <span className="text-ink-muted">
                        {r.members} {r.members === 1 ? 'person' : 'people'}, {r.permissions.length} of {PERMISSION_KEYS.length} permissions
                      </span>
                    </>
                  }
                >
                  <ActionForm action={saveRole} className="space-y-5">
                    <input type="hidden" name="id" value={r.id} />
                    <RoleFields role={r} />
                    <Submit className={btn.primary}>Save role</Submit>
                  </ActionForm>
                  {r.members === 0 ? <Remove action={removeRole} id={r.id} ask={`Delete the role ${r.name}?`}>Delete role</Remove> : null}
                </EditRow>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
      <Sheet title="Add a role">
        <ActionForm action={addRole} clear className="space-y-5 p-5">
          <RoleFields />
          <Submit className={btn.primary}>Add role</Submit>
        </ActionForm>
      </Sheet>
    </>
  );
}
