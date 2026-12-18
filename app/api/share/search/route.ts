import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import { createShareToken } from '@/lib/shareSession';
import { MAX_NAME_RESULTS, searchGuestsByName } from '@/lib/guestSearch';
import { getCheckInSettings } from '@/lib/checkInSettings';
import { guestDisplayName } from '@/lib/guestExport';

/** Finds invitations by name for the QR page. Returns names and one-time tokens only, never ids or codes. */
export async function POST(req: NextRequest) {
  // Generous: every guest at the venue may be on the same Wi-Fi.
  if (!rateLimit(`share-search:${clientIp(req)}`, 60, 60_000).allowed) {
    return NextResponse.json({ error: 'busy' }, { status: 429 });
  }
  if ((await getCheckInSettings()).window === 'early') return NextResponse.json({ error: 'early' }, { status: 403 });
  const json = await req.json().catch(() => null);
  const name = typeof json?.name === 'string' ? json.name.slice(0, 100) : '';

  const guests = await prisma.guest.findMany({
    select: { id: true, fullName: true, partnerName: true },
    orderBy: { fullName: 'asc' },
  });
  const matches = searchGuestsByName(guests, name);
  return NextResponse.json({
    more: matches.length > MAX_NAME_RESULTS,
    results: await Promise.all(
      matches.slice(0, MAX_NAME_RESULTS).map(async (g) => ({
        name: guestDisplayName(g),
        token: await createShareToken(g.id, 'pick'),
      })),
    ),
  });
}
