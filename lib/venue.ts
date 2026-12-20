// The seating plan as the admin sees it: who is on each chair, and who has arrived.

import { TABLE_SPOTS, numberSeats, type PlanTable } from './seating';

export interface VenueGuest {
  id: string;
  type: 'single' | 'couple';
  fullName: string;
  partnerName: string | null;
  phoneNumber: string;
  inviteCode: string;
  guestSide: 'groom' | 'bride';
  tableId: string;
  presentAt: string | null;
  rsvp: { attending: string; allergyComment: string | null } | null;
}

export interface Occupant {
  seat: number;
  table: number;
  /** The person on this chair; a couple has two chairs. */
  name: string;
  guest: VenueGuest;
}

export interface Venue {
  tables: PlanTable[];
  occupants: Occupant[];
  /** Have a seat number, but at a table that isn't drawn on the floor plan. */
  offPlan: Occupant[];
  /** Marked present without a seat, e.g. they never said yes. */
  presentWithoutSeat: VenueGuest[];
}

export function buildVenue(tables: { id: string; tableNumber: number }[], guests: VenueGuest[]): Venue {
  const { tables: planTables, seatsByGuest } = numberSeats(tables, guests);
  const numberOf = new Map(tables.map((t) => [t.id, t.tableNumber]));
  const everyone = guests
    .flatMap((guest) =>
      (seatsByGuest.get(guest.id) ?? []).map((seat, i): Occupant => ({
        seat,
        table: numberOf.get(guest.tableId)!,
        name: i ? guest.partnerName || `Partner of ${guest.fullName}` : guest.fullName,
        guest,
      })),
    )
    .sort((a, b) => a.seat - b.seat);
  return {
    tables: planTables,
    occupants: everyone.filter((o) => TABLE_SPOTS[o.table]),
    offPlan: everyone.filter((o) => !TABLE_SPOTS[o.table]),
    presentWithoutSeat: guests.filter((g) => g.presentAt && !seatsByGuest.has(g.id)),
  };
}
