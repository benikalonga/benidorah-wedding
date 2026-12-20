import { describe, expect, it } from 'vitest';
import { CLOSES_AT, DEFAULT_OPENS_AT, VENUE_LOCATION, checkInWindow, distanceKm, fromVenueTime, isAtVenue, parseCoordinates, toVenueTime } from '@/lib/checkIn';
import { checkInSchema, checkInSettingsSchema } from '@/lib/validation';

describe('Guest check-in', () => {
  it('accepts guests less than 5 km from the venue', () => {
    // One degree of latitude is about 111.2 km.
    const north = (km: number) => ({ ...VENUE_LOCATION, latitude: VENUE_LOCATION.latitude + km / 111.195 });
    expect(distanceKm(VENUE_LOCATION, VENUE_LOCATION)).toBe(0);
    expect(distanceKm(north(4.9), VENUE_LOCATION)).toBeCloseTo(4.9, 2);
    expect(isAtVenue(distanceKm(north(4.9), VENUE_LOCATION))).toBe(true);
    expect(isAtVenue(distanceKm(north(5.1), VENUE_LOCATION))).toBe(false);
    expect(isAtVenue(5)).toBe(false);
  });

  it('measures a known distance: central Johannesburg is about 36 km away', () => {
    const km = distanceKm({ latitude: -26.2041, longitude: 28.0473 }, VENUE_LOCATION);
    expect(km).toBeGreaterThan(35);
    expect(km).toBeLessThan(38);
  });

  it('opens by default for the wedding day, South African time', () => {
    const at = (iso: string) => checkInWindow(DEFAULT_OPENS_AT, Date.parse(iso));
    expect(at('2026-12-22T23:59:00+02:00')).toBe('early');
    expect(at('2026-12-23T00:00:00+02:00')).toBe('open');
    expect(at('2026-12-24T01:30:00+02:00')).toBe('open');
    expect(at('2026-12-24T06:00:00+02:00')).toBe('over');
  });

  it('rejects impossible positions', () => {
    const guestId = '2abac380-3341-4d45-b9d8-6ed309ce5e2b';
    expect(checkInSchema.safeParse({ guestId, position: VENUE_LOCATION }).success).toBe(true);
    expect(checkInSchema.safeParse({ guestId, position: { latitude: 200, longitude: 0 } }).success).toBe(false);
    expect(checkInSchema.safeParse({ guestId, position: {} }).success).toBe(false);
  });

  it('lets a guest whose phone shares no location confirm they are here', () => {
    expect(checkInSchema.safeParse({ force: true }).success).toBe(true);
  });

  it('follows the opening date the admin sets, in South African time', () => {
    const opensAt = fromVenueTime('2026-12-18T09:30');
    expect(opensAt).toBe('2026-12-18T07:30:00.000Z');
    expect(toVenueTime(opensAt)).toBe('2026-12-18T09:30');
    expect(toVenueTime(DEFAULT_OPENS_AT)).toBe('2026-12-23T00:00');
    expect(checkInWindow(opensAt, Date.parse('2026-12-18T09:29:00+02:00'))).toBe('early');
    expect(checkInWindow(opensAt, Date.parse('2026-12-18T09:30:00+02:00'))).toBe('open');
  });

  it('reads coordinates as Google Maps copies them', () => {
    expect(parseCoordinates('-26.5264928, 27.9813308')).toEqual(VENUE_LOCATION);
    expect(parseCoordinates(' (-26.2041,28.0473) ')).toEqual({ latitude: -26.2041, longitude: 28.0473 });
    for (const bad of ['', 'De Deur', '-26.5', '95, 20', '-26.5, 200']) expect(parseCoordinates(bad)).toBeNull();
  });

  it('uses the real venue for settings saved without a location', () => {
    expect(checkInSettingsSchema.parse({ opensAt: DEFAULT_OPENS_AT, requireVenue: true }).venue).toEqual(VENUE_LOCATION);
  });

  it('refuses an opening date after check-in closes', () => {
    expect(checkInSettingsSchema.safeParse({ opensAt: DEFAULT_OPENS_AT, requireVenue: true }).success).toBe(true);
    expect(checkInSettingsSchema.safeParse({ opensAt: CLOSES_AT, requireVenue: true }).success).toBe(false);
    expect(checkInSettingsSchema.safeParse({ opensAt: null, requireVenue: true }).success).toBe(false);
  });
});
