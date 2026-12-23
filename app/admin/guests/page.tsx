"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { buildInvitationWaLink } from "@/lib/invitation";
import { headcount } from "@/lib/headcount";
import type { Locale } from "@/lib/i18n";
import SeatDialog, { seatNumbers } from "@/components/admin/SeatDialog";
import { numberSeats, type SeatChoices } from "@/lib/seating";
import WhatsAppSendButton from "@/components/admin/ui/WhatsAppSendButton";
import PageHeader from "@/components/admin/ui/PageHeader";
import Button from "@/components/admin/ui/Button";
import Dialog from "@/components/admin/ui/Dialog";
import { useConfirm } from "@/components/admin/ui/ConfirmDialog";
import { Field, Input, Select } from "@/components/admin/ui/form";
import { Table, Thead, Tbody, Tr, Th, Td } from "@/components/admin/ui/Table";
import Badge from "@/components/admin/ui/Badge";
import Card from "@/components/admin/ui/Card";
import EmptyState from "@/components/admin/ui/EmptyState";
import Skeleton from "@/components/admin/ui/Skeleton";
import {
  IconPlus,
  IconSearch,
  IconEdit,
  IconTrash,
  IconUsers,
} from "@/components/admin/ui/icons";

interface TableOption {
  id: string;
  tableNumber: number;
}

interface GuestRow {
  id: string;
  type: "single" | "couple";
  fullName: string;
  partnerName: string | null;
  phoneNumber: string;
  email: string | null;
  guestSide: "groom" | "bride";
  tableId: string;
  table: { tableNumber: number };
  userHashCode: string;
  inviteCode: string;
  inviteSentAt: string | null;
  rsvp: { attending: string } | null;
}

const emptyForm = {
  type: "single" as "single" | "couple",
  fullName: "",
  partnerName: "",
  phoneNumber: "",
  email: "",
  guestSide: "groom" as "groom" | "bride",
  tableId: "",
};

export default function GuestsPage() {
  return (
    <Suspense fallback={null}>
      <GuestsPageInner />
    </Suspense>
  );
}

