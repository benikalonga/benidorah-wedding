'use client';

import { useMemo, useState } from 'react';
import { useLocale } from '../LocaleProvider';
import { useSocketEvent } from '@/lib/useSocket';
import { groupMoments, type SharedMoment } from '@/lib/momentGroups';
import MomentGroups from '../MomentGroups';
import MomentPicker from './MomentPicker';

type Filter = 'all' | SharedMoment['mediaType'];
const FILTERS: [Filter, string][] = [
  ['all', 'share.filterAll'],
  ['image', 'share.filterImage'],
  ['video', 'share.filterVideo'],
];

/** The picker, then every shared moment grouped by guest, updating live. Without `ownKey`, only for looking. */
export default function MomentsBoard({ ownKey, initialMoments }: { ownKey?: string; initialMoments: SharedMoment[] }) {
  const { t } = useLocale();
  const [moments, setMoments] = useState(initialMoments);

  // Our own uploads arrive twice: from the upload itself and from the socket.
  const add = (moment: SharedMoment) =>
    setMoments((prev) => (prev.some((m) => m.id === moment.id) ? prev : [moment, ...prev]));
  const remove = (id: string) => setMoments((prev) => prev.filter((m) => m.id !== id));
  useSocketEvent<{ moment: SharedMoment }>('moment:new', ({ moment }) => add(moment));
  useSocketEvent<{ momentId: string }>('moment:hidden', ({ momentId }) => remove(momentId));

  const [filter, setFilter] = useState<Filter>('all');
  const countOf = (f: Filter) => (f === 'all' ? moments.length : moments.filter((m) => m.mediaType === f).length);
  const mixed = countOf('image') > 0 && countOf('video') > 0;
  const shownFilter = mixed ? filter : 'all';
  const groups = useMemo(
    () => groupMoments(shownFilter === 'all' ? moments : moments.filter((m) => m.mediaType === shownFilter), ownKey),
    [moments, shownFilter, ownKey],
  );

  return (
    <>
      {ownKey && <MomentPicker onShared={add} />}

      {/* Tall enough to scroll to the top of the screen even with no photos yet. */}
      <section id="gallery" className="mt-14 min-h-[75dvh] scroll-mt-6">
        <h2 className="section-title text-center text-2xl text-onyx sm:text-3xl">{t('share.galleryTitle')}</h2>
        {mixed && (
          <div role="group" aria-label={t('share.filterAria')} className="mt-5 flex justify-center gap-2">
            {FILTERS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={shownFilter === value}
                onClick={() => setFilter(value)}
                className={`min-h-11 border px-4 text-sm font-semibold ${
                  shownFilter === value ? 'border-onyx bg-onyx text-ivory' : 'border-charcoal/25 text-onyx hover:border-champagne-gold'
                }`}
              >
                {t(label)} ({countOf(value)})
              </button>
            ))}
          </div>
        )}
        {!groups.length && <p className="mt-4 text-center text-sm text-charcoal/60">{t('share.galleryEmpty')}</p>}
        <MomentGroups groups={groups} ownKey={ownKey} onDeleted={remove} />
      </section>
    </>
  );
}
