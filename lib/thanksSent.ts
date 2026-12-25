// Server-only: when each guest was sent the thank-you message. One site_settings row
// per guest, so it needs no database migration.

import { prisma } from './db';

const PREFIX = 'thanks_sent:';

/** Guest id -> ISO time the thank-you was sent. */
export async function getThanksSentTimes(): Promise<Map<string, string>> {
  const rows = await prisma.siteSetting.findMany({ where: { key: { startsWith: PREFIX } } });
  return new Map(rows.map((r) => [r.key.slice(PREFIX.length), r.value]));
}

export async function markThanksSent(guestId: string, sent: boolean): Promise<string | null> {
  const key = PREFIX + guestId;
  if (!sent) {
    await prisma.siteSetting.deleteMany({ where: { key } });
    return null;
  }
  const value = new Date().toISOString();
  // The table's id defaults to a fixed "singleton", so each key needs its own.
  await prisma.siteSetting.upsert({ where: { key }, create: { id: key, key, value }, update: { value } });
  return value;
}
