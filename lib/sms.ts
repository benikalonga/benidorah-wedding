// Bulk SMS from the admin Invited/RSVPs page — the parts shared by the
// browser (preview, counts) and the server (lib/africasTalking.ts).

import { SITE_COPY } from './content';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://benidorah.com';

/** Starting text for the Send SMS popup, editable before sending. Must fit in one SMS. */
export function defaultWeddingSms(): string {
  return (
    `Warm greetings from Beni & Dorah! Our wedding: Wed 23 Dec 2026, ${SITE_COPY.ceremony.time}, ` +
    `${SITE_COPY.venueName}, 236 1st Rd, De Deur. Info: ${SITE_URL} See you there!`
  );
}

/**
 * International format ("+27821234567"), or null when the number can't be
 * texted — e.g. guests saved with only the "+27" prefix.
 */
export function normalizeSmsPhone(raw: string): string | null {
  const phone = raw
    .replace(/[^\d+]/g, '')
    .replace(/^00/, '+')
    // "+27 082…": the local 0 kept after the country code.
    .replace(/^\+270(\d{9})$/, '+27$1');
  return /^\+[1-9]\d{8,14}$/.test(phone) ? phone : null;
}

const GSM_BASIC = /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[\]~|€]*$/;
const GSM_EXTENDED = /[\^{}\\[\]~|€]/g;

/**
 * Characters used and allowed for a single SMS: 160, or only 70 as soon as
 * one character (some accents, any emoji) is outside the GSM alphabet.
 */
export function smsLength(message: string): { used: number; limit: number } {
  if (!GSM_BASIC.test(message)) return { used: message.length, limit: 70 };
  // Extended characters take two slots each in the GSM alphabet.
  return { used: message.length + (message.match(GSM_EXTENDED)?.length ?? 0), limit: 160 };
}

export function fitsOneSms(message: string): boolean {
  const { used, limit } = smsLength(message);
  return used <= limit;
}

/** Phones type curly quotes and long dashes by default, which would cut the limit to 70. */
export function plainPunctuation(message: string): string {
  return message
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u00A0\u202F]/g, ' ');
}
