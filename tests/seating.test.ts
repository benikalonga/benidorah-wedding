import { describe, expect, it } from 'vitest';
import {
  BIG_ROOM,
  DJ_AREA,
  ENTRANCE,
  OPENING,
  SMALL_ROOM,
  TABLE_SPOTS,
  alongRoute,
  chairAt,
  locateSeat,
  numberSeats,
  swapSeats,
  routeTo,
  tableSpot,
  terrace,
  type Point,
  type Rect,
} from '@/lib/seating';

const table = (n: number) => ({ id: `t${n}`, tableNumber: n });
const guest = (id: string, tableNumber: number, attending: string | null, type: 'single' | 'couple' = 'single') => ({
  id,
  type,
  fullName: id,
  tableId: `t${tableNumber}`,
  rsvp: attending ? { attending } : null,
});

describe('Seat numbers', () => {
  it('run on from table to table, two for a couple', () => {
    const guests = [
      guest('Anna', 1, 'yes', 'couple'),
      guest('Bob', 1, 'yes'),
      guest('Cleo', 1, 'yes', 'couple'),
      guest('Dan', 2, 'yes'),
      guest('Eve', 4, 'yes', 'couple'),
    ];
    const { tables, seatsByGuest } = numberSeats([table(4), table(2), table(1), table(3)], guests, {});
    expect(seatsByGuest.get('Anna')).toEqual([1, 2]);
    expect(seatsByGuest.get('Bob')).toEqual([3]);
    expect(seatsByGuest.get('Cleo')).toEqual([4, 5]);
    expect(seatsByGuest.get('Dan')).toEqual([6]);
    expect(seatsByGuest.get('Eve')).toEqual([7, 8]);
    expect(tables).toEqual([
      { number: 1, firstSeat: 1, seats: 5 },
      { number: 2, firstSeat: 6, seats: 1 },
      { number: 3, firstSeat: 7, seats: 0 },
      { number: 4, firstSeat: 7, seats: 2 },
    ]);
  });

  it('only go to people who said yes, one for a couple where one comes', () => {
    const guests = [
      guest('A', 1, 'no'),
      guest('B', 1, null, 'couple'),
      guest('C', 1, 'one_only', 'couple'),
      guest('D', 1, 'none', 'couple'),
      guest('E', 1, 'yes', 'couple'),
    ];
    const { seatsByGuest } = numberSeats([table(1)], guests, {});
    expect([...seatsByGuest]).toEqual([
      ['C', [1]],
      ['E', [2, 3]],
    ]);
  });
});

