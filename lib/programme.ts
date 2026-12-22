// The order of the wedding day, shown and printed on /programme.

import type { Locale } from './i18n';

interface Moment {
  from: string;
  to?: string;
  title: Record<Locale, string>;
  /** The moments guests must not miss stand out. */
  main?: boolean;
}

export const PROGRAMME: Moment[] = [
  { from: '12:00', to: '14:00', title: { en: 'Arrival of guests', fr: 'Arrivée des invités' } },
  { from: '14:00', title: { en: 'Arrival of the Apostle', fr: 'Arrivée de l’Apôtre' } },
  { from: '14:00', title: { en: 'Matrimonial Ceremony', fr: 'Cérémonie Matrimoniale' }, main: true },
  { from: '15:00', title: { en: 'End of the ceremony', fr: 'Fin de la cérémonie' } },
  { from: '15:00', to: '17:00', title: { en: 'Cocktail, pictures and refreshments', fr: 'Cocktail, photos et rafraîchissements' } },
  { from: '17:00', to: '18:00', title: { en: 'Arrival of other guests for the evening, and seating', fr: 'Arrivée des autres invités pour la soirée et installation' } },
  { from: '18:00', to: '22:00', title: { en: 'Evening Celebration', fr: 'Soirée de Célébration' }, main: true },
  { from: '22:00', title: { en: 'End of the celebration and closing', fr: 'Fin de la célébration et clôture' } },
];

export const PROGRAMME_COPY = {
  en: {
    title: 'Programme',
    date: 'Wednesday, 23 December 2026',
    welcome: 'Thank you for sharing this day with us. Your love makes it complete.',
    closing: 'With all our love,',
    print: 'Print or save as PDF',
  },
  fr: {
    title: 'Programme',
    date: 'Mercredi 23 décembre 2026',
    welcome: 'Merci de partager cette journée avec nous. Votre amour la rend parfaite.',
    closing: 'Avec tout notre amour,',
    print: 'Imprimer ou enregistrer en PDF',
  },
} satisfies Record<Locale, Record<string, string>>;

/** "14:00" in English, "14h00" in French. */
export const programmeTime = (time: string, locale: Locale) => (locale === 'fr' ? time.replace(':', 'h') : time);
