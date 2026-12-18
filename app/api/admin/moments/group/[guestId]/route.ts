import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { requireAdmin, isSession } from '@/lib/adminGuard';
import { broadcast } from '@/lib/realtime';

const schema = z.object({ hidden: z.boolean() });

/** Hides or shows everything one guest shares, including what they upload later. */
export async function PATCH(req: NextRequest, { params }: { params: { guestId: string } }) {
  const session = await requireAdmin();
  if (!isSession(session)) return session;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid data' }, { status: 400 });

  const { hidden } = parsed.data;
  const { count } = await prisma.guest.updateMany({ where: { id: params.guestId }, data: { momentsHidden: hidden } });
  if (!count) return NextResponse.json({ error: 'Guest not found' }, { status: 404 });

  if (hidden) {
    const moments = await prisma.moment.findMany({ where: { guestId: params.guestId }, select: { id: true } });
    moments.forEach((m) => broadcast({ type: 'moment:hidden', momentId: m.id }));
  }
  return NextResponse.json({ ok: true });
}
