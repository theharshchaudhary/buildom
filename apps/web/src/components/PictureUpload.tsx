'use client';

import { useRef, useState, useTransition } from 'react';
import type { ActionResult } from './ActionForm';
import { btn } from './ui';

/** Shrinks a picture in the browser so it loads quickly on a phone. `png` keeps see-through parts, for logos. */
async function shrink(file: File, width: number, png: boolean): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, width / bitmap.width, width / bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), png ? 'image/png' : 'image/jpeg', 0.85));
}

export function PictureUpload({ upload, label, width = 1200, png = false }: { upload: (form: FormData) => Promise<ActionResult>; label: string; width?: number; png?: boolean }) {
  const picker = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<ActionResult>(null);
  const [pending, start] = useTransition();

  const choose = (file: File | undefined) => {
    if (!file) return;
    start(async () => {
      let picture: Blob;
      try {
        picture = await shrink(file, width, png);
      } catch {
        setResult({ error: 'That file could not be read as a picture. Try a JPG or PNG.' });
        return;
      }
      const form = new FormData();
      form.append('file', picture, png ? 'picture.png' : 'picture.jpg');
      setResult(await upload(form));
    });
    if (picker.current) picker.current.value = '';
  };

  return (
    <div>
      <input ref={picker} type="file" accept="image/png,image/jpeg,image/webp" aria-label={label} className="sr-only" tabIndex={-1} onChange={(e) => choose(e.target.files?.[0])} />
      <button type="button" className={btn.secondary} disabled={pending} onClick={() => picker.current?.click()}>
        {pending ? 'Uploading…' : label}
      </button>
      {result ? <p role="status" className={`mt-2 text-[14px] ${result.error ? 'text-bad' : 'text-ok'}`}>{result.error ?? result.ok}</p> : null}
    </div>
  );
}
