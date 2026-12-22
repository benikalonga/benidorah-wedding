import type { Metadata } from 'next';
import { LocaleProvider } from '@/components/LocaleProvider';
import { ActivityLogProvider } from '@/components/ActivityLogProvider';
import ProgrammeSheet from '@/components/programme/ProgrammeSheet';

type Props = { searchParams: { lang?: string } };

/** The link preview shows the programme itself, in the language of the link. */
export function generateMetadata({ searchParams }: Props): Metadata {
  const fr = searchParams.lang === 'fr';
  const title = 'Programme — Beni & Dorah';
  const description = fr
    ? 'Le programme de notre mariage, le 23 décembre 2026 à Suitability Gardens, De Deur.'
    : 'The programme of our wedding day, 23 December 2026 at Suitability Gardens, De Deur.';
  const image = `/images/og/programme-${fr ? 'fr' : 'en'}.jpg`;
  return {
    title,
    description,
    openGraph: { title, description, type: 'website', images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}

/** Public page with the order of the day, laid out to print on one A4 sheet. `?lang=fr` opens it in French. */
export default function Page({ searchParams }: Props) {
  const { lang } = searchParams;
  return (
    <LocaleProvider initialLocale={lang === 'fr' || lang === 'en' ? lang : undefined}>
      <ActivityLogProvider guestId={null}>
        <ProgrammeSheet />
      </ActivityLogProvider>
    </LocaleProvider>
  );
}
