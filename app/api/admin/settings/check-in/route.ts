import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, isSession } from '@/lib/adminGuard';
import { checkInSettingsSchema } from '@/lib/validation';
import { getCheckInSettings, saveCheckInSettings } from '@/lib/checkInSettings';

export async function GET() {
  const session = await requireAdmin();
  if (!isSession(session)) return session;
  return NextResponse.json(await getCheckInSettings());
}

export async function PUT(req: NextRequest) {
  const session = await requireAdmin();
  if (!isSession(session)) return session;

  const parsed = checkInSettingsSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Choose a date before check-in closes, and a valid location.' }, { status: 400 });
  }
  await saveCheckInSettings(parsed.data);
  return NextResponse.json(await getCheckInSettings());
}
