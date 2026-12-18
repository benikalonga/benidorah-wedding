// Guest self check-in ("I am PRESENT") — rules shared by the button and the
// server, which has the final say (app/api/check-in/route.ts).

/** Suitability Gardens, from its Google Maps listing. */
export const VENUE_LOCATION = { latitude: -26.5264928, longitude: 27.9813308 };

export const CHECK_IN_RADIUS_KM = 5;

// The wedding day in South Africa, plus the early hours while the party is still on.
const OPENS_AT = Date.parse('2026-12-23T00:00:00+02:00');
const CLOSES_AT = Date.parse('2026-12-24T06:00:00+02:00');

export type CheckInWindow = 'early' | 'open' | 'over';

export function checkInWindow(now: number = Date.now()): CheckInWindow {
  if (now < OPENS_AT) return 'early';
  return now < CLOSES_AT ? 'open' : 'over';
}

/** Straight-line distance to the venue (haversine). */
export function distanceToVenueKm(from: { latitude: number; longitude: number }): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(VENUE_LOCATION.latitude - from.latitude);
  const dLng = rad(VENUE_LOCATION.longitude - from.longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(from.latitude)) * Math.cos(rad(VENUE_LOCATION.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function isAtVenue(distanceKm: number): boolean {
  return distanceKm < CHECK_IN_RADIUS_KM;
}
