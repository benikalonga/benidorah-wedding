import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import { rsvpCodeSchema } from '@/lib/validation';
import { endShareSession, readShareToken, startShareSession } from '@/lib/shareSession';

/** Opens the QR page as a guest, from their 6-digit code or a name they picked in the search. */
export async function POST(req: NextRequest) {
  if (!rateLimit(`share-session:${clientIp(req)}`, 40, 60_000).allowed) {
    return NextResponse.json({ error: 'busy' }, { status: 429 });
  }
  const json = await req.json().catch(() => null);

  const code = rsvpCodeSchema.safeParse(json);
  const pickedId = typeof json?.token === 'string' ? await readShareToken(json.token, 'pick') : null;
  const where = code.success ? { inviteCode: code.data.code } : pickedId ? { id: pickedId } : null;
  const guest = where && (await prisma.guest.findUnique({ where, select: { id: true } }));
  if (!guest) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  await startShareSession(guest.id);
  return NextResponse.json({ ok: true });
}

/** "Not you?" */
export async function DELETE() {
  endShareSession();
  return NextResponse.json({ ok: true });
}
