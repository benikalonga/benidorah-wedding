// Export of the admin Invited/RSVPs list — exactly the rows on screen
// (after search, filters and sort), as an Excel sheet or as plain text
// to paste into WhatsApp.

import { guestHeads, headcount } from './headcount';

export interface ExportGuest {
  type: 'single' | 'couple';
  fullName: string;
  partnerName: string | null;
  guestSide: 'groom' | 'bride';
  table: { tableNumber: number } | null;
  phoneNumber: string;
  inviteCode: string;
  inviteSentAt: string | null;
  linkOpenedAt: string | null;
  rsvp: {
    attending: string;
    allergyComment: string | null;
    wishText: string | null;
    submittedAt: string | null;
    updatedAt?: string | null;
  } | null;
}

export function guestDisplayName(g: Pick<ExportGuest, 'fullName' | 'partnerName'>): string {
  return g.fullName + (g.partnerName ? ` & ${g.partnerName}` : '');
}

export function rsvpStatusLabel(status?: string): string {
  if (status === 'yes') return 'Attending';
  if (status === 'one_only') return 'Only one';
  if (status === 'no' || status === 'none') return 'Declined';
  return 'Pending';
}

export const SIDE_LABEL = { groom: "Groom's side", bride: "Bride's side" } as const;

export function tableLabel(g: Pick<ExportGuest, 'table'>): string {
  return g.table ? `Table ${g.table.tableNumber}` : 'No table';
}

function toDate(value: string | null | undefined): Date | null {
  return value ? new Date(value) : null;
}

/** One row per guest, header first — the cells write-excel-file expects. */
export function buildExcelSheet(guests: ExportGuest[]) {
  const header = (value: string) => ({ value, fontWeight: 'bold' as const });
  const text = (value: string | null | undefined) => ({ value: value || '', type: String });
  const date = (value: string | null | undefined) => {
    const d = toDate(value);
    return d ? { value: d, type: Date, format: 'dd/mm/yyyy' } : { value: '', type: String };
  };

  const rows = guests.map((g, i) => [
    { value: i + 1, type: Number },
    text(guestDisplayName(g)),
    text(g.type === 'couple' ? 'Couple' : 'Single'),
    { value: guestHeads(g), type: Number },
    text(SIDE_LABEL[g.guestSide]),
    g.table ? { value: g.table.tableNumber, type: Number } : text(''),
    // String type keeps "+27…" as typed instead of Excel turning it into a number.
    text(g.phoneNumber),
    text(g.inviteCode),
    date(g.inviteSentAt),
    text(g.linkOpenedAt ? 'Yes' : 'No'),
    text(rsvpStatusLabel(g.rsvp?.attending)),
    text(g.rsvp?.allergyComment),
    text(g.rsvp?.wishText),
    date(g.rsvp?.submittedAt),
    date(g.rsvp?.updatedAt),
  ]);

  return {
    sheetData: [
      [
        'No',
        'Guest',
        'Type',
        'People',
        'Side',
        'Table',
        'Phone',
        'Invite code',
        'Invitation sent',
        'Link opened',
        'RSVP status',
        'Allergy / comment',
        'Wish',
        'RSVP submitted',
        'RSVP updated',
      ].map(header),
      ...rows,
    ],
    columns: [
      { width: 5 },
      { width: 32 },
      { width: 9 },
      { width: 8 },
      { width: 13 },
      { width: 7 },
      { width: 16 },
      { width: 11 },
      { width: 15 },
      { width: 11 },
      { width: 13 },
      { width: 30 },
      { width: 30 },
      { width: 15 },
      { width: 15 },
    ],
  };
}

/**
 * Plain-text list for WhatsApp — no emojis, same reason as the invitation
 * messages (they can arrive garbled through wa.me's text parameter).
 */
export function buildWhatsAppList(guests: ExportGuest[], filterSummary: string[]): string {
  const lines = guests.map(
    (g, i) =>
      `${i + 1}. ${g.type === 'couple' ? 'Couple ' : ''}${guestDisplayName(g)} - ${rsvpStatusLabel(g.rsvp?.attending)} - ${tableLabel(g)}`,
  );
  const people = headcount(guests);
  return [
    'Beni & Dorah - Invited / RSVPs',
    ...(filterSummary.length ? [`Filter: ${filterSummary.join(', ')}`] : []),
    `${people} ${people === 1 ? 'person' : 'people'} (${guests.length} ${guests.length === 1 ? 'invitation' : 'invitations'})`,
    '',
    ...lines,
  ].join('\n');
}
