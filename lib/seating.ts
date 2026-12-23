// The seating plan guests are guided with: who sits on which numbered seat,
// where every table and chair stands, and the way there from the entrance.
// Pure and shared by the server, the 2D and 3D plans and the admin exports.

/** Seats at a table unless the admin chooses otherwise in Settings. */
export const MAX_SEATS_PER_TABLE = 11;
/** The most the admin can choose: beyond this the chairs no longer fit along a table. */
export const SEAT_LIMIT = 16;

/* ---------------------------------------------------------------- numbering */

interface NumberedTable {
  id: string;
  tableNumber: number;
}

interface NumberedGuest {
  id: string;
  type: 'single' | 'couple';
  fullName: string;
  tableId: string | null;
  rsvp: { attending: string } | null;
}

/** Said yes, in full or for one of a couple. */
export function isAttending(g: { rsvp: { attending: string } | null }): boolean {
  return g.rsvp?.attending === 'yes' || g.rsvp?.attending === 'one_only';
}

/** Chairs a guest needs: only people who said yes get one, two for a full couple. */
export function seatsNeeded(g: Pick<NumberedGuest, 'type' | 'rsvp'>): number {
  if (!isAttending(g)) return 0;
  return g.type === 'couple' && g.rsvp?.attending === 'yes' ? 2 : 1;
}

/** A–Z whatever the device's language, so server and browser always agree. */
export function byName(a: { fullName: string; id: string }, b: { fullName: string; id: string }): number {
  return a.fullName.localeCompare(b.fullName, 'en') || (a.id < b.id ? -1 : 1);
}

export interface PlanTable {
  number: number;
  /** Number of the first seat; the others follow on. */
  firstSeat: number;
  seats: number;
}

/** Chairs an admin gave guests: table id → guest id → places at that table, from 0. */
export type SeatChoices = Record<string, Record<string, number[]>>;

/**
 * Seats are numbered 1, 2, 3… through the tables in order. At each table guests
 * get the chairs an admin chose for them, and the others fill the rest A–Z.
 */
export function numberSeats(tables: NumberedTable[], guests: NumberedGuest[], choices: SeatChoices) {
  const seatsByGuest = new Map<string, number[]>();
  const planTables: PlanTable[] = [];
  let next = 1;
  for (const table of [...tables].sort((a, b) => a.tableNumber - b.tableNumber)) {
    const firstSeat = next;
    const seated = guests.filter((g) => g.tableId === table.id && seatsNeeded(g)).sort(byName);
    next += seated.reduce((sum, g) => sum + seatsNeeded(g), 0);

    const free = new Set(Array.from({ length: next - firstSeat }, (_, i) => i));
    const chosen = seated.map((g) =>
      // Skips chairs that are gone since, e.g. when someone was moved to another table.
      (choices[table.id]?.[g.id] ?? []).slice(0, seatsNeeded(g)).filter((chair) => free.delete(chair)),
    );
    seated.forEach((g, i) => {
      const rest = [...free].slice(0, seatsNeeded(g) - chosen[i].length);
      rest.forEach((chair) => free.delete(chair));
      seatsByGuest.set(g.id, [...chosen[i], ...rest].sort((a, b) => a - b).map((chair) => firstSeat + chair));
    });
    planTables.push({ number: table.tableNumber, firstSeat, seats: next - firstSeat });
  }
  return { tables: planTables, seatsByGuest };
}

/** Everyone's seats at a table once `guestId` takes `wanted`: whoever had those gets the seats left free. */
export function swapSeats(seats: Map<string, number[]>, guestId: string, wanted: number[]): Map<string, number[]> {
  const vacated = (seats.get(guestId) ?? []).filter((s) => !wanted.includes(s));
  return new Map(
    [...seats].map(([id, own]) => [
      id,
      (id === guestId ? [...wanted] : own.map((s) => (wanted.includes(s) ? vacated.shift()! : s))).sort((a, b) => a - b),
    ]),
  );
}

/** What a guest's phone receives: every table's numbers, but nobody else's name. */
export interface SeatPlan {
  tables: PlanTable[];
  /** Null when the guest has no seat, e.g. they never replied to the invitation. */
  mine: { table: number; seats: number[] } | null;
}

/* ------------------------------------------------------------------- layout */

// Traced from the venue's "Glass Amari Floor Plan", in its own drawing units:
// x to the right, y down towards the entrance.

export interface Point {
  x: number;
  y: number;
}

