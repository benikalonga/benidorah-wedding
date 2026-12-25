'use client';

import type { ReactNode } from 'react';
import { useLocale } from './LocaleProvider';
import { useActivityLog } from './ActivityLogProvider';

export type GuestMenuItem = 'seat' | 'photos' | 'gallery';

const ICONS: Record<GuestMenuItem, ReactNode> = {
  seat: (
    <>
      <path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </>
  ),
  photos: (
    <>
      <path d="M4 7.5h3.2L9 5h6l1.8 2.5H20a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1Z" />
      <circle cx="12" cy="13" r="3.5" />
    </>
  ),
  gallery: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="1" />
      <path d="m4 18 5.5-5 3.5 3 3-2.5 4 3.5" />
    </>
  ),
};

const LABELS: Record<GuestMenuItem, string> = {
  seat: 'guide.mySeat',
  photos: 'guide.sharePhotos',
  gallery: 'guide.allPhotos',
};

/**
 * What a checked-in guest (after the wedding, any guest) can do, at the bottom of every page they can reach,
 * so there is always a way on. Pages keep `pb-28` free for it, or use it `inline`.
 */
export default function GuestMenu({
  seatHref,
  shareHref,
  active,
  inline = false,
}: {
  /** Left out after the wedding. */
  seatHref?: string;
  /** The page with the photo picker (#photos) and everyone's photos (#gallery); empty when already on it. */
  shareHref: string;
  active?: GuestMenuItem;
  /** Part of the page's own layout instead of floating over it. */
  inline?: boolean;
}) {
  const { t } = useLocale();
  const { logAction } = useActivityLog();
  const links: [GuestMenuItem, string][] = [
    ...(seatHref ? ([['seat', seatHref]] as [GuestMenuItem, string][]) : []),
    ['photos', `${shareHref}#photos`],
    ['gallery', `${shareHref}#gallery`],
  ];

  return (
    <nav
      aria-label={t('guide.menuAria')}
      className={`border-t border-ivory/20 bg-onyx pb-[env(safe-area-inset-bottom)] text-ivory ${inline ? '' : 'fixed inset-x-0 bottom-0 z-40'}`}
    >
      <ul className={`mx-auto grid max-w-xl ${seatHref ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {links.map(([item, href]) => (
          <li key={item}>
            <a
              href={href}
              aria-current={active === item ? 'page' : undefined}
              onClick={() => logAction('guest_menu', { to: item })}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 border-t-2 text-sm font-semibold ${
                active === item ? 'border-champagne-gold-light text-champagne-gold-light' : 'border-transparent hover:text-champagne-gold-light'
              }`}
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                {ICONS[item]}
              </svg>
              {t(LABELS[item])}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
