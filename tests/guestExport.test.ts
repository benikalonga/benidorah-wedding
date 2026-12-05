import { describe, it, expect } from 'vitest';
import { buildExcelSheet, buildWhatsAppList, type ExportGuest } from '@/lib/guestExport';

const single: ExportGuest = {
  type: 'single',
  fullName: 'Thandiwe Nkosi',
  partnerName: null,
  guestSide: 'bride',
  table: { tableNumber: 3 },
  phoneNumber: '+27821234567',
  inviteCode: '123456',
  inviteSentAt: '2026-11-01T10:00:00.000Z',
  linkOpenedAt: null,
  rsvp: null,
};

const couple: ExportGuest = {
  ...single,
  type: 'couple',
  fullName: 'Sipho Dlamini',
  partnerName: 'Lerato Dlamini',
  guestSide: 'groom',
  table: null,
  rsvp: { attending: 'one_only', allergyComment: null, wishText: null, submittedAt: null, updatedAt: null },
};

describe('Excel export', () => {
  it('writes a header row plus one row per guest', () => {
    const { sheetData } = buildExcelSheet([single, couple]);
    expect(sheetData).toHaveLength(3);
    expect(sheetData[0][1]).toMatchObject({ value: 'Guest' });
  });

  it('includes the table number', () => {
    const { sheetData } = buildExcelSheet([single, couple]);
    expect(sheetData[0][5]).toMatchObject({ value: 'Table' });
    expect(sheetData[1][5]).toMatchObject({ value: 3 });
    expect(sheetData[2][5]).toMatchObject({ value: '' });
  });

  it('keeps the phone number as text and counts a couple as 2 people', () => {
    const { sheetData } = buildExcelSheet([couple]);
    const row = sheetData[1];
    expect(row[1]).toMatchObject({ value: 'Sipho Dlamini & Lerato Dlamini' });
    expect(row[3]).toMatchObject({ value: 2 });
    expect(row[6]).toMatchObject({ value: '+27821234567', type: String });
    expect(row[10]).toMatchObject({ value: 'Only one' });
  });
});

describe('WhatsApp export', () => {
  it('lists every guest with status, headcount and active filters', () => {
    const text = buildWhatsAppList([single, couple], ["Bride's side"]);
    expect(text).toContain("Filter: Bride's side");
    expect(text).toContain('3 people (2 invitations)');
    expect(text).toContain('1. Thandiwe Nkosi - Pending - Table 3');
    expect(text).toContain('2. Couple Sipho Dlamini & Lerato Dlamini - Only one - No table');
  });

  it('omits the filter line when nothing is filtered', () => {
    expect(buildWhatsAppList([single], [])).not.toContain('Filter:');
  });
});
