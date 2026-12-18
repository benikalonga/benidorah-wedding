'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import PageHeader from '@/components/admin/ui/PageHeader';
import Button from '@/components/admin/ui/Button';
import Badge, { type Tone } from '@/components/admin/ui/Badge';
import Card from '@/components/admin/ui/Card';
import EmptyState from '@/components/admin/ui/EmptyState';
import Skeleton from '@/components/admin/ui/Skeleton';
import { useConfirm } from '@/components/admin/ui/ConfirmDialog';
import { IconEye, IconEyeOff, IconImage, IconTrash } from '@/components/admin/ui/icons';
import { guestDisplayName } from '@/lib/guestExport';

interface MomentRow {
  id: string;
  uploaderName: string;
  mediaUrl: string;
  thumbnailUrl: string | null;
  mediaType: 'image' | 'video';
  visible: boolean;
  deletedByGuestAt: string | null;
  createdAt: string;
  /** Null once the guest is removed from the guest list. */
  guest: { id: string; fullName: string; partnerName: string | null; inviteCode: string; momentsHidden: boolean } | null;
}

interface Group {
  key: string;
  name: string;
  guest: MomentRow['guest'];
  moments: MomentRow[];
}

function groupByGuest(moments: MomentRow[]): Group[] {
  const groups = new Map<string, Group>();
  for (const m of moments) {
    const key = m.guest?.id ?? `name:${m.uploaderName}`;
    const group = groups.get(key);
    if (group) group.moments.push(m);
    else groups.set(key, { key, name: m.guest ? guestDisplayName(m.guest) : m.uploaderName, guest: m.guest, moments: [m] });
  }
  return [...groups.values()];
}

function status(m: MomentRow): { label: string; tone: Tone } {
  if (m.deletedByGuestAt) return { label: 'Deleted by guest', tone: 'red' };
  if (!m.visible) return { label: 'Hidden', tone: 'neutral' };
  if (m.guest?.momentsHidden) return { label: 'Hidden with guest', tone: 'neutral' };
  return { label: 'Visible', tone: 'green' };
}

export default function AdminMomentsPage() {
  const confirm = useConfirm();
  const [moments, setMoments] = useState<MomentRow[] | null>(null);
  const groups = useMemo(() => groupByGuest(moments ?? []), [moments]);

  async function load() {
    const data = await fetch('/api/admin/moments/list').then((r) => r.json());
    setMoments(data.moments || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function send(url: string, init: { method: string; body?: object }, done: string) {
    const res = await fetch(url, {
      method: init.method,
      headers: { 'Content-Type': 'application/json' },
      body: init.body && JSON.stringify(init.body),
    }).catch(() => null);
    if (res?.ok) toast.success(done);
    else toast.error('That didn’t work. Please try again.');
    await load();
  }

  function toggleMoment(m: MomentRow) {
    const show = !m.visible || !!m.deletedByGuestAt;
    const done = !show ? 'Hidden from guests' : m.guest?.momentsHidden ? 'Saved. It stays hidden until you show this guest’s moments' : 'Visible to guests';
    return send(`/api/admin/moments/${m.id}`, { method: 'PATCH', body: { visible: show } }, done);
  }

  async function toggleGroup({ name, guest }: Group) {
    if (!guest) return;
    const hidden = !guest.momentsHidden;
    if (hidden) {
      const ok = await confirm({
        title: `Hide everything from ${name}?`,
        description: 'Guests will no longer see their photos and videos, including any they share later. Nothing is deleted.',
        confirmLabel: 'Hide all',
      });
      if (!ok) return;
    }
    await send(
      `/api/admin/moments/group/${guest.id}`,
      { method: 'PATCH', body: { hidden } },
      hidden ? `Moments from ${name} are hidden` : `Moments from ${name} are shown again`,
    );
  }

  async function remove(id: string) {
    const ok = await confirm({
      title: 'Delete this moment?',
      description: 'This permanently removes the photo or video. This cannot be undone. To only stop guests seeing it, use Hide.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (ok) await send(`/api/admin/moments/${id}`, { method: 'DELETE' }, 'Moment deleted');
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Moments Moderation"
        subtitle="Hide one photo or video, or everything from one guest. What guests delete themselves is kept here and can be restored."
      />

      {moments === null ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="aspect-square w-full" />
          ))}
        </div>
      ) : moments.length === 0 ? (
        <EmptyState icon={<IconImage width={40} height={40} />} title="No moments uploaded yet" />
      ) : (
        groups.map((g) => (
          <section key={g.key} aria-label={g.name}>
            <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-onyx/10 pb-3">
              <h2 className="text-sm font-semibold text-onyx">{g.name}</h2>
              <span className="text-xs text-charcoal/60">
                {g.guest ? `Code ${g.guest.inviteCode}` : 'No longer on the guest list'} · {g.moments.length}{' '}
                {g.moments.length === 1 ? 'item' : 'items'}
              </span>
              {g.guest?.momentsHidden && <Badge>All hidden</Badge>}
              {g.guest && (
                <Button
                  size="sm"
                  className="ml-auto"
                  icon={g.guest.momentsHidden ? <IconEye width={14} height={14} /> : <IconEyeOff width={14} height={14} />}
                  onClick={() => toggleGroup(g)}
                >
                  {g.guest.momentsHidden ? 'Show all' : 'Hide all'}
                </Button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
              {g.moments.map((m) => {
                const { label, tone } = status(m);
                return (
                  <Card key={m.id} padded={false} className="overflow-hidden">
                    <div className="relative aspect-square w-full bg-cream">
                      <a href={m.mediaUrl} target="_blank" rel="noreferrer" aria-label="Open full size">
                        {m.mediaType === 'image' ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={m.thumbnailUrl ?? m.mediaUrl}
                            alt={m.uploaderName}
                            loading="lazy"
                            className={`h-full w-full object-cover ${label === 'Visible' ? '' : 'opacity-50'}`}
                          />
                        ) : (
                          <video
                            src={`${m.mediaUrl}#t=0.1`}
                            className={`h-full w-full object-cover ${label === 'Visible' ? '' : 'opacity-50'}`}
                            muted
                            playsInline
                            preload="metadata"
                          />
                        )}
                      </a>
                      <div className="pointer-events-none absolute left-2 top-2 rounded-full bg-white">
                        <Badge tone={tone}>{label}</Badge>
                      </div>
                    </div>
                    <div className="p-3">
                      <p className="truncate text-xs font-medium text-onyx">{m.uploaderName}</p>
                      <div className="mt-2 flex gap-2">
                        <Button variant="outline" size="sm" className="flex-1" onClick={() => toggleMoment(m)}>
                          {m.deletedByGuestAt ? 'Restore' : m.visible ? 'Hide' : 'Show'}
                        </Button>
                        <Button variant="danger" size="icon" aria-label="Delete moment" onClick={() => remove(m.id)}>
                          <IconTrash width={15} height={15} />
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
