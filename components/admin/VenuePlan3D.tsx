'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Venue } from '@/lib/venue';
import type { Pick, VenueScene } from '@/components/seating/venueScene';

/** The admin's 3D room. three.js is only downloaded when this is shown. */
export default function VenuePlan3D({
  venue,
  selected,
  focusKey,
  pageScroll,
  onPick,
  onUnsupported,
}: {
  venue: Venue;
  selected: Pick | null;
  focusKey: string;
  pageScroll: boolean;
  onPick: (pick: Pick) => void;
  onUnsupported: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<VenueScene | null>(null);
  const latest = useRef({ onPick, onUnsupported });
  latest.current = { onPick, onUnsupported };

  // Only rebuilt when the seating itself changes, not each time somebody arrives.
  const layout = JSON.stringify(venue.tables);
  useEffect(() => {
    let cancelled = false;
    let created: VenueScene | null = null;
    // The numbers are drawn on canvases, so the site's font has to be there first.
    Promise.all([import('@/components/seating/venueScene'), document.fonts?.ready])
      .then(([{ createVenueScene }]) => {
        if (cancelled || !container.current) return;
        created = createVenueScene(container.current, {
          tables: JSON.parse(layout),
          labels: { entrance: 'Main entrance', couple: 'Beni & Dorah', dj: 'DJ' },
          reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          onPick: (pick) => latest.current.onPick(pick),
        });
        setScene(created);
      })
      .catch((err) => {
        console.warn('3D view unavailable', err);
        if (!cancelled) latest.current.onUnsupported();
      });
    return () => {
      cancelled = true;
      setScene(null);
      created?.dispose();
    };
  }, [layout]);

  const present = venue.occupants.filter((o) => o.guest.presentAt).map((o) => o.seat).join();
  const presentSeats = useMemo(() => new Set(present.split(',').map(Number)), [present]);
  useEffect(() => scene?.setPresent(presentSeats), [scene, presentSeats]);
  const table = selected?.table;
  const seat = selected?.seat ?? null;
  useEffect(() => scene?.select(table ? { table, seat } : null), [scene, table, seat, focusKey]);
  useEffect(() => scene?.setPageScroll(pageScroll), [scene, pageScroll]);

  return (
    <div className="absolute inset-0 bg-[#17151d]">
      <div ref={container} className="h-full w-full" role="img" aria-label="3D view of the room with every seat" />
      {!scene && (
        <p role="status" className="absolute inset-0 flex items-center justify-center text-sm text-ivory/80">
          Preparing the room…
        </p>
      )}
    </div>
  );
}
