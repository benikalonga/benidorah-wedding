'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useLocale } from '../LocaleProvider';
import { useActivityLog } from '../ActivityLogProvider';
import type { SharedMoment } from '@/lib/momentGroups';

const MAX_FILES = 20;
const MAX_FILE_MB = 100; // same as the server's MAX_UPLOAD_SIZE_MB default

interface Picked {
  id: number;
  file: File;
  previewUrl: string;
  isVideo: boolean;
  progress: number | null;
  failed: boolean;
}

/** XMLHttpRequest because fetch can't report upload progress. */
function upload(file: File, onProgress: (ratio: number) => void): Promise<SharedMoment> {
  return new Promise((resolve, reject) => {
    const body = new FormData();
    body.append('file', file);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/moments');
    xhr.responseType = 'json';
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status === 200 && xhr.response?.moment ? resolve(xhr.response.moment) : reject(new Error(String(xhr.status))));
    xhr.onerror = () => reject(new Error('network'));
    xhr.send(body);
  });
}

/** Pick or take several photos and videos, review them, then send them all. */
export default function MomentPicker({ onShared }: { onShared: (moment: SharedMoment) => void }) {
  const { t } = useLocale();
  const { logAction } = useActivityLog();
  const [items, setItems] = useState<Picked[]>([]);
  const [sending, setSending] = useState(false);
  const [dragging, setDragging] = useState(false);
  const nextId = useRef(0);
  const libraryRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  // Previews are kept alive until they leave the list, or the page closes.
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const all = urls.current;
    return () => all.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function addFiles(files: FileList | null) {
    const picked = [...(files ?? [])];
    const usable = picked.filter((f) => /^(image|video)\//.test(f.type) || /\.hei[cf]$/i.test(f.name));
    const small = usable.filter((f) => f.size <= MAX_FILE_MB * 1024 * 1024);
    if (usable.length < picked.length) toast.error(t('share.wrongType'));
    if (small.length < usable.length) toast.error(t('share.tooBig').replace('{mb}', String(MAX_FILE_MB)));

    const room = MAX_FILES - items.length;
    if (small.length > room) toast.error(t('share.tooMany').replace('{max}', String(MAX_FILES)));
    const added = small.slice(0, room).map((file) => {
      const previewUrl = URL.createObjectURL(file);
      urls.current.add(previewUrl);
      return { id: nextId.current++, file, previewUrl, isVideo: file.type.startsWith('video/'), progress: null, failed: false };
    });
    setItems((prev) => [...prev, ...added]);
  }

  function remove(id: number) {
    setItems((prev) => {
      const gone = prev.find((i) => i.id === id);
      if (gone) {
        URL.revokeObjectURL(gone.previewUrl);
        urls.current.delete(gone.previewUrl);
      }
      return prev.filter((i) => i.id !== id);
    });
  }

  const patch = (id: number, change: Partial<Picked>) =>
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...change } : i)));

  async function handleSend() {
    setSending(true);
    let sent = 0;
    let failed = 0;
    // One at a time: kinder to phones on venue Wi-Fi. Failed ones stay, to retry.
    for (const item of items) {
      patch(item.id, { progress: 0, failed: false });
      try {
        const moment = await upload(item.file, (progress) => patch(item.id, { progress }));
        onShared(moment);
        remove(item.id);
        sent += 1;
        logAction('moment_upload_success', { mediaType: moment.mediaType, from: 'share' });
      } catch {
        patch(item.id, { progress: null, failed: true });
        failed += 1;
        logAction('moment_upload_error', { from: 'share' });
      }
    }
    setSending(false);
    if (sent) toast.success(t('share.sent'));
    if (failed) toast.error(t('share.someFailed'));
  }

  const inputProps = {
    type: 'file',
    className: 'sr-only',
    tabIndex: -1,
    'aria-hidden': true,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      addFiles(e.target.files);
      e.target.value = '';
    },
  } as const;

  return (
    <section
      id="photos"
      className={`hairline-gold mx-auto mt-8 scroll-mt-6 max-w-xl p-6 transition-colors sm:p-8 ${dragging ? 'bg-champagne-gold/10' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!sending) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (!sending) addFiles(e.dataTransfer.files);
      }}
    >
      <input ref={libraryRef} {...inputProps} accept="image/*,video/*" multiple />
      <input ref={cameraRef} {...inputProps} accept="image/*" capture="environment" />

      <h2 className="section-title text-center text-2xl text-onyx">{t('guide.shareTitle')}</h2>
      <p className="mt-3 text-center text-sm text-charcoal/80">{t('share.pickerHint')}</p>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={sending}
          onClick={() => cameraRef.current?.click()}
          className="flex flex-col items-center gap-2 border border-charcoal/20 px-3 py-6 text-sm text-onyx transition-colors hover:border-champagne-gold disabled:opacity-50"
        >
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-champagne-gold" aria-hidden>
            <path d="M4 7.5h3.2L9 5h6l1.8 2.5H20a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1Z" strokeLinejoin="round" />
            <circle cx="12" cy="13" r="3.5" />
          </svg>
          {t('share.takePhoto')}
        </button>
        <button
          type="button"
          disabled={sending}
          onClick={() => libraryRef.current?.click()}
          className="flex flex-col items-center gap-2 border border-charcoal/20 px-3 py-6 text-sm text-onyx transition-colors hover:border-champagne-gold disabled:opacity-50"
        >
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-champagne-gold" aria-hidden>
            <rect x="3" y="4" width="18" height="16" rx="1" />
            <circle cx="8.5" cy="9.5" r="1.75" />
            <path d="m4 18 5.5-5 3.5 3 3-2.5 4 3.5" strokeLinejoin="round" />
          </svg>
          {t('share.choosePhotos')}
        </button>
      </div>

      {items.length > 0 && (
        <>
          <ul className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {items.map((item) => (
              <li key={item.id} className="relative aspect-square overflow-hidden bg-charcoal/10">
                {item.isVideo ? (
                  <video src={`${item.previewUrl}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.previewUrl} alt={item.file.name} className="h-full w-full object-cover text-[10px]" />
                )}
                {item.progress !== null && (
                  <div className="absolute inset-0 flex items-end bg-onyx/45">
                    <div className="h-1.5 bg-champagne-gold transition-[width]" style={{ width: `${Math.round(item.progress * 100)}%` }} />
                  </div>
                )}
                {item.failed && (
                  <p className="absolute inset-x-0 bottom-0 bg-red-700 py-1 text-center text-[11px] text-white">{t('share.failed')}</p>
                )}
                {!sending && (
                  <button
                    type="button"
                    onClick={() => remove(item.id)}
                    aria-label={t('share.remove')}
                    className="absolute right-0 top-0 flex h-9 w-9 items-center justify-center"
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-onyx/75 text-ivory">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden>
                        <path d="M6 6l12 12M18 6 6 18" />
                      </svg>
                    </span>
                  </button>
                )}
              </li>
            ))}
          </ul>
          <button type="button" disabled={sending} onClick={handleSend} className="btn-gold mt-5 w-full px-6 py-4 text-sm tracking-widest disabled:opacity-60">
            {sending ? t('shareMoment.uploading') : `${t('share.send')} (${items.length})`}
          </button>
        </>
      )}
    </section>
  );
}
