import { SETTINGS, SETTING_KEYS, type SettingDefinition, type SettingGroup, type SettingValues } from '@buildom/shared';
import type { Metadata } from 'next';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Banner, PageHeader, Sheet, btn, input } from '@/components/ui';
import { api } from '@/lib/api';
import { saveSettings } from './actions';

export const metadata: Metadata = { title: 'Rules' };

const GROUPS: SettingGroup[] = ['Accounts', 'Bookings', 'Quotes', 'Pricing', 'Invitations', 'Verification'];

export default async function SettingsPage() {
  const [values, me] = await Promise.all([api<SettingValues>('GET', '/admin/settings'), api<{ role: string }>('GET', '/me')]);
  const canEdit = me.role === 'ADMIN';

  return (
    <>
      <PageHeader title="Rules" description="How Buildom works for everyone. Changes apply within 30 seconds and are kept in the audit log." />
      {!canEdit ? (
        <div className="mb-4">
          <Banner tone="info">Only administrators can change these.</Banner>
        </div>
      ) : null}
      <ActionForm action={saveSettings} className="space-y-6">
        <fieldset disabled={!canEdit} className="space-y-6">
          {GROUPS.map((group) => (
            <Sheet key={group} title={group}>
              <div className="divide-y divide-rule">
                {SETTING_KEYS.filter((k) => SETTINGS[k].group === group).map((key) => {
                  const def: SettingDefinition = SETTINGS[key];
                  return (
                    <div key={key} className="grid items-center gap-x-6 gap-y-2 px-5 py-4 sm:grid-cols-[1fr_14rem]">
                      <label htmlFor={key}>
                        <span className="block font-semibold">{def.label}</span>
                        <span className="block text-[14px] text-ink-muted">{def.hint}</span>
                      </label>
                      {def.type === 'boolean' ? (
                        <select id={key} name={key} defaultValue={String(values[key])} className={input}>
                          <option value="true">On</option>
                          <option value="false">Off</option>
                        </select>
                      ) : (
                        <div className="flex items-center gap-2">
                          <input
                            id={key}
                            name={key}
                            type="number"
                            required
                            min={def.min}
                            max={def.max}
                            step={def.step ?? 1}
                            defaultValue={Number(values[key])}
                            className={input}
                          />
                          <span className="shrink-0 text-[14px] text-ink-muted">{def.unit}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Sheet>
          ))}
          {canEdit ? <Submit className={btn.primary}>Save rules</Submit> : null}
        </fieldset>
      </ActionForm>
    </>
  );
}
