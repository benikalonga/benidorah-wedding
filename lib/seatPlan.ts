// Server-only: the seating plan as one guest sees it.

import { prisma } from './db';
import { numberSeats, type SeatPlan } from './seating';

export async function getSeatPlan(guestId: string): Promise<SeatPlan> {
  const [tables, guests] = await Promise.all([
    prisma.table.findMany({ select: { id: true, tableNumber: true } }),
    prisma.guest.findMany({
      where: { rsvp: { attending: { in: ['yes', 'one_only'] } } },
      select: { id: true, type: true, fullName: true, tableId: true, rsvp: { select: { attending: true } } },
    }),
  ]);
  const { tables: planTables, seatsByGuest } = numberSeats(tables, guests);
  const seats = seatsByGuest.get(guestId);
  const tableId = guests.find((g) => g.id === guestId)?.tableId;
  const table = tables.find((t) => t.id === tableId);
  return { tables: planTables, mine: seats && table ? { table: table.tableNumber, seats } : null };
}
