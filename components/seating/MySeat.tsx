'use client';

import { useEffect, useState } from 'react';
import * as RadixDialog from '@radix-ui/react-dialog';
import { locateSeat, type SeatPlan } from '@/lib/seating';
import { useLocale } from '../LocaleProvider';
import { useActivityLog } from '../ActivityLogProvider';
import FloorPlan2D from './FloorPlan2D';
import SeatView3D from './SeatView3D';
import { seatsLabel, tableLabel } from './seatText';

const SHOWN_KEY = 'benidorah-seat-shown';

/**
 * "See my seat" and its popup: the guest's table and seat numbers, a still 3D
 * picture of their place, then the two things to do next: "Direct Me" to the
 * animated way there, or sharing photos.
 */
export default function MySeat({
  plan,
  directionsHref,
  shareHref,
  justCheckedIn,
  visitKey,
  className,
}: {
  plan: SeatPlan;
  directionsHref: string;
  shareHref: string;
  /** Opens by itself. */
  justCheckedIn: boolean;
  /** Also opens by itself once per visit; this tells guests sharing a phone apart. */
  visitKey?: string;
  className: string;
}) {
  const { t } = useLocale();
  const { logAction } = useActivityLog();
  const [open, setOpen] = useState(false);
  const [no3d, setNo3d] = useState(false);

  useEffect(() => {
    if (!justCheckedIn && !visitKey) return;
    if (visitKey) {
      try {
        // Coming back from the directions shouldn't show it again.
        const shown = sessionStorage.getItem(SHOWN_KEY) === visitKey;
        sessionStorage.setItem(SHOWN_KEY, visitKey);
        // Nor should it cover the photos when they were asked for.
        if (!justCheckedIn && (shown || window.location.hash)) return;
      } catch {
        // No storage: it just opens each time.
      }
    }
    setOpen(true);
  }, [justCheckedIn, visitKey]);

  const { mine } = plan;
  const onPlan = !!locateSeat(plan);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          logAction('seat_open');
          setOpen(true);
        }}
        className={className}
      >
        {t('seating.showSeat')}
      </button>

      <RadixDialog.Root open={open} onOpenChange={setOpen}>
        <RadixDialog.Portal>
          <RadixDialog.Overlay className="fixed inset-0 z-[70] bg-onyx/70 backdrop-blur-sm" />
          <RadixDialog.Content
            aria-describedby={mine ? undefined : 'no-seat'}
            onCloseAutoFocus={(e) => {
              // Going to the photos: don't jump back up to the button.
              if (window.location.hash === '#photos') e.preventDefault();
            }}
            className="fixed left-1/2 top-1/2 z-[70] flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col overflow-y-auto bg-ivory text-center shadow-xl"
          >
            {mine ? (
              <>
                <div className="px-6 pb-5 pt-6">
                  <RadixDialog.Title className="text-sm text-charcoal/80">
                    {t(mine.seats.length > 1 ? 'seating.yourSeats' : 'seating.yourSeat')}
                  </RadixDialog.Title>
                  <p className="section-title mt-1 text-3xl text-onyx">{seatsLabel(t, mine)}</p>
                  <p className="mt-1 text-lg text-onyx">{tableLabel(t, mine.table)}</p>
                </div>
                {onPlan && (
                  <div className="relative h-[36dvh] min-h-48 w-full shrink-0 bg-onyx">
                    {no3d ? (
                      <FloorPlan2D plan={plan} progress={0} />
                    ) : (
                      <SeatView3D plan={plan} mode="still" onUnsupported={() => setNo3d(true)} />
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="px-7 pt-7">
                <RadixDialog.Title className="section-title text-2xl text-onyx">{t('seating.noSeatTitle')}</RadixDialog.Title>
                <p id="no-seat" className="mt-3 text-sm text-charcoal/80">
                  {t('seating.noSeat')}
                </p>
              </div>
            )}
            <div className="flex flex-col gap-2 p-6">
              {mine && !onPlan && <p className="text-sm text-charcoal/80">{t('seating.notOnPlan')}</p>}
              {onPlan && (
                <a
                  href={directionsHref}
                  onClick={() => logAction('seat_directions_open')}
                  className="btn-gold flex min-h-12 items-center justify-center px-6 text-base"
                >
                  {t('seating.directMe')}
                </a>
              )}
              <a
                href={`${shareHref}#photos`}
                onClick={() => {
                  logAction('seat_to_photos');
                  setOpen(false);
                }}
                className="btn-primary flex min-h-12 items-center justify-center px-6 text-base"
              >
                {t('guide.shareTitle')}
              </a>
              {onPlan && <p className="mt-1 text-sm text-charcoal/80">{t('guide.popupHint')}</p>}
              <RadixDialog.Close className="min-h-11 px-6 text-sm text-charcoal/80 underline underline-offset-4 hover:text-onyx">
                {t('seating.close')}
              </RadixDialog.Close>
            </div>
          </RadixDialog.Content>
        </RadixDialog.Portal>
      </RadixDialog.Root>
    </>
  );
}
