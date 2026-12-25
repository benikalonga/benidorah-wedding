import { Toaster } from 'sonner';
import { LocaleProvider } from './LocaleProvider';
import { RsvpStatusProvider } from './RsvpStatusProvider';
import { ActivityLogProvider } from './ActivityLogProvider';
import Nav from './Nav';
import Hero from './Hero';
import History from './History';
import Gallery from './Gallery';
import AddressSchedule from './AddressSchedule';
import GiftRegistry from './GiftRegistry';
import RSVPForm from './RSVPForm';
import WishWall from './WishWall';
import DressCode from './DressCode';
import ShareMoment from './ShareMoment';
import Contact from './Contact';
import Footer from './Footer';
import InstallPrompt from './InstallPrompt';
import CheckInButton from './CheckInButton';
import GuestMenu from './GuestMenu';
import {
  SITE_COPY,
  getHistoryItems,
  getGalleryItems,
  getVisibleTickets,
} from '@/lib/content';
import { getCheckInSettings } from '@/lib/checkInSettings';
import { GROUPS_PER_PAGE } from '@/lib/momentGroups';
import { getLatestMomentGroups } from '@/lib/moments';
import { getShareGuest, guestGroupKey } from '@/lib/shareSession';
import { getSeatPlan } from '@/lib/seatPlan';
import type { Locale } from '@/lib/i18n';
import type { Guest, Rsvp } from '@prisma/client';

export default async function WeddingPage({
  guest,
  initialLocale,
}: {
  guest: (Guest & { rsvp: Rsvp | null }) | null;
  initialLocale?: Locale;
}) {
  const [history, gallery, tickets, moments, checkIn] = await Promise.all([
    getHistoryItems(),
    getGalleryItems(),
    getVisibleTickets(),
    getLatestMomentGroups(GROUPS_PER_PAGE),
    getCheckInSettings(),
  ]);

  const seatPlan = guest?.presentAt && checkIn.window === 'open' ? await getSeatPlan(guest.id) : null;

  // Checked-in guests keep their menu here too, whether they came by their link or the QR code.
  // After the wedding everyone invited has it, without the way to their seat.
  const over = checkIn.window === 'over';
  const menuGuest = checkIn.window === 'early' ? null : guest ?? (await getShareGuest());
  const showMenu = !!menuGuest && (over || !!menuGuest.presentAt);
  const seatHref = guest ? `/${guest.userHashCode}/seat` : '/share/seat';
  const shareHref = guest ? `/${guest.userHashCode}/share` : '/share';

  const rsvpGuest = guest
    ? {
        id: guest.id,
        fullName: guest.fullName,
        partnerName: guest.partnerName,
        type: guest.type,
        email: guest.email,
        existingRsvp: guest.rsvp
          ? {
              attending: guest.rsvp.attending,
              allergyComment: guest.rsvp.allergyComment,
              wishText: guest.rsvp.wishText,
              displayNameOnWall: guest.rsvp.displayNameOnWall,
            }
          : null,
      }
    : null;

  return (
    <LocaleProvider initialLocale={initialLocale}>
      <RsvpStatusProvider initialNeedsRsvp={!!guest && !guest.rsvp}>
        <ActivityLogProvider guestId={guest?.id ?? null}>
        <Toaster position="top-center" richColors closeButton />
        <Nav />
        <Hero
          coupleNames={SITE_COPY.coupleNames}
          posterSrc="/images/couple/hero-poster.jpg"
          checkIn={
            guest &&
            checkIn.window === 'open' && (
              <CheckInButton
                guestId={guest.id}
                initialPresent={!!guest.presentAt}
                requireVenue={checkIn.requireVenue}
                initialSeatPlan={seatPlan}
                directionsHref={seatHref}
                shareHref={shareHref}
              />
            )
          }
        />
        <History
          items={history.map((h) => ({
            id: h.id,
            title: h.title,
            titleFr: h.titleFr,
            descriptionShort: h.descriptionShort,
            descriptionShortFr: h.descriptionShortFr,
            descriptionFull: h.descriptionFull,
            descriptionFullFr: h.descriptionFullFr,
            eventDate: h.eventDate.toISOString(),
            thumbnailUrl: h.thumbnailUrl,
            images: h.images,
          }))}
        />
        <Gallery
          items={gallery.map((g) => ({ id: g.id, mediaUrl: g.mediaUrl, mediaType: g.mediaType, thumbnailUrl: g.thumbnailUrl }))}
        />
        <AddressSchedule />
        <GiftRegistry />
        <RSVPForm guest={rsvpGuest as any} />
        <WishWall
          initialTickets={tickets.map((t) => ({ id: t.id, displayName: t.displayName, message: t.message, color: t.color }))}
        />
        <DressCode />
        <ShareMoment
          guest={guest ? { userHashCode: guest.userHashCode, fullName: guest.fullName, groupKey: guestGroupKey(guest.id) } : null}
          initialMoments={moments.moments}
          initialHasMore={moments.hasMore}
          shareHref={shareHref}
        />
        <Contact />
        <Footer />
        <InstallPrompt aboveMenu={showMenu} />
        {showMenu && (
          <>
            <div className="h-20 bg-onyx" />
            <GuestMenu seatHref={over ? undefined : seatHref} shareHref={shareHref} />
          </>
        )}
      </ActivityLogProvider>
      </RsvpStatusProvider>
    </LocaleProvider>
  );
}
