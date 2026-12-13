import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireAdmin, isSession } from '@/lib/adminGuard';
import { bulkSmsSchema } from '@/lib/validation';
import { normalizeSmsPhone } from '@/lib/sms';
import { isSmsConfigured, sendBulkSms, SmsError } from '@/lib/africasTalking';
import { guestDisplayName } from '@/lib/guestExport';

/** Sends one text to every attending guest, or to a hand-picked list of guests. */
export async function POST(req: NextRequest) {
  const session = await requireAdmin();
  if (!isSession(session)) return session;

  const json = await req.json().catch(() => null);
  const parsed = bulkSmsSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Write a message that fits in one SMS and choose who to send it to.' }, { status: 400 });
  }
  if (!isSmsConfigured()) {
    return NextResponse.json({ error: "Africa's Talking is not set up on the server yet." }, { status: 503 });
  }

  const { message, allAttending, guestIds } = parsed.data;
  const guests = await prisma.guest.findMany({
    where: allAttending ? { rsvp: { attending: { in: ['yes', 'one_only'] } } } : { id: { in: guestIds } },
    select: { fullName: true, partnerName: true, phoneNumber: true },
    orderBy: { fullName: 'asc' },
  });

  // Keyed by number, so guests sharing a phone get a single text.
  const namesByPhone = new Map<string, string[]>();
  const skipped: string[] = [];
  for (const g of guests) {
    const phone = normalizeSmsPhone(g.phoneNumber);
    if (phone) namesByPhone.set(phone, [...(namesByPhone.get(phone) ?? []), guestDisplayName(g)]);
    else skipped.push(guestDisplayName(g));
  }
  if (!namesByPhone.size) {
    return NextResponse.json({ error: 'None of these guests has a complete phone number.' }, { status: 400 });
  }

  try {
    const result = await sendBulkSms([...namesByPhone.keys()], message);
    return NextResponse.json({
      sent: result.sent.length,
      failed: result.failed.map((f) => ({
        name: namesByPhone.get(f.phone)?.join(', ') ?? f.phone,
        reason: f.reason,
      })),
      skipped,
    });
  } catch (err) {
    if (err instanceof SmsError) return NextResponse.json({ error: err.message }, { status: 502 });
    throw err;
  }
}
