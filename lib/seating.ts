// The seating plan guests are guided with: who sits on which numbered seat,
// where every table and chair stands, and the way there from the entrance.
// Pure and shared by the server, the 2D and 3D plans and the admin exports.

export const MAX_SEATS_PER_TABLE = 11;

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

/** Seats are numbered 1, 2, 3… through the tables in order, guests A–Z at each. */
export function numberSeats(tables: NumberedTable[], guests: NumberedGuest[]) {
  const seatsByGuest = new Map<string, number[]>();
  const planTables: PlanTable[] = [];
  let next = 1;
  for (const table of [...tables].sort((a, b) => a.tableNumber - b.tableNumber)) {
    const firstSeat = next;
    for (const guest of guests.filter((g) => g.tableId === table.id).sort(byName)) {
      const count = seatsNeeded(guest);
      if (count) seatsByGuest.set(guest.id, Array.from({ length: count }, () => next++));
    }
    planTables.push({ number: table.tableNumber, firstSeat, seats: next - firstSeat });
  }
  return { tables: planTables, seatsByGuest };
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

const CHAIR_OFFSET = 6;

export interface Chair extends Point {
  /** Unit vector from the chair towards its table. */
  facing: Point;
  edge: 'front' | 'back' | 'end';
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
  };
}

/** The chair with seat number `seat`, or null if its table isn't on the plan. */
export function findChair(table: PlanTable, seat: number): Chair | null {
  const spot = TABLE_SPOTS[table.number];
  return spot ? chairAt(spot, seat - table.firstSeat, table.seats) : null;
}

/* -------------------------------------------------------------------- route */

export type StepKind = 'enter' | 'bigRoom' | 'aisle' | 'left' | 'right' | 'arrive';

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
  const start = { x: AISLE_X, y: ENTRANCE.y + 42 };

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
    chair.edge === 'back' ? spot.y - 25 : Math.min(spot.y + spot.h + 25, BIG_ROOM.y + BIG_ROOM.h - 7);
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
  const straight: RouteStep[] = spot.turned
    ? [{ kind: 'aisle', at: atY(ENTRANCE.y - 10) }]
    : [
        { kind: 'bigRoom', at: atY(ENTRANCE.y - 10) },
        { kind: 'aisle', at: atY(OPENING.y) },
      ];
  // The seats nearest a doorway are reached before there is an aisle to walk up.
  const firstTurn = walked[turns[0].index] / total;
  const steps: RouteStep[] = [{ kind: 'enter', at: 0 }, ...straight.filter((s) => s.at < firstTurn)];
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
  const spot = table && TABLE_SPOTS[table.number];
  if (!plan.mine || !table || !spot) return null;
  const chairs = plan.mine.seats.map((seat) => chairAt(spot, seat - table.firstSeat, table.seats));
  return { table, spot, chairs, route: routeTo(spot, chairs[0]) };
}
