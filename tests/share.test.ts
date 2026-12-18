import { describe, expect, it } from 'vitest';
import { searchGuestsByName } from '@/lib/guestSearch';
import { groupMoments, type SharedMoment } from '@/lib/momentGroups';
import { toPublicMoment } from '@/lib/moments';
import { createShareToken, readShareToken } from '@/lib/shareSession';
import { jpegToPdf } from '@/lib/jpegPdf';

const guests = [
  { fullName: 'Thandiwe Nkosi', partnerName: 'Sipho Dlamini' },
  { fullName: 'Hélène Mbuyi', partnerName: null },
];
const names = (q: string) => searchGuestsByName(guests, q).map((g) => g.fullName);

describe('QR page: finding an invitation', () => {
  it('matches word starts, ignoring accents, case and order', () => {
    expect(names('helene')).toEqual(['Hélène Mbuyi']);
    expect(names('NKOSI thandi')).toEqual(['Thandiwe Nkosi']);
    expect(names('sipho')).toEqual(['Thandiwe Nkosi']);
    expect(names('diwe')).toEqual([]);
  });

  it('needs 3 letters, so the guest list cannot be browsed', () => {
    expect(names('')).toEqual([]);
    expect(names('he')).toEqual([]);
    expect(names('%%%')).toEqual([]);
  });
});

describe('QR page: session tokens', () => {
  it('hide the guest id and only work for their own purpose', async () => {
    const token = await createShareToken('guest-1', 'pick');
    expect(await readShareToken(token, 'pick')).toBe('guest-1');
    expect(await readShareToken(token, 'session')).toBeNull();
    expect(await readShareToken(`${token}x`, 'pick')).toBeNull();
    const decoded = token.split('.').map((p) => Buffer.from(p, 'base64url').toString('latin1')).join('');
    expect(decoded).not.toContain('guest-1');
  });
});

describe('QR page: grouped moments', () => {
  const guest = (id: string, inviteCode: string) => ({ id, fullName: 'Grace', partnerName: null, inviteCode });
  const moment = (id: string, owner: ReturnType<typeof guest>): SharedMoment =>
    toPublicMoment(
      { id, guestId: owner.id, uploaderName: 'x', mediaUrl: '/m.jpg', thumbnailUrl: null, mediaType: 'image', visible: true, deletedByGuestAt: null, createdAt: new Date(0) },
      owner,
    );
  const a = guest('id-a', '123456');
  const b = guest('id-b', '654321');

  it('never exposes the guest id or the full code', () => {
    const json = JSON.stringify(moment('1', a));
    expect(json).not.toContain('id-a');
    expect(json).not.toContain('123456');
    expect(moment('1', a).codeHint).toBe('56');
  });

  it('keeps namesakes apart, with your own group first', () => {
    const list = [moment('3', a), moment('2', b), moment('1', a)];
    const groups = groupMoments(list, list[1].groupKey);
    expect(groups.map((g) => [g.codeHint, g.moments.map((m) => m.id)])).toEqual([
      ['21', ['2']],
      ['56', ['3', '1']],
    ]);
  });
});

describe('QR poster PDF', () => {
  it('is one portrait 3:4 page with correct object offsets', () => {
    const pdf = Buffer.from(jpegToPdf(new Uint8Array([255, 216, 255, 217]), { width: 30, height: 40 }, { width: 9, height: 12 }));
    const text = pdf.toString('latin1');
    expect(text).toContain('/MediaBox [0 0 648 864]');
    const offsets = [...text.matchAll(/^(\d{10}) 00000 n /gm)].map((m) => Number(m[1]));
    expect(offsets).toHaveLength(5);
    offsets.forEach((o, i) => expect(text.slice(o)).toMatch(new RegExp(`^${i + 1} 0 obj`)));
    expect(text.slice(Number(text.match(/startxref\n(\d+)/)![1]))).toMatch(/^xref/);
  });
});
