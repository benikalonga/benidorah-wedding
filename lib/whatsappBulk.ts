// Bulk WhatsApp from the admin Invited/RSVPs page — the parts shared by the
// browser and the server (lib/africasTalking.ts). The one-guest-at-a-time
// wa.me buttons live in lib/invitation.ts and are unrelated.

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://benidorah.com';

/** WhatsApp's own limit for a text message. */
export const WHATSAPP_MAX_LENGTH = 4096;

/** Starting text for the Send WhatsApp popup, editable before sending. */
export function defaultWeddingWhatsApp(): string {
  return [
    'Dear family and friends,',
    'Thank you from the bottom of our hearts for celebrating our wedding with us. Your presence, your prayers and your joy made the day unforgettable. We wish you and your loved ones a Merry Christmas, full of peace, love and blessings.',
    `We would love to see the day through your eyes. Please share your photos and videos of the wedding day with us here:\n${SITE_URL}/share?lang=en`,
    "With all our love,\nThe Kalongas",
  ].join('\n\n');
}
