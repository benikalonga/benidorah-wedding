'use client';

import { useRouter } from 'next/navigation';
import LocaleToggle from '../LocaleToggle';
import CheckInButton from '../CheckInButton';
import { useLocale } from '../LocaleProvider';
import { useActivityLog } from '../ActivityLogProvider';
import type { SharedMoment } from '@/lib/momentGroups';
import FindInvitation from './FindInvitation';
import MomentsBoard from './MomentsBoard';

export interface ShareGuest {
  name: string;
  groupKey: string;
  present: boolean;
}

/** Three steps, decided by the server: who are you → are you here → share. */
export default function SharePage({ guest, moments }: { guest: ShareGuest | null; moments: SharedMoment[] }) {
  const { t } = useLocale();
  const { logAction } = useActivityLog();
  const router = useRouter();

  async function handleSwitchGuest() {
    logAction('share_switch_guest');
    await fetch('/api/share/session', { method: 'DELETE' }).catch(() => null);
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

        {!guest ? (
          <FindInvitation onFound={() => router.refresh()} />
        ) : !guest.present ? (
          <div className="hairline-gold mx-auto mt-10 flex max-w-md flex-col items-center gap-6 p-8 text-center">
            <p className="text-sm text-charcoal/70">{t('share.checkInFirst')}</p>
            <CheckInButton initialPresent={false} onPresent={() => router.refresh()} />
          </div>
        ) : (
          <MomentsBoard key={guest.groupKey} ownKey={guest.groupKey} initialMoments={moments} />
        )}
      </div>
    </main>
  );
}
