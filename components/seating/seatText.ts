import type { SeatPlan } from '@/lib/seating';

type Translate = (path: string) => string;

/** "Seat 12" or "Seats 12 & 13". */
export function seatsLabel(t: Translate, mine: NonNullable<SeatPlan['mine']>): string {
  return t(mine.seats.length > 1 ? 'seating.seats' : 'seating.seat').replace(
    '{seats}',
    mine.seats.join(` ${t('seating.and')} `),
  );
}

export function tableLabel(t: Translate, table: number): string {
  return t('seating.table').replace('{table}', String(table));
}
