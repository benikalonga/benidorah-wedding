import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import DirectionsShell from '@/components/seating/DirectionsShell';
import { getShareGuest } from '@/lib/shareSession';
import { getCheckInSettings } from '@/lib/checkInSettings';
import { getSeatPlan } from '@/lib/seatPlan';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Your seat — Beni & Dorah' };

/** The way to their seat, for a guest who came through the QR code. */
export default async function Page() {
  const guest = await getShareGuest();
  if (!guest?.presentAt || (await getCheckInSettings()).window === 'over') redirect('/share');
  const plan = await getSeatPlan(guest.id);
  // No guest id: this page must not reveal it (see lib/shareSession.ts).
  return <DirectionsShell plan={plan} seatHref="/share/seat" shareHref="/share" guestId={null} />;
}
