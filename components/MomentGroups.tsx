'use client';

import { useMemo, useState } from 'react';
import Lightbox, { type LightboxItem } from './Lightbox';
import DeleteMomentButton from './DeleteMomentButton';
import { useLocale } from './LocaleProvider';
import { useActivityLog } from './ActivityLogProvider';
import type { MomentGroup } from '@/lib/momentGroups';

const COMPACT_TILES = 6;

/** Shared photos and videos under the name of the guest who shared them. */
export default function MomentGroups({
  groups,
  ownKey,
  userHashCode,
  compact = false,
  onDeleted,
}: {
  groups: MomentGroup[];
  /** The visitor's own group: marked "You", and they can delete from it. */
  ownKey?: string;
  userHashCode?: string;
  /** Only the newest few per guest, until "+12" is pressed. */
  compact?: boolean;
  onDeleted: (momentId: string) => void;
}) {
  const { t } = useLocale();
  const { logAction } = useActivityLog();
  const [openId, setOpenId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string[]>([]);

  const ordered = useMemo(() => groups.flatMap((g) => g.moments), [groups]);
  const openIndex = ordered.findIndex((m) => m.id === openId);
  const lightboxItems: LightboxItem[] = ordered.map((m) => ({ url: m.mediaUrl, type: m.mediaType, caption: m.uploaderName }));

  return (
    <>
      {groups.map((g) => {
        const own = g.key === ownKey;
        const shown = compact && !expanded.includes(g.key) ? g.moments.slice(0, COMPACT_TILES) : g.moments;
        const hiddenCount = g.moments.length - shown.length;
        return (
          <div key={g.key} className="mt-10">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-charcoal/15 pb-2">
              <h3 className="text-base font-semibold text-onyx">{g.name}</h3>
              {own && <span className="text-xs font-semibold text-champagne-gold">{t('share.you')}</span>}
              {g.codeHint && (
                <span className="text-xs text-charcoal/60">
                  {t('share.code')} ••••{g.codeHint}
                </span>
              )}
              <span className="ml-auto text-xs text-charcoal/60">{g.moments.length}</span>
            </div>
            <div className={`mt-3 grid grid-cols-3 gap-2 ${compact ? 'md:grid-cols-6' : 'sm:grid-cols-4 md:grid-cols-5'}`}>
              {shown.map((m, i) => {
                const more = hiddenCount > 0 && i === shown.length - 1;
                return (
                  <div key={m.id} className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        if (more) return setExpanded((prev) => [...prev, g.key]);
                        setOpenId(m.id);
                        logAction('moment_view', { id: m.id, mediaType: m.mediaType });
                      }}
                      className="relative block aspect-square w-full overflow-hidden bg-charcoal/10"
                      aria-label={
                        more
                          ? t('shareMoment.moreFrom').replace('{count}', String(hiddenCount + 1)).replace('{name}', g.name)
                          : t('shareMoment.uploadedByAlt').replace('{name}', g.name)
                      }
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
                      {more && (
                        <span className="absolute inset-0 flex items-center justify-center bg-onyx/70 text-xl font-semibold text-ivory">
                          +{hiddenCount + 1}
                        </span>
                      )}
                    </button>
                    {own && !more && <DeleteMomentButton momentId={m.id} userHashCode={userHashCode} onDeleted={onDeleted} />}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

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
