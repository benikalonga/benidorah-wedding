'use client';

import { useMemo, useState } from 'react';
import Lightbox, { type LightboxItem } from '../Lightbox';
import { useLocale } from '../LocaleProvider';
import { useActivityLog } from '../ActivityLogProvider';
import { useSocketEvent } from '@/lib/useSocket';
import { groupMoments, type SharedMoment } from '@/lib/momentGroups';
import MomentPicker from './MomentPicker';

/** The picker, then every shared moment grouped by guest, updating live. */
export default function MomentsBoard({ ownKey, initialMoments }: { ownKey: string; initialMoments: SharedMoment[] }) {
  const { t } = useLocale();
  const { logAction } = useActivityLog();
  const [moments, setMoments] = useState(initialMoments);
  const [openId, setOpenId] = useState<string | null>(null);

  // Our own uploads arrive twice: from the upload itself and from the socket.
  const add = (moment: SharedMoment) =>
    setMoments((prev) => (prev.some((m) => m.id === moment.id) ? prev : [moment, ...prev]));
  useSocketEvent<{ moment: SharedMoment }>('moment:new', ({ moment }) => add(moment));
  useSocketEvent<{ momentId: string }>('moment:hidden', ({ momentId }) => setMoments((prev) => prev.filter((m) => m.id !== momentId)));

  const groups = useMemo(() => groupMoments(moments, ownKey), [moments, ownKey]);
  const ordered = groups.flatMap((g) => g.moments);
  const openIndex = ordered.findIndex((m) => m.id === openId);
  const lightboxItems: LightboxItem[] = ordered.map((m) => ({ url: m.mediaUrl, type: m.mediaType, caption: m.groupName }));

  return (
    <>
      <MomentPicker onShared={add} />

      <section className="mt-14">
        <h2 className="section-title text-center text-2xl text-onyx sm:text-3xl">{t('share.galleryTitle')}</h2>
        {!groups.length && <p className="mt-4 text-center text-sm text-charcoal/60">{t('share.galleryEmpty')}</p>}

        {groups.map((g) => (
          <div key={g.key} className="mt-10">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-charcoal/15 pb-2">
              <h3 className="text-base font-semibold text-onyx">{g.name}</h3>
              {g.key === ownKey && <span className="text-xs font-semibold text-champagne-gold">{t('share.you')}</span>}
              {g.codeHint && (
                <span className="text-xs text-charcoal/60">
                  {t('share.code')} ••••{g.codeHint}
                </span>
              )}
              <span className="ml-auto text-xs text-charcoal/60">{g.moments.length}</span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
              {g.moments.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setOpenId(m.id);
                    logAction('moment_view', { id: m.id, mediaType: m.mediaType });
                  }}
                  className="relative aspect-square overflow-hidden bg-charcoal/10"
                  aria-label={t('shareMoment.uploadedByAlt').replace('{name}', g.name)}
                >
                  {m.mediaType === 'image' ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.thumbnailUrl ?? m.mediaUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <>
                      <video src={`${m.mediaUrl}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                      <span className="absolute inset-0 flex items-center justify-center">
                        <svg width="32" height="32" viewBox="0 0 24 24" aria-hidden>
                          <circle cx="12" cy="12" r="11" fill="rgba(17,16,20,0.6)" />
                          <path d="m10 8 6 4-6 4Z" fill="#F5F2EA" />
                        </svg>
                      </span>
                    </>
                  )}
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>

      {openIndex >= 0 && (
        <Lightbox
          items={lightboxItems}
          index={openIndex}
          onClose={() => setOpenId(null)}
          onNavigate={(i) => setOpenId(ordered[i].id)}
        />
      )}
    </>
  );
}
