// Server-only: shared by the bulk SMS and bulk WhatsApp routes.

import { NextResponse } from 'next/server';
import { prisma } from './db';
import { guestDisplayName } from './guestExport';
import { normalizeSmsPhone } from './sms';
import { BulkSendError, type BulkSendResult } from './africasTalking';

/** Sends to every attending guest or a hand-picked list, and reports back by guest name. */
export async function sendToGuests(
  { allAttending, guestIds }: { allAttending: boolean; guestIds: string[] },
  send: (phones: string[]) => Promise<BulkSendResult>,
): Promise<NextResponse> {
  const guests = await prisma.guest.findMany({
    where: allAttending ? { rsvp: { attending: { in: ['yes', 'one_only'] } } } : { id: { in: guestIds } },
    select: { fullName: true, partnerName: true, phoneNumber: true },
    orderBy: { fullName: 'asc' },
  });

  // Keyed by number, so guests sharing a phone get a single message.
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
    const result = await send([...namesByPhone.keys()]);
    return NextResponse.json({
      sent: result.sent.length,
      failed: result.failed.map((f) => ({
        name: namesByPhone.get(f.phone)?.join(', ') ?? f.phone,
        reason: f.reason,
      })),
      skipped,
    });
  } catch (err) {
    if (err instanceof BulkSendError) return NextResponse.json({ error: err.message }, { status: 502 });
    throw err;
  }
}
