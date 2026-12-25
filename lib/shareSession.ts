// Server-only: who is using the QR-code "Share a Moment" page (/share).
//
// Guests get here with their code OR just their name, which proves far less
// than a personal link — so this session only allows checking in and sharing
// moments, and never reveals the guest's id, code or personal link. Tokens
// are encrypted rather than signed because the guest id alone is enough to
// answer an RSVP (app/api/rsvp).

import { createHash, createHmac } from 'crypto';
import { EncryptJWT, jwtDecrypt } from 'jose';
import { cookies } from 'next/headers';
import { prisma } from './db';

const SECRET = process.env.JWT_SECRET || 'dev-only-insecure-secret';
const KEY = createHash('sha256').update(`share:${SECRET}`).digest();

const COOKIE_NAME = 'benidorah_share';
// Guests find their invitation once, then come back for a year without being asked again.
const SESSION_DAYS = 365;

/** `pick` is a search result, good for a few minutes; `session` is the cookie. */
type Purpose = 'pick' | 'session';

export async function createShareToken(guestId: string, purpose: Purpose): Promise<string> {
  return new EncryptJWT({ purpose })
    .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
    .setSubject(guestId)
    .setExpirationTime(purpose === 'pick' ? '15m' : `${SESSION_DAYS}d`)
    .encrypt(KEY);
}

export async function readShareToken(token: string, purpose: Purpose): Promise<string | null> {
  try {
    const { payload } = await jwtDecrypt(token, KEY);
    return payload.purpose === purpose && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}

export async function startShareSession(guestId: string): Promise<void> {
  cookies().set(COOKIE_NAME, await createShareToken(guestId, 'session'), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export function endShareSession(): void {
  cookies().delete(COOKIE_NAME);
}

export async function getShareGuest() {
  const token = cookies().get(COOKIE_NAME)?.value;
  const guestId = token ? await readShareToken(token, 'session') : null;
  return guestId ? prisma.guest.findUnique({ where: { id: guestId } }) : null;
}

/** Stable public stand-in for a guest id, to group moments by. */
export function guestGroupKey(guestId: string): string {
  return createHmac('sha256', KEY).update(guestId).digest('base64url').slice(0, 16);
}
