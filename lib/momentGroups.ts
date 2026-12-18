export interface SharedMoment {
  id: string;
  uploaderName: string;
  mediaUrl: string;
  thumbnailUrl: string | null;
  mediaType: 'image' | 'video';
  createdAt: string;
  groupKey: string;
  groupName: string;
  /** Last two digits of the guest's unique code, null once the guest is deleted. */
  codeHint: string | null;
}

export interface MomentGroup {
  key: string;
  name: string;
  codeHint: string | null;
  moments: SharedMoment[];
}

/** One group per guest: your own first, then whoever shared most recently. `moments` come newest first. */
export function groupMoments(moments: SharedMoment[], ownKey: string): MomentGroup[] {
  const groups = new Map<string, MomentGroup>();
  for (const m of moments) {
    const group = groups.get(m.groupKey);
    if (group) group.moments.push(m);
    else groups.set(m.groupKey, { key: m.groupKey, name: m.groupName, codeHint: m.codeHint, moments: [m] });
  }
  return [...groups.values()].sort((a, b) => Number(b.key === ownKey) - Number(a.key === ownKey));
}
