'use client';

import { memo, useMemo } from 'react';
import {
  BIG_ROOM,
  COUPLE_TABLE,
  DJ_AREA,
  ENTRANCE,
  OPENING,
  SMALL_ROOM,
  tableSpot,
  terrace,
  venueBottom,
  alongRoute,
  chairAt,
  locateSeat,
  type SeatPlan,
} from '@/lib/seating';
import { useLocale } from '../LocaleProvider';

const GOLD = '#D4B876';
/** The part of the plan to show: the rooms, and the terrace when there are tables on it. */
export function viewFor(tables: { number: number }[]) {
  const top = 103;
  return { x: 255, y: top, w: 412, h: venueBottom(tables) + 66 - top };
}

const pointsToPath = (points: { x: number; y: number }[]) =>
  points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');

/** The venue's floor plan with every seat number, the way there and how far along it we are (0–1). */
export default function FloorPlan2D({ plan, progress }: { plan: SeatPlan; progress: number }) {
  const { t } = useLocale();
  const located = useMemo(() => locateSeat(plan), [plan]);
  if (!located) return null;
  const { point, heading } = alongRoute(located.route, progress);

  return (
    <svg
      viewBox={viewBox(plan.tables)}
      className="h-full w-full select-none font-sans"
      role="img"
      aria-label={t('seating.planAlt').replace('{table}', String(located.table.number))}
    >
      <Rooms plan={plan} />
      {/* Gone on arrival, so the seat number shows. */}
      {progress < 1 && <g transform={`translate(${point.x} ${point.y}) rotate(${(Math.atan2(heading.y, heading.x) * 180) / Math.PI + 90})`}>
        <circle r="11" fill="#1B3FA0" stroke="#fff" strokeWidth="2.5" />
        <path d="M0 -5.5 4.5 4 0 1.6 -4.5 4Z" fill="#fff" />
      </g>}
    </svg>
  );
}

/** Everything that doesn't move. */
const Rooms = memo(function Rooms({ plan }: { plan: SeatPlan }) {
  const { t } = useLocale();
  const located = locateSeat(plan)!;
  const mine = new Set(plan.mine?.seats);

  return (
    <>
      <RoomOutline tables={plan.tables} couple={t('seating.couple')} dj={t('seating.dj')} outside={t('seating.outside')} />

      <path d={pointsToPath(located.route.points)} fill="none" stroke={GOLD} strokeOpacity="0.28" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
      <path d={pointsToPath(located.route.points)} fill="none" stroke={GOLD} strokeWidth="3" strokeDasharray="2 8" strokeLinecap="round" strokeLinejoin="round" />
      <text x={ENTRANCE.x2 + 10} y={ENTRANCE.y + 28} fontSize="13" fontWeight="600" fill={GOLD}>
        {t('seating.entrance')}
      </text>

      {plan.tables.map((table) => {
        const spot = tableSpot(table.number);
        if (!spot) return null;
        const isMine = table.number === located.table.number;
        const r = Math.min(8, 170 / Math.max(table.seats, 11) / 1.9);
        return (
          <g key={table.number}>
            <rect {...box(spot)} rx="3" fill={isMine ? '#fff' : '#A6A39C'} stroke={isMine ? GOLD : 'none'} strokeWidth="3" />
            <text
              x={spot.x + spot.w / 2}
              y={spot.y + spot.h / 2 + 7}
              textAnchor="middle"
              fontSize="20"
              fontWeight="700"
              fill="#111014"
            >
              {table.number}
            </text>
            {Array.from({ length: table.seats }, (_, i) => {
              const chair = chairAt(spot, i, table.seats);
              const seat = table.firstSeat + i;
              const lit = mine.has(seat);
              return (
                <g key={seat} id={seat === plan.mine?.seats[0] ? 'my-seat' : undefined}>
                  {lit && <circle cx={chair.x} cy={chair.y} r={r + 7} fill={GOLD} opacity="0.45" />}
                  <circle cx={chair.x} cy={chair.y} r={lit ? r + 2.5 : r} fill={lit ? GOLD : '#55525c'} stroke={lit ? '#fff' : '#111014'} strokeWidth="1" />
                  <text x={chair.x} y={chair.y + r * 0.36} textAnchor="middle" fontSize={r * (lit ? 1.15 : 1)} fontWeight="700" fill={lit ? '#111014' : '#fff'}>
                    {seat}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}
    </>
  );
});

/** The walls, the couple's table and the DJ. */
export function RoomOutline({
  tables,
  couple,
  dj,
  outside,
}: {
  tables: { number: number }[];
  couple: string;
  dj: string;
  outside: string;
}) {
  const right = (r: { x: number; w: number }) => r.x + r.w;
  const lawn = terrace(tables);
  return (
    <>
      {lawn && (
        <>
          <rect {...box(lawn)} rx="10" fill="#26302a" />
          <text x={lawn.x + 10} y={lawn.y + lawn.h - 12} fontSize="13" fontWeight="600" fill="#9fb3a4">
            {outside}
          </text>
        </>
      )}
      <path
        d={`M${OPENING.x1} ${BIG_ROOM.y + BIG_ROOM.h}H${BIG_ROOM.x}V${BIG_ROOM.y}H${right(BIG_ROOM)}V${BIG_ROOM.y + BIG_ROOM.h}H${OPENING.x2}
            M${SMALL_ROOM.x} ${SMALL_ROOM.y}V${ENTRANCE.y}H${ENTRANCE.x1}M${ENTRANCE.x2} ${ENTRANCE.y}H${right(SMALL_ROOM)}V${SMALL_ROOM.y}`}
        fill="none"
        stroke="#F5F2EA"
        strokeWidth="5"
        strokeLinecap="square"
      />

      <rect {...box(COUPLE_TABLE)} rx="4" fill={GOLD} />
      <text x={COUPLE_TABLE.x + COUPLE_TABLE.w / 2} y={COUPLE_TABLE.y + 38} textAnchor="middle" fontSize="14" fontWeight="700" fill="#111014">
        {couple}
      </text>
      <rect {...box(DJ_AREA)} rx="4" fill="#3a3842" />
      <text x={DJ_AREA.x + DJ_AREA.w / 2} y={DJ_AREA.y + 25} textAnchor="middle" fontSize="13" fill="#F5F2EA">
        {dj}
      </text>
    </>
  );
}

export function viewBox(tables: { number: number }[]) {
  const v = viewFor(tables);
  return `${v.x} ${v.y} ${v.w} ${v.h}`;
}

export function box({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return { x, y, width: w, height: h };
}
