'use client';

import { useMemo, useState } from 'react';
import { useLocale } from '../LocaleProvider';
import { useSocketEvent } from '@/lib/useSocket';
import { groupMoments, type SharedMoment } from '@/lib/momentGroups';
import MomentGroups from '../MomentGroups';
import MomentPicker from './MomentPicker';

/** The picker, then every shared moment grouped by guest, updating live. */
export default function MomentsBoard({ ownKey, initialMoments }: { ownKey: string; initialMoments: SharedMoment[] }) {
  const { t } = useLocale();
  const [moments, setMoments] = useState(initialMoments);

  // Our own uploads arrive twice: from the upload itself and from the socket.
  const add = (moment: SharedMoment) =>
    setMoments((prev) => (prev.some((m) => m.id === moment.id) ? prev : [moment, ...prev]));
  const remove = (id: string) => setMoments((prev) => prev.filter((m) => m.id !== id));
  useSocketEvent<{ moment: SharedMoment }>('moment:new', ({ moment }) => add(moment));
  useSocketEvent<{ momentId: string }>('moment:hidden', ({ momentId }) => remove(momentId));

  const groups = useMemo(() => groupMoments(moments, ownKey), [moments, ownKey]);

  return (
    <>
      <MomentPicker onShared={add} />

      {/* Tall enough to scroll to the top of the screen even with no photos yet. */}
      <section id="gallery" className="mt-14 min-h-[75dvh] scroll-mt-6">
        <h2 className="section-title text-center text-2xl text-onyx sm:text-3xl">{t('share.galleryTitle')}</h2>
        {!groups.length && <p className="mt-4 text-center text-sm text-charcoal/60">{t('share.galleryEmpty')}</p>}
        <MomentGroups groups={groups} ownKey={ownKey} onDeleted={remove} />
      </section>
    </>
  );
}
