import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import { broadcast } from '@/lib/realtime';
import { getShareGuest } from '@/lib/shareSession';

/**
 * A guest deletes one of their own moments. It is only hidden: the record and
 * the file stay, and an admin can restore it. The guest is known from their
 * personal link (`userHashCode`) or their QR-page session, as for uploads.
 */
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  if (!rateLimit(`moments-delete:${clientIp(req)}`, 300, 60_000).allowed) {
    return NextResponse.json({ error: 'busy' }, { status: 429 });
  }

  const json = await req.json().catch(() => null);
  const userHashCode = typeof json?.userHashCode === 'string' ? json.userHashCode : '';
  const guest = userHashCode ? await prisma.guest.findUnique({ where: { userHashCode } }) : await getShareGuest();
  if (!guest) return NextResponse.json({ error: 'not_signed_in' }, { status: 401 });

  // Same answer for someone else's moment as for one that doesn't exist.
  const own = { id: params.id, guestId: guest.id };
  const moment = await prisma.moment.findFirst({ where: own, select: { id: true } });
  if (!moment) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  await prisma.moment.updateMany({ where: { ...own, deletedByGuestAt: null }, data: { deletedByGuestAt: new Date() } });
  broadcast({ type: 'moment:hidden', momentId: moment.id });
  return NextResponse.json({ ok: true });
}
