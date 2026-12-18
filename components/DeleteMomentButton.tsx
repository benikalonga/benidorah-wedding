'use client';

import { useState } from 'react';
import * as RadixDialog from '@radix-ui/react-dialog';
import { toast } from 'sonner';
import { useLocale } from './LocaleProvider';
import { useActivityLog } from './ActivityLogProvider';

/**
 * Bin in the corner of a guest's own photo or video; its parent must be
 * `relative`. `userHashCode` comes from a personal link; on the QR page the
 * server knows the guest from their session.
 */
export default function DeleteMomentButton({
  momentId,
  userHashCode,
  onDeleted,
}: {
  momentId: string;
  userHashCode?: string;
  onDeleted: (momentId: string) => void;
}) {
  const { t } = useLocale();
  const { logAction } = useActivityLog();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    setDeleting(true);
    try {
      const res = await fetch(`/api/moments/${momentId}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userHashCode }),
      });
      if (!res.ok) throw new Error(String(res.status));
      logAction('moment_deleted', { id: momentId });
      toast.success(t('shareMoment.deleted'));
      setOpen(false);
      onDeleted(momentId);
    } catch {
      toast.error(t('shareMoment.deleteFailed'));
      setDeleting(false);
    }
  }

  return (
    <RadixDialog.Root open={open} onOpenChange={(next) => !deleting && setOpen(next)}>
      <RadixDialog.Trigger
        aria-label={t('shareMoment.delete')}
        className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-onyx/75 text-ivory">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5" />
          </svg>
        </span>
      </RadixDialog.Trigger>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-[70] bg-onyx/70 backdrop-blur-sm" />
        <RadixDialog.Content className="fixed left-1/2 top-1/2 z-[70] w-[calc(100%-2.5rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 bg-ivory p-7 text-center shadow-xl">
          <RadixDialog.Title className="section-title text-2xl text-onyx">{t('shareMoment.deleteTitle')}</RadixDialog.Title>
          <RadixDialog.Description className="mt-3 text-sm text-charcoal/80">{t('shareMoment.deleteHint')}</RadixDialog.Description>
          <div className="mt-6 flex flex-col gap-2">
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="btn-gold min-h-12 px-6 text-sm tracking-widest disabled:opacity-60"
            >
              {t(deleting ? 'shareMoment.deleting' : 'shareMoment.delete')}
            </button>
            <RadixDialog.Close disabled={deleting} className="min-h-11 px-6 text-sm text-charcoal/80 underline underline-offset-4 hover:text-onyx">
              {t('checkIn.cancel')}
            </RadixDialog.Close>
          </div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
