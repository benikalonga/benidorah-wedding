import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin, isSession } from '@/lib/adminGuard';
import { changeSeats } from '@/lib/seatChoices';

const seats = z.array(z.number().int().positive()).max(2);
const schema = z.object({ from: seats, to: seats });

const PROBLEMS = {
  not_found: { status: 404, error: 'Guest not found.' },
  changed: { status: 409, error: 'The seat numbers changed in the meantime. Please choose again.' },
  invalid: { status: 400, error: 'Those seats are not available for this guest.' },
};

/** Gives a guest other seat numbers at their table: one for a single guest, two for a couple. */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await requireAdmin();
  if (!isSession(session)) return session;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: PROBLEMS.invalid.error }, { status: 400 });

  const result = await changeSeats(params.id, parsed.data.from, parsed.data.to);
  if (result === 'ok') return NextResponse.json({ ok: true });
  const { status, error } = PROBLEMS[result];
  return NextResponse.json({ error }, { status });
}
