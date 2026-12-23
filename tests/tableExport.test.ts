import { describe, it, expect } from 'vitest';
import {
  buildSeatingExcelSheet,
  buildSeatingGroups,
  buildSeatingWhatsAppList,
  type SeatingGuest,
  type SeatingTable,
} from '@/lib/tableExport';

const tables: SeatingTable[] = [
  { id: 't2', tableNumber: 2, capacity: 8 },
  { id: 't1', tableNumber: 1, capacity: 10 },
  { id: 't3', tableNumber: 3, capacity: 10 },
];

const guest = (fullName: string, tableId: string | null, attending: string | null, type: 'single' | 'couple' = 'single'): SeatingGuest => ({
  id: fullName,
  type,
  fullName,
  partnerName: type === 'couple' ? 'Partner' : null,
  guestSide: 'bride',
  phoneNumber: '+27820000000',
  tableId,
  rsvp: attending ? { attending } : null,
});

const guests = [
  guest('Zola', 't1', 'yes'),
  guest('Amani', 't1', null),
  guest('Busi', 't2', 'one_only', 'couple'),
  guest('Chidi', 't2', 'no'),
  guest('Dumi', null, 'yes'),
];

describe('Seating groups', () => {
  it('defaults: only attending guests, empty tables dropped, tables in number order', () => {
    const groups = buildSeatingGroups(tables, guests, { onlyAttending: true, excludeEmpty: true }, {});
    expect(groups.map((g) => g.table?.tableNumber ?? 'none')).toEqual([1, 2, 'none']);
    expect(groups[0].guests.map((g) => g.fullName)).toEqual(['Zola']);
    expect(groups[1].guests.map((g) => g.fullName)).toEqual(['Busi']);
    expect(groups[2].guests.map((g) => g.fullName)).toEqual(['Dumi']);
  });

  it('all guests, A–Z within each table', () => {
    const groups = buildSeatingGroups(tables, guests, { onlyAttending: false, excludeEmpty: true }, {});
    expect(groups[0].guests.map((g) => g.fullName)).toEqual(['Amani', 'Zola']);
    expect(groups[1].guests.map((g) => g.fullName)).toEqual(['Busi', 'Chidi']);
  });

  it('keeps empty tables when asked', () => {
    const groups = buildSeatingGroups(tables, guests, { onlyAttending: true, excludeEmpty: false }, {});
    expect(groups.map((g) => g.table?.tableNumber ?? 'none')).toEqual([1, 2, 3, 'none']);
    expect(groups[2].guests).toEqual([]);
  });
});

describe('Seating exports', () => {
  const options = { onlyAttending: true, excludeEmpty: false };
  const groups = buildSeatingGroups(tables, guests, options, {});

  it('WhatsApp text has a titled block per table with headcount / capacity', () => {
    const text = buildSeatingWhatsAppList(groups, options);
    expect(text).toContain('Only attending guests, empty tables included');
    expect(text).toContain('4 people, 3 tables');
    expect(text).toContain('Table 1 (1 / 10)\n1. Zola - Attending, seat 1');
    expect(text).toContain('Table 2 (2 / 8)\n1. Couple Busi & Partner - Only one, seat 2');
    expect(text).toContain('Table 3 (0 / 10)\nNo guests');
    expect(text).toContain('No table (1)\n1. Dumi - Attending');
  });

  it('Excel sheet has a title row per table followed by its guests', () => {
    const { sheetData } = buildSeatingExcelSheet(groups);
    expect(sheetData[1]).toEqual([{ value: 'Table 1 (1 / 10)', fontWeight: 'bold' }]);
    expect(sheetData[2]?.[1]).toMatchObject({ value: 'Zola' });
    expect(sheetData[2]?.[5]).toMatchObject({ value: '+27820000000', type: String });
    expect(sheetData[2]?.[7]).toMatchObject({ value: '1' });
  });
});