describe('Seats chosen by an admin', () => {
  const guests = [guest('Anna', 1, 'yes', 'couple'), guest('Bob', 1, 'yes'), guest('Cleo', 1, 'yes', 'couple'), guest('Dan', 2, 'yes')];
  const seats = (choices: Record<string, Record<string, number[]>>, list = guests) =>
    Object.fromEntries(numberSeats([table(1), table(2)], list, choices).seatsByGuest);

  it('swaps with whoever had the seats, a couple taking two', () => {
    const before = new Map([['Anna', [1, 2]], ['Bob', [3]], ['Cleo', [4, 5]]]);
    expect(Object.fromEntries(swapSeats(before, 'Anna', [5, 3]))).toEqual({ Anna: [3, 5], Bob: [1], Cleo: [2, 4] });
    expect(Object.fromEntries(swapSeats(before, 'Anna', [2, 3]))).toEqual({ Anna: [2, 3], Bob: [1], Cleo: [4, 5] });
    expect(Object.fromEntries(swapSeats(before, 'Bob', [4]))).toEqual({ Anna: [1, 2], Bob: [4], Cleo: [3, 5] });
  });

  it('keeps chosen chairs and fills the others A–Z', () => {
    expect(seats({ t1: { Bob: [0] } })).toEqual({ Anna: [2, 3], Bob: [1], Cleo: [4, 5], Dan: [6] });
  });

  it('gives every seat once, whatever has changed since', () => {
    const choices = { t1: { Anna: [3, 4], Bob: [0], Cleo: [1, 2], Dan: [0] }, t2: { Dan: [9] } };
    const all = (list: typeof guests) => Object.values(seats(choices, list)).flat().sort((a, b) => a - b);
    expect(all(guests)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(all(guests.slice(0, 2))).toEqual([1, 2, 3]); // Cleo left, so chair 4 is gone
    expect(all([...guests, guest('Eve', 1, 'yes')])).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(all([guest('Anna', 1, 'one_only', 'couple'), ...guests.slice(1)])).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('Chairs', () => {
  it('1–5 near edge from the right, 6–10 far edge from the left, 11 at the outer end', () => {
    for (const n of [1, 2]) {
      const spot = TABLE_SPOTS[n];
      const chairs = Array.from({ length: 11 }, (_, i) => chairAt(spot, i, 11));
      const [x, y] = [chairs.map((c) => c.x), chairs.map((c) => c.y)];
      for (let i = 0; i < 5; i++) {
        expect(y[i]).toBeGreaterThan(spot.y + spot.h);
        expect(y[i + 5]).toBeLessThan(spot.y);
        if (i) expect(x[i]).toBeLessThan(x[i - 1]);
        if (i) expect(x[i + 5]).toBeGreaterThan(x[i + 4]);
      }
      if (spot.side === 'left') expect(x[10]).toBeLessThan(spot.x);
      else expect(x[10]).toBeGreaterThan(spot.x + spot.w);
    }
  });

  it('every chair has its own place, even at an overfull table', () => {
    for (const spot of Object.values(TABLE_SPOTS)) {
      for (const count of [7, 11, 14, 16]) {
        const places = Array.from({ length: count }, (_, i) => chairAt(spot, i, count)).map((c) => `${c.x.toFixed(2)},${c.y.toFixed(2)}`);
        expect(new Set(places).size).toBe(count);
      }
    }
  });
});

const inside = (p: Point, r: Rect, margin = 0) =>
  p.x > r.x + margin && p.x < r.x + r.w - margin && p.y > r.y + margin && p.y < r.y + r.h - margin;

describe('The way to a seat', () => {

  it('goes from the main entrance to every seat without crossing a table, the DJ or a wall', () => {
    for (const [number, spot] of Object.entries(TABLE_SPOTS)) {
      for (let i = 0; i < 11; i++) {
        const name = `table ${number}, chair ${i + 1}`;
        const chair = chairAt(spot, i, 11);
        const route = routeTo(spot, chair);
        expect(route.points[0].y, name).toBeGreaterThan(ENTRANCE.y);
        expect(route.points.at(-1)!.x, name).toBeCloseTo(chair.x);
        expect(route.points.at(-1)!.y, name).toBeCloseTo(chair.y);
        const problems = new Set<string>();
        for (const p of route.points) {
          if (Object.values(TABLE_SPOTS).some((other) => inside(p, other))) problems.add('crosses a table');
          if (inside(p, DJ_AREA)) problems.add('crosses the DJ');
          if (p.y > ENTRANCE.y - 3) {
            if (p.x < ENTRANCE.x1 || p.x > ENTRANCE.x2) problems.add('misses the door');
          } else if (Math.abs(p.y - OPENING.y) < 3) {
            if (p.x < OPENING.x1 || p.x > OPENING.x2) problems.add('misses the opening');
          } else if (!inside(p, p.y < OPENING.y ? BIG_ROOM : SMALL_ROOM, 3)) {
            problems.add('goes through a wall');
          }
        }
        expect([...problems], name).toEqual([]);
      }
    }
  });

  it('says left for left tables and right for right ones, in walking order', () => {
    for (const spot of Object.values(TABLE_SPOTS)) {
      for (let i = 0; i < 11; i++) {
        const { steps } = routeTo(spot, chairAt(spot, i, 11));
        const turn = steps.find((s) => s.kind === 'left' || s.kind === 'right');
        expect(turn?.kind).toBe(spot.side);
        expect(steps.map((s) => s.at)).toEqual(steps.map((s) => s.at).sort((a, b) => a - b));
        expect(steps.at(-1)).toEqual({ kind: 'arrive', at: 1 });
      }
    }
  });

  it('is walked at a steady pace', () => {
    const route = routeTo(TABLE_SPOTS[1], chairAt(TABLE_SPOTS[1], 10, 11));
    const a = alongRoute(route, 0.25).point;
    expect(a.y).toBeCloseTo(route.points[0].y - route.total / 4, 0);
  });

  it('has nothing to show without a seat', () => {
    const tables = [{ number: 14, firstSeat: 1, seats: 2 }];
    expect(locateSeat({ tables, mine: null })).toBeNull();
  });
});

describe('Tables outside', () => {
  const outside = [14, 15, 16, 17, 18].map((n) => tableSpot(n)!);
  const everyTable = [...Object.values(TABLE_SPOTS), ...outside];
  const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  it('stand in pairs in front of the main entrance, either side of the path', () => {
    expect(outside.map((s) => s.side)).toEqual(['left', 'right', 'left', 'right', 'left']);
    for (const spot of outside) {
      expect(spot.outside).toBe(true);
      expect(spot.y).toBeGreaterThan(ENTRANCE.y + 40);
      expect(spot.x + spot.w < ENTRANCE.x1 || spot.x > ENTRANCE.x2).toBe(true);
    }
    expect(outside[2].y).toBeGreaterThan(outside[0].y + outside[0].h);
    for (const [i, a] of outside.entries()) for (const b of outside.slice(i + 1)) expect(overlaps(a, b)).toBe(false);
    expect(tableSpot(0)).toBeNull();
  });

  it('are reached from the door, without going back in or crossing a table', () => {
    for (const spot of outside) {
      for (let i = 0; i < 11; i++) {
        const chair = chairAt(spot, i, 11);
        const route = routeTo(spot, chair);
        const name = `table at ${spot.x},${spot.y}, chair ${i + 1}`;
        expect(route.points.at(-1)!.x, name).toBeCloseTo(chair.x);
        expect(route.points.at(-1)!.y, name).toBeCloseTo(chair.y);
        for (const p of route.points) {
          expect(p.y, name).toBeGreaterThan(ENTRANCE.y + 3);
          expect(everyTable.some((t) => inside(p, t)), name).toBe(false);
        }
        // Walking away from the building, a table on the left of the plan is on your right.
        expect(route.steps[0].kind).toBe('outside');
        expect(route.steps.find((s) => s.kind === 'left' || s.kind === 'right')?.kind, name).toBe(
          spot.side === 'left' ? 'right' : 'left',
        );
        expect(route.steps.at(-1)).toEqual({ kind: 'arrive', at: 1 });
      }
    }
  });

  it('put the guests there on the plan', () => {
    const tables = [{ number: 14, firstSeat: 1, seats: 2 }];
    expect(locateSeat({ tables, mine: { table: 14, seats: [1, 2] } })?.spot.outside).toBe(true);
    expect(terrace(tables)!.y).toBe(ENTRANCE.y);
    expect(terrace([{ number: 3 }])).toBeNull();
  });
});
