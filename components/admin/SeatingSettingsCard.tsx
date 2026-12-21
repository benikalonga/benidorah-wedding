'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import Button from './ui/Button';
import Card from './ui/Card';
import Skeleton from './ui/Skeleton';
import { MAX_SEATS_PER_TABLE, SEAT_LIMIT } from '@/lib/seating';

/** How many guests a table can take. */
export default function SeatingSettingsCard() {
  const [saved, setSaved] = useState<number | null>(null);
  const [value, setValue] = useState('');
  const [applyToAll, setApplyToAll] = useState(true);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/admin/settings/seating')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => {
        setSaved(data.maxSeatsPerTable);
        setValue(String(data.maxSeatsPerTable));
      })
      .catch(() => setFailed(true));
  }, []);

  const number = Number(value);
  const valid = Number.isInteger(number) && number >= 1 && number <= SEAT_LIMIT;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) {
      toast.error(`Choose a number from 1 to ${SEAT_LIMIT}.`);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/admin/settings/seating', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ maxSeatsPerTable: number, applyToAll }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Could not save');
        return;
      }
      setSaved(data.maxSeatsPerTable);
      const n = data.changedTables;
      toast.success(n ? `Saved. ${n} ${n === 1 ? 'table now has' : 'tables now have'} ${data.maxSeatsPerTable} seats.` : 'Saved');
    } catch {
      toast.error('Network error. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="max-w-xl">
      <h2 className="text-base font-semibold text-onyx">Guests per table</h2>
      <p className="mt-1 text-sm text-charcoal/70">
        The most guests a table can take. New tables get this many seats, and the Tables page warns when more people
        than this are coming to one table.
      </p>

      {failed ? (
        <p className="mt-4 text-sm text-red-600">Could not load this setting. Please reload the page.</p>
      ) : saved === null ? (
        <Skeleton className="mt-4 h-24 w-full" />
      ) : (
        <form onSubmit={handleSave} className="mt-5 flex flex-col gap-5">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-onyx">
            Guests per table, at most
            <input
              type="number"
              required
              min={1}
              max={SEAT_LIMIT}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="w-28 rounded-xl border border-onyx/15 bg-white px-3 py-2.5 text-base font-normal text-onyx sm:text-sm"
            />
            <span className="text-xs font-normal text-charcoal/70">
              From 1 to {SEAT_LIMIT}. The venue&apos;s tables seat {MAX_SEATS_PER_TABLE}: 5 on each long side and 1 at the end.
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-3 text-sm text-onyx">
            <input
              type="checkbox"
              checked={applyToAll}
              onChange={(e) => setApplyToAll(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-champagne-gold"
            />
            <span>
              <span className="font-medium">Give every table this many seats</span>
              <span className="mt-0.5 block text-xs text-charcoal/70">
                If unticked, only tables with more seats than this are lowered, and smaller tables stay as they are.
              </span>
            </span>
          </label>

          <Button variant="primary" type="submit" loading={saving} className="self-start">
            Save
          </Button>
        </form>
      )}
    </Card>
  );
}
