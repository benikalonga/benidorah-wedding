// Server-only: how many guests a table can take (Admin → Settings).

import { prisma } from './db';
import { MAX_SEATS_PER_TABLE } from './seating';
import { seatingSettingsSchema } from './validation';

const KEY = 'seating';

export interface SeatingSettings {
  maxSeatsPerTable: number;
}

export async function getSeatingSettings(): Promise<SeatingSettings> {
  const row = await prisma.siteSetting.findUnique({ where: { key: KEY } });
  try {
    const saved = seatingSettingsSchema.safeParse(JSON.parse(row?.value ?? 'null'));
    if (saved.success) return saved.data;
  } catch {
    // Unreadable value: keep the default.
  }
  return { maxSeatsPerTable: MAX_SEATS_PER_TABLE };
}

/** Saves the number, and brings the tables in line with it. Returns how many tables changed. */
export async function saveSeatingSettings({ maxSeatsPerTable }: SeatingSettings, applyToAll: boolean): Promise<number> {
  const value = JSON.stringify({ maxSeatsPerTable });
  const [, changed] = await prisma.$transaction([
    // The table's id defaults to a fixed "singleton", so each key needs its own.
    prisma.siteSetting.upsert({ where: { key: KEY }, create: { id: KEY, key: KEY, value }, update: { value } }),
    prisma.table.updateMany({
      where: applyToAll ? { capacity: { not: maxSeatsPerTable } } : { capacity: { gt: maxSeatsPerTable } },
      data: { capacity: maxSeatsPerTable },
    }),
  ]);
  return changed.count;
}

export function tooManySeats(max: number) {
  return `A table can have ${max} seats at most. Change this in Settings.`;
}
