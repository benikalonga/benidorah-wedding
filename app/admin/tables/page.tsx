'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import PageHeader from '@/components/admin/ui/PageHeader';
import Button from '@/components/admin/ui/Button';
import Dialog from '@/components/admin/ui/Dialog';
import { useConfirm } from '@/components/admin/ui/ConfirmDialog';
import DropdownMenu from '@/components/admin/ui/DropdownMenu';
import { Field, Input } from '@/components/admin/ui/form';
import Card from '@/components/admin/ui/Card';
import Badge from '@/components/admin/ui/Badge';
import EmptyState from '@/components/admin/ui/EmptyState';
import Skeleton from '@/components/admin/ui/Skeleton';
import { IconPlus, IconEdit, IconTrash, IconTable, IconDownload, IconWhatsApp } from '@/components/admin/ui/icons';
import { headcount } from '@/lib/headcount';
import { MAX_SEATS_PER_TABLE, numberSeats, type SeatChoices } from '@/lib/seating';
import {
  buildSeatingExcelSheet,
  buildSeatingGroups,
  buildSeatingWhatsAppList,
  type SeatingGuest,
  type SeatingOptions,
} from '@/lib/tableExport';
import { datedFileName, downloadXlsx, shareOnWhatsApp } from '@/lib/exportClient';

interface TableRow {
  id: string;
  tableNumber: number;
  capacity: number;
  guests: {
    id: string;
    fullName: string;
    type: 'single' | 'couple';
    tableId: string;
    rsvp: { attending: string } | null;
  }[];
}

const emptyForm = { tableNumber: '', capacity: '' };

// A couple is one guest row but two physical seats.
function seatedCount(guests: TableRow['guests']) {
  return guests.reduce((sum, g) => sum + (g.type === 'couple' ? 2 : 1), 0);
}

export default function TablesPage() {
  return (
    <Suspense fallback={null}>
      <TablesPageInner />
    </Suspense>
  );
}

