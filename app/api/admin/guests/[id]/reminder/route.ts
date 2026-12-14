import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { requireAdmin, isSession } from '@/lib/adminGuard';

const reminderSchema = z.object({ sent: z.boolean() });

/**
 * Records that an admin opened the WhatsApp reminder for this guest (or
 * clears it after a mis-click). wa.me gives no delivery receipt.
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await requireAdmin();
  if (!isSession(session)) return session;

  const parsed = reminderSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid input' }, { status: 400 });

  const guest = await prisma.guest.findUnique({ where: { id: params.id } });
  if (!guest) return NextResponse.json({ error: 'Guest not found' }, { status: 404 });

  const updated = await prisma.guest.update({
    where: { id: params.id },
    data: { reminderSentAt: parsed.data.sent ? new Date() : null },
  });
  return NextResponse.json({ ok: true, reminderSentAt: updated.reminderSentAt });
}
