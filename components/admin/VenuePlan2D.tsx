'use client';

import { useEffect, useRef } from 'react';
import { TransformComponent, TransformWrapper, type ReactZoomPanPinchRef } from 'react-zoom-pan-pinch';
import { ENTRANCE, chairAt, tableSpot } from '@/lib/seating';
import type { Venue } from '@/lib/venue';
import { RoomOutline, box, viewBox } from '@/components/seating/FloorPlan2D';
import type { Pick } from '@/components/seating/venueScene';

/** The admin's flat floor plan: same colours and clicks as the 3D room. */
export default function VenuePlan2D({
  venue,
  selected,
  focusKey,
  pageScroll,
  onPick,
}: {
  venue: Venue;
  selected: Pick | null;
  /** Changes whenever the plan should move to what is selected again. */
  focusKey: string;
  pageScroll: boolean;
  onPick: (pick: Pick) => void;
}) {
  const zoom = useRef<ReactZoomPanPinchRef>(null);
  const pressed = useRef({ x: 0, y: 0 });
  const table = selected?.table;

  useEffect(() => {
    // After the layout has settled, e.g. when going full screen.
    const timer = setTimeout(() => {
      if (table && tableSpot(table)) zoom.current?.zoomToElement(`venue-table-${table}`, 4, 400);
      else zoom.current?.resetTransform(400);
    }, 60);
    return () => clearTimeout(timer);
  }, [table, focusKey]);

  // Letting go after dragging the plan is not a click on the chair under it.
  const choose = (e: React.MouseEvent, pick: Pick) => {
    if (Math.hypot(e.clientX - pressed.current.x, e.clientY - pressed.current.y) < 6) onPick(pick);
  };

  return (
    <div
      className="absolute inset-0 bg-[#17151d]"
      onPointerDownCapture={(e) => {
        pressed.current = { x: e.clientX, y: e.clientY };
      }}
    >
      <TransformWrapper
        ref={zoom}
        minScale={1}
        maxScale={8}
        doubleClick={{ disabled: true }}
        wheel={{ disabled: pageScroll }}
        panning={{ disabled: pageScroll && !table }}
      >
        <TransformComponent wrapperStyle={{ width: '100%', height: '100%' }} contentStyle={{ width: '100%', height: '100%' }}>
          <svg
            viewBox={viewBox(venue.tables)}
            className="h-full w-full select-none font-sans"
            role="img"
            aria-label="Floor plan with every seat"
          >
            <RoomOutline tables={venue.tables} couple="Beni & Dorah" dj="DJ" outside="Outside" />
            <text x={ENTRANCE.x2 + 10} y={ENTRANCE.y + 28} fontSize="13" fontWeight="600" fill="#D4B876">
              Main entrance
            </text>
            {venue.tables.map((t) => {
              const spot = tableSpot(t.number);
              if (!spot) return null;
              const r = Math.min(8, 170 / Math.max(t.seats, 11) / 1.9);
              return (
                <g key={t.number} id={`venue-table-${t.number}`}>
                  <g className="cursor-pointer" onClick={(e) => choose(e, { table: t.number, seat: null })}>
                    <rect {...box(spot)} rx="3" fill={t.number === table ? '#fff' : '#A6A39C'} />
                    <text x={spot.x + spot.w / 2} y={spot.y + spot.h / 2 + 7} textAnchor="middle" fontSize="20" fontWeight="700" fill="#111014">
                      {t.number}
                    </text>
                  </g>
                  {venue.occupants
                    .filter((o) => o.table === t.number)
                    .map((o) => {
                      const chair = chairAt(spot, o.seat - t.firstSeat, t.seats);
                      const chosen = o.seat === selected?.seat;
                      return (
                        <g key={o.seat} className="cursor-pointer" onClick={(e) => choose(e, { table: t.number, seat: o.seat })}>
                          <title>{`Seat ${o.seat}: ${o.name}${o.guest.presentAt ? ' (present)' : ''}`}</title>
                          {chosen && <circle cx={chair.x} cy={chair.y} r={r + 3.5} fill="#FFC94D" />}
                          <circle cx={chair.x} cy={chair.y} r={r} fill={o.guest.presentAt ? '#2463FF' : '#68646f'} stroke="#111014" strokeWidth="0.8" />
                          <text x={chair.x} y={chair.y + r * 0.36} textAnchor="middle" fontSize={r} fontWeight="700" fill="#fff">
                            {o.seat}
                          </text>
                        </g>
                      );
                    })}
                </g>
              );
            })}
          </svg>
        </TransformComponent>
      </TransformWrapper>
    </div>
  );
}
