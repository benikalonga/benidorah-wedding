// Guest self check-in ("I am PRESENT") — rules shared by the button and the
// server, which has the final say (app/api/check-in/route.ts).

/** Suitability Gardens, from its Google Maps listing. */
export const VENUE_LOCATION = { latitude: -26.5264928, longitude: 27.9813308 };

export const CHECK_IN_RADIUS_KM = 5;

// The wedding day in South Africa, plus the early hours while the party is
// still on. Admins can change the opening (lib/checkInSettings.ts).
export const DEFAULT_OPENS_AT = '2026-12-22T22:00:00.000Z';
export const CLOSES_AT = '2026-12-24T04:00:00.000Z';

// South Africa is UTC+2 all year.
const VENUE_OFFSET_MS = 2 * 60 * 60 * 1000;

/** ISO date → South African "YYYY-MM-DDTHH:mm", as date inputs use. */
export function toVenueTime(iso: string): string {
  return new Date(Date.parse(iso) + VENUE_OFFSET_MS).toISOString().slice(0, 16);
}

export function fromVenueTime(local: string): string {
  return new Date(Date.parse(`${local}Z`) - VENUE_OFFSET_MS).toISOString();
}

export type CheckInWindow = 'early' | 'open' | 'over';

export function checkInWindow(opensAt: string, now: number = Date.now()): CheckInWindow {
  if (now < Date.parse(opensAt)) return 'early';
  return now < Date.parse(CLOSES_AT) ? 'open' : 'over';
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
