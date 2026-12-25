import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireAdmin, isSession } from '@/lib/adminGuard';
import { getAbsentTimes } from '@/lib/absent';
import { CLOSES_AT } from '@/lib/checkIn';
import { guestDisplayName } from '@/lib/guestExport';
import { isAttending } from '@/lib/seating';

/** Since the wedding: who opened the photo page (/share), what they shared, and who hasn't come yet. */
export async function GET() {
  const session = await requireAdmin();
  if (!isSession(session)) return session;

  const since = { gte: new Date(CLOSES_AT) };
  const visits = { path: '/share', createdAt: since };
  const [guests, byGuest, ips, moments, absent] = await Promise.all([
    prisma.guest.findMany({
      select: { id: true, fullName: true, partnerName: true, phoneNumber: true, presentAt: true, rsvp: { select: { attending: true } } },
      orderBy: { fullName: 'asc' },
    }),
    prisma.activityLog.groupBy({
      by: ['guestId'],
      where: { ...visits, guestId: { not: null } },
      _min: { createdAt: true },
      _max: { createdAt: true },
    }),
    prisma.activityLog.groupBy({ by: ['ipAddress', 'guestId'], where: visits }),
    prisma.moment.groupBy({ by: ['guestId'], where: { createdAt: since, guestId: { not: null }, deletedByGuestAt: null }, _count: { _all: true } }),
    getAbsentTimes(),
  ]);

  const seen = new Map(byGuest.map((v) => [v.guestId, v]));
  const shared = new Map(moments.map((m) => [m.guestId, m._count._all]));
  // Everyone's first page view is anonymous until they find their invitation.
  const known = new Set(ips.filter((v) => v.guestId).map((v) => v.ipAddress));

  return NextResponse.json({
    opened: guests
      .filter((g) => seen.has(g.id))
      .map((g) => ({
        id: g.id,
        name: guestDisplayName(g),
        firstSeen: seen.get(g.id)!._min.createdAt,
        lastSeen: seen.get(g.id)!._max.createdAt,
        shared: shared.get(g.id) ?? 0,
      }))
      .sort((a, b) => b.lastSeen!.getTime() - a.lastSeen!.getTime()),
    notOpened: guests
      .filter((g) => !seen.has(g.id) && (g.presentAt || (isAttending(g) && !absent.has(g.id))))
      .map((g) => ({ id: g.id, name: guestDisplayName(g), phoneNumber: g.phoneNumber })),
    unknown: new Set(ips.filter((v) => !v.guestId && !known.has(v.ipAddress)).map((v) => v.ipAddress)).size,
  });
}
