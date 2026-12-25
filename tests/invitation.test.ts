import { describe, it, expect } from 'vitest';
import {
  buildInvitationUrl,
  buildInvitationMessage,
  buildInvitationWaLink,
  buildReminderMessage,
  buildReminderWaLink,
  buildThanksMessage,
  buildThanksWaLink,
} from '@/lib/invitation';

const guest = {
  fullName: 'Thandiwe Nkosi',
  partnerName: null,
  type: 'single' as const,
  phoneNumber: '+27821234567',
  userHashCode: 'AbC12xyz',
  inviteCode: '123456',
};

describe('Invitation link', () => {
  it('builds a /<hash>/<locale> URL', () => {
    expect(buildInvitationUrl('AbC12xyz', 'en')).toBe('http://localhost:3000/AbC12xyz/en');
    expect(buildInvitationUrl('AbC12xyz', 'fr')).toBe('http://localhost:3000/AbC12xyz/fr');
  });

  it('embeds the locale-tagged link in the message', () => {
    const message = buildInvitationMessage(guest, 'en');
    expect(message).toContain('http://localhost:3000/AbC12xyz/en');
    const messageFr = buildInvitationMessage(guest, 'fr');
    expect(messageFr).toContain('http://localhost:3000/AbC12xyz/fr');
  });

  it('includes the fallback invite code', () => {
    const message = buildInvitationMessage(guest, 'en');
    expect(message).toContain('123456');
  });

  it('greets a couple with both names', () => {
    const couple = { ...guest, type: 'couple' as const, partnerName: 'Sipho Dlamini' };
    const message = buildInvitationMessage(couple, 'en');
    expect(message).toContain('Couple Thandiwe Nkosi & Sipho Dlamini');
  });

  it('builds a wa.me link with digits-only phone and an encoded message', () => {
    const link = buildInvitationWaLink(guest, 'en');
    expect(link).toMatch(/^https:\/\/wa\.me\/27821234567\?text=/);
  });
});

describe('Reminder message', () => {
  it('carries the date, time, address and personal link', () => {
    for (const locale of ['en', 'fr'] as const) {
      const message = buildReminderMessage(guest, locale);
      expect(message).toContain(locale === 'en' ? '23 December 2026' : '23 décembre 2026');
      expect(message).toContain('14:00');
      expect(message).toContain('Suitability Gardens, 236 1st Rd');
      expect(message).toContain(`http://localhost:3000/AbC12xyz/${locale}`);
      expect(message).not.toMatch(/15 nov/i);
    }
  });

  it('counts down to the wedding day', () => {
    const on = (day: number, locale: 'en' | 'fr' = 'en') => buildReminderMessage(guest, locale, new Date(2026, 11, day, 23, 0));
    expect(on(14)).toContain('Only one week left!');
    expect(on(16, 'fr')).toContain("Plus qu'une semaine !");
    expect(on(20)).toContain('Only 3 days left!');
    expect(on(21, 'fr')).toContain('Plus que 2 jours !');
    expect(on(22)).toContain("It's tomorrow!");
    expect(on(23)).toContain('Today is the day!');
  });

  it('greets by time of day instead of "Dear"', () => {
    const morning = new Date(2026, 10, 10, 9, 0);
    const evening = new Date(2026, 10, 10, 19, 30);
    expect(buildReminderMessage(guest, 'en', morning)).toMatch(/^Good day Thandiwe Nkosi!/);
    expect(buildReminderMessage(guest, 'en', evening)).toMatch(/^Good evening Thandiwe Nkosi!/);
    expect(buildReminderMessage(guest, 'fr', morning)).toMatch(/^Bonjour Thandiwe Nkosi !/);
    expect(buildReminderMessage(guest, 'fr', evening)).toMatch(/^Bonsoir Thandiwe Nkosi !/);
  });

  it('builds a wa.me link', () => {
    expect(buildReminderWaLink(guest, 'fr')).toMatch(/^https:\/\/wa\.me\/27821234567\?text=/);
  });
});

describe('Thank-you message', () => {
  const christmas = new Date(2026, 11, 25, 9, 0);

  it('greets without a name, with a personal link to the photo page', () => {
    const en = buildThanksMessage(guest, 'en', christmas);
    const fr = buildThanksMessage(guest, 'fr', christmas);
    expect(en).toMatch(/^Good day!\n\nThank you/);
    expect(en + fr).not.toContain('Thandiwe');
    expect(en).toContain('Merry Christmas');
    expect(en).toMatch(/The Kalongas$/);
    expect(fr).toMatch(/^Bonjour !\n\nMerci/);
    expect(fr).toContain('Joyeux Noël');
    expect(fr).toMatch(/Les Kalonga$/);
    expect(en.match(/https?:\/\/\S+/g)).toEqual(['http://localhost:3000/AbC12xyz/share?lang=en']);
    expect(fr.match(/https?:\/\/\S+/g)).toEqual(['http://localhost:3000/AbC12xyz/share?lang=fr']);
  });

  it('builds a wa.me link', () => {
    expect(buildThanksWaLink(guest, 'en')).toMatch(/^https:\/\/wa\.me\/27821234567\?text=/);
  });
});