function GuestsPageInner() {
  const confirm = useConfirm();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [guests, setGuests] = useState<GuestRow[] | null>(null);
  const [tables, setTables] = useState<TableOption[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "single" | "couple">(
    "all",
  );
  const [sideFilter, setSideFilter] = useState<"all" | "groom" | "bride">(
    "all",
  );
  const [tableFilter, setTableFilter] = useState<"all" | string>("all");
  const [seatChoices, setSeatChoices] = useState<SeatChoices>({});
  const [seatGuestId, setSeatGuestId] = useState<string | null>(null);
  const [movingIds, setMovingIds] = useState<string[]>([]);

  async function load() {
    const [g, t] = await Promise.all([
      fetch("/api/admin/guests").then((r) => r.json()),
      fetch("/api/admin/tables").then((r) => r.json()),
    ]);
    setGuests(g.guests || []);
    setSeatChoices(t.seatChoices || {});
    setTables(
      (t.tables || []).map((x: any) => ({
        id: x.id,
        tableNumber: x.tableNumber,
      })),
    );
  }

  useEffect(() => {
    load();
  }, []);

  // Deep-linked from the Dashboard (e.g. clicking "Groom's side") or the
  // Tables page ("View guests") — pick up ?side= / ?table= and preset the
  // matching filter dropdown. Re-runs if the query string itself changes
  // (following one dashboard link after another without the page
  // unmounting).
  useEffect(() => {
    const side = searchParams.get("side");
    if (side === "groom" || side === "bride") setSideFilter(side);
    const table = searchParams.get("table");
    if (table) setTableFilter(table);
  }, [searchParams]);

  const filtered = useMemo(() => {
    if (!guests) return [];
    const q = query.trim().toLowerCase();
    const list = guests.filter((g) => {
      if (typeFilter !== "all" && g.type !== typeFilter) return false;
      if (sideFilter !== "all" && g.guestSide !== sideFilter) return false;
      if (tableFilter !== "all" && g.tableId !== tableFilter) return false;
      if (!q) return true;
      return (
        g.fullName.toLowerCase().includes(q) ||
        g.partnerName?.toLowerCase().includes(q) ||
        g.phoneNumber.includes(q)
      );
    });
    return [...list].sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [guests, query, typeFilter, sideFilter, tableFilter]);

  // The numbers guests are shown once they check in.
  const seating = useMemo(() => numberSeats(tables, guests ?? [], seatChoices), [tables, guests, seatChoices]);

  const hasActiveFilter =
    !!query ||
    typeFilter !== "all" ||
    sideFilter !== "all" ||
    tableFilter !== "all";

  function resetFilters() {
    setQuery("");
    setTypeFilter("all");
    setSideFilter("all");
    setTableFilter("all");
    router.replace(pathname);
  }

  // Headcount stats for the whole list (unaffected by the filters above,
  // which are just for narrowing what's shown in the table) — a couple
  // entry counts as 2 people toward the total, but as 1 entry for the
  // couple/single breakdown.
  const stats = useMemo(() => {
    if (!guests) return null;
    const coupleCount = guests.filter((g) => g.type === "couple").length;
    const singleCount = guests.length - coupleCount;
    return {
      totalGuests: coupleCount * 2 + singleCount,
      coupleCount,
      singleCount,
    };
  }, [guests]);

  function openAdd() {
    setEditingId(null);
    setForm(emptyForm);
    setError(null);
    setDialogOpen(true);
  }

  function openEdit(g: GuestRow) {
    setEditingId(g.id);
    setForm({
      type: g.type,
      fullName: g.fullName,
      partnerName: g.partnerName || "",
      phoneNumber: g.phoneNumber,
      email: g.email || "",
      guestSide: g.guestSide,
      tableId: g.tableId,
    });
    setError(null);
    setDialogOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const url = editingId
      ? `/api/admin/guests/${editingId}`
      : "/api/admin/guests";
    const method = editingId ? "PATCH" : "POST";
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Failed to save guest");
        return;
      }
      setDialogOpen(false);
      toast.success(editingId ? "Guest updated" : "Guest added");
      load();
    } finally {
      setSaving(false);
    }
  }

  async function moveToTable(g: GuestRow, tableId: string, undoable = true) {
    const table = tables.find((t) => t.id === tableId);
    if (!table) return;
    setMovingIds((ids) => [...ids, g.id]);
    try {
      const res = await fetch(`/api/admin/guests/${g.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tableId }),
      });
      if (!res.ok) throw new Error();
      setGuests(
        (list) =>
          list &&
          list.map((x) =>
            x.id === g.id
              ? { ...x, tableId, table: { tableNumber: table.tableNumber } }
              : x,
          ),
      );
      toast.success(`${g.fullName} moved to Table ${table.tableNumber}`, {
        action: undoable
          ? { label: "Undo", onClick: () => moveToTable(g, g.tableId, false) }
          : undefined,
      });
    } catch {
      toast.error(`Couldn't move ${g.fullName}. Please try again.`);
    } finally {
      setMovingIds((ids) => ids.filter((id) => id !== g.id));
    }
  }

  async function handleDelete(g: GuestRow) {
    const ok = await confirm({
      title: `Delete ${g.fullName}?`,
      description:
        "This cannot be undone — their RSVP and moments (if any) will be removed too.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    await fetch(`/api/admin/guests/${g.id}`, { method: "DELETE" });
    toast.success("Guest deleted");
    load();
  }

  async function handleSendInvitation(g: GuestRow, locale: Locale) {
    // A plain wa.me "click to chat" link, not the WhatsApp Cloud API — it
    // just opens the admin's own WhatsApp with the message (and the
    // guest's personal /<hash>/<locale> RSVP link) pre-filled, for them to
    // review and send personally. We still record the click as "invite
    // sent" below — there's no delivery receipt from wa.me, so this marks
    // that the admin sent it, not that WhatsApp delivered it.
    window.open(buildInvitationWaLink(g, locale), "_blank", "noopener,noreferrer");
    const res = await fetch(`/api/admin/guests/${g.id}/save-the-date`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sent: true }),
    });
    if (!res.ok) {
      toast.error("Opened WhatsApp, but couldn't record it as sent");
      return;
    }
    load();
  }

  // Called as a function, not rendered as <TableSelect>: a component defined
  // in here would be remounted on every render, closing an open dropdown.
  function tableSelect(g: GuestRow) {
    return (
      <Select
        aria-label={`Table for ${g.fullName}`}
        title="Change table"
        value={g.tableId}
        disabled={movingIds.includes(g.id)}
        onChange={(e) => moveToTable(g, e.target.value)}
        className="w-auto min-w-[7rem] cursor-pointer"
      >
        {tables.map((t) => (
          <option key={t.id} value={t.id}>
            Table {t.tableNumber}
          </option>
        ))}
      </Select>
    );
  }

  function seatButton(g: GuestRow) {
    const seats = seating.seatsByGuest.get(g.id);
    if (!seats)
      return (
        <span className="text-charcoal/35" title="Only guests who said yes have a seat">
          —
        </span>
      );
    return (
      <Button
        variant="outline"
        size="sm"
        className="whitespace-nowrap"
        title="Change seat number"
        aria-label={`Change seat ${seatNumbers(seats)} for ${g.fullName}`}
        onClick={() => setSeatGuestId(g.id)}
      >
        {seatNumbers(seats)}
      </Button>
    );
  }

  function seatDialog() {
    const g = guests?.find((x) => x.id === seatGuestId);
    const table = g && seating.tables.find((t) => t.number === g.table.tableNumber);
    if (!g || !table || !seating.seatsByGuest.has(g.id)) return null;
    const entry = (x: GuestRow) => ({
      id: x.id,
      name: x.fullName + (x.partnerName ? ` & ${x.partnerName}` : ""),
      seats: seating.seatsByGuest.get(x.id)!,
    });
    return (
      <SeatDialog
        key={g.id}
        guest={entry(g)}
        table={table}
        tableGuests={guests!.filter((x) => x.tableId === g.tableId && seating.seatsByGuest.has(x.id)).map(entry)}
        onClose={() => setSeatGuestId(null)}
        onSaved={load}
      />
    );
  }

  function GuestActions({ g }: { g: GuestRow }) {
    return (
      <div className="flex flex-nowrap items-center gap-1.5">
        <WhatsAppSendButton label="Send Invitation" onSend={(locale) => handleSendInvitation(g, locale)} />
        <Button
          variant="outline"
          size="icon"
          aria-label={`Edit ${g.fullName}`}
          onClick={() => openEdit(g)}
        >
          <IconEdit width={15} height={15} />
        </Button>
        <Button
          variant="danger"
          size="icon"
          aria-label={`Delete ${g.fullName}`}
          onClick={() => handleDelete(g)}
        >
          <IconTrash width={15} height={15} />
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Guests"
        meta={
          stats && (
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-charcoal/55">
              <span>
                <span className="font-semibold text-onyx">
                  {stats.totalGuests}
                </span>{" "}
                total
              </span>
              <span className="text-charcoal/30">·</span>
              <span>
                <span className="font-semibold text-onyx">
                  {stats.coupleCount}
                </span>{" "}
                couples
              </span>
              <span className="text-charcoal/30">·</span>
              <span>
                <span className="font-semibold text-onyx">
                  {stats.singleCount}
                </span>{" "}
                singles
              </span>
            </div>
          )
        }
        action={
          <Button
            variant="gold"
            icon={<IconPlus width={16} height={16} />}
            onClick={openAdd}
          >
            Add guest
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm sm:flex-1">
          <IconSearch
            width={16}
            height={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-charcoal/40"
          />
          <Input
            placeholder="Search by name or phone…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as any)}
            className="w-auto min-w-[8.5rem]"
          >
            <option value="all">All types</option>
            <option value="single">Single</option>
            <option value="couple">Couple</option>
          </Select>
          <Select
            value={sideFilter}
            onChange={(e) => setSideFilter(e.target.value as any)}
            className="w-auto min-w-[8.5rem]"
          >
            <option value="all">All sides</option>
            <option value="groom">Groom&apos;s side</option>
            <option value="bride">Bride&apos;s side</option>
          </Select>
          <Select
            value={tableFilter}
            onChange={(e) => setTableFilter(e.target.value)}
            className="w-auto min-w-[8.5rem]"
          >
            <option value="all">All tables</option>
            {tables.map((t) => (
              <option key={t.id} value={t.id}>
                Table {t.tableNumber}
              </option>
            ))}
          </Select>
          {hasActiveFilter && (
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              Reset filters
            </Button>
          )}
        </div>
      </div>

      {guests === null ? (
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : filtered.length === 0 ? (
        <div>
          <EmptyState
            icon={<IconUsers width={40} height={40} />}
            title={
              hasActiveFilter
                ? "No guests match your search/filters"
                : "No guests yet"
            }
            description={
              hasActiveFilter
                ? undefined
                : "Add your first guest to start building the list."
            }
            action={
              !hasActiveFilter && (
                <Button
                  variant="gold"
                  icon={<IconPlus width={16} height={16} />}
                  onClick={openAdd}
                >
                  Add guest
                </Button>
              )
            }
          />
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block">
            <Table>
              <Thead>
                <Tr>
                  <Th className="w-12" count={headcount(filtered)}>
                    No
                  </Th>
                  <Th className="min-w-[10rem]">Name</Th>
                  <Th>Phone</Th>
                  <Th>Code</Th>
                  <Th>Side</Th>
                  <Th>Table</Th>
                  <Th>Seat</Th>
                  <Th>Invited</Th>
                  <Th>Actions</Th>
                </Tr>
              </Thead>
              <Tbody>
                {filtered.map((g, i) => (
                  <Tr key={g.id}>
                    <Td className="text-charcoal/40">{i + 1}</Td>
                    <Td className="min-w-[10rem] font-medium">
                      <div className="flex items-center gap-2">
                        {g.type === "couple" && (
                          <Badge tone="green">Couple</Badge>
                        )}
                        <span>
                          {g.fullName}
                          {g.partnerName ? ` & ${g.partnerName}` : ""}
                        </span>
                      </div>
                    </Td>
                    <Td className="text-charcoal/70">{g.phoneNumber}</Td>
                    <Td className="font-mono text-charcoal/60" title="For a guest calling in without their link — the code they can enter under 'Enter the code you received' on the RSVP section">
                      {g.inviteCode}
                    </Td>
                    <Td>
                      <Badge tone={g.guestSide === "groom" ? "blue" : "gold"}>
                        {g.guestSide}
                      </Badge>
                    </Td>
                    <Td>{tableSelect(g)}</Td>
                    <Td>{seatButton(g)}</Td>
                    <Td>
                      {g.inviteSentAt ? (
                        <Badge tone="green">
                          {new Date(g.inviteSentAt).toLocaleDateString()}
                        </Badge>
                      ) : (
                        <span className="text-charcoal/35">—</span>
                      )}
                    </Td>
                    <Td>
                      <GuestActions g={g} />
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </div>

          {/* Mobile card list */}
          <div className="space-y-3 md:hidden">
            {filtered.map((g, i) => (
              <Card key={g.id} padded={false} className="p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-charcoal/40">{i + 1}.</span>
                    {g.type === "couple" && <Badge tone="green">Couple</Badge>}
                    <p className="text-sm font-medium text-onyx">
                      {g.fullName}
                      {g.partnerName ? ` & ${g.partnerName}` : ""}
                    </p>
                  </div>
                  <p className="mt-0.5 text-xs text-charcoal/60">
                    {g.phoneNumber} · <span className="font-mono">{g.inviteCode}</span>
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <Badge tone={g.guestSide === "groom" ? "blue" : "gold"}>
                    {g.guestSide}
                  </Badge>
                  {tableSelect(g)}
                  {seating.seatsByGuest.has(g.id) && (
                    <>
                      <span className="text-xs text-charcoal/60">Seat</span>
                      {seatButton(g)}
                    </>
                  )}
                  {g.inviteSentAt && (
                    <Badge tone="green">
                      Invitation sent {new Date(g.inviteSentAt).toLocaleDateString()}
                    </Badge>
                  )}
                </div>
                <div className="mt-3 border-t border-onyx/10 pt-3">
                  <GuestActions g={g} />
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      {seatDialog()}

      <Dialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={editingId ? "Edit guest" : "Add guest"}
        footer={
          <>
            <Button
              variant="ghost"
              type="button"
              onClick={() => setDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="guest-form"
              loading={saving}
            >
              {editingId ? "Save changes" : "Add guest"}
            </Button>
          </>
        }
      >
        <form
          id="guest-form"
          onSubmit={handleSubmit}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        >
          <Field label="Type">
            <Select
              value={form.type}
              onChange={(e) =>
                setForm({ ...form, type: e.target.value as any })
              }
            >
              <option value="single">Single</option>
              <option value="couple">Couple</option>
            </Select>
          </Field>
          <Field label="Guest side">
            <Select
              value={form.guestSide}
              onChange={(e) =>
                setForm({ ...form, guestSide: e.target.value as any })
              }
            >
              <option value="groom">Groom&apos;s side</option>
              <option value="bride">Bride&apos;s side</option>
            </Select>
          </Field>
          <Field label="Full name" required className="sm:col-span-2">
            <Input
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            />
          </Field>
          {form.type === "couple" && (
            <Field label="Partner name" className="sm:col-span-2">
              <Input
                value={form.partnerName}
                onChange={(e) =>
                  setForm({ ...form, partnerName: e.target.value })
                }
              />
            </Field>
          )}
          <Field label="Phone" required hint="e.g. +27...">
            <Input
              required
              value={form.phoneNumber}
              onChange={(e) =>
                setForm({ ...form, phoneNumber: e.target.value })
              }
            />
          </Field>
          <Field label="Email (optional)">
            <Input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </Field>
          <Field label="Table" required className="sm:col-span-2">
            <Select
              required
              value={form.tableId}
              onChange={(e) => setForm({ ...form, tableId: e.target.value })}
            >
              <option value="">Select table…</option>
              {tables.map((t) => (
                <option key={t.id} value={t.id}>
                  Table {t.tableNumber}
                </option>
              ))}
            </Select>
          </Field>
          {error && (
            <p className="text-sm text-red-600 sm:col-span-2">{error}</p>
          )}
        </form>
      </Dialog>
    </div>
  );
}
