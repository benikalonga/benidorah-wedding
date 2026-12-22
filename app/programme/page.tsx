import type { Metadata } from 'next';
import { LocaleProvider } from '@/components/LocaleProvider';
import { ActivityLogProvider } from '@/components/ActivityLogProvider';
import ProgrammeSheet from '@/components/programme/ProgrammeSheet';

export const metadata: Metadata = { title: 'Programme — Beni & Dorah' };

/** Public page with the order of the day, laid out to print on one A4 sheet. `?lang=fr` opens it in French. */
export default function Page({ searchParams }: { searchParams: { lang?: string } }) {
  const { lang } = searchParams;
  return (
    <LocaleProvider initialLocale={lang === 'fr' || lang === 'en' ? lang : undefined}>
      <ActivityLogProvider guestId={null}>
        <ProgrammeSheet />
      </ActivityLogProvider>
    </LocaleProvider>
  );
}
