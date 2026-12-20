'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import * as RadixDialog from '@radix-ui/react-dialog';
import { useLocale } from './LocaleProvider';
import { useActivityLog } from './ActivityLogProvider';
import { dateLocaleTag } from '@/lib/i18n';
import type { SeatPlan } from '@/lib/seating';
import MySeat from './seating/MySeat';

// Beyond this the phone is only sharing a rough area ("Precise Location" off).
const ROUGH_LOCATION_METERS = 1500;

const PERMISSION_DENIED = 1;

function locate(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, options));
}

/** GPS first; indoors it often finds nothing, so then a rougher position from Wi-Fi or the network. */
async function getPosition(): Promise<GeolocationPosition> {
  try {
    return await locate({ enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 });
  } catch (err) {
    if ((err as GeolocationPositionError).code === PERMISSION_DENIED) throw err;
    return locate({ enableHighAccuracy: false, timeout: 10_000, maximumAge: 10 * 60_000 });
  }
}

/** Safari refuses without asking once location is off for it, so say exactly where to turn it on. */
function deniedKey(): string {
  const ua = navigator.userAgent;
  if (/CriOS|FxiOS|EdgiOS|Chrome|Android|Firefox/.test(ua)) return 'denied';
  // iPads say they are Macs, but only they have a touch screen.
  if (/iPhone|iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'deniedIphone';
  return /Macintosh/.test(ua) ? 'deniedMac' : 'denied';
}

/**
 * "I am PRESENT" — checks a guest in when they are near the venue. In the
 * hero of their personal link, and on the QR page (/share), where there is no
 * `guestId` because the server knows them from their session.
 */
export default function CheckInButton({
  guestId,
  initialPresent,
  requireVenue,
  onPresent,
  initialSeatPlan = null,
  directionsHref,
  shareHref = '/share',
}: {
  guestId?: string;
  initialPresent: boolean;
  /** False when the admin lets guests check in from anywhere: no location is asked for. */
  requireVenue: boolean;
  onPresent?: () => void;
  /** For a guest already checked in. */
  initialSeatPlan?: SeatPlan | null;
  /** Where "Direct Me" leads. Without it the seat isn't shown here (/share does it itself). */
  directionsHref?: string;
  shareHref?: string;
}) {
  const { t, locale } = useLocale();
  const { logAction } = useActivityLog();
  const router = useRouter();
  const [present, setPresent] = useState(initialPresent);
  const [seatPlan, setSeatPlan] = useState(initialSeatPlan);
  const [justCheckedIn, setJustCheckedIn] = useState(false);
  const [checking, setChecking] = useState(false);
  // Kept as a key + distance, not text, so it follows the language toggle.
  const [problem, setProblem] = useState<{ key: string; distanceKm?: number; rough?: boolean } | null>(null);

  // Set while the "are you at the venue?" popup is open: too far away, or no position at all.
  const [asking, setAsking] = useState<{ coords: GeolocationCoordinates | null } | null>(null);

  function fail(key: string, extra: { distanceKm?: number; rough?: boolean } = {}) {
    setProblem({ key, ...extra });
    logAction('check_in_failed', { reason: key, ...extra });
  }

  function askWithoutLocation(key: string) {
    setAsking({ coords: null });
    fail(key);
  }

  /** `confirmed` is set when the guest was asked whether they are at the venue and said yes. */
  async function handleCheckIn(withLocation: boolean, confirmed?: { coords: GeolocationCoordinates | null }) {
    setProblem(null);
    if (withLocation && !confirmed && !('geolocation' in navigator)) return askWithoutLocation('unavailable');

    setChecking(true);
    try {
      let coords = confirmed?.coords;
      try {
        if (withLocation && !confirmed) coords = (await getPosition()).coords;
      } catch (err) {
        return askWithoutLocation((err as GeolocationPositionError).code === PERMISSION_DENIED ? deniedKey() : 'unavailable');
      }

      const position = coords ? { latitude: coords.latitude, longitude: coords.longitude } : undefined;
      const res = await fetch('/api/check-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guestId, position, force: !!confirmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setPresent(true);
        setJustCheckedIn(true);
        setSeatPlan(data.seatPlan ?? null);
        if (onPresent) onPresent();
        else router.refresh(); // brings up the guest menu
        logAction('check_in_success', confirmed && (confirmed.coords ? { confirmedFromKm: problem?.distanceKm } : { withoutLocation: problem?.key }));
      } else if (data.error === 'location_needed' && !withLocation) {
        // The admin turned the rule back on after this page was opened.
        await handleCheckIn(true);
      } else if (data.error === 'too_far') {
        setAsking({ coords: coords ?? null });
        fail('tooFar', { distanceKm: data.distanceKm, rough: (coords?.accuracy ?? 0) > ROUGH_LOCATION_METERS });
      } else {
        fail(data.error === 'early' || data.error === 'over' ? data.error : 'error');
      }
    } catch {
      fail('error');
    } finally {
      setChecking(false);
    }
  }

  if (present) {
    return (
      <div className="flex flex-col items-center gap-3">
        <p
          role="status"
          className="hairline-gold flex items-center gap-2 bg-onyx/60 px-6 py-3 text-sm text-champagne-gold-light backdrop-blur-sm"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
            <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {t('checkIn.done')}
        </p>
        {seatPlan && directionsHref && (
          <MySeat
            plan={seatPlan}
            directionsHref={directionsHref}
          shareHref={shareHref}
            justCheckedIn={justCheckedIn}
            className="btn-gold pointer-events-auto min-h-12 px-8 text-sm"
          />
        )}
      </div>
    );
  }

  const distance = problem?.distanceKm?.toLocaleString(dateLocaleTag(locale), { maximumFractionDigits: 1 });
  const problemText =
    problem && t(`checkIn.${problem.key}`).replace('{distance}', distance ?? '') + (problem.rough ? ` ${t('checkIn.rough')}` : '');

  return (
    <div className="flex flex-col items-center gap-3">
      <button
        type="button"
        onClick={() => handleCheckIn(requireVenue)}
        disabled={checking}
        className="btn-gold pointer-events-auto flex items-center gap-2 px-8 py-4 text-sm tracking-widest disabled:opacity-60"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Z" strokeLinejoin="round" />
          <circle cx="12" cy="9.5" r="2.5" />
        </svg>
        {checking ? t('checkIn.checking') : t('checkIn.button')}
      </button>
      {problem && (
        <div className="pointer-events-auto flex max-w-sm flex-col items-center gap-3 bg-onyx/70 px-4 py-3 text-center text-sm text-ivory backdrop-blur-sm">
          <p role="alert">{problemText}</p>
          {/* A full reload: browsers often need one after location is allowed, and it picks up changed settings. */}
          <button
            type="button"
            onClick={() => {
              logAction('check_in_refresh', { reason: problem.key });
              window.location.reload();
            }}
            className="flex min-h-11 items-center gap-2 border border-ivory/50 px-6 text-sm text-ivory transition-colors hover:border-champagne-gold-light hover:text-champagne-gold-light"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M20 11a8 8 0 1 0-2.3 6.3" />
              <path d="M20 5v6h-6" />
            </svg>
            {t('checkIn.refresh')}
          </button>
        </div>
      )}

      <RadixDialog.Root open={!!asking} onOpenChange={(open) => !open && setAsking(null)}>
        <RadixDialog.Portal>
          <RadixDialog.Overlay className="fixed inset-0 z-[70] bg-onyx/70 backdrop-blur-sm" />
          <RadixDialog.Content className="fixed left-1/2 top-1/2 z-[70] w-[calc(100%-2.5rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 bg-ivory p-7 text-center shadow-xl">
            <RadixDialog.Title className="section-title text-2xl text-onyx">{t('checkIn.farTitle')}</RadixDialog.Title>
            <RadixDialog.Description className="mt-3 text-sm text-charcoal/80">
              {asking && !asking.coords ? t('checkIn.noLocation') : problemText}
            </RadixDialog.Description>
            <div className="mt-6 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  const confirmed = asking!;
                  setAsking(null);
                  handleCheckIn(true, confirmed);
                }}
                className="btn-gold min-h-12 px-6 text-sm tracking-widest"
              >
                {t('checkIn.confirm')}
              </button>
              <RadixDialog.Close className="min-h-11 px-6 text-sm text-charcoal/80 underline underline-offset-4 hover:text-onyx">
                {t('checkIn.cancel')}
              </RadixDialog.Close>
            </div>
          </RadixDialog.Content>
        </RadixDialog.Portal>
      </RadixDialog.Root>
    </div>
  );
}
