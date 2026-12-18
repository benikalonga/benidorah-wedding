import { guestDisplayName } from './guestExport';

export const MIN_NAME_LENGTH = 3;
export const MAX_NAME_RESULTS = 8;

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Guests whose invitation name has every word typed, ignoring accents and case. */
export function searchGuestsByName<T extends { fullName: string; partnerName: string | null }>(guests: T[], query: string): T[] {
  const words = normalize(query).split(' ').filter(Boolean);
  if (words.join('').length < MIN_NAME_LENGTH) return [];
  return guests.filter((g) => {
    const name = ` ${normalize(guestDisplayName(g))}`;
    return words.every((w) => name.includes(` ${w}`));
  });
}
