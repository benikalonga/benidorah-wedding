'use client';

import { useLocale } from '@/components/LocaleProvider';
import LocaleToggle from '@/components/LocaleToggle';
import { SITE_COPY } from '@/lib/content';
import { PROGRAMME, PROGRAMME_COPY, programmeTime } from '@/lib/programme';

// One A4 sheet, edge to edge, with its colours.
const PRINT_CSS = `
@page { size: A4 portrait; margin: 0; }
@media print {
  html, body { background: #F5F2EA; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}`;

/** An A4 sheet from tablet width up and on paper; on a phone the same content stacks. */
export default function ProgrammeSheet() {
  const { locale } = useLocale();
  const copy = PROGRAMME_COPY[locale];

  return (
    <main className="flex min-h-screen flex-col items-center bg-cream sm:gap-6 sm:py-8 print:block print:min-h-0 print:p-0">
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />

      <div className="flex w-full justify-end bg-ivory px-6 pt-5 sm:w-[210mm] sm:bg-transparent sm:p-0 print:hidden">
        <LocaleToggle />
      </div>

      <article className="flex w-full flex-col overflow-hidden bg-ivory text-onyx sm:h-[297mm] sm:w-[210mm] sm:shadow-lg print:h-[296.5mm] print:w-[210mm] print:shadow-none">
        <header className="flex items-stretch justify-between gap-5 px-6 pt-6 sm:shrink-0 sm:px-[16mm] sm:pt-[16mm]">
          <div className="flex flex-1 flex-col justify-between gap-5">
            <p className="font-display text-2xl font-medium leading-none text-[#8F6F2B] sm:text-[30px]">{copy.title}</p>
            <h1 className="font-display text-5xl font-semibold leading-[0.95] tracking-[-0.02em] sm:text-[80px]">
              Beni <span className="text-champagne-gold">&amp;</span>
              <br />
              Dorah
            </h1>
            <p className="text-[13px] leading-relaxed text-charcoal sm:text-[15px]">
              <span className="font-semibold text-onyx">{copy.date}</span>
              <br />
              {SITE_COPY.venueName}, De Deur
            </p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- printed: it must be loaded, at full size */}
          <img
            src="/images/couple/programme.jpg"
            alt="Beni & Dorah"
            className="aspect-[5/6] w-[34vw] self-start object-cover sm:w-[60mm]"
          />
        </header>

        <p className="px-6 pt-8 font-display text-[1.3rem] font-medium leading-[1.5] sm:px-[16mm] sm:pt-[11mm] sm:text-[20px]">
          {copy.welcome}
        </p>

        <ol className="mt-8 flex flex-1 flex-col px-6 sm:mt-[9mm] sm:justify-between sm:px-[16mm]">
          {PROGRAMME.map((moment) => (
            <li
              key={moment.title.en}
              className={`flex flex-col gap-x-6 gap-y-0.5 border-t border-onyx/15 py-3 sm:grid sm:flex-1 sm:grid-cols-[44mm_1fr] sm:items-center sm:py-0 ${
                moment.main ? 'text-royal-blue' : ''
              }`}
            >
              <span className={`tabular-nums ${moment.main ? 'text-[17px] font-bold' : 'text-[15px] font-semibold text-charcoal'}`}>
                {programmeTime(moment.from, locale)}
                {moment.to && ` – ${programmeTime(moment.to, locale)}`}
              </span>
              <span className={`text-balance font-display leading-tight ${moment.main ? 'text-[1.75rem] font-semibold' : 'text-[1.25rem] font-medium'}`}>
                {moment.title[locale]}
              </span>
            </li>
          ))}
        </ol>

        <p className="border-t border-onyx/15 px-6 py-8 font-display text-lg font-medium sm:mx-[16mm] sm:px-0 sm:py-[6mm]">
          {copy.closing} <span className="font-semibold">Beni &amp; Dorah</span>
        </p>
        {/* The chequered floor of the photo shoot. */}
        <div aria-hidden className="h-6 shrink-0 bg-[repeating-conic-gradient(#111014_0_25%,#F5F2EA_0_50%)] bg-[length:24px_24px]" />
      </article>

      <div className="px-6 py-8 sm:py-0 print:hidden">
        <button type="button" onClick={() => window.print()} className="btn-gold px-8 py-4 text-sm">
          {copy.print}
        </button>
      </div>
    </main>
  );
}
