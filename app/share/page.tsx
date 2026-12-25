import type { Metadata } from 'next';
import { Toaster } from 'sonner';
import { LocaleProvider } from '@/components/LocaleProvider';
import { ActivityLogProvider } from '@/components/ActivityLogProvider';
import SharePage from '@/components/share/SharePage';
import { getShareGuest, guestGroupKey } from '@/lib/shareSession';
import { getSharedMoments } from '@/lib/moments';
import { getCheckInSettings } from '@/lib/checkInSettings';
import { guestDisplayName } from '@/lib/guestExport';
import { getSeatPlan } from '@/lib/seatPlan';

export const dynamic = 'force-dynamic';

type Props = { searchParams: { lang?: string } };

/** The link preview is the Christmas thank-you card, in the language of the link. */
export function generateMetadata({ searchParams }: Props): Metadata {
  const fr = searchParams.lang === 'fr';
  const title = fr ? 'Merci et Joyeux Noël — Beni & Dorah' : 'Thank you and Merry Christmas — Beni & Dorah';
  const description = fr ? 'Partagez vos photos et vidéos de notre mariage.' : 'Share your photos and videos from our wedding.';
  const image = `/images/og/thanks-${fr ? 'fr' : 'en'}.jpg`;
  return {
    title,
    description,
    openGraph: { title, description, type: 'website', images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}

/**
 * Where the QR code and the thank-you message lead: find your invitation, then share
 * photos and videos. Guests check in first, but only until the wedding is over.
 */
export default async function Page({ searchParams: { lang } }: Props) {
  const { window, opensAt, requireVenue } = await getCheckInSettings();
  const guest = window === 'early' ? null : await getShareGuest();
  const over = window === 'over';
  const canShare = !!guest && (over || !!guest.presentAt);

  // After the wedding everyone's photos are open to all, as they are on the main page.
  const [moments, seatPlan] = await Promise.all([
    canShare || over ? getSharedMoments() : [],
    canShare && !over ? getSeatPlan(guest.id) : null,
  ]);

  return (
    <LocaleProvider initialLocale={lang === 'fr' || lang === 'en' ? lang : undefined}>
      {/* No guest id here: logs take it from the browser, and this page must not reveal it. */}
      <ActivityLogProvider guestId={null}>
        <Toaster position="top-center" richColors closeButton />
        <SharePage
          window={window}
          opensAt={opensAt}
          requireVenue={requireVenue}
          guest={guest && { name: guestDisplayName(guest), groupKey: guestGroupKey(guest.id), canShare }}
          moments={moments}
          seatPlan={seatPlan}
        />
      </ActivityLogProvider>
    </LocaleProvider>
  );
}
