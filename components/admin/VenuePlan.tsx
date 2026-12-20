'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Badge from '@/components/admin/ui/Badge';
import Button from '@/components/admin/ui/Button';
import Skeleton from '@/components/admin/ui/Skeleton';
import { Select } from '@/components/admin/ui/form';
import { IconChevronLeft, IconX } from '@/components/admin/ui/icons';
import { TABLE_SPOTS } from '@/lib/seating';
import { buildVenue, type Occupant, type Venue, type VenueGuest } from '@/lib/venue';
import VenuePlan2D from './VenuePlan2D';
import VenuePlan3D from './VenuePlan3D';

const REFRESH_MS = 20_000;

/** A table, or a person at it. Kept by guest, as seat numbers move when others reply. */
interface Selection {
  table: number;
  guestId?: string;
  name?: string;
}

/** The room in 3D or 2D with everyone's seat; `fullScreen` fills the window with it. */
export default function VenuePlan({ fullScreen, onFullScreen }: { fullScreen: boolean; onFullScreen: (on: boolean) => void }) {
  const [data, setData] = useState<{ tables: { id: string; tableNumber: number }[]; guests: VenueGuest[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<'3d' | '2d'>('3d');
  const [no3d, setNo3d] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  // Counts the requests to move there, so "Whole room" works again after turning the room by hand.
  const [moves, setMoves] = useState(0);

  const load = useCallback(async () => {
    try {
      const [t, g] = await Promise.all(
        ['/api/admin/tables', '/api/admin/guests'].map(async (url) => {
          const res = await fetch(url);
          if (!res.ok) throw new Error(String(res.status));
          return res.json();
        }),
      );
      setData({ tables: t.tables, guests: g.guests });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  // Keeps filling up with blue by itself while guests arrive.
  useEffect(() => {
    load();
    const refresh = () => document.visibilityState === 'visible' && load();
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load]);

  useEffect(() => {
    if (!fullScreen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onFullScreen(false);
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [fullScreen, onFullScreen]);

  const venue = useMemo(() => data && buildVenue(data.tables, data.guests), [data]);
  const person = venue?.occupants.find(
    (o) => o.guest.id === selection?.guestId && o.name === selection.name && o.table === selection.table,
  );
  const selected = useMemo(
    () => (selection ? { table: selection.table, seat: person?.seat ?? null } : null),
    [selection, person?.seat],
  );

  function select(next: Selection | null) {
    setSelection(next);
    setMoves((n) => n + 1);
  }
  const selectPerson = (o: Occupant) => select({ table: o.table, guestId: o.guest.id, name: o.name });

  const plan = venue && {
    venue,
    selected,
    focusKey: `${moves}-${fullScreen}`,
    pageScroll: !fullScreen,
    onPick: ({ table, seat }: { table: number; seat: number | null }) => {
      const occupant = venue.occupants.find((o) => o.seat === seat);
      if (occupant) selectPerson(occupant);
      else select({ table });
    },
  };

  return (
    <section
      aria-label="Seating plan"
      className={
        fullScreen
          ? 'fixed inset-0 z-40 flex flex-col bg-white'
          : 'flex flex-col overflow-hidden rounded-2xl border border-onyx/10 bg-white shadow-sm'
      }
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-onyx/10 px-4 py-3">
        <div role="group" aria-label="Choose the plan" className="flex overflow-hidden rounded-full border border-onyx/15">
          {(['3d', '2d'] as const).map((v) => (
            <button
              key={v}
              type="button"
              disabled={v === '3d' && no3d}
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`h-9 px-4 text-sm font-medium transition-colors disabled:opacity-40 ${
                view === v ? 'bg-royal-blue text-ivory' : 'bg-white text-onyx hover:bg-onyx/[0.04]'
              }`}
            >
              {v.toUpperCase()}
            </button>
          ))}
        </div>
        <Select
          aria-label="Go to a table"
          value={selection?.table ?? ''}
          onChange={(e) => select(e.target.value ? { table: Number(e.target.value) } : null)}
          className="w-auto min-w-[9rem]"
        >
          <option value="">Go to table…</option>
          {venue?.tables
            .filter((t) => TABLE_SPOTS[t.number])
            .map((t) => (
              <option key={t.number} value={t.number}>
                Table {t.number}
              </option>
            ))}
        </Select>
        <Button size="sm" onClick={() => select(null)}>
          See whole room
        </Button>
        <Button size="sm" className="ml-auto" icon={fullScreen ? <IconX width={14} height={14} /> : undefined} onClick={() => onFullScreen(!fullScreen)}>
          {fullScreen ? 'Close' : 'Full screen'}
        </Button>
      </div>

      <div className={`flex min-h-0 flex-col lg:flex-row ${fullScreen ? 'flex-1' : 'lg:h-[34rem]'}`}>
        <div className={`relative min-w-0 lg:h-auto lg:flex-1 ${fullScreen ? 'min-h-0 flex-1' : 'h-[24rem]'}`}>
          {!plan ? (
            <Skeleton className="absolute inset-0 h-full w-full" />
          ) : view === '3d' ? (
            <VenuePlan3D
              {...plan}
              onUnsupported={() => {
                setNo3d(true);
                setView('2d');
              }}
            />
          ) : (
            <VenuePlan2D {...plan} />
          )}
        </div>

        <div
          aria-live="polite"
          className={`shrink-0 overflow-y-auto border-onyx/10 p-5 max-lg:border-t lg:w-80 lg:border-l ${fullScreen ? 'max-lg:max-h-[42%]' : ''}`}
        >
          {failed && (
            <p className="mb-3 text-sm text-red-700">
              {venue ? "Couldn't refresh. This may be out of date." : "Couldn't load the seating plan."}{' '}
              <button type="button" onClick={load} className="font-medium underline">
                Try again
              </button>
            </p>
          )}
          {no3d && <p className="mb-3 text-sm text-charcoal/60">This device can&apos;t show 3D, so here is the 2D plan.</p>}
          {venue &&
            (selection ? (
              <TableDetails venue={venue} table={selection.table} person={person} onPerson={selectPerson} onBack={() => select(null)} />
            ) : (
              <RoomSummary venue={venue} />
            ))}
        </div>
      </div>
    </section>
  );
}

function Dot({ present }: { present: boolean }) {
  return <span aria-hidden className={`inline-block h-3 w-3 shrink-0 rounded-full ${present ? 'bg-[#2463FF]' : 'bg-[#A7A2AE]'}`} />;
}

function RoomSummary({ venue }: { venue: Venue }) {
  const present = venue.occupants.filter((o) => o.guest.presentAt).length;
  return (
    <div className="space-y-4 text-sm text-charcoal/80">
      <ul className="space-y-2">
        <li className="flex items-center gap-2.5">
          <Dot present />
          Present <span className="ml-auto font-semibold text-onyx">{present}</span>
        </li>
        <li className="flex items-center gap-2.5">
          <Dot present={false} />
          Not here yet <span className="ml-auto font-semibold text-onyx">{venue.occupants.length - present}</span>
        </li>
      </ul>
      <p className="text-charcoal/60">Click a chair to see who sits there, or a table to see everyone at it.</p>
      {venue.offPlan.length > 0 && (
        <NameList
          title="At a table that isn't on the floor plan"
          rows={venue.offPlan.map((o) => ({ key: String(o.seat), name: o.name, note: `Table ${o.table}, seat ${o.seat}`, present: !!o.guest.presentAt }))}
        />
      )}
      {venue.presentWithoutSeat.length > 0 && (
        <NameList
          title="Present, but without a seat (no yes to the invitation)"
          rows={venue.presentWithoutSeat.map((g) => ({
            key: g.id,
            name: g.partnerName ? `${g.fullName} & ${g.partnerName}` : g.fullName,
            note: '',
            present: true,
          }))}
        />
      )}
    </div>
  );
}

function NameList({ title, rows }: { title: string; rows: { key: string; name: string; note: string; present: boolean }[] }) {
  return (
    <div className="border-t border-onyx/10 pt-4">
      <p className="mb-2 font-medium text-onyx">{title}</p>
      <ul className="space-y-1.5">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center gap-2.5">
            <Dot present={r.present} />
            <span className="min-w-0 break-words">{r.name}</span>
            <span className="ml-auto shrink-0 text-xs text-charcoal/60">{r.note}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TableDetails({
  venue,
  table,
  person,
  onPerson,
  onBack,
}: {
  venue: Venue;
  table: number;
  person?: Occupant;
  onPerson: (o: Occupant) => void;
  onBack: () => void;
}) {
  const here = venue.occupants.filter((o) => o.table === table);
  return (
    <div className="text-sm">
      <button type="button" onClick={onBack} className="mb-3 inline-flex items-center gap-1 text-charcoal/60 hover:text-onyx">
        <IconChevronLeft width={14} height={14} />
        Whole room
      </button>
      {person && <PersonDetails person={person} venue={venue} />}
      <h3 className="font-medium text-onyx">
        Table {table}
        <span className="ml-2 font-normal text-charcoal/60">
          {here.filter((o) => o.guest.presentAt).length} of {here.length} present
        </span>
      </h3>
      {here.length === 0 && <p className="mt-2 text-charcoal/60">Nobody at this table has said yes yet.</p>}
      <ul className="-mx-2 mt-2">
        {here.map((o) => (
          <li key={o.seat}>
            <button
              type="button"
              aria-current={o === person}
              onClick={() => onPerson(o)}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left ${
                o === person ? 'bg-champagne-gold/15 font-medium text-onyx' : 'text-charcoal/80 hover:bg-onyx/[0.04]'
              }`}
            >
              <Dot present={!!o.guest.presentAt} />
              <span className="min-w-0 break-words">{o.name}</span>
              <span className="sr-only">{o.guest.presentAt ? ', present' : ', not here yet'}</span>
              <span className="ml-auto shrink-0 text-xs text-charcoal/60">Seat {o.seat}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PersonDetails({ person, venue }: { person: Occupant; venue: Venue }) {
  const { guest } = person;
  const partner = venue.occupants.find((o) => o.guest.id === guest.id && o !== person);
  const oneOnly = guest.type === 'couple' && guest.rsvp?.attending === 'one_only';
  const rows: [string, string | undefined | null][] = [
    ['Seat', `${person.seat}, table ${person.table}`],
    ['With', partner && `${partner.name}, seat ${partner.seat}`],
    ['Coming', oneOnly ? `One of the two${guest.partnerName ? ` (${guest.fullName} or ${guest.partnerName})` : ''}` : null],
    ['Side', guest.guestSide === 'groom' ? "Groom's side" : "Bride's side"],
    ['Phone', guest.phoneNumber],
    ['Code', guest.inviteCode],
    ['Allergies', guest.rsvp?.allergyComment],
  ];
  return (
    <div className="mb-5 border-b border-onyx/10 pb-5">
      <h2 className="section-title break-words text-xl text-onyx">{person.name}</h2>
      <p className="mt-2">
        {guest.presentAt ? (
          <Badge tone="blue">
            Present since {new Date(guest.presentAt).toLocaleString('en-ZA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
          </Badge>
        ) : (
          <Badge>Not here yet</Badge>
        )}
      </p>
      <dl className="mt-3 grid grid-cols-[5rem_1fr] gap-y-1.5">
        {rows.map(
          ([term, value]) =>
            value && (
              <div key={term} className="contents">
                <dt className="text-charcoal/60">{term}</dt>
                <dd className="min-w-0 break-words text-onyx">{value}</dd>
              </div>
            ),
        )}
      </dl>
    </div>
  );
}
