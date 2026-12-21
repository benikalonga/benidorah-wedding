import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, isSession } from '@/lib/adminGuard';
import { saveSeatingSettingsSchema } from '@/lib/validation';
import { SEAT_LIMIT } from '@/lib/seating';
import { getSeatingSettings, saveSeatingSettings } from '@/lib/seatingSettings';

export async function GET() {
  const session = await requireAdmin();
  if (!isSession(session)) return session;
  return NextResponse.json(await getSeatingSettings());
}

export async function PUT(req: NextRequest) {
  const session = await requireAdmin();
  if (!isSession(session)) return session;

  const parsed = saveSeatingSettingsSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: `Choose a number from 1 to ${SEAT_LIMIT}.` }, { status: 400 });
  }
  const { applyToAll, ...settings } = parsed.data;
  const changedTables = await saveSeatingSettings(settings, applyToAll);
  return NextResponse.json({ ...(await getSeatingSettings()), changedTables });
}
