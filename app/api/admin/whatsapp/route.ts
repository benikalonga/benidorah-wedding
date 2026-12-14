import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, isSession } from '@/lib/adminGuard';
import { bulkWhatsAppSchema } from '@/lib/validation';
import { isAfricasTalkingConfigured, sendBulkWhatsApp } from '@/lib/africasTalking';
import { sendToGuests } from '@/lib/bulkMessage';
import { getWhatsAppSender } from '@/lib/whatsappSender';

/** Sends one WhatsApp message to every attending guest, or to a hand-picked list of guests. */
export async function POST(req: NextRequest) {
  const session = await requireAdmin();
  if (!isSession(session)) return session;

  const parsed = bulkWhatsAppSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Write a message and choose who to send it to.' }, { status: 400 });
  }
  if (!isAfricasTalkingConfigured()) {
    return NextResponse.json({ error: "Africa's Talking is not set up on the server yet." }, { status: 503 });
  }
  const sender = await getWhatsAppSender();
  if (!sender) {
    return NextResponse.json({ error: 'Save your WhatsApp number first.' }, { status: 400 });
  }
  return sendToGuests(parsed.data, (phones) => sendBulkWhatsApp(sender, phones, parsed.data.message));
}
