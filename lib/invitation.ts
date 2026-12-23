// Invitation WhatsApp message builder for the admin Guests page's "Send
// Invitation" button and the Invited/RSVPs page's "Resend", "Reminder"
// and "Send Programme" buttons.
//
// This deliberately does NOT go through the WhatsApp Cloud API (see the
// removed lib/whatsapp.ts) — it builds a plain wa.me "click to chat" link
// (https://wa.me/<phone>?text=...), which just pre-fills the message in
// WhatsApp for whoever opens it to review and hit Send themselves. That
// sidesteps the Cloud API's business-initiated-message/template
// requirement entirely, since it's not an automated send — it's you,
// personally, sending a normal message. The trade-off: a wa.me link can
// only pre-fill text, not attach media, so the hero video (if wanted) has
// to be attached by hand in the chat before hitting send.

import { SITE_COPY } from "./content";
import type { Locale } from "./i18n";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://benidorah.com";

export interface InvitationGuest {
  fullName: string;
  partnerName?: string | null;
  type: "single" | "couple";
  phoneNumber: string;
  userHashCode: string;
  inviteCode: string;
}

function greetingName(guest: InvitationGuest): string {
  if (guest.type !== "couple") return guest.fullName;
  return guest.partnerName
    ? `Couple ${guest.fullName} & ${guest.partnerName}`
    : `Couple ${guest.fullName}`;
}

// No emojis here — some come through as unreadable/mojibake once run
// through wa.me's URL-encoded text parameter (varies by device/OS font
// support), so plain text is the safe choice for this specific channel.
const WEDDING_DATE_LABEL: Record<Locale, string> = {
  en: "23 December 2026",
  fr: "23 décembre 2026",
};
const RSVP_DEADLINE_LABEL: Record<Locale, string> = {
  en: "15 November 2026",
  fr: "15 novembre 2026",
};

const MESSAGE_BUILDERS: Record<
  Locale,
  (
    name: string,
    link: string,
    type: "single" | "couple",
    code: string,
  ) => string
> = {
  en: (name, link, type, code) =>
    `Dear ${name}!\n\n` +
    `We are delighted to formally invite you to celebrate the wedding of Beni & Dorah.\n\n` +
    `Join us on the ${WEDDING_DATE_LABEL.en} at ${SITE_COPY.ceremony.time}, at ${SITE_COPY.venueName}.\n\n` +
    `Please RSVP and find all the details here: ${link}\n\n` +
    `Or enter your unique code: ${code} on the website ${SITE_URL}\n\n` +
    `We'd be grateful for your response before the ${RSVP_DEADLINE_LABEL.en}. We can't wait to celebrate with you!`,
  fr: (name, link, type, code) =>
    `Cher` +
    (type === "single" ? "(e) " : " ") +
    `${name} !\n\n` +
    `Nous avons le plaisir de vous inviter officiellement à célébrer le mariage de Beni & Dorah.\n\n` +
    `Rejoignez-nous le ${WEDDING_DATE_LABEL.fr} à ${SITE_COPY.ceremony.time}, à ${SITE_COPY.venueName}.\n\n` +
    `Merci de confirmer votre présence et de retrouver tous les détails ici : ${link}\n\n` +
    `Ou entrez votre code unique : ${code} en allant sur le site ${SITE_URL}\n\n` +
    `Vous trouverez ci-joint la lettre de confirmation, utile pour votre demande de visa.\n\n` +
    `Nous vous serions reconnaissants de répondre avant le ${RSVP_DEADLINE_LABEL.fr}. Nous avons hâte de célébrer avec vous !`,
};

// "One week left" while that's about right, then the real number of days, so
// the reminder stays true whichever day it is sent.
const WEDDING_DAY_UTC = Date.UTC(2026, 11, 23);

function countdown(locale: Locale, now: Date): string {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((WEDDING_DAY_UTC - today) / 86_400_000);
  if (days > 5) return { en: "Only one week left!", fr: "Plus qu'une semaine !" }[locale];
  if (days > 1) return { en: `Only ${days} days left!`, fr: `Plus que ${days} jours !` }[locale];
  if (days === 1) return { en: "It's tomorrow!", fr: "C'est demain !" }[locale];
  return { en: "Today is the day!", fr: "C'est le grand jour !" }[locale];
}

// Time-of-day greeting instead of "Dear" — evening from 18:00, by the
// clock of whoever clicks "Reminder" (the message is built in their browser).
const EVENING_FROM_HOUR = 18;
const REMINDER_GREETING: Record<Locale, { day: string; evening: string }> = {
  en: { day: "Good day", evening: "Good evening" },
  fr: { day: "Bonjour", evening: "Bonsoir" },
};

