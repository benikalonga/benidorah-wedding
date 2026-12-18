import { describe, expect, it } from 'vitest';
import { CLOSES_AT, DEFAULT_OPENS_AT, VENUE_LOCATION, checkInWindow, distanceToVenueKm, fromVenueTime, isAtVenue, toVenueTime } from '@/lib/checkIn';
import { checkInSchema, checkInSettingsSchema } from '@/lib/validation';

describe('Guest check-in', () => {
  it('accepts guests less than 5 km from the venue', () => {
    // One degree of latitude is about 111.2 km.
    const north = (km: number) => ({ ...VENUE_LOCATION, latitude: VENUE_LOCATION.latitude + km / 111.195 });
    expect(distanceToVenueKm(VENUE_LOCATION)).toBe(0);
    expect(distanceToVenueKm(north(4.9))).toBeCloseTo(4.9, 2);
    expect(isAtVenue(distanceToVenueKm(north(4.9)))).toBe(true);
    expect(isAtVenue(distanceToVenueKm(north(5.1)))).toBe(false);
    expect(isAtVenue(5)).toBe(false);
  });

  it('measures a known distance: central Johannesburg is about 36 km away', () => {
    const km = distanceToVenueKm({ latitude: -26.2041, longitude: 28.0473 });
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

  it('follows the opening date the admin sets, in South African time', () => {
    const opensAt = fromVenueTime('2026-12-18T09:30');
    expect(opensAt).toBe('2026-12-18T07:30:00.000Z');
    expect(toVenueTime(opensAt)).toBe('2026-12-18T09:30');
    expect(toVenueTime(DEFAULT_OPENS_AT)).toBe('2026-12-23T00:00');
    expect(checkInWindow(opensAt, Date.parse('2026-12-18T09:29:00+02:00'))).toBe('early');
    expect(checkInWindow(opensAt, Date.parse('2026-12-18T09:30:00+02:00'))).toBe('open');
  });

  it('refuses an opening date after check-in closes', () => {
    expect(checkInSettingsSchema.safeParse({ opensAt: DEFAULT_OPENS_AT, requireVenue: true }).success).toBe(true);
    expect(checkInSettingsSchema.safeParse({ opensAt: CLOSES_AT, requireVenue: true }).success).toBe(false);
    expect(checkInSettingsSchema.safeParse({ opensAt: null, requireVenue: true }).success).toBe(false);
  });
});
