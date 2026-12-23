'use client';

import { ICON_CHOICES } from '@buildom/shared';
import { useState } from 'react';
import { IONICONS } from '@/lib/ionicons';

/** An icon as the phone app draws it. */
export function AppIcon({ name, className = 'size-5' }: { name: string; className?: string }) {
  return <svg aria-hidden viewBox="0 0 512 512" className={`shrink-0 ${className}`} fill="currentColor" dangerouslySetInnerHTML={{ __html: IONICONS[name] ?? IONICONS['construct-outline'] }} />;
}

export function IconPicker({ value = 'construct-outline', name = 'icon' }: { value?: string; name?: string }) {
  const [picked, setPicked] = useState(value);
  const choices = (ICON_CHOICES as readonly string[]).includes(value) ? ICON_CHOICES : [value, ...ICON_CHOICES];
  return (
    <fieldset>
      <legend className="mb-1.5 text-[14px] font-semibold">Icon</legend>
      <div className="flex flex-wrap gap-1.5">
        {choices.map((c) => (
          <label
            key={c}
            title={c.replace('-outline', '').replace(/-/g, ' ')}
            className={`grid size-10 cursor-pointer place-items-center rounded-md border has-focus-visible:outline-2 has-focus-visible:outline-navy-500 ${picked === c ? 'border-navy-700 bg-navy-700 text-white' : 'border-rule bg-white text-ink-muted hover:text-navy-700'}`}
          >
            <input type="radio" name={name} value={c} checked={picked === c} onChange={() => setPicked(c)} className="sr-only" />
            <span className="sr-only">{c.replace('-outline', '').replace(/-/g, ' ')}</span>
            <AppIcon name={c} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
