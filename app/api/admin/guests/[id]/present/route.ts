import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { absentWrite } from '@/lib/absent';
import { requireAdmin, isSession } from '@/lib/adminGuard';

const attendanceSchema = z.object({ attendance: z.enum(['present', 'absent']).nullable() });

/** Marks a guest as present or absent at the event, or clears it (null) — separate from their RSVP intent. */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await requireAdmin();
  if (!isSession(session)) return session;

  const json = await req.json().catch(() => null);
  const parsed = attendanceSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 });
  }

  const guest = await prisma.guest.findUnique({ where: { id: params.id } });
  if (!guest) return NextResponse.json({ error: 'Guest not found' }, { status: 404 });

  const { attendance } = parsed.data;
  // Someone already present keeps their arrival time.
  const presentAt = attendance === 'present' ? guest.presentAt ?? new Date() : null;
  await prisma.$transaction([
    prisma.guest.update({ where: { id: guest.id }, data: { presentAt } }),
    absentWrite(guest.id, attendance === 'absent'),
  ]);

  return NextResponse.json({ ok: true, presentAt });
}
