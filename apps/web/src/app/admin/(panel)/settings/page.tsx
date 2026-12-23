import { SETTINGS, SETTING_KEYS, type SettingDefinition, type SettingValues } from '@buildom/shared';
import type { Metadata } from 'next';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Banner, PageHeader, Sheet, btn, input } from '@/components/ui';
import { api } from '@/lib/api';
import { getStaff } from '@/lib/staff';
import { saveSettings } from './actions';

export const metadata: Metadata = { title: 'Rules' };

// From the settings themselves, so a new group can't be forgotten here.
const GROUPS = [...new Set(SETTING_KEYS.map((k) => SETTINGS[k].group))];

export default async function SettingsPage() {
  const [values, { can }] = await Promise.all([api<SettingValues>('GET', '/admin/settings'), getStaff()]);
  const canEdit = can('rules');

  return (
    <>
      <PageHeader title="Rules" description="How Buildom works for everyone. Changes apply within 30 seconds and are kept in the audit log." />
      {!canEdit ? (
        <div className="mb-4">
          <Banner tone="info">Your role can look at these but not change them.</Banner>
        </div>
      ) : null}
      <nav aria-label="Jump to" className="mb-4 flex flex-wrap gap-1.5">
        {GROUPS.map((g) => (
          <a key={g} href={`#${g}`} className="rounded-full border border-rule bg-white px-3.5 py-1 text-[14px] font-medium text-ink-muted hover:text-navy-700">
            {g}
          </a>
        ))}
      </nav>
      <ActionForm action={saveSettings} className="space-y-6">
        <fieldset disabled={!canEdit} className="space-y-6">
          {GROUPS.map((group) => (
            <div key={group} id={group} className="scroll-mt-20">
            <Sheet title={group}>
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
            </div>
          ))}
          {canEdit ? (
            <div className="sticky bottom-0 -mx-1 border-t border-rule bg-concrete/95 px-1 py-3">
              <Submit className={btn.primary}>Save rules</Submit>
            </div>
          ) : null}
        </fieldset>
      </ActionForm>
    </>
  );
}
