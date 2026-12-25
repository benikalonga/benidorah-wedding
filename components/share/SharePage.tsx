'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import LocaleToggle from '../LocaleToggle';
import CheckInButton from '../CheckInButton';
import GuestMenu from '../GuestMenu';
import MySeat from '../seating/MySeat';
import { seatsLabel, tableLabel } from '../seating/seatText';
import { useLocale } from '../LocaleProvider';
import { useActivityLog } from '../ActivityLogProvider';
import type { CheckInWindow } from '@/lib/checkIn';
import { dateLocaleTag } from '@/lib/i18n';
import type { SharedMoment } from '@/lib/momentGroups';
import { locateSeat, type SeatPlan } from '@/lib/seating';
import FindInvitation from './FindInvitation';
import MomentsBoard from './MomentsBoard';
import ThanksHero from './ThanksHero';

export interface ShareGuest {
  name: string;
  groupKey: string;
  /** Checked in, or the wedding is over: then everyone invited can share. */
  canShare: boolean;
}

/**
 * Once the admin's opening date has passed: who are you → are you here → your seat and the photos.
 * After the wedding anyone can look at the photos, and only sharing asks who you are.
 */
export default function SharePage({
  window,
  opensAt,
  requireVenue,
  guest,
  moments,
  seatPlan,
}: {
  window: CheckInWindow;
  opensAt: string;
  requireVenue: boolean;
  guest: ShareGuest | null;
  moments: SharedMoment[];
  /** Once the guest is checked in, on the wedding day. */
  seatPlan: SeatPlan | null;
}) {
  const { t, locale } = useLocale();
  const { logAction } = useActivityLog();
  const router = useRouter();
  const [justCheckedIn, setJustCheckedIn] = useState(false);

  async function handleSwitchGuest() {
    logAction('share_switch_guest');
    setJustCheckedIn(false);
    await fetch('/api/share/session', { method: 'DELETE' }).catch(() => null);
    router.refresh();
  }

  function handlePresent() {
    setJustCheckedIn(true);
    router.refresh();
  }

  const over = window === 'over';
  const ready = !!guest?.canShare && window !== 'early';
  const step = window === 'open' && !ready ? (guest ? 2 : 1) : null;
  const showGallery = ready || over;
  const inGallery = useInGallery(showGallery);

  return (
    <main className="min-h-screen">
      <header className="flex items-center justify-between px-5 py-5 sm:px-8">
        <a href="/share" className="display-huge text-2xl text-onyx">
          B<span className="text-champagne-gold">&amp;</span>D
        </a>
        <LocaleToggle />
      </header>

      <div className={`mx-auto max-w-5xl px-5 pt-4 sm:px-8 ${showGallery ? 'pb-32' : 'pb-20'}`}>
        {over && <ThanksHero />}
        <div className="text-center">
          {!over && (
            <h1 className="section-title text-4xl text-onyx sm:text-5xl">
              {guest ? t('guide.helloTitle').replace('{name}', guest.name) : t('guide.title')}
            </h1>
          )}
          {over && guest && <p className="mt-6 text-base text-charcoal/80">{t('thanks.sharingAs').replace('{name}', guest.name)}</p>}
          {guest && (
            <button
              type="button"
              onClick={handleSwitchGuest}
              className="mt-1 min-h-11 px-4 text-sm text-charcoal/80 underline underline-offset-4 hover:text-onyx"
            >
              {t('share.notYou')}
            </button>
          )}
          {step === 1 && <p className="mx-auto mt-3 max-w-md text-base text-charcoal/80">{t('guide.intro')}</p>}
          {ready && !over && <p className="mx-auto mt-1 max-w-md text-base text-charcoal/80">{t('guide.ready')}</p>}
        </div>

        {step && (
          <div className="mx-auto mt-8 max-w-md text-center">
            <div className="mx-auto flex max-w-40 gap-2" aria-hidden>
              {[1, 2].map((n) => (
                <span key={n} className={`h-1 flex-1 ${n <= step ? 'bg-champagne-gold' : 'bg-charcoal/15'}`} />
              ))}
            </div>
            <p className="mt-3 text-sm text-charcoal/80">{t('guide.step').replace('{step}', String(step))}</p>
            <h2 className="section-title mt-1 text-2xl text-onyx">{t(step === 1 ? 'guide.findTitle' : 'guide.presentTitle')}</h2>
          </div>
        )}

        {over && !guest && (
          <div id="photos" className="mx-auto mt-10 max-w-md scroll-mt-6 text-center">
            <h2 className="section-title text-2xl text-onyx">{t('guide.shareTitle')}</h2>
            <p className="mt-2 text-base text-charcoal/80">{t('thanks.findOnce')}</p>
          </div>
        )}

        {window === 'early' ? (
          <p className="hairline-gold mx-auto mt-10 max-w-md p-8 text-center text-sm text-charcoal/70">
            {t('share.opensOn').replace(
              '{date}',
              new Date(opensAt).toLocaleString(dateLocaleTag(locale), {
                dateStyle: 'long',
                timeStyle: 'short',
                timeZone: 'Africa/Johannesburg',
              }),
            )}
          </p>
        ) : !guest ? (
          <FindInvitation onFound={() => router.refresh()} />
        ) : !ready ? (
          <div className="hairline-gold mx-auto mt-6 flex max-w-md flex-col items-center gap-6 p-8 text-center">
            <p className="text-base text-charcoal/80">{t('guide.present')}</p>
            <CheckInButton initialPresent={false} requireVenue={requireVenue} onPresent={handlePresent} />
          </div>
        ) : (
          <>
            {seatPlan && (
              <section className="mx-auto mt-6 max-w-xl bg-onyx p-6 text-center text-ivory sm:p-8">
                <h2 className="section-title text-2xl">
                  {seatPlan.mine ? `${tableLabel(t, seatPlan.mine.table)}, ${seatsLabel(t, seatPlan.mine).toLowerCase()}` : t('guide.mySeat')}
                </h2>
                {!seatPlan.mine && <p className="mt-2 text-sm text-ivory/80">{t('seating.noSeat')}</p>}
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {locateSeat(seatPlan) && (
                    <a
                      href="/share/seat"
                      onClick={() => logAction('seat_directions_open')}
                      className="btn-gold flex min-h-12 items-center justify-center px-6 text-base"
                    >
                      {t('seating.directMe')}
                    </a>
                  )}
                  <MySeat
                    key={guest.groupKey}
                    plan={seatPlan}
                    directionsHref="/share/seat"
                    shareHref="/share"
                    justCheckedIn={justCheckedIn}
                    visitKey={guest.groupKey}
                    className={`min-h-12 border border-ivory/40 px-6 text-base font-semibold hover:border-champagne-gold-light hover:text-champagne-gold-light ${seatPlan.mine ? '' : 'hidden'}`}
                  />
                </div>
              </section>
            )}
          </>
        )}

        {showGallery && (
          <>
            <MomentsBoard key={guest?.groupKey ?? 'visitor'} ownKey={guest?.groupKey} initialMoments={moments} />
            <p className="mt-14 text-center">
              <a href="/" className="inline-flex min-h-11 items-center text-sm text-charcoal/80 underline underline-offset-4 hover:text-onyx">
                {t('guide.website')}
              </a>
            </p>
          </>
        )}
      </div>
      {/* No path: a full link would reload pages opened with ?lang= and lose photos not sent yet. */}
      {showGallery && <GuestMenu seatHref={over ? undefined : '/share/seat'} shareHref="" active={inGallery ? 'gallery' : 'photos'} />}
    </main>
  );
}

/** Whether the guest has scrolled down to everyone's photos. */
function useInGallery(enabled: boolean): boolean {
  const [inGallery, setInGallery] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const check = () => {
      const top = document.getElementById('gallery')?.getBoundingClientRect().top ?? Infinity;
      setInGallery(top < window.innerHeight * 0.4);
    };
    check();
    window.addEventListener('scroll', check, { passive: true });
    return () => window.removeEventListener('scroll', check);
  }, [enabled]);
  return inGallery;
}
