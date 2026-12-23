'use client';

import { useRef, useState, useTransition } from 'react';
import { uploadPhoto } from '@/app/admin/(panel)/profile/actions';
import type { ActionResult } from './ActionForm';
import { btn } from './ui';

const SIZE = 512;

/** Crops to a square and shrinks in the browser, so a phone photo uploads as a small JPEG. */
async function toSquareJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  canvas.getContext('2d')!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), 'image/jpeg', 0.85));
}

export function PhotoUpload({ hasPhoto }: { hasPhoto: boolean }) {
  const picker = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<ActionResult>(null);
  const [pending, start] = useTransition();

  const choose = (file: File | undefined) => {
    if (!file) return;
    start(async () => {
      try {
        const form = new FormData();
        form.append('file', await toSquareJpeg(file), 'photo.jpg');
        setResult(await uploadPhoto(form));
      } catch {
        setResult({ error: 'That file could not be read as a photo. Try a JPG or PNG.' });
      }
      if (picker.current) picker.current.value = '';
    });
  };

  return (
    <div className="mt-4">
      <input ref={picker} type="file" accept="image/*" aria-label="Choose a photo" className="sr-only" tabIndex={-1} onChange={(e) => choose(e.target.files?.[0])} />
      <button type="button" className={btn.secondary} disabled={pending} onClick={() => picker.current?.click()}>
        {pending ? 'Uploading…' : hasPhoto ? 'Change photo' : 'Add a photo'}
      </button>
      {result ? <p role="status" className={`mt-2 text-[14px] ${result.error ? 'text-bad' : 'text-ok'}`}>{result.error ?? result.ok}</p> : null}
    </div>
  );
}
