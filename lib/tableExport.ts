// Seating-plan export for the admin Tables page: every table with the
// guests seated at it and their RSVP status, as an Excel sheet or as
// plain text for WhatsApp.

import { guestHeads, headcount } from './headcount';
import { byName, isAttending, numberSeats, type SeatChoices } from './seating';
import { guestDisplayName, rsvpStatusLabel, SIDE_LABEL } from './guestExport';
import type { SheetData } from 'write-excel-file/universal';

export interface SeatingTable {
  id: string;
  tableNumber: number;
  capacity: number;
}

export interface SeatingGuest {
  id: string;
  type: 'single' | 'couple';
  fullName: string;
  partnerName: string | null;
  guestSide: 'groom' | 'bride';
  phoneNumber: string;
  tableId: string | null;
  rsvp: { attending: string } | null;
}

export interface SeatingOptions {
  /** Keep only guests who said yes (full or one of a couple). */
  onlyAttending: boolean;
  /** Drop tables left with no guests (after the attending filter). */
  excludeEmpty: boolean;
}

export interface SeatingGroup {
  /** null for the "No table" group of guests not seated anywhere. */
  table: SeatingTable | null;
  /** `seats` are the numbers guests see on the seating plan, empty for those who didn't say yes. */
  guests: (SeatingGuest & { seats: number[] })[];
}

/**
 * Tables in number order, guests A–Z within each; guests with no table
 * come last as their own group, shown only when there are any.
 */
export function buildSeatingGroups(
  tables: SeatingTable[],
  guests: SeatingGuest[],
  { onlyAttending, excludeEmpty }: SeatingOptions,
  choices: SeatChoices,
): SeatingGroup[] {
  // Numbered from everyone, so the options never change a seat number.
  const { seatsByGuest } = numberSeats(tables, guests, choices);
  const included = guests
    .filter((g) => !onlyAttending || isAttending(g))
    .sort(byName)
    .map((g) => ({ ...g, seats: seatsByGuest.get(g.id) ?? [] }));

  const groups: SeatingGroup[] = [...tables]
    .sort((a, b) => a.tableNumber - b.tableNumber)
    .map((table) => ({ table, guests: included.filter((g) => g.tableId === table.id) }))
    .filter((group) => !excludeEmpty || group.guests.length > 0);

  const tableIds = new Set(tables.map((t) => t.id));
  const unseated = included.filter((g) => !g.tableId || !tableIds.has(g.tableId));
  if (unseated.length) groups.push({ table: null, guests: unseated });
  return groups;
}

function groupTitle(group: SeatingGroup): string {
  if (!group.table) return `No table (${headcount(group.guests)})`;
  return `Table ${group.table.tableNumber} (${headcount(group.guests)} / ${group.table.capacity})`;
}

function optionsSummary({ onlyAttending, excludeEmpty }: SeatingOptions): string {
  return [onlyAttending ? 'Only attending guests' : 'All guests', excludeEmpty ? 'empty tables excluded' : 'empty tables included'].join(', ');
}

/** One sheet: a bold title row per table, then its guests, a blank row between tables. */
export function buildSeatingExcelSheet(groups: SeatingGroup[]) {
  const bold = (value: string) => ({ value, fontWeight: 'bold' as const });
  const text = (value: string) => ({ value, type: String });

  const rows: SheetData = [['No', 'Guest', 'Type', 'People', 'Side', 'Phone', 'RSVP status', 'Seat number'].map(bold)];
  groups.forEach((group, gi) => {
    if (gi > 0) rows.push([]);
    rows.push([bold(groupTitle(group))]);
    if (!group.guests.length) rows.push([null, text('No guests')]);
    group.guests.forEach((g, i) =>
      rows.push([
        { value: i + 1, type: Number },
        text(guestDisplayName(g)),
        text(g.type === 'couple' ? 'Couple' : 'Single'),
        { value: guestHeads(g), type: Number },
        text(SIDE_LABEL[g.guestSide]),
        // String type keeps "+27…" as typed instead of Excel turning it into a number.
        text(g.phoneNumber),
        text(rsvpStatusLabel(g.rsvp?.attending)),
        text(g.seats.join(', ')),
      ]),
    );
  });

  return {
    sheetData: rows,
    columns: [{ width: 22 }, { width: 32 }, { width: 9 }, { width: 8 }, { width: 13 }, { width: 16 }, { width: 13 }, { width: 12 }],
  };
}

function seatText(seats: number[]): string {
  if (!seats.length) return '';
  return `, ${seats.length > 1 ? 'seats' : 'seat'} ${seats.join(' & ')}`;
}

/** Plain text, no emojis — same reason as the other WhatsApp messages. */
export function buildSeatingWhatsAppList(groups: SeatingGroup[], options: SeatingOptions): string {
  const seatedTables = groups.filter((g) => g.table).length;
  const people = headcount(groups.flatMap((g) => g.guests));
  const lines = [
    'Beni & Dorah - Seating plan',
    optionsSummary(options),
    `${people} ${people === 1 ? 'person' : 'people'}, ${seatedTables} ${seatedTables === 1 ? 'table' : 'tables'}`,
  ];
  for (const group of groups) {
    lines.push('', groupTitle(group));
    if (!group.guests.length) lines.push('No guests');
    group.guests.forEach((g, i) =>
      lines.push(`${i + 1}. ${g.type === 'couple' ? 'Couple ' : ''}${guestDisplayName(g)} - ${rsvpStatusLabel(g.rsvp?.attending)}${seatText(g.seats)}`),
    );
  }
  return lines.join('\n');
}
