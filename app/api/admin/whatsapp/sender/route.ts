import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, isSession } from '@/lib/adminGuard';
import { normalizeSmsPhone } from '@/lib/sms';
import { getWhatsAppSender, saveWhatsAppSender } from '@/lib/whatsappSender';

export async function GET() {
  const session = await requireAdmin();
  if (!isSession(session)) return session;
  return NextResponse.json({ number: await getWhatsAppSender() });
}

export async function PUT(req: NextRequest) {
  const session = await requireAdmin();
  if (!isSession(session)) return session;

  const json = await req.json().catch(() => null);
  const number = typeof json?.number === 'string' ? normalizeSmsPhone(json.number) : null;
  if (!number) {
    return NextResponse.json({ error: 'Enter the full number with its country code, like +27821234567.' }, { status: 400 });
  }
  await saveWhatsAppSender(number);
  return NextResponse.json({ number });
}
