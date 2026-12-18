'use client';

import { useState } from 'react';
import { useLocale } from './LocaleProvider';
import { useActivityLog } from './ActivityLogProvider';
import { dateLocaleTag } from '@/lib/i18n';

// Beyond this the phone is only sharing a rough area ("Precise Location" off).
const ROUGH_LOCATION_METERS = 1500;

function getPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 20_000,
      maximumAge: 60_000,
    }),
  );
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
}: {
  guestId?: string;
  initialPresent: boolean;
  /** False when the admin lets guests check in from anywhere: no location is asked for. */
  requireVenue: boolean;
  onPresent?: () => void;
}) {
  const { t, locale } = useLocale();
  const { logAction } = useActivityLog();
  const [present, setPresent] = useState(initialPresent);
  const [checking, setChecking] = useState(false);
  // Kept as a key + distance, not text, so it follows the language toggle.
  const [problem, setProblem] = useState<{ key: string; distanceKm?: number; rough?: boolean } | null>(null);

  function fail(key: string, extra: { distanceKm?: number; rough?: boolean } = {}) {
    setProblem({ key, ...extra });
    logAction('check_in_failed', { reason: key, ...extra });
  }

  async function handleCheckIn(withLocation: boolean) {
    setProblem(null);
    if (withLocation && !('geolocation' in navigator)) return fail('unavailable');

    setChecking(true);
    try {
      let coords: GeolocationCoordinates | undefined;
      try {
        if (withLocation) coords = (await getPosition()).coords;
      } catch (err) {
        return fail((err as GeolocationPositionError).code === 1 ? 'denied' : 'unavailable');
      }

      const position = coords && { latitude: coords.latitude, longitude: coords.longitude };
      const res = await fetch('/api/check-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guestId, position }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setPresent(true);
        onPresent?.();
        logAction('check_in_success');
      } else if (data.error === 'location_needed' && !withLocation) {
        // The admin turned the rule back on after this page was opened.
        await handleCheckIn(true);
      } else if (data.error === 'too_far') {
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
      <p
        role="status"
        className="hairline-gold flex items-center gap-2 bg-onyx/60 px-6 py-3 text-sm text-champagne-gold-light backdrop-blur-sm"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
          <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {t('checkIn.done')}
      </p>
    );
  }

  const distance = problem?.distanceKm?.toLocaleString(dateLocaleTag(locale), { maximumFractionDigits: 1 });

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
        <p role="alert" className="max-w-sm bg-onyx/70 px-4 py-2 text-sm text-ivory backdrop-blur-sm">
          {t(`checkIn.${problem.key}`).replace('{distance}', distance ?? '')}
          {problem.rough && ` ${t('checkIn.rough')}`}
        </p>
      )}
    </div>
  );
}