function TablesPageInner() {
  const confirm = useConfirm();
  const searchParams = useSearchParams();
  const highlight = searchParams.get('highlight');
  const [tables, setTables] = useState<TableRow[] | null>(null);
  const [seatChoices, setSeatChoices] = useState<SeatChoices>({});
  // Chosen in Settings.
  const [maxSeats, setMaxSeats] = useState(MAX_SEATS_PER_TABLE);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportGuests, setExportGuests] = useState<SeatingGuest[] | null>(null);
  const [exportOptions, setExportOptions] = useState<SeatingOptions>({ onlyAttending: true, excludeEmpty: true });

  // The seating export needs every guest's RSVP status, which the tables
  // list doesn't carry — fetched fresh each time the export dialog opens.
  async function openExport() {
    setExportGuests(null);
    setExportOpen(true);
    const data = await fetch('/api/admin/guests').then((r) => r.json());
    setExportGuests(data.guests || []);
  }

  const exportGroups = useMemo(
    () => (tables && exportGuests ? buildSeatingGroups(tables, exportGuests, exportOptions, seatChoices) : null),
    [tables, exportGuests, exportOptions, seatChoices],
  );

  function exportExcel() {
    if (!exportGroups) return;
    const { sheetData, columns } = buildSeatingExcelSheet(exportGroups);
    downloadXlsx(sheetData, columns, datedFileName('seating-plan'));
  }

  function exportWhatsApp() {
    if (!exportGroups) return;
    shareOnWhatsApp(buildSeatingWhatsAppList(exportGroups, exportOptions));
  }

  // The numbers guests are shown on the seating plan once they check in.
  const planTables = useMemo(
    () => new Map(numberSeats(tables ?? [], (tables ?? []).flatMap((t) => t.guests), seatChoices).tables.map((t) => [t.number, t])),
    [tables, seatChoices],
  );

  async function load() {
    const data = await fetch('/api/admin/tables').then((r) => r.json());
    setTables(data.tables || []);
    setSeatChoices(data.seatChoices || {});
    if (data.maxSeatsPerTable) setMaxSeats(data.maxSeatsPerTable);
  }

  useEffect(() => {
    load();
  }, []);

  // Deep-linked from the Dashboard's table occupancy list — scroll the
  // matching card into view and highlight it once the tables have loaded.
  useEffect(() => {
    if (!highlight || !tables) return;
    document.getElementById(`table-${highlight}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [highlight, tables]);

  function openAdd() {
    setEditingId(null);
    setForm({ ...emptyForm, capacity: String(maxSeats) });
    setError(null);
    setDialogOpen(true);
  }

  function openEdit(t: TableRow) {
    setEditingId(t.id);
    setForm({ tableNumber: String(t.tableNumber), capacity: String(t.capacity) });
    setError(null);
    setDialogOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const url = editingId ? `/api/admin/tables/${editingId}` : '/api/admin/tables';
    const method = editingId ? 'PATCH' : 'POST';
    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tableNumber: Number(form.tableNumber), capacity: Number(form.capacity) }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Failed to save table');
        return;
      }
      setDialogOpen(false);
      toast.success(editingId ? 'Table updated' : 'Table added');
      load();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(t: TableRow) {
    const ok = await confirm({
      title: `Delete Table ${t.tableNumber}?`,
      description: 'This cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    const res = await fetch(`/api/admin/tables/${t.id}`, { method: 'DELETE' });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      toast.error(data.error || 'Could not delete table');
      return;
    }
    toast.success('Table deleted');
    load();
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Tables"
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              icon={<IconDownload width={16} height={16} />}
              onClick={openExport}
              disabled={!tables?.length}
            >
              Export
            </Button>
            <Button variant="gold" icon={<IconPlus width={16} height={16} />} onClick={openAdd}>
              Add table
            </Button>
          </div>
        }
      />

      {tables === null ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : tables.length === 0 ? (
        <div>
          <EmptyState
            icon={<IconTable width={40} height={40} />}
            title="No tables yet"
            description="Add a table before assigning guests to it."
            action={
              <Button variant="gold" icon={<IconPlus width={16} height={16} />} onClick={openAdd}>
                Add table
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {tables.map((t) => {
            const seated = seatedCount(t.guests);
            const full = seated >= t.capacity;
            const plan = planTables.get(t.tableNumber);
            const isHighlighted = highlight === String(t.tableNumber);
            return (
              <Card
                key={t.id}
                id={`table-${t.tableNumber}`}
                className={isHighlighted ? 'ring-2 ring-champagne-gold transition-shadow' : 'transition-shadow'}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="section-title text-lg text-onyx">Table {t.tableNumber}</h3>
                    <div className="mt-1.5">
                      <Badge tone={full ? 'gold' : 'blue'}>
                        {seated} / {t.capacity} seated
                      </Badge>
                    </div>
                    {!!plan?.seats && (
                      <p className="mt-2 text-xs text-charcoal/60">
                        {plan.seats === 1
                          ? `Seat ${plan.firstSeat} (1 coming)`
                          : `Seats ${plan.firstSeat}–${plan.firstSeat + plan.seats - 1} (${plan.seats} coming)`}
                      </p>
                    )}
                    {!!plan && plan.seats > maxSeats && (
                      <p className="mt-1 text-xs text-red-600">
                        {plan.seats - maxSeats} too many: a table has {maxSeats} seats at most.
                      </p>
                    )}
                  </div>
                  <DropdownMenu
                    label={`Actions for Table ${t.tableNumber}`}
                    items={[
                      { label: 'Edit', icon: <IconEdit width={16} height={16} />, onSelect: () => openEdit(t) },
                      {
                        label: 'Delete',
                        icon: <IconTrash width={16} height={16} />,
                        onSelect: () => handleDelete(t),
                        danger: true,
                      },
                    ]}
                  />
                </div>
                {t.guests.length > 0 ? (
                  <Link href={`/admin/guests?table=${t.id}`} className="mt-3 block">
                    <Button variant="outline" size="sm" className="w-full">
                      View guests
                    </Button>
                  </Link>
                ) : (
                  <p className="mt-3 text-xs text-charcoal/40">No guests seated yet.</p>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        title="Export seating plan"
        description="Every table with its guests and their RSVP status."
        footer={
          <>
            <Button
              variant="outline"
              icon={<IconWhatsApp width={16} height={16} />}
              disabled={!exportGroups?.length}
              onClick={exportWhatsApp}
            >
              WhatsApp
            </Button>
            <Button
              variant="primary"
              icon={<IconDownload width={16} height={16} />}
              disabled={!exportGroups?.length}
              onClick={exportExcel}
            >
              Excel (.xlsx)
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {(
            [
              ['onlyAttending', 'Only include attending guests', 'Attending in full or only one of a couple.'],
              ['excludeEmpty', 'Exclude empty tables', 'Tables with no guests left after the option above.'],
            ] as const
          ).map(([key, label, hint]) => (
            <label key={key} className="flex cursor-pointer items-start gap-3 rounded-xl border border-onyx/10 px-4 py-3">
              <input
                type="checkbox"
                checked={exportOptions[key]}
                onChange={(e) => setExportOptions({ ...exportOptions, [key]: e.target.checked })}
                className="mt-0.5 h-4 w-4 accent-champagne-gold"
              />
              <span>
                <span className="block text-sm font-medium text-onyx">{label}</span>
                <span className="block text-xs text-charcoal/55">{hint}</span>
              </span>
            </label>
          ))}
          <p className="text-sm text-charcoal/60">
            {exportGroups === null
              ? 'Loading guests…'
              : exportGroups.length === 0
                ? 'Nothing to export with these options.'
                : `${exportGroups.filter((g) => g.table).length} tables, ${headcount(exportGroups.flatMap((g) => g.guests))} people` +
                  (exportGroups.some((g) => !g.table) ? ' (including guests with no table)' : '')}
          </p>
        </div>
      </Dialog>

      <Dialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={editingId ? 'Edit table' : 'Add table'}
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="table-form" loading={saving}>
              {editingId ? 'Save changes' : 'Add table'}
            </Button>
          </>
        }
      >
        <form id="table-form" onSubmit={handleSubmit} className="grid grid-cols-2 gap-4">
          <Field label="Table number" required>
            <Input
              required
              type="number"
              min={1}
              value={form.tableNumber}
              onChange={(e) => setForm({ ...form, tableNumber: e.target.value })}
            />
          </Field>
          <Field label="Capacity" required hint={`${maxSeats} at most (Settings)`}>
            <Input
              required
              type="number"
              min={1}
              max={maxSeats}
              value={form.capacity}
              onChange={(e) => setForm({ ...form, capacity: e.target.value })}
            />
          </Field>
          {error && <p className="col-span-2 text-sm text-red-600">{error}</p>}
        </form>
      </Dialog>
    </div>
  );
}
