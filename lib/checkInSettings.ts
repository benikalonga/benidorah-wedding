// Server-only: what the admin chose for check-in and the /share page (Admin → Settings).

import { prisma } from './db';
import { checkInSettingsSchema } from './validation';
import { DEFAULT_OPENS_AT, VENUE_LOCATION, checkInWindow, type CheckInWindow, type Coordinates } from './checkIn';

const KEY = 'check_in';

export interface CheckInSettings {
  /** ISO date from which guests see "I am PRESENT" and can use /share. */
  opensAt: string;
  /** Whether guests must share their location and be near the venue. */
  requireVenue: boolean;
  /** Where guests must be near. Only used for check-in, not the address on the site. */
  venue: Coordinates;
}

const DEFAULTS: CheckInSettings = { opensAt: DEFAULT_OPENS_AT, requireVenue: true, venue: VENUE_LOCATION };

export async function getCheckInSettings(): Promise<CheckInSettings & { window: CheckInWindow }> {
  const row = await prisma.siteSetting.findUnique({ where: { key: KEY } });
  let settings = DEFAULTS;
  try {
    const saved = checkInSettingsSchema.safeParse(JSON.parse(row?.value ?? 'null'));
    if (saved.success) settings = saved.data;
  } catch {
    // Unreadable value: keep the defaults.
  }
  return { ...settings, window: checkInWindow(settings.opensAt) };
}

export async function saveCheckInSettings(settings: CheckInSettings): Promise<void> {
  const value = JSON.stringify(settings);
  // The table's id defaults to a fixed "singleton", so each key needs its own.
  await prisma.siteSetting.upsert({ where: { key: KEY }, create: { id: KEY, key: KEY, value }, update: { value } });
}