export interface Rect extends Point {
  w: number;
  h: number;
}

/** Metres per drawing unit, taking a table as about 2.4 m long. */
export const METERS_PER_UNIT = 0.0275;

export const BIG_ROOM: Rect = { x: 273, y: 121, w: 376, h: 606 };
export const SMALL_ROOM: Rect = { x: 363, y: 727, w: 200, h: 339 };
/** The opening between the two rooms, and the main entrance in the bottom wall. */
export const OPENING = { x1: 428, x2: 506, y: 727 };
export const ENTRANCE = { x1: 436, x2: 498, y: 1066 };
export const COUPLE_TABLE: Rect = { x: 409, y: 161, w: 120, h: 66 };
export const DJ_AREA: Rect = { x: 490, y: 970, w: 39, h: 41 };

const AISLE_X = 467;

export interface TableSpot extends Rect {
  /** Which side of the aisle it is on. */
  side: 'left' | 'right';
  /** Tables 11–13 are turned lengthways along the aisle. */
  turned: boolean;
  /** On the terrace in front of the main entrance. */
  outside?: boolean;
}

const L = { w: 88, h: 45, turned: false };
const V = { w: 45, h: 89, turned: true };

export const TABLE_SPOTS: Record<number, TableSpot> = {
  1: { x: 320, y: 274, side: 'left', ...L },
  2: { x: 516, y: 274, side: 'right', ...L },
  3: { x: 320, y: 369, side: 'left', ...L },
  4: { x: 516, y: 369, side: 'right', ...L },
  5: { x: 320, y: 464, side: 'left', ...L },
  6: { x: 516, y: 464, side: 'right', ...L },
  7: { x: 320, y: 560, side: 'left', ...L },
  8: { x: 516, y: 560, side: 'right', ...L },
  9: { x: 320, y: 657, side: 'left', ...L },
  10: { x: 516, y: 657, side: 'right', ...L },
  11: { x: 398, y: 762, side: 'left', ...V },
  12: { x: 499, y: 760, side: 'right', ...V },
  13: { x: 399, y: 946, side: 'left', ...V },
};

// Tables 14 and up stand outside, in pairs either side of the path from the main entrance.
const OUTSIDE_TOP = ENTRANCE.y + 70;
const OUTSIDE_ROW = 95;
const OUTSIDE_PATH = 40;
const FIRST_OUTSIDE = 14;

/** Where a table stands: inside as on the venue's plan, or outside from table 14 on. */
export function tableSpot(number: number): TableSpot | null {
  if (TABLE_SPOTS[number]) return TABLE_SPOTS[number];
  if (!Number.isInteger(number) || number < FIRST_OUTSIDE) return null;
  const k = number - FIRST_OUTSIDE;
  const side = k % 2 ? 'right' : 'left';
  return {
    x: side === 'left' ? AISLE_X - OUTSIDE_PATH - L.w : AISLE_X + OUTSIDE_PATH,
    y: OUTSIDE_TOP + Math.floor(k / 2) * OUTSIDE_ROW,
    side,
    outside: true,
    ...L,
  };
}

/** The terrace the outside tables stand on, or null if there are none. */
export function terrace(tables: { number: number }[]): Rect | null {
  const spots = tables.map((t) => tableSpot(t.number)).filter((s) => s?.outside) as TableSpot[];
  if (!spots.length) return null;
  const bottom = Math.max(...spots.map((s) => s.y + s.h)) + 40;
  const half = OUTSIDE_PATH + L.w + 40;
  return { x: AISLE_X - half, y: ENTRANCE.y, w: half * 2, h: bottom - ENTRANCE.y };
}

/** How far down the venue reaches, terrace included. */
export function venueBottom(tables: { number: number }[]): number {
  const outside = terrace(tables);
  return outside ? outside.y + outside.h : ENTRANCE.y;
}

const CHAIR_OFFSET = 6;

export interface Chair extends Point {
  /** Unit vector from the chair towards its table. */
  facing: Point;
  edge: 'front' | 'back' | 'end';
  /** Room along the table for this chair, in drawing units. */
  room: number;
}

/**
 * Chair `index` (from 0) of `count` at a table. Seen from the entrance side:
 * 1–5 along the near edge from right to left, 6–10 along the far edge from
 * left to right, and the 11th at the end away from the aisle (left tables:
 * left end, right tables: right end). Tables 11–13 are turned so that their
 * near edge is the one along the aisle, which puts the 11th at the end
 * nearest the entrance. More than 11 people squeeze in along the edges.
 */
