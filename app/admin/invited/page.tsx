'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import * as RadixMenu from '@radix-ui/react-dropdown-menu';
import { toast } from 'sonner';
import { buildInvitationWaLink, buildReminderWaLink } from '@/lib/invitation';
import { guestHeads, headcount } from '@/lib/headcount';
import { buildExcelSheet, buildWhatsAppList } from '@/lib/guestExport';
import { datedFileName, downloadXlsx, shareOnWhatsApp } from '@/lib/exportClient';
import type { Locale } from '@/lib/i18n';
import PageHeader from '@/components/admin/ui/PageHeader';
import Button from '@/components/admin/ui/Button';
import BulkMessageDialog from '@/components/admin/BulkMessageDialog';
import WhatsAppSendButton from '@/components/admin/ui/WhatsAppSendButton';
import { useConfirm } from '@/components/admin/ui/ConfirmDialog';
import { Table, Thead, Tbody, Tr, Th, Td } from '@/components/admin/ui/Table';
import Badge, { tones as badgeTones } from '@/components/admin/ui/Badge';
import Card from '@/components/admin/ui/Card';
import EmptyState from '@/components/admin/ui/EmptyState';
import Skeleton from '@/components/admin/ui/Skeleton';
import { Input, Select } from '@/components/admin/ui/form';
import { IconMail, IconSearch, IconCheck, IconBell, IconDownload, IconWhatsApp } from '@/components/admin/ui/icons';

interface GuestRow {
  id: string;
  type: 'single' | 'couple';
  fullName: string;
  partnerName: string | null;
  phoneNumber: string;
  guestSide: 'groom' | 'bride';
  table: { tableNumber: number } | null;
  userHashCode: string;
  inviteCode: string;
  linkOpenedAt: string | null;
  inviteSentAt: string | null;
  reminderSentAt: string | null;
  presentAt: string | null;
  rsvp: {
    attending: string;
    allergyComment: string | null;
    wishText: string | null;
    submittedAt: string | null;
    updatedAt: string | null;
  } | null;
}

// The manual "Present" button — hidden for now, flip back to true to bring it
// back. Guests already checked in always show their green "Present" badge.
const SHOW_PRESENT_BUTTON = false;

type AttendingFilter = 'all' | 'responded' | 'attending' | 'yes' | 'one_only' | 'declined' | 'pending';
type YesNoFilter = 'all' | 'yes' | 'no';
type SideFilter = 'all' | 'groom' | 'bride';
type SortKey = 'alpha' | 'invited' | 'updated';

const ATTENDING_FILTER_LABEL: Record<Exclude<AttendingFilter, 'all'>, string> = {
  responded: "RSVP'd",
  attending: 'Attending',
  yes: 'Attending (full)',
  one_only: 'Only one',
  declined: 'Declined',
  pending: 'Pending',
};

// Newest first; rows without that date go to the bottom, A–Z among themselves.
function byDateDesc(a: string | null | undefined, b: string | null | undefined) {
  if (a && b) return new Date(b).getTime() - new Date(a).getTime();
  if (a) return -1;
  if (b) return 1;
  return 0;
}

function isDeclined(status?: string) {
  return status === 'no' || status === 'none';
}

function isPending(g: GuestRow) {
  return !g.rsvp || g.rsvp.attending === 'pending';
}

function attendingTone(status?: string): 'green' | 'gold' | 'red' | 'neutral' {
  if (status === 'yes') return 'green';
  if (status === 'one_only') return 'gold';
  if (isDeclined(status)) return 'red';
  return 'neutral';
}

function attendingLabel(status?: string) {
  if (status === 'yes') return 'Attending';
  if (status === 'one_only') return 'One only';
  if (isDeclined(status)) return 'Declined';
  return 'Pending';
}

// 'no' (single guest declining) vs 'none' (neither of a couple attending)
// are the same concept shown as one "Declined" filter/badge elsewhere, but
// the RSVP enum keeps them distinct per guest type — offer only the option
// that's valid for this guest's type, same split as the public RSVPForm.
function attendingOptionsFor(type: 'single' | 'couple') {
  return type === 'couple'
    ? [
        { value: 'pending', label: 'Pending' },
        { value: 'yes', label: 'Attending (full)' },
        { value: 'one_only', label: 'One only' },
        { value: 'none', label: 'Declined' },
      ]
    : [
        { value: 'pending', label: 'Pending' },
        { value: 'yes', label: 'Attending' },
        { value: 'no', label: 'Declined' },
      ];
}

