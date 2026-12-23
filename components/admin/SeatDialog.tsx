'use client';

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import Button from '@/components/admin/ui/Button';
import Dialog from '@/components/admin/ui/Dialog';
import { swapSeats, type PlanTable } from '@/lib/seating';

export interface SeatDialogGuest {
  id: string;
  name: string;
  seats: number[];
}

/**
 * Picks other seat numbers for a guest at their own table: one for a single
 * guest, two for a couple. Whoever had them takes the ones left free, and the
 * dialog says so before anything is saved. Mount it with a `key` per guest.
 */
export default function SeatDialog({
  guest,
  table,
  tableGuests,
  onClose,
  onSaved,
}: {
  guest: SeatDialogGuest;
  table: PlanTable;
  /** Everyone with a seat at the table, `guest` included. */
  tableGuests: SeatDialogGuest[];
  onClose: () => void;
  /** Also called when the numbers turned out to have changed, to load them again. */
  onSaved: () => void;
}) {
  const need = guest.seats.length;
  const [picked, setPicked] = useState(guest.seats);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const holder = useMemo(() => new Map(tableGuests.flatMap((g) => g.seats.map((s) => [s, g] as const))), [tableGuests]);
  const sorted = [...picked].sort((a, b) => a - b);
  const complete = picked.length === need;
  const changed = sorted.join() !== guest.seats.join();

  const moves = useMemo(() => {
    if (!complete) return [];
    const after = swapSeats(new Map(tableGuests.map((g) => [g.id, g.seats])), guest.id, picked);
    return tableGuests.filter((g) => g.id !== guest.id && after.get(g.id)!.join() !== g.seats.join()).map((g) => ({ ...g, to: after.get(g.id)! }));
  }, [complete, picked, tableGuests, guest.id]);

  function toggle(seat: number) {
    setError(null);
    setPicked((prev) => {
      if (need === 1) return [seat];
      if (prev.includes(seat)) return prev.filter((s) => s !== seat);
      return [...prev, seat].slice(-need); // a third choice replaces the oldest
    });
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/guests/${guest.id}/seats`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: guest.seats, to: sorted }),
      });
      if (res.ok) {
        toast.success(`${guest.name}: ${seatText(sorted)}`);
        onSaved();
        return onClose();
      }
      const data = await res.json().catch(() => ({}));
      if (res.status === 409) {
        toast.error(data.error);
        onSaved();
        return onClose();
      }
      setError(data.error || "Couldn't change the seat. Please try again.");
    } catch {
      setError("Couldn't change the seat. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={need > 1 ? 'Change seat numbers' : 'Change seat number'}
      description={`${guest.name}, Table ${table.number}, now ${seatText(guest.seats).toLowerCase()}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={saving} disabled={!complete || !changed} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <p className="text-sm text-charcoal/70">{need > 1 ? 'Choose two seats for this couple.' : 'Choose a seat.'}</p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {Array.from({ length: table.seats }, (_, i) => table.firstSeat + i).map((seat) => {
          const on = picked.includes(seat);
          return (
            <button
              key={seat}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(seat)}
              className={`min-h-14 rounded-xl border px-3 py-2 text-left transition-colors ${
                on ? 'border-royal-blue bg-royal-blue text-white' : 'border-onyx/15 bg-white text-onyx hover:bg-ivory'
              }`}
            >
              <span className="block text-base font-semibold">{seat}</span>
              <span className={`block truncate text-xs ${on ? 'text-white/85' : 'text-charcoal/65'}`}>{holder.get(seat)?.name}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-4 min-h-5 text-sm text-charcoal/75" aria-live="polite">
        {!complete && <p>Choose {need - picked.length} more.</p>}
        {moves.map((g) => (
          <p key={g.id}>
            {g.name} will move from {seatNumbers(g.seats)} to {seatNumbers(g.to)}.
          </p>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {error}
        </p>
      )}
    </Dialog>
  );
}

export const seatNumbers = (seats: number[]) => seats.join(' & ');
const seatText = (seats: number[]) => `${seats.length > 1 ? 'Seats' : 'Seat'} ${seatNumbers(seats)}`;
