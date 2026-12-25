import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import DirectionsShell from '@/components/seating/DirectionsShell';
import { prisma } from '@/lib/db';
import { getCheckInSettings } from '@/lib/checkInSettings';
import { getSeatPlan } from '@/lib/seatPlan';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Your seat — Beni & Dorah' };

/** The way to their seat, for a guest who came through their personal link. */
export default async function Page({ params }: { params: { hash: string } }) {
  const home = `/${encodeURIComponent(params.hash)}`;
  const guest = await prisma.guest.findUnique({
    where: { userHashCode: params.hash },
    select: { id: true, presentAt: true },
  });
  if (!guest?.presentAt || (await getCheckInSettings()).window === 'over') redirect(home);
  const plan = await getSeatPlan(guest.id);
  return <DirectionsShell plan={plan} seatHref={`${home}/seat`} shareHref={`${home}/share`} guestId={guest.id} />;
}