export default function InvitedPage() {
  return (
    <Suspense fallback={null}>
      <InvitedPageInner />
    </Suspense>
  );
}

function InvitedPageInner() {
  const confirm = useConfirm();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [guests, setGuests] = useState<GuestRow[] | null>(null);
  const [query, setQuery] = useState('');
  const [sideFilter, setSideFilter] = useState<SideFilter>('all');
  const [attendingFilter, setAttendingFilter] = useState<AttendingFilter>('all');
  const [sentFilter, setSentFilter] = useState<YesNoFilter>('all');
  const [openedFilter, setOpenedFilter] = useState<YesNoFilter>('all');
  const [presentFilter, setPresentFilter] = useState<YesNoFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('alpha');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  function load() {
    return fetch('/api/admin/guests')
      .then((r) => r.json())
      .then((d) => setGuests(d.guests || []));
  }

  useEffect(() => {
    load();
  }, []);

  // Deep-linked from the Dashboard — ?side= / ?attending= / ?opened= /
  // ?present= preset the matching filter dropdowns below.
  useEffect(() => {
    const side = searchParams.get('side');
    if (side === 'groom' || side === 'bride') setSideFilter(side);
    const attending = searchParams.get('attending');
    if (attending && ['responded', 'attending', 'yes', 'one_only', 'declined', 'pending'].includes(attending)) {
      setAttendingFilter(attending as AttendingFilter);
    }
    const sent = searchParams.get('sent');
    if (sent === 'yes' || sent === 'no') setSentFilter(sent);
    const opened = searchParams.get('opened');
    if (opened === 'yes' || opened === 'no') setOpenedFilter(opened);
    const present = searchParams.get('present');
    if (present === 'yes' || present === 'no') setPresentFilter(present);
  }, [searchParams]);

  const filtered = useMemo(() => {
    if (!guests) return [];
    const q = query.trim().toLowerCase();
    const list = guests.filter((g) => {
      if (sideFilter !== 'all' && g.guestSide !== sideFilter) return false;
      if (attendingFilter === 'responded' && isPending(g)) return false;
      if (attendingFilter === 'pending' && !isPending(g)) return false;
      // "Attending" = anyone coming at all: full attendance or one of a couple.
      if (attendingFilter === 'attending' && g.rsvp?.attending !== 'yes' && g.rsvp?.attending !== 'one_only') return false;
      if (attendingFilter === 'yes' && g.rsvp?.attending !== 'yes') return false;
      if (attendingFilter === 'one_only' && g.rsvp?.attending !== 'one_only') return false;
      if (attendingFilter === 'declined' && !isDeclined(g.rsvp?.attending)) return false;
      if (sentFilter === 'yes' && !g.inviteSentAt) return false;
      if (sentFilter === 'no' && g.inviteSentAt) return false;
      if (openedFilter === 'yes' && !g.linkOpenedAt) return false;
      if (openedFilter === 'no' && g.linkOpenedAt) return false;
      if (presentFilter === 'yes' && !g.presentAt) return false;
      if (presentFilter === 'no' && g.presentAt) return false;
      if (!q) return true;
      return g.fullName.toLowerCase().includes(q) || g.partnerName?.toLowerCase().includes(q);
    });
    const alpha = (a: GuestRow, b: GuestRow) => a.fullName.localeCompare(b.fullName);
    return [...list].sort((a, b) => {
      if (sortKey === 'invited') return byDateDesc(a.inviteSentAt, b.inviteSentAt) || alpha(a, b);
      // "Date updated" = when the guest's RSVP was last changed (by them or an admin).
      if (sortKey === 'updated') return byDateDesc(a.rsvp?.updatedAt, b.rsvp?.updatedAt) || alpha(a, b);
      return alpha(a, b);
    });
  }, [guests, query, sideFilter, attendingFilter, sentFilter, openedFilter, presentFilter, sortKey]);

  // Human-readable version of the active search/filters, for the WhatsApp export.
  const filterSummary = useMemo(() => {
    const parts: string[] = [];
    if (query.trim()) parts.push(`"${query.trim()}"`);
    if (sideFilter !== 'all') parts.push(sideFilter === 'groom' ? "Groom's side" : "Bride's side");
    if (attendingFilter !== 'all') parts.push(ATTENDING_FILTER_LABEL[attendingFilter]);
    if (sentFilter !== 'all') parts.push(sentFilter === 'yes' ? 'Invitation sent' : 'Invitation not sent');
    if (openedFilter !== 'all') parts.push(openedFilter === 'yes' ? 'Link opened' : 'Link not opened');
    if (presentFilter !== 'all') parts.push(presentFilter === 'yes' ? 'Present' : 'Not present');
    return parts;
  }, [query, sideFilter, attendingFilter, sentFilter, openedFilter, presentFilter]);

  function exportExcel() {
    const { sheetData, columns } = buildExcelSheet(filtered);
    downloadXlsx(sheetData, columns, datedFileName('invited-rsvps'));
  }

  function exportWhatsApp() {
    shareOnWhatsApp(buildWhatsAppList(filtered, filterSummary));
  }

  const hasActiveFilter =
    !!query ||
    sideFilter !== 'all' ||
    attendingFilter !== 'all' ||
    sentFilter !== 'all' ||
    openedFilter !== 'all' ||
    presentFilter !== 'all';

  // Headcount stats for the whole list (unaffected by the filters above) —
  // a couple is one guest row but two people, so it counts as 2 here, same
  // as everywhere else guest counts are shown.
  const stats = useMemo(() => {
    if (!guests) return null;
    let total = 0;
    let responded = 0;
    for (const g of guests) {
      const heads = guestHeads(g);
      total += heads;
      if (!isPending(g)) responded += heads;
    }
    return { total, responded, pending: total - responded };
  }, [guests]);

  function resetFilters() {
    setQuery('');
    setSideFilter('all');
    setAttendingFilter('all');
    setSentFilter('all');
    setOpenedFilter('all');
    setPresentFilter('all');
    router.replace(pathname);
  }

  async function handleResend(g: GuestRow, locale: Locale) {
    // Same as the Guests page's "Send Invitation" button — a plain wa.me
    // "click to chat" link (with the guest's personal /<hash>/<locale> RSVP
    // link pre-filled), opened for the admin to review and send personally.
    // We still record the click below as "invite sent" — there's no
    // delivery receipt from wa.me, so this marks that the admin sent it,
    // not that WhatsApp delivered it.
    window.open(buildInvitationWaLink(g, locale), '_blank', 'noopener,noreferrer');
    const res = await fetch(`/api/admin/guests/${g.id}/save-the-date`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sent: true }),
    });
    if (!res.ok) {
      toast.error("Opened WhatsApp, but couldn't record it as sent");
      return;
    }
    load();
  }

  // Same wa.me flow as handleResend; recording it turns the button blue.
  async function handleReminder(g: GuestRow, locale: Locale) {
    window.open(buildReminderWaLink(g, locale), '_blank', 'noopener,noreferrer');
    if (!(await recordReminder(g, true))) toast.error("Opened WhatsApp, but couldn't record the reminder as sent");
  }

  async function clearReminder(g: GuestRow) {
    if (!(await recordReminder(g, false))) toast.error("Couldn't mark the reminder as not sent");
  }

  async function recordReminder(g: GuestRow, sent: boolean): Promise<boolean> {
    const res = await fetch(`/api/admin/guests/${g.id}/reminder`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sent }),
    }).catch(() => null);
    if (!res?.ok) return false;
    load();
    return true;
  }

  async function setPresent(g: GuestRow, present: boolean) {
    const name = g.fullName + (g.partnerName ? ` & ${g.partnerName}` : '');
    const ok = await confirm(
      present
        ? { title: 'Mark as present?', description: `${name} will be marked as checked in at the event.`, confirmLabel: 'Mark present' }
        : {
            title: 'Clear present status?',
            description: `${name} will no longer be marked as present — use this if it was marked by mistake.`,
            confirmLabel: 'Clear',
            danger: true,
          }
    );
    if (!ok) return;

    const res = await fetch(`/api/admin/guests/${g.id}/present`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ present }),
    });
    if (!res.ok) {
      toast.error('Could not update present status');
      return;
    }
    toast.success(present ? `${name} marked present` : 'Present status cleared');
    load();
  }

  async function handleSetAttending(g: GuestRow, attending: string) {
    if (attending === (g.rsvp?.attending ?? 'pending')) return;
    setUpdatingId(g.id);
    try {
      const res = await fetch(`/api/admin/guests/${g.id}/rsvp`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attending }),
      });
      if (!res.ok) {
        toast.error('Could not update RSVP status');
        return;
      }
      toast.success('RSVP status updated');
      load();
    } catch {
      toast.error('Could not update RSVP status');
    } finally {
      setUpdatingId(null);
    }
  }

  // Same colored pill as the read-only Badge (reuses its exact tone
  // classes) but clickable, with a chevron hinting it opens a menu — the
  // "Resend" WhatsAppSendButton popup is the style reference for the menu.
  function AttendingBadgeMenu({ g }: { g: GuestRow }) {
    const current = g.rsvp?.attending ?? 'pending';
    const isUpdating = updatingId === g.id;
    return (
      <RadixMenu.Root>
        <RadixMenu.Trigger asChild>
          <button
            type="button"
            disabled={isUpdating}
            aria-label={`Change RSVP status for ${g.fullName}`}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium outline-none transition-opacity hover:opacity-80 disabled:opacity-50 ${badgeTones[attendingTone(current)]}`}
          >
            {attendingLabel(current)}
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        </RadixMenu.Trigger>
        <RadixMenu.Portal>
          <RadixMenu.Content
            align="start"
            sideOffset={6}
            className="z-50 min-w-[10rem] overflow-hidden rounded-xl border border-onyx/10 bg-white py-1.5 shadow-lg
              data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:zoom-in-95
              data-[state=closed]:animate-out data-[state=closed]:fade-out"
          >
            {attendingOptionsFor(g.type).map((o) => (
              <RadixMenu.Item
                key={o.value}
                onSelect={() => handleSetAttending(g, o.value)}
                className="cursor-pointer px-3.5 py-2 text-sm text-onyx outline-none transition-colors hover:bg-ivory data-[highlighted]:bg-ivory"
              >
                {o.label}
              </RadixMenu.Item>
            ))}
          </RadixMenu.Content>
        </RadixMenu.Portal>
      </RadixMenu.Root>
    );
  }

  function GuestActions({ g }: { g: GuestRow }) {
    return (
      <div className="flex flex-nowrap items-center gap-1.5">
        <WhatsAppSendButton label="Resend" onSend={(locale) => handleResend(g, locale)} />
        <WhatsAppSendButton
          label="Reminder"
          icon={<IconBell width={14} height={14} />}
          onSend={(locale) => handleReminder(g, locale)}
          sentAt={g.reminderSentAt}
          onClearSent={() => clearReminder(g)}
        />
        {g.presentAt ? (
          <button
            type="button"
            onClick={() => setPresent(g, false)}
            title="Click to clear — e.g. if this was a mistake"
            className="inline-flex items-center gap-1 rounded-full bg-green-600/10 px-2.5 py-1 text-[11px] font-medium text-green-700 transition-colors hover:bg-green-600/20"
          >
            <IconCheck width={12} height={12} />
            Present
          </button>
        ) : !SHOW_PRESENT_BUTTON ? null : (
          <Button variant="outline" size="sm" icon={<IconCheck width={14} height={14} />} onClick={() => setPresent(g, true)}>
            Present
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Invited & RSVP Tracking"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <BulkMessageDialog channel="sms" guests={guests ?? []} />
            <BulkMessageDialog channel="whatsapp" guests={guests ?? []} />
            <RadixMenu.Root>
              <RadixMenu.Trigger asChild>
                <Button variant="outline" size="sm" icon={<IconDownload width={14} height={14} />} disabled={!filtered.length}>
                  Export
                </Button>
              </RadixMenu.Trigger>
              <RadixMenu.Portal>
                <RadixMenu.Content
                  align="end"
                  sideOffset={6}
                  className="z-50 min-w-[12rem] overflow-hidden rounded-xl border border-onyx/10 bg-white py-1.5 shadow-lg
                    data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:zoom-in-95
                    data-[state=closed]:animate-out data-[state=closed]:fade-out"
                >
                  <RadixMenu.Item
                    onSelect={exportExcel}
                    className="flex cursor-pointer items-center gap-2 px-3.5 py-2 text-sm text-onyx outline-none transition-colors hover:bg-ivory data-[highlighted]:bg-ivory"
                  >
                    <IconDownload width={14} height={14} />
                    Excel (.xlsx)
                  </RadixMenu.Item>
                  <RadixMenu.Item
                    onSelect={exportWhatsApp}
                    className="flex cursor-pointer items-center gap-2 px-3.5 py-2 text-sm text-onyx outline-none transition-colors hover:bg-ivory data-[highlighted]:bg-ivory"
                  >
                    <IconWhatsApp width={14} height={14} />
                    WhatsApp
                  </RadixMenu.Item>
                </RadixMenu.Content>
              </RadixMenu.Portal>
            </RadixMenu.Root>
          </div>
        }
        meta={
          stats && (
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-charcoal/55">
              <span>
                <span className="font-semibold text-onyx">{stats.total}</span> total
              </span>
              <span className="text-charcoal/30">·</span>
              <span>
                <span className="font-semibold text-onyx">{stats.responded}</span> RSVP&apos;d
              </span>
              <span className="text-charcoal/30">·</span>
              <span>
                <span className="font-semibold text-onyx">{stats.pending}</span> pending
              </span>
            </div>
          )
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm sm:min-w-[12rem] sm:flex-1">
          <IconSearch width={16} height={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-charcoal/40" />
          <Input placeholder="Search by name…" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={sideFilter}
            onChange={(e) => setSideFilter(e.target.value as SideFilter)}
            className="w-auto min-w-[8.5rem]"
          >
            <option value="all">All sides</option>
            <option value="groom">Groom&apos;s side</option>
            <option value="bride">Bride&apos;s side</option>
          </Select>
          <Select
            value={attendingFilter}
            onChange={(e) => setAttendingFilter(e.target.value as AttendingFilter)}
            className="w-auto min-w-[9rem]"
          >
            <option value="all">All statuses</option>
            <option value="responded">RSVP&apos;d</option>
            <option value="attending">Attending</option>
            <option value="yes">Attending (full)</option>
            <option value="one_only">Only one</option>
            <option value="declined">Declined</option>
            <option value="pending">Pending</option>
          </Select>
          <Select
            value={sentFilter}
            onChange={(e) => setSentFilter(e.target.value as YesNoFilter)}
            className="w-auto min-w-[9.5rem]"
          >
            <option value="all">Invitation sent or not</option>
            <option value="yes">Invitation sent</option>
            <option value="no">Not sent yet</option>
          </Select>
          <Select
            value={openedFilter}
            onChange={(e) => setOpenedFilter(e.target.value as YesNoFilter)}
            className="w-auto min-w-[8.5rem]"
          >
            <option value="all">Link opened or not</option>
            <option value="yes">Link opened</option>
            <option value="no">Link not opened</option>
          </Select>
          <Select
            value={presentFilter}
            onChange={(e) => setPresentFilter(e.target.value as YesNoFilter)}
            className="w-auto min-w-[8.5rem]"
          >
            <option value="all">Present or not</option>
            <option value="yes">Present</option>
            <option value="no">Not present</option>
          </Select>
          <Select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            className="w-auto min-w-[9rem]"
            aria-label="Sort by"
          >
            <option value="alpha">Sort: A–Z</option>
            <option value="invited">Sort: Date invited</option>
            <option value="updated">Sort: Date updated</option>
          </Select>
          <Button variant="ghost" size="sm" disabled={!hasActiveFilter} onClick={resetFilters}>
            Clear filters
          </Button>
        </div>
      </div>

      {guests === null ? (
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : filtered.length === 0 ? (
        <div>
          <EmptyState
            icon={<IconMail width={40} height={40} />}
            title={hasActiveFilter ? 'No guests match your search/filters' : 'No guests match'}
          />
        </div>
      ) : (
        <>
          <div className="hidden md:block">
            <Table>
              <Thead>
                <Tr>
                  <Th className="min-w-[12rem]" count={headcount(filtered)}>
                    Guest
                  </Th>
                  <Th>Invitation sent</Th>
                  <Th>Link opened</Th>
                  <Th>RSVP status</Th>
                  <Th>Allergy / comment</Th>
                  <Th>Wish</Th>
                  <Th>Submitted</Th>
                  <Th>Actions</Th>
                </Tr>
              </Thead>
              <Tbody>
                {filtered.map((g) => (
                  <Tr key={g.id}>
                    <Td className="min-w-[12rem] font-medium">
                      <div className="flex items-center gap-2">
                        {g.type === 'couple' && <Badge tone="green">Couple</Badge>}
                        <span>
                          {g.fullName}
                          {g.partnerName ? ` & ${g.partnerName}` : ''}
                        </span>
                      </div>
                    </Td>
                    <Td>
                      {g.inviteSentAt ? (
                        <Badge tone="green">{new Date(g.inviteSentAt).toLocaleDateString()}</Badge>
                      ) : (
                        <span className="text-charcoal/35">—</span>
                      )}
                    </Td>
                    <Td>{g.linkOpenedAt ? <Badge tone="green">Opened</Badge> : <Badge tone="neutral">Not yet</Badge>}</Td>
                    <Td>
                      <AttendingBadgeMenu g={g} />
                    </Td>
                    <Td className="max-w-[8rem] truncate text-charcoal/70" title={g.rsvp?.allergyComment || undefined}>
                      {g.rsvp?.allergyComment || '—'}
                    </Td>
                    <Td className="max-w-[8rem] truncate text-charcoal/70" title={g.rsvp?.wishText || undefined}>
                      {g.rsvp?.wishText || '—'}
                    </Td>
                    <Td className="whitespace-nowrap text-charcoal/70">
                      {g.rsvp?.submittedAt ? new Date(g.rsvp.submittedAt).toLocaleDateString() : '—'}
                    </Td>
                    <Td>
                      <GuestActions g={g} />
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </div>

          <div className="space-y-3 md:hidden">
            {/* Phones get cards instead of the table, so repeat its "Guest (n)" header here. */}
            <p className="px-1 text-[11px] font-medium uppercase tracking-wide text-charcoal/50">
              Guest <span className="ml-1 text-charcoal/40">({headcount(filtered)})</span>
            </p>
            {filtered.map((g) => (
              <Card key={g.id} padded={false} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {g.type === 'couple' && <Badge tone="green">Couple</Badge>}
                    <p className="text-sm font-medium text-onyx">
                      {g.fullName}
                      {g.partnerName ? ` & ${g.partnerName}` : ''}
                    </p>
                  </div>
                  <AttendingBadgeMenu g={g} />
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {g.inviteSentAt && (
                    <Badge tone="green">Invitation sent {new Date(g.inviteSentAt).toLocaleDateString()}</Badge>
                  )}
                  {g.linkOpenedAt ? <Badge tone="green">Link opened</Badge> : <Badge tone="neutral">Link not opened</Badge>}
                </div>
                {g.rsvp?.allergyComment && (
                  <p className="mt-2 text-xs text-charcoal/60">
                    <span className="font-medium text-charcoal/70">Allergy/comment:</span> {g.rsvp.allergyComment}
                  </p>
                )}
                {g.rsvp?.wishText && (
                  <p className="mt-1 text-xs text-charcoal/60">
                    <span className="font-medium text-charcoal/70">Wish:</span> {g.rsvp.wishText}
                  </p>
                )}
                {g.rsvp?.submittedAt && (
                  <p className="mt-2 text-[11px] text-charcoal/40">
                    Submitted {new Date(g.rsvp.submittedAt).toLocaleString()}
                  </p>
                )}
                <div className="mt-3 border-t border-onyx/10 pt-3">
                  <GuestActions g={g} />
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
