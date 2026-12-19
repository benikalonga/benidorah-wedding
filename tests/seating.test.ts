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
  routeTo,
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
    const { tables, seatsByGuest } = numberSeats([table(4), table(2), table(1), table(3)], guests);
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
    const { seatsByGuest } = numberSeats([table(1)], guests);
    expect([...seatsByGuest]).toEqual([
      ['C', [1]],
      ['E', [2, 3]],
    ]);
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
      for (const count of [7, 11, 14]) {
        const places = Array.from({ length: count }, (_, i) => chairAt(spot, i, count)).map((c) => `${c.x.toFixed(2)},${c.y.toFixed(2)}`);
        expect(new Set(places).size).toBe(count);
      }
    }
  });
});

describe('The way to a seat', () => {
  const inside = (p: Point, r: Rect, margin = 0) =>
    p.x > r.x + margin && p.x < r.x + r.w - margin && p.y > r.y + margin && p.y < r.y + r.h - margin;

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

  it('has nothing to show without a seat, or at a table that is not on the plan', () => {
    const tables = [{ number: 14, firstSeat: 1, seats: 2 }];
    expect(locateSeat({ tables, mine: null })).toBeNull();
    expect(locateSeat({ tables, mine: { table: 14, seats: [1] } })).toBeNull();
  });
});
