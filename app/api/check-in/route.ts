import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkInSchema } from '@/lib/validation';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import { getShareGuest } from '@/lib/shareSession';
import { distanceKm, isAtVenue } from '@/lib/checkIn';
import { getCheckInSettings } from '@/lib/checkInSettings';
import { getSeatPlan } from '@/lib/seatPlan';

/**
 * A guest marking themselves present, from their personal link (`guestId`)
 * or the QR-code page (its session cookie). Their position is only used to
 * measure the distance — it is never stored.
 * `error` is a code, turned into a translated message by CheckInButton.
 */
export async function POST(req: NextRequest) {
  const parsed = checkInSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'invalid' }, { status: 400 });
  const { position, force } = parsed.data;
  const guestId = parsed.data.guestId ?? (await getShareGuest())?.id;
  if (!guestId) return NextResponse.json({ error: 'invalid' }, { status: 401 });

  // Per guest, with a high ceiling per IP: at the venue everyone can share one connection.
  if (!rateLimit(`check-in:${guestId}`, 10, 60_000).allowed || !rateLimit(`check-in-ip:${clientIp(req)}`, 200, 60_000).allowed) {
    return NextResponse.json({ error: 'busy' }, { status: 429 });
  }

  const guest = await prisma.guest.findUnique({ where: { id: guestId }, select: { presentAt: true } });
  if (!guest) return NextResponse.json({ error: 'invalid' }, { status: 404 });
  if (guest.presentAt) return NextResponse.json({ ok: true, seatPlan: await getSeatPlan(guestId) });

  const { window, requireVenue, venue } = await getCheckInSettings();
  if (window !== 'open') return NextResponse.json({ error: window }, { status: 403 });

  // A guest who confirmed they are here is believed: some phones never share their location.
  if (requireVenue && !force) {
    if (!position) return NextResponse.json({ error: 'location_needed' }, { status: 403 });
    const km = distanceKm(position, venue);
    if (!isAtVenue(km)) {
      return NextResponse.json({ error: 'too_far', distanceKm: Math.round(km * 10) / 10 }, { status: 403 });
    }
  }

  await prisma.guest.update({ where: { id: guestId }, data: { presentAt: new Date() } });
  return NextResponse.json({ ok: true, seatPlan: await getSeatPlan(guestId) });
}