export function chairAt(spot: TableSpot, index: number, count: number): Chair {
  const perEdge = Math.max(5, Math.ceil((count - 1) / 2));
  const long = spot.turned ? spot.h : spot.w;
  const short = spot.turned ? spot.w : spot.h;
  const edge = index < perEdge ? 'front' : index < perEdge * 2 ? 'back' : 'end';

  // As if the table were not turned: u to the right, v towards the entrance.
  let u: number;
  let v: number;
  let facing: Point;
  if (edge === 'end') {
    const out = spot.side === 'left' ? -1 : 1;
    u = out * (long / 2 + CHAIR_OFFSET);
    v = 0;
    facing = { x: -out, y: 0 };
  } else {
    const along = ((index % perEdge) + 0.5) / perEdge - 0.5;
    u = (edge === 'front' ? -along : along) * long;
    v = (edge === 'front' ? 1 : -1) * (short / 2 + CHAIR_OFFSET);
    facing = { x: 0, y: edge === 'front' ? -1 : 1 };
  }

  const turn = ({ x, y }: Point): Point => {
    if (!spot.turned) return { x, y };
    return spot.side === 'left' ? { x: y, y: -x } : { x: -y, y: x };
  };
  const offset = turn({ x: u, y: v });
  return {
    x: spot.x + spot.w / 2 + offset.x,
    y: spot.y + spot.h / 2 + offset.y,
    facing: turn(facing),
    edge,
    room: long / perEdge,
  };
}

/** The chair with seat number `seat`, or null if its table isn't on the plan. */
export function findChair(table: PlanTable, seat: number): Chair | null {
  const spot = tableSpot(table.number);
  return spot ? chairAt(spot, seat - table.firstSeat, table.seats) : null;
}

/* -------------------------------------------------------------------- route */

export type StepKind = 'outside' | 'enter' | 'bigRoom' | 'aisle' | 'left' | 'right' | 'arrive';

export interface RouteStep {
  kind: StepKind;
  /** Share of the route (0–1) already walked when this step begins. */
  at: number;
}

export interface Route {
  /** Evenly and closely spaced, with rounded corners. */
  points: Point[];
  /** Length in drawing units. */
  total: number;
  steps: RouteStep[];
}

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

/** The corners of the way to a chair, keeping to the aisles between tables. */
function corners(spot: TableSpot, chair: Chair): Point[] {
  const out = spot.side === 'left' ? -1 : 1;
  // Outside, the way starts at the door, facing out.
  const start = { x: AISLE_X, y: ENTRANCE.y + (spot.outside ? 12 : 42) };

  if (spot.turned) {
    const wallX = out < 0 ? SMALL_ROOM.x + 7 : SMALL_ROOM.x + SMALL_ROOM.w - 7;
    if (chair.edge === 'front') return [start, { x: AISLE_X, y: chair.y }, chair];
    const nearEnd = Math.min(spot.y + spot.h + 26, ENTRANCE.y - 10);
    if (chair.edge === 'end') return [start, { x: AISLE_X, y: nearEnd }, { x: chair.x, y: nearEnd }, chair];
    // Against the wall: round the end that is clear of the entrance and the DJ.
    const aroundY = spot.y + spot.h + 26 > ENTRANCE.y - 10 ? spot.y - 24 : nearEnd;
    const laneX = out < 0 ? Math.max(spot.x - 22, wallX) : Math.min(spot.x + spot.w + 22, wallX);
    return [start, { x: AISLE_X, y: aroundY }, { x: laneX, y: aroundY }, { x: laneX, y: chair.y }, chair];
  }

  const rowY =
    chair.edge === 'back'
      ? spot.y - 25
      : spot.outside
        ? spot.y + spot.h + 25
        : Math.min(spot.y + spot.h + 25, BIG_ROOM.y + BIG_ROOM.h - 7);
  const turnOff = { x: AISLE_X, y: rowY };
  if (chair.edge !== 'end') return [start, turnOff, { x: chair.x, y: rowY }, chair];
  const endX = chair.x + out * 14;
  return [start, turnOff, { x: endX, y: rowY }, { x: endX, y: chair.y }, chair];
}

const CORNER_RADIUS = 14;
const SPACING = 2;

