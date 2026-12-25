'use client';

import Image from 'next/image';
import { useLocale } from '../LocaleProvider';

/** After the wedding, the top of /share: the couple's Christmas picture and their thanks. */
export default function ThanksHero({ name }: { name?: string }) {
  const { t } = useLocale();
  return (
    <div className="mx-auto max-w-2xl text-center">
      <Image
        src="/images/couple/christmas.jpg"
        alt={t('thanks.pictureAlt')}
        width={1200}
        height={800}
        priority
        sizes="(min-width: 700px) 672px, 100vw"
        className="h-auto w-full"
      />
      <h1 className="section-title mt-7 text-4xl text-onyx sm:text-5xl">
        {name ? t('thanks.titleName').replace('{name}', name) : t('thanks.title')}
      </h1>
      <p className="mx-auto mt-3 max-w-md text-base text-charcoal/80">{t('thanks.text')}</p>
      <p className="section-title mt-4 text-xl text-onyx">{t('thanks.signature')}</p>
    </div>
  );
}
