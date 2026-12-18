import type { Metadata } from 'next';
import { Toaster } from 'sonner';
import { LocaleProvider } from '@/components/LocaleProvider';
import { ActivityLogProvider } from '@/components/ActivityLogProvider';
import SharePage from '@/components/share/SharePage';
import { getShareGuest, guestGroupKey } from '@/lib/shareSession';
import { getSharedMoments } from '@/lib/moments';
import { getCheckInSettings } from '@/lib/checkInSettings';
import { guestDisplayName } from '@/lib/guestExport';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Share a Moment — Beni & Dorah' };

/** Where the printed QR code leads: find your invitation, check in, then share photos and videos. */
export default async function Page() {
  const { window, opensAt, requireVenue } = await getCheckInSettings();
  const guest = window === 'early' ? null : await getShareGuest();
  const present = !!guest?.presentAt;

  return (
    <LocaleProvider>
      {/* No guest id here: logs take it from the browser, and this page must not reveal it. */}
      <ActivityLogProvider guestId={null}>
        <Toaster position="top-center" richColors closeButton />
        <SharePage
          window={window}
          opensAt={opensAt}
          requireVenue={requireVenue}
          guest={guest && { name: guestDisplayName(guest), groupKey: guestGroupKey(guest.id), present }}
          moments={present ? await getSharedMoments() : []}
        />
      </ActivityLogProvider>
    </LocaleProvider>
  );
}
