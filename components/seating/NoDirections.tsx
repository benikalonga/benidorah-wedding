'use client';

import type { SeatPlan } from '@/lib/seating';
import GuestMenu from '../GuestMenu';
import LocaleToggle from '../LocaleToggle';
import { useLocale } from '../LocaleProvider';
import { seatsLabel, tableLabel } from './seatText';

/** "My seat" for a guest without a seat number, or at a table that isn't on the floor plan. */
export default function NoDirections({ plan, seatHref, shareHref }: { plan: SeatPlan; seatHref: string; shareHref: string }) {
  const { t } = useLocale();
  const { mine } = plan;
  return (
    <main className="flex min-h-dvh flex-col bg-onyx text-ivory">
      <header className="flex justify-end px-4 py-3">
        <LocaleToggle variant="dark" />
      </header>
      <div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center px-6 pb-28 text-center">
        <h1 className="section-title text-3xl">{mine ? seatsLabel(t, mine) : t('seating.noSeatTitle')}</h1>
        {mine && <p className="mt-2 text-lg">{tableLabel(t, mine.table)}</p>}
        <p className="mt-4 text-base text-ivory/80">{t(mine ? 'seating.notOnPlan' : 'seating.noSeat')}</p>
        <a href={`${shareHref}#photos`} className="btn-gold mt-8 flex min-h-12 items-center justify-center px-6 text-base">
          {t('guide.shareTitle')}
        </a>
      </div>
      <GuestMenu active="seat" seatHref={seatHref} shareHref={shareHref} />
    </main>
  );
}