function reminderGreeting(locale: Locale, now: Date): string {
  const { day, evening } = REMINDER_GREETING[locale];
  return now.getHours() >= EVENING_FROM_HOUR ? evening : day;
}

const REMINDER_BUILDERS: Record<
  Locale,
  (greeting: string, name: string, link: string, countdown: string) => string
> = {
  en: (greeting, name, link, countdown) =>
    `${greeting} ${name}!\n\n` +
    `${countdown} Our big day is almost here, and we can't wait to celebrate it with you!\n\n` +
    `Date: Wednesday ${WEDDING_DATE_LABEL.en}\n` +
    `Time: ${SITE_COPY.ceremony.time}\n` +
    `Venue: ${SITE_COPY.venueName}, ${SITE_COPY.address}\n\n` +
    `Here is your personal link, with all the details: ${link}\n\n` +
    `Having you with us will make this day even more special. See you very soon!\n\n` +
    `With all our love,\nBeni & Dorah`,
  fr: (greeting, name, link, countdown) =>
    `${greeting} ${name} !\n\n` +
    `${countdown} Notre grand jour approche, et nous avons hâte de le célébrer avec vous !\n\n` +
    `Date : mercredi ${WEDDING_DATE_LABEL.fr}\n` +
    `Heure : ${SITE_COPY.ceremony.time}\n` +
    `Lieu : ${SITE_COPY.venueName}, ${SITE_COPY.address}\n\n` +
    `Voici votre lien personnel, avec tous les détails : ${link}\n\n` +
    `Votre présence rendra cette journée encore plus belle. À très bientôt !\n\n` +
    `Avec tout notre amour,\nBeni & Dorah`,
};

// A wa.me link can't attach a file, so the PDF goes in as a link that opens it.
// The page comes first: WhatsApp previews the first link in a message.
const PROGRAMME_BUILDERS: Record<
  Locale,
  (greeting: string, name: string, countdown: string, page: string, pdf: string) => string
> = {
  en: (greeting, name, countdown, page, pdf) =>
    `${greeting} ${name}!\n\n` +
    `${countdown} Here is the programme of our wedding.\n\n` +
    `View it online: ${page}\n\n` +
    `Open the PDF: ${pdf}\n\n` +
    `With all our love,\nBeni & Dorah`,
  fr: (greeting, name, countdown, page, pdf) =>
    `${greeting} ${name} !\n\n` +
    `${countdown} Voici le programme de notre mariage.\n\n` +
    `Le voir en ligne : ${page}\n\n` +
    `Ouvrir le PDF : ${pdf}\n\n` +
    `Avec tout notre amour,\nBeni & Dorah`,
};

/**
 * The guest's personal link, carrying the language the invite was sent in
 * so the site opens in that language by default — `/<hash>/<locale>`.
 */
export function buildInvitationUrl(
  userHashCode: string,
  locale: Locale,
): string {
  return `${SITE_URL}/${userHashCode}/${locale}`;
}

export function buildInvitationMessage(
  guest: InvitationGuest,
  locale: Locale,
): string {
  const link = buildInvitationUrl(guest.userHashCode, locale);
  return MESSAGE_BUILDERS[locale](
    greetingName(guest),
    link,
    guest.type,
    guest.inviteCode,
  );
}

export function buildReminderMessage(
  guest: InvitationGuest,
  locale: Locale,
  now: Date = new Date(),
): string {
  return REMINDER_BUILDERS[locale](
    reminderGreeting(locale, now),
    greetingName(guest),
    buildInvitationUrl(guest.userHashCode, locale),
    countdown(locale, now),
  );
}

export function buildProgrammeMessage(
  guest: InvitationGuest,
  locale: Locale,
  now: Date = new Date(),
): string {
  return PROGRAMME_BUILDERS[locale](
    reminderGreeting(locale, now),
    greetingName(guest),
    countdown(locale, now),
    `${SITE_URL}/programme?lang=${locale}`,
    `${SITE_URL}/files/beni-dorah-programme-${locale}.pdf`,
  );
}

// wa.me expects digits only — country code first, no "+", spaces, or dashes.
function buildWaLink(phoneNumber: string, message: string): string {
  const digits = phoneNumber.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildInvitationWaLink(
  guest: InvitationGuest,
  locale: Locale,
): string {
  return buildWaLink(guest.phoneNumber, buildInvitationMessage(guest, locale));
}

export function buildReminderWaLink(
  guest: InvitationGuest,
  locale: Locale,
): string {
  return buildWaLink(guest.phoneNumber, buildReminderMessage(guest, locale));
}

export function buildProgrammeWaLink(
  guest: InvitationGuest,
  locale: Locale,
): string {
  return buildWaLink(guest.phoneNumber, buildProgrammeMessage(guest, locale));
}
