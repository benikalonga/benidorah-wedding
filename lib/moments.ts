// Server-only: moments as they may be shown publicly.

import type { Guest, Moment, Prisma } from '@prisma/client';
import { prisma } from './db';
import { guestDisplayName } from './guestExport';
import { guestGroupKey } from './shareSession';
import { groupMoments, type SharedMoment } from './momentGroups';

type GuestName = Pick<Guest, 'id' | 'fullName' | 'partnerName' | 'inviteCode'>;

/** Not hidden by an admin (on its own or with its guest), nor deleted by its guest. */
export const PUBLIC_MOMENT = {
  visible: true,
  deletedByGuestAt: null,
  OR: [{ guestId: null }, { guest: { momentsHidden: false } }],
} satisfies Prisma.MomentWhereInput;

/**
 * Leaves out the guest id and the full code: either one is enough to open or
 * answer that guest's invitation. The last two digits tell namesakes apart.
 */
export function toPublicMoment(moment: Moment, guest: GuestName | null): SharedMoment {
  return {
    id: moment.id,
    uploaderName: moment.uploaderName,
    mediaUrl: moment.mediaUrl,
    thumbnailUrl: moment.thumbnailUrl,
    mediaType: moment.mediaType,
    createdAt: moment.createdAt.toISOString(),
    groupKey: guest ? guestGroupKey(guest.id) : `name:${moment.uploaderName}`,
    groupName: guest ? guestDisplayName(guest) : moment.uploaderName,
    codeHint: guest ? guest.inviteCode.slice(-2) : null,
  };
}

export async function getSharedMoments(): Promise<SharedMoment[]> {
  const moments = await prisma.moment.findMany({
    where: PUBLIC_MOMENT,
    orderBy: { createdAt: 'desc' },
    include: { guest: { select: { id: true, fullName: true, partnerName: true, inviteCode: true } } },
    take: 5000,
  });
  return moments.map(({ guest, ...moment }) => toPublicMoment(moment, guest));
}

/** Everything from the `count` guests who shared most recently, newest first. */
export async function getLatestMomentGroups(count: number): Promise<{ moments: SharedMoment[]; hasMore: boolean }> {
  const groups = groupMoments(await getSharedMoments());
  return { moments: groups.slice(0, count).flatMap((g) => g.moments), hasMore: groups.length > count };
}
