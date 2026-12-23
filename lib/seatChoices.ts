// Server-only: the chairs an admin gave guests (Admin → Guests), one
// site_settings row per table, so it needs no database migration.

import { prisma } from './db';
import { numberSeats, seatsNeeded, swapSeats, type SeatChoices } from './seating';

const PREFIX = 'seats:';

export async function getSeatChoices(db: Pick<typeof prisma, 'siteSetting'> = prisma): Promise<SeatChoices> {
  const rows = await db.siteSetting.findMany({ where: { key: { startsWith: PREFIX } } });
  const choices: SeatChoices = {};
  for (const row of rows) {
    try {
      choices[row.key.slice(PREFIX.length)] = JSON.parse(row.value);
    } catch {
      // Unreadable value: that table goes back to A–Z.
    }
  }
  return choices;
}

/**
 * Gives a guest other seat numbers at their own table; whoever had them takes
 * the ones left free. `from` is what the admin saw, to refuse a stale page.
 */
export async function changeSeats(guestId: string, from: number[], to: number[]): Promise<'ok' | 'not_found' | 'changed' | 'invalid'> {
  return prisma.$transaction(
    async (tx) => {
      const [tables, guests, choices] = await Promise.all([
        tx.table.findMany({ select: { id: true, tableNumber: true } }),
        tx.guest.findMany({
          select: { id: true, type: true, fullName: true, tableId: true, rsvp: { select: { attending: true } } },
        }),
        getSeatChoices(tx),
      ]);
      const guest = guests.find((g) => g.id === guestId);
      if (!guest) return 'not_found' as const;

      const plan = numberSeats(tables, guests, choices);
      const current = plan.seatsByGuest.get(guestId) ?? [];
      if (current.join() !== from.join()) return 'changed' as const;

      const table = plan.tables.find((t) => t.number === tables.find((x) => x.id === guest.tableId)?.tableNumber);
      const atTable = (seat: number) => !!table && seat >= table.firstSeat && seat < table.firstSeat + table.seats;
      if (!to.length || new Set(to).size !== to.length || to.length !== seatsNeeded(guest) || !to.every(atTable)) return 'invalid' as const;

      const seats = new Map(
        guests.filter((g) => g.tableId === guest.tableId && plan.seatsByGuest.has(g.id)).map((g) => [g.id, plan.seatsByGuest.get(g.id)!]),
      );
      // Kept as chairs, not numbers: numbers shift when an earlier table gains or loses someone.
      const chairs = [...swapSeats(seats, guestId, to)].map(([id, s]) => [id, s.map((n) => n - table!.firstSeat)]);
      const key = PREFIX + guest.tableId;
      const value = JSON.stringify(Object.fromEntries(chairs));
      await tx.siteSetting.upsert({ where: { key }, create: { id: key, key, value }, update: { value } });
      return 'ok' as const;
    },
    { isolationLevel: 'Serializable' },
  );
}
