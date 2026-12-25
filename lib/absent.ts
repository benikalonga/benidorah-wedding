// Server-only: guests an admin marked as absent from the wedding. One
// site_settings row per guest, so it needs no database migration.

import { prisma } from './db';

const PREFIX = 'absent:';

/** Guest id -> ISO time they were marked absent. A guest with `presentAt` counts as present whatever this says. */
export async function getAbsentTimes(): Promise<Map<string, string>> {
  const rows = await prisma.siteSetting.findMany({ where: { key: { startsWith: PREFIX } } });
  return new Map(rows.map((r) => [r.key.slice(PREFIX.length), r.value]));
}

/** The database steps for one guest, to run in a transaction with their `presentAt`. */
export function absentWrite(guestId: string, absent: boolean) {
  const key = PREFIX + guestId;
  if (!absent) return prisma.siteSetting.deleteMany({ where: { key } });
  const value = new Date().toISOString();
  // The table's id defaults to a fixed "singleton", so each key needs its own.
  return prisma.siteSetting.upsert({ where: { key }, create: { id: key, key, value }, update: {} });
}