/** From outside the main entrance to a chair. */
export function routeTo(spot: TableSpot, chair: Chair): Route {
  const path = corners(spot, chair).map(({ x, y }) => ({ x, y }));

  // Round each corner with a small curve.
  const rounded: Point[] = [path[0]];
  const turns: { kind: 'left' | 'right'; index: number }[] = [];
  for (let i = 1; i < path.length - 1; i++) {
    const [a, b, c] = [path[i - 1], path[i], path[i + 1]];
    const r = Math.min(CORNER_RADIUS, distance(a, b) / 2, distance(b, c) / 2);
    const from = { x: b.x + ((a.x - b.x) * r) / distance(a, b), y: b.y + ((a.y - b.y) * r) / distance(a, b) };
    const to = { x: b.x + ((c.x - b.x) * r) / distance(b, c), y: b.y + ((c.y - b.y) * r) / distance(b, c) };
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    // The last corner is only the step in to the chair. y points down, so a positive turn is to the right.
    if (cross && (i < path.length - 2 || path.length === 3)) {
      turns.push({ kind: cross > 0 ? 'right' : 'left', index: rounded.length });
    }
    for (let k = 0; k <= 8; k++) {
      const s = k / 8;
      rounded.push({
        x: (1 - s) ** 2 * from.x + 2 * s * (1 - s) * b.x + s ** 2 * to.x,
        y: (1 - s) ** 2 * from.y + 2 * s * (1 - s) * b.y + s ** 2 * to.y,
      });
    }
  }
  rounded.push(path[path.length - 1]);

  const walked = [0];
  for (let i = 1; i < rounded.length; i++) walked.push(walked[i - 1] + distance(rounded[i - 1], rounded[i]));
  const total = walked[walked.length - 1];

  // Same spacing everywhere, so walking is at a steady pace.
  const n = Math.max(2, Math.round(total / SPACING));
  const points: Point[] = [];
  for (let i = 0, j = 1; i <= n; i++) {
    const d = (i / n) * total;
    while (j < rounded.length - 1 && walked[j] < d) j++;
    const s = (d - walked[j - 1]) / (walked[j] - walked[j - 1] || 1);
    points.push({
      x: rounded[j - 1].x + (rounded[j].x - rounded[j - 1].x) * s,
      y: rounded[j - 1].y + (rounded[j].y - rounded[j - 1].y) * s,
    });
  }

  // The first stretch is straight up the aisle, so distances are just heights.
  const atY = (y: number) => (path[0].y - y) / total;
  const straight: RouteStep[] = spot.outside
    ? []
    : spot.turned
    ? [{ kind: 'aisle', at: atY(ENTRANCE.y - 10) }]
    : [
        { kind: 'bigRoom', at: atY(ENTRANCE.y - 10) },
        { kind: 'aisle', at: atY(OPENING.y) },
      ];
  // The seats nearest a doorway are reached before there is an aisle to walk up.
  const firstTurn = walked[turns[0].index] / total;
  const steps: RouteStep[] = [{ kind: spot.outside ? 'outside' : 'enter', at: 0 }, ...straight.filter((s) => s.at < firstTurn)];
  for (const turn of turns) steps.push({ kind: turn.kind, at: walked[turn.index] / total });
  steps.push({ kind: 'arrive', at: 1 });
  return { points, total, steps };
}

/** Position and direction (unit vector) at a share 0–1 of the route. */
export function alongRoute(route: Route, progress: number): { point: Point; heading: Point } {
  const n = route.points.length - 1;
  const at = Math.min(Math.max(progress, 0), 1) * n;
  const i = Math.min(Math.floor(at), n - 1);
  const [a, b] = [route.points[i], route.points[i + 1]];
  const d = distance(a, b) || 1;
  return {
    point: { x: a.x + (b.x - a.x) * (at - i), y: a.y + (b.y - a.y) * (at - i) },
    heading: { x: (b.x - a.x) / d, y: (b.y - a.y) / d },
  };
}

export function currentStep(route: Route, progress: number): number {
  let current = 0;
  route.steps.forEach((step, i) => {
    if (progress >= step.at) current = i;
  });
  return current;
}

/** Everything the plans need about one guest's seat, or null if it can't be shown. */
export function locateSeat(plan: SeatPlan) {
  const table = plan.tables.find((t) => t.number === plan.mine?.table);
  const spot = table && tableSpot(table.number);
  if (!plan.mine || !table || !spot) return null;
  const chairs = plan.mine.seats.map((seat) => chairAt(spot, seat - table.firstSeat, table.seats));
  return { table, spot, chairs, route: routeTo(spot, chairs[0]) };
}
