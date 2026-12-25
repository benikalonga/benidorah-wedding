import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { storeGuestUpload } from '@/lib/media';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import { sanitizeText } from '@/lib/validation';
import { broadcast } from '@/lib/realtime';
import { getCheckInSettings } from '@/lib/checkInSettings';
import { getShareGuest } from '@/lib/shareSession';
import { getLatestMomentGroups, toPublicMoment } from '@/lib/moments';
import { GROUPS_PER_PAGE } from '@/lib/momentGroups';
import { guestDisplayName } from '@/lib/guestExport';

/** The main page's gallery: `?groups=10` for the 10 guests who shared most recently. */
export async function GET(req: NextRequest) {
  const groups = Math.max(1, Math.floor(Number(req.nextUrl.searchParams.get('groups'))) || GROUPS_PER_PAGE);
  return NextResponse.json(await getLatestMomentGroups(groups));
}

export async function POST(req: NextRequest) {
  // High, because every guest at the venue may be on the same Wi-Fi; the
  // per-guest limit below is the one that stops flooding.
  const { allowed } = rateLimit(`moments:${clientIp(req)}`, 300, 60_000);
  if (!allowed) {
    return NextResponse.json({ error: 'Too many uploads — please wait a moment.' }, { status: 429 });
  }

  const formData = await req.formData().catch(() => null);
  const file = formData?.get('file');
  const uploaderNameRaw = String(formData?.get('uploaderName') || '');
  const userHashCode = String(formData?.get('userHashCode') || '');

  // Sharing a moment is an invited-guest privilege — the userHashCode is
  // the same capability token used for a guest's personal RSVP link
  // (see app/[hash]/page.tsx), never exposed anywhere on the public "/"
  // page, so only someone who actually opened their own invite link can
  // produce a valid one. Anonymous requests (no/garbage hash) never
  // reach storeGuestUpload at all.
  // The QR-code page (/share) has no hash: there the guest comes from its
  // session cookie, and must have checked in first, until the wedding is over.
  const guest = userHashCode ? await prisma.guest.findUnique({ where: { userHashCode } }) : await getShareGuest();
  if (!guest) {
    return NextResponse.json(
      { error: 'Only invited guests can share a moment — open your personal invite link to upload.' },
      { status: 401 }
    );
  }
  if (!userHashCode && !guest.presentAt && (await getCheckInSettings()).window !== 'over') {
    return NextResponse.json({ error: 'Please confirm you are present first.' }, { status: 403 });
  }

  // A second, per-guest limit on top of the per-IP one above — several
  // guests can legitimately share one IP (same venue Wi-Fi), but one
  // guest hash shouldn't be able to flood the feed just because the IP
  // limit resets across different guests.
  const { allowed: guestAllowed } = rateLimit(`moments:guest:${guest.id}`, 40, 60_000);
  if (!guestAllowed) {
    return NextResponse.json({ error: 'Too many uploads — please wait a moment.' }, { status: 429 });
  }

  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'No file provided' }, { status: 400 });
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const stored = await storeGuestUpload(buffer, file.name);

    const moment = await prisma.moment.create({
      data: {
        guestId: guest.id,
        uploaderName: sanitizeText(uploaderNameRaw).slice(0, 100) || guestDisplayName(guest),
        mediaUrl: stored.url,
        thumbnailUrl: stored.thumbnailUrl,
        mediaType: stored.mediaType,
        visible: true,
      },
    });

    const shared = toPublicMoment(moment, guest);
    if (!guest.momentsHidden) broadcast({ type: 'moment:new', moment: shared });
    return NextResponse.json({ ok: true, moment: shared });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
