import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireAdmin, isSession } from '@/lib/adminGuard';
import { tableInputSchema } from '@/lib/validation';
import { getSeatChoices } from '@/lib/seatChoices';
import { getSeatingSettings, tooManySeats } from '@/lib/seatingSettings';

export async function GET() {
  const session = await requireAdmin();
  if (!isSession(session)) return session;

  const [tables, { maxSeatsPerTable }, seatChoices] = await Promise.all([
    prisma.table.findMany({
      include: { guests: { select: { id: true, fullName: true, type: true, tableId: true, rsvp: { select: { attending: true } } } } },
      orderBy: { tableNumber: 'asc' },
    }),
    getSeatingSettings(),
    getSeatChoices(),
  ]);
  return NextResponse.json({ tables, maxSeatsPerTable, seatChoices });
}

export async function POST(req: NextRequest) {
  const session = await requireAdmin();
  if (!isSession(session)) return session;

  const json = await req.json().catch(() => null);
  const parsed = tableInputSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid table data', details: parsed.error.flatten() }, { status: 400 });
  }

  const { maxSeatsPerTable } = await getSeatingSettings();
  const capacity = parsed.data.capacity ?? maxSeatsPerTable;
  if (capacity > maxSeatsPerTable) return NextResponse.json({ error: tooManySeats(maxSeatsPerTable) }, { status: 400 });

  const table = await prisma.table.create({ data: { ...parsed.data, capacity } });
  return NextResponse.json({ ok: true, table }, { status: 201 });
}
