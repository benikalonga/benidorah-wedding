// Guest self check-in ("I am PRESENT") — rules shared by the button and the
// server, which has the final say (app/api/check-in/route.ts).

export interface Coordinates {
  latitude: number;
  longitude: number;
}

/** Suitability Gardens, from its Google Maps listing. Admins can check guests in around another place to test. */
export const VENUE_LOCATION: Coordinates = { latitude: -26.5264928, longitude: 27.9813308 };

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

/** Reads "-26.5264928, 27.9813308", the way Google Maps copies coordinates. */
export function parseCoordinates(text: string): Coordinates | null {
  const match = text.trim().match(/^\(?\s*(-?\d{1,2}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?$/);
  if (!match) return null;
  const [latitude, longitude] = [Number(match[1]), Number(match[2])];
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}

/** Straight-line distance (haversine). */
export function distanceKm(from: Coordinates, to: Coordinates): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(to.latitude - from.latitude);
  const dLng = rad(to.longitude - from.longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(from.latitude)) * Math.cos(rad(to.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function isAtVenue(km: number): boolean {
  return km < CHECK_IN_RADIUS_KM;
}
