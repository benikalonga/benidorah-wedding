import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { requireAdmin, isSession } from '@/lib/adminGuard';
import { markProgrammeSent } from '@/lib/programmeSent';

const programmeSchema = z.object({ sent: z.boolean() });

/**
 * Records that an admin opened the WhatsApp programme message for this guest
 * (or clears it after a mis-click). wa.me gives no delivery receipt.
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await requireAdmin();
  if (!isSession(session)) return session;

  const parsed = programmeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid input' }, { status: 400 });

  const guest = await prisma.guest.findUnique({ where: { id: params.id }, select: { id: true } });
  if (!guest) return NextResponse.json({ error: 'Guest not found' }, { status: 404 });

  return NextResponse.json({ ok: true, programmeSentAt: await markProgrammeSent(guest.id, parsed.data.sent) });
}
