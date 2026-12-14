// Bulk WhatsApp from the admin Invited/RSVPs page — the parts shared by the
// browser and the server (lib/africasTalking.ts). The one-guest-at-a-time
// wa.me buttons live in lib/invitation.ts and are unrelated.

import { SITE_COPY } from './content';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://benidorah.com';

/** WhatsApp's own limit for a text message. */
export const WHATSAPP_MAX_LENGTH = 4096;

/** Starting text for the Send WhatsApp popup, editable before sending. */
export function defaultWeddingWhatsApp(): string {
  const contacts = SITE_COPY.contacts.filter((c) => c.phone).map((c) => `${c.name}: ${c.phone}`);
  return [
    'Dear family and friends,',
    'Warm greetings from Beni & Dorah! Our big day is almost here, and we are so happy to be sharing it with you.',
    'Date: Wednesday 23 December 2026\n' +
      `${SITE_COPY.ceremony.label.en}: ${SITE_COPY.ceremony.time}\n` +
      `${SITE_COPY.party.label.en}: ${SITE_COPY.party.time}`,
    `Venue: ${SITE_COPY.venueName}\n${SITE_COPY.address}\nDirections: ${SITE_COPY.mapsDirectionsUrl}`,
    `Dress code: ${SITE_COPY.dressCode.title.en}. Gentlemen in formal dark attire, ladies in gowns in royal hues.`,
    `All the details are on our website: ${SITE_URL}`,
    ...(contacts.length ? [`Any questions? Please contact:\n${contacts.join('\n')}`] : []),
    "We can't wait to celebrate with you!\nBeni & Dorah",
  ].join('\n\n');
}
