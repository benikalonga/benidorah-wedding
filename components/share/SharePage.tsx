'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import LocaleToggle from '../LocaleToggle';
import CheckInButton from '../CheckInButton';
import MySeat from '../seating/MySeat';
import { useLocale } from '../LocaleProvider';
import { useActivityLog } from '../ActivityLogProvider';
import type { CheckInWindow } from '@/lib/checkIn';
import { dateLocaleTag } from '@/lib/i18n';
import type { SharedMoment } from '@/lib/momentGroups';
import type { SeatPlan } from '@/lib/seating';
import FindInvitation from './FindInvitation';
import MomentsBoard from './MomentsBoard';

export interface ShareGuest {
  name: string;
  groupKey: string;
  present: boolean;
}

/** Once the admin's opening date has passed, three steps: who are you → are you here → share. */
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
  /** Once the guest is checked in. */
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

  return (
    <main className="min-h-screen">
      <header className="flex items-center justify-between px-5 py-5 sm:px-8">
        <a href="/" className="display-huge text-2xl text-onyx">
          B<span className="text-champagne-gold">&amp;</span>D
        </a>
        <LocaleToggle />
      </header>

      <div className="mx-auto max-w-5xl px-5 pb-20 pt-6 sm:px-8">
        <div className="text-center">
          <p className="eyebrow text-champagne-gold">{t('shareMoment.eyebrow')}</p>
          <h1 className="section-title mt-3 text-4xl text-onyx sm:text-5xl">{t('shareMoment.title')}</h1>
          {guest && (
            <p className="mt-4 text-sm text-charcoal/70">
              {t('share.hello').replace('{name}', guest.name)}{' '}
              <button type="button" onClick={handleSwitchGuest} className="underline underline-offset-4 hover:text-onyx">
                {t('share.notYou')}
              </button>
            </p>
          )}
        </div>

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
        ) : !guest.present ? (
          <div className="hairline-gold mx-auto mt-10 flex max-w-md flex-col items-center gap-6 p-8 text-center">
            <p className="text-sm text-charcoal/70">{t(window === 'over' ? 'checkIn.over' : 'share.checkInFirst')}</p>
            {window === 'open' && (
              <CheckInButton initialPresent={false} requireVenue={requireVenue} onPresent={handlePresent} />
            )}
          </div>
        ) : (
          <>
            {seatPlan && (
              <div className="mt-6 text-center">
                <MySeat
                  key={guest.groupKey}
                  plan={seatPlan}
                  directionsHref="/share/seat"
                  justCheckedIn={justCheckedIn}
                  visitKey={guest.groupKey}
                  className="btn-primary min-h-12 px-8 text-sm"
                />
              </div>
            )}
            <MomentsBoard key={guest.groupKey} ownKey={guest.groupKey} initialMoments={moments} />
          </>
        )}
      </div>
    </main>
  );
}
