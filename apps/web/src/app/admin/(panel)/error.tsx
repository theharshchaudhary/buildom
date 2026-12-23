'use client';

import { btn } from '@/components/ui';

export default function PanelError({ reset }: { reset: () => void }) {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <h1 className="text-[26px] font-semibold">This page could not load</h1>
      <p className="mt-2 text-ink-muted">Buildom&apos;s server did not answer properly. Nothing you saved is lost.</p>
      <button type="button" onClick={reset} className={`${btn.primary} mt-6`}>
        Try again
      </button>
    </div>
  );
}
