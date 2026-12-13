// Bulk SMS from the admin Invited/RSVPs page — the parts shared by the
// browser (preview, counts) and the server (lib/africasTalking.ts).

import { SITE_COPY } from './content';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://benidorah.com';

export const SMS_MAX_LENGTH = 1000;

/**
 * Starting text for the Send SMS popup, editable before sending. Plain
 * characters only: one accent or emoji outside the GSM alphabet cuts an
 * SMS from 160 to 70 characters, which more than doubles the cost.
 */
export function defaultWeddingSms(): string {
  return (
    `Dear family and friends, warm greetings from Beni & Dorah! ` +
    `A reminder that our wedding is on Wednesday 23 December 2026 at ${SITE_COPY.ceremony.time}, ` +
    `at ${SITE_COPY.venueName}, ${SITE_COPY.address}. ` +
    `All the details: ${SITE_URL} We can't wait to celebrate with you!`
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

/** How many SMS one person's copy is billed as. */
export function smsParts(message: string): number {
  if (!message) return 0;
  const gsm = GSM_BASIC.test(message);
  // Extended characters take two slots each in the GSM alphabet.
  const length = gsm ? message.length + (message.match(GSM_EXTENDED)?.length ?? 0) : message.length;
  const [single, multi] = gsm ? [160, 153] : [70, 67];
  return length <= single ? 1 : Math.ceil(length / multi);
}
