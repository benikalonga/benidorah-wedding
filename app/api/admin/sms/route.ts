import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, isSession } from '@/lib/adminGuard';
import { bulkSmsSchema } from '@/lib/validation';
import { isAfricasTalkingConfigured, sendBulkSms } from '@/lib/africasTalking';
import { sendToGuests } from '@/lib/bulkMessage';

/** Sends one text to every attending guest, or to a hand-picked list of guests. */
export async function POST(req: NextRequest) {
  const session = await requireAdmin();
  if (!isSession(session)) return session;

  const parsed = bulkSmsSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Write a message that fits in one SMS and choose who to send it to.' }, { status: 400 });
  }
  if (!isAfricasTalkingConfigured()) {
    return NextResponse.json({ error: "Africa's Talking is not set up on the server yet." }, { status: 503 });
  }
  return sendToGuests(parsed.data, (phones) => sendBulkSms(phones, parsed.data.message));
}
