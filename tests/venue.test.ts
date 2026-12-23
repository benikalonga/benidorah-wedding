import { describe, expect, it } from 'vitest';
import { buildVenue, type VenueGuest } from '@/lib/venue';

const guest = (id: string, table: number, over: Partial<VenueGuest> = {}): VenueGuest => ({
  id,
  type: 'single',
  fullName: id,
  partnerName: null,
  phoneNumber: '',
  inviteCode: '',
  guestSide: 'groom',
  tableId: `t${table}`,
  presentAt: null,
  rsvp: { attending: 'yes', allergyComment: null },
  ...over,
});
const tables = [1, 2, 14].map((n) => ({ id: `t${n}`, tableNumber: n }));

describe('Admin venue plan', () => {
  it('puts a name on every chair, both people of a couple included', () => {
    const { occupants } = buildVenue(tables, [
      guest('Cleo', 2),
      guest('Anna', 1, { type: 'couple', partnerName: 'Ben' }),
      guest('Dan', 1, { type: 'couple' }),
    ], {});
    expect(occupants.map((o) => [o.seat, o.table, o.name])).toEqual([
      [1, 1, 'Anna'],
      [2, 1, 'Ben'],
      [3, 1, 'Dan'],
      [4, 1, 'Partner of Dan'],
      [5, 2, 'Cleo'],
    ]);
  });

  it('shows the seats an admin chose', () => {
    const guests = [guest('Anna', 1, { type: 'couple', partnerName: 'Ben' }), guest('Dan', 1)];
    const { occupants } = buildVenue(tables, guests, { t1: { Anna: [0, 2], Dan: [1] } });
    expect(occupants.map((o) => o.name)).toEqual(['Anna', 'Dan', 'Ben']);
  });

  it('seats tables outside too, and lists apart who is present without a seat', () => {
    const { occupants, presentWithoutSeat } = buildVenue(tables, [
      guest('Outside', 14),
      guest('Walk-in', 1, { rsvp: null, presentAt: '2026-12-23T12:00:00Z' }),
      guest('Absent', 1, { rsvp: null }),
    ], {});
    expect(occupants.map((o) => [o.table, o.name])).toEqual([[14, 'Outside']]);
    expect(presentWithoutSeat.map((g) => g.id)).toEqual(['Walk-in']);
  });
});
