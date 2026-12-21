// The 3D room (three.js), built from lib/seating.ts. Loaded only when a
// guest looks at their seat, never with the rest of the site.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BIG_ROOM,
  COUPLE_TABLE,
  DJ_AREA,
  ENTRANCE,
  METERS_PER_UNIT as M,
  OPENING,
  SMALL_ROOM,
  tableSpot,
  terrace,
  venueBottom,
  alongRoute,
  chairAt,
  locateSeat,
  routeTo,
  type Chair,
  type PlanTable,
  type Point,
  type Rect,
  type SeatPlan,
  type TableSpot,
} from '@/lib/seating';

const GOLD = 0xd4b876;
const IVORY = 0xf5f2ea;
const ONYX = 0x111014;
const ROYAL_BLUE = 0x2f5bd0;
const TABLE_HEIGHT = 0.76;
const PIN_HEIGHT = 1.62;
const WALL_HEIGHT = 3.2;

/** How the camera moves: behind the walkers, above the whole room, or wherever the guest dragged it. */
export type CameraMode = 'follow' | 'overview' | 'free';

export interface RoomLabels {
  entrance: string;
  couple: string;
  dj: string;
}

export interface SeatSceneOptions {
  plan: SeatPlan;
  /** `still` draws a motionless picture of the seat; `walk` the animated way there. */
  mode: 'still' | 'walk';
  labels: RoomLabels;
  reducedMotion: boolean;
  /** The guest took hold of the camera. */
  onDrag?: () => void;
}

export interface SeatScene {
  setProgress(progress: number): void;
  setCamera(mode: CameraMode): void;
  dispose(): void;
}

// The middle of the venue is the middle of the 3D world.
const CENTER = { x: 461, y: 594 };
export const world = (p: Point, height = 0) => new THREE.Vector3((p.x - CENTER.x) * M, height, (p.y - CENTER.y) * M);
export const middle = (r: Rect): Point => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
export const angleOf = (direction: Point) => Math.atan2(direction.x, direction.y);

/** The renderer, an empty lit scene and how to take them down again. */
export function createStage(container: HTMLElement) {
  // Throws when the device has no WebGL; the caller then shows the 2D plan.
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Only the furniture casts shadows, and it never moves.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const canvas = renderer.domElement;
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x17151d);
  scene.fog = new THREE.Fog(0x17151d, 30, 70);

  scene.add(new THREE.HemisphereLight(0xfff1dc, 0x3a3444, 1.5));
  const sun = new THREE.DirectionalLight(0xffe6c0, 1.6);
  sun.position.set(-7, 16, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 17, bottom: -17, near: 1, far: 45 });
  sun.shadow.bias = -0.0006;
  scene.add(sun);

  return {
    renderer,
    scene,
    canvas,
    dispose() {
      scene.traverse((object) => {
        const { geometry, material } = object as THREE.Mesh;
        geometry?.dispose();
        for (const m of [material ?? []].flat() as (THREE.Material & { map?: THREE.Texture | null })[]) {
          m.map?.dispose();
          m.dispose();
        }
      });
      sun.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

/** Far enough back to fit the whole venue, whatever the screen's shape. */
export function overview(camera: THREE.PerspectiveCamera, tables: { number: number }[]) {
  const halfHeight = THREE.MathUtils.degToRad(camera.fov / 2);
  const halfWidth = Math.atan(Math.tan(halfHeight) * camera.aspect);
  // The terrace makes the venue longer.
  const [top, bottom] = [BIG_ROOM.y, venueBottom(tables)];
  const middle = world({ x: CENTER.x, y: (top + bottom) / 2 }).z;
  // The terrace has no walls to lean on, so it gets some room around it.
  const half = ((bottom - top) * M) / 2 + (bottom > ENTRANCE.y ? 2.4 : 0.2);
  const away = Math.min(40, Math.max(half / Math.tan(halfHeight), 6.2 / Math.tan(halfWidth)));
  return {
    position: new THREE.Vector3(0, away * 0.86, middle + away * 0.51),
    target: new THREE.Vector3(0, 0, middle + (bottom > ENTRANCE.y ? 3 : 0.9)),
  };
}

export function createSeatScene(container: HTMLElement, options: SeatSceneOptions): SeatScene {
  const { plan, mode, labels, reducedMotion, onDrag } = options;
  const located = locateSeat(plan)!;
  const { route, chairs } = located;
  const font = getComputedStyle(document.body).fontFamily;

  const { renderer, scene, canvas, dispose: disposeStage } = createStage(container);

  const walls = addRooms(scene, font, labels);
  const mine = new Set(plan.mine!.seats);
  const { places, signs } = addTables(scene, plan, font, labels.couple);
  const ownSign = signs.get(located.table.number);
  const chairsOf = (own: boolean) => places.filter((p) => mine.has(p.seat) === own).map((p) => p.chair);
  addChairs(scene, chairsOf(false), new THREE.MeshStandardMaterial({ color: 0x8d8894, roughness: 0.6 }));
  addChairs(
    scene,
    chairsOf(true),
    new THREE.MeshStandardMaterial({ color: 0xe0a526, roughness: 0.45, emissive: 0xc07d10, emissiveIntensity: 0.55 }),
  );

  /* The guest's own place: a lit chair under a beam of light, with its number above. */
  const seatCenter = chairs.reduce((sum, c) => sum.add(world(c)), new THREE.Vector3()).divideScalar(chairs.length);
  const beams: THREE.MeshBasicMaterial[] = [];
  for (const chair of chairs) {
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.36, 3.4, 32, 1, true),
      new THREE.MeshBasicMaterial({
        map: fadeTexture(),
        color: 0xffdf95,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    beam.position.copy(world(chair, 1.7));
    scene.add(beam);
    beams.push(beam.material);
  }
  const spot = new THREE.SpotLight(0xffdf95, 20, 8, 0.42, 0.6);
  spot.position.copy(seatCenter).setY(5);
  spot.target.position.copy(seatCenter);
  scene.add(spot, spot.target);

  const pin = label(plan.mine!.seats.join(' · '), font, { fill: '#D4B876', color: '#111014', height: 0.32 });
  pin.position.copy(seatCenter).setY(PIN_HEIGHT);
  pin.renderOrder = 10;
  pin.material.depthTest = false;
  scene.add(pin);

  /* Camera */
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 120);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = mode === 'walk';
  controls.minDistance = 1.5;
  controls.maxDistance = 34;
  controls.maxPolarAngle = Math.PI / 2 - 0.06;

  // From behind the chair and a little to the side, looking over it at the table.
  const behind = new THREE.Vector3(-chairs[0].facing.x, 0, -chairs[0].facing.y);
  const aside = new THREE.Vector3(behind.z, 0, -behind.x);
  const seatView = {
    position: seatCenter.clone().addScaledVector(behind, 2.5).addScaledVector(aside, 1.3).setY(3),
    target: seatCenter.clone().addScaledVector(behind, -0.35).setY(0.75),
  };

  let cameraMode: CameraMode = mode === 'still' ? 'free' : 'follow';
  let progress = 0;

  function cameraGoal() {
    if (cameraMode === 'overview') return overview(camera, plan.tables);
    if (progress > 0.96) return seatView;
    const { point, heading } = alongRoute(route, progress);
    const ahead = new THREE.Vector3(heading.x, 0, heading.y);
    const at = world(point);
    return {
      position: at.clone().addScaledVector(ahead, -3.6).setY(2.5),
      target: at.clone().addScaledVector(ahead, 1.6).setY(0.8),
    };
  }

  /** Up close, hides what is in front of the seat: the table's number, and a wall we look in through. */
  function clearTheView() {
    const near = camera.position.distanceTo(controls.target) < 7;
    if (ownSign) ownSign.visible = camera.position.distanceTo(ownSign.position) > 6;
    hideWalls(walls, near, camera.position, controls.target);
  }

  function placeCamera(ease: number) {
    const goal = cameraGoal();
    camera.position.lerp(goal.position, ease);
    controls.target.lerp(goal.target, ease);
  }

  /* The way there, and who is walking it. */
  // Each of a couple has their own way, so nobody cuts across the table to a chair round the corner.
  const ways = chairs.map((chair) => routeTo(located.spot, chair));
  const walkers: ReturnType<typeof createWalker>[] = [];
  let arrows: THREE.Texture | null = null;
  if (mode === 'walk') {
    const ribbon = createRibbon(route.points, route.total);
    arrows = ribbon.arrows;
    scene.add(ribbon.mesh);
    chairs.forEach((_, i) => {
      const walker = createWalker(i ? GOLD : ROYAL_BLUE);
      walkers.push(walker);
      scene.add(walker.group);
    });
  }

  function placeWalkers() {
    const sit = THREE.MathUtils.smoothstep(progress, 0.97, 1);
    const walked = progress * route.total * M;
    // A couple walks side by side up the aisle, and one behind the other between the tables.
    const fromAisle = Math.abs(alongRoute(route, progress).point.x - route.points[0].x);
    const inLine = THREE.MathUtils.smoothstep(fromAisle, 4, 24);
    const catchUp = 1 - THREE.MathUtils.smoothstep(progress, 0.9, 1);
    walkers.forEach((walker, i) => {
      const behindBy = i ? (inLine * catchUp * 24) / route.total : 0;
      const { point, heading } = alongRoute(ways[i], progress - behindBy);
      const aside = walkers.length > 1 ? (i ? -0.27 : 0.27) * (1 - inLine) * (1 - sit) : 0;
      walker.group.position.copy(world(point)).add(new THREE.Vector3(-heading.y * aside, 0, heading.x * aside));
      walker.turnTo(angleOf(sit > 0.5 ? chairs[i].facing : heading));
      walker.stride(walked * 4.4 + i * 0.6, sit);
    });
  }

  const render = () => {
    clearTheView();
    renderer.render(scene, camera);
  };

  function resize() {
    const { clientWidth: w, clientHeight: h } = container;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (mode === 'still') render();
  }

  let frame = 0;

  if (mode === 'still') {
    camera.position.copy(seatView.position);
    controls.target.copy(seatView.target);
    controls.enableDamping = false;
    controls.update();
    // Nothing moves by itself: redrawn only when the guest turns it.
    controls.addEventListener('change', render);
  } else {
    controls.enableDamping = true;
    controls.addEventListener('start', () => {
      cameraMode = 'free';
      onDrag?.();
    });
    placeCamera(1);
    let last = performance.now();
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      placeWalkers();
      walkers.forEach((w) => w.update(dt));
      if (cameraMode !== 'free') placeCamera(reducedMotion ? 1 : 1 - Math.exp(-dt * 2.8));
      if (!reducedMotion) {
        if (arrows) arrows.offset.y = -((now / 1400) % 1);
        for (const beam of beams) beam.opacity = 0.26 + 0.1 * Math.sin(now / 420);
        pin.position.y = PIN_HEIGHT + 0.06 * Math.sin(now / 420);
      }
      controls.update();
      render();
    };
    frame = requestAnimationFrame(loop);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  return {
    setProgress(next) {
      progress = next;
    },
    setCamera(next) {
      cameraMode = next;
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      disposeStage();
    },
  };
}

/* -------------------------------------------------------------------- rooms */

export interface Wall {
  group: THREE.Group;
  from: THREE.Vector3;
  to: THREE.Vector3;
}

/** Whether, seen from above, the line a–b passes through the wall. */
function crosses(wall: Wall, a: THREE.Vector3, b: THREE.Vector3): boolean {
  const side = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x);
  return (
    side(wall.from, wall.to, a) * side(wall.from, wall.to, b) < 0 && side(a, b, wall.from) * side(a, b, wall.to) < 0
  );
}

/** Up close, the wall we look in through is left out. */
export function hideWalls(walls: Wall[], near: boolean, from: THREE.Vector3, to: THREE.Vector3) {
  for (const wall of walls) wall.group.visible = !(near && crosses(wall, from, to));
}

export function addRooms(scene: THREE.Scene, font: string, labels: RoomLabels): Wall[] {
  const ground = new THREE.Mesh(new THREE.CircleGeometry(80, 48), new THREE.MeshStandardMaterial({ color: 0x1d2420, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.03;
  scene.add(ground);

  const tiles = tileTexture();
  for (const room of [BIG_ROOM, SMALL_ROOM]) {
    const map = tiles.clone();
    map.repeat.set((room.w * M) / 1.2, (room.h * M) / 1.2);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(room.w * M, room.h * M),
      new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0.05 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.copy(world(middle(room)));
    floor.receiveShadow = true;
    scene.add(floor);
  }

  // Glass walls in black frames, open where people walk through.
  const bottom = BIG_ROOM.y + BIG_ROOM.h;
  const [bigL, bigR] = [BIG_ROOM.x, BIG_ROOM.x + BIG_ROOM.w];
  const [smallL, smallR] = [SMALL_ROOM.x, SMALL_ROOM.x + SMALL_ROOM.w];
  const lines: [number, number, number, number][] = [
    [bigL, BIG_ROOM.y, bigR, BIG_ROOM.y],
    [bigL, BIG_ROOM.y, bigL, bottom],
    [bigR, BIG_ROOM.y, bigR, bottom],
    [bigL, bottom, OPENING.x1, bottom],
    [OPENING.x2, bottom, bigR, bottom],
    [smallL, bottom, smallL, ENTRANCE.y],
    [smallR, bottom, smallR, ENTRANCE.y],
    [smallL, ENTRANCE.y, ENTRANCE.x1, ENTRANCE.y],
    [ENTRANCE.x2, ENTRANCE.y, smallR, ENTRANCE.y],
  ];
  const glass = new THREE.MeshBasicMaterial({
    color: 0xa9c4d8,
    transparent: true,
    opacity: 0.07,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const black = new THREE.MeshStandardMaterial({ color: 0x2c2a31, roughness: 0.5, metalness: 0.4 });
  let frames: THREE.BufferGeometry[] = [];
  const bar = (w: number, h: number, d: number, at: THREE.Vector3, angle = 0) =>
    frames.push(new THREE.BoxGeometry(w, h, d).rotateY(angle).translate(at.x, at.y, at.z));
  const walls = lines.map(([x1, y1, x2, y2]): Wall => {
    const [a, b] = [world({ x: x1, y: y1 }), world({ x: x2, y: y2 })];
    const length = a.distanceTo(b);
    const angle = y1 === y2 ? 0 : Math.PI / 2;
    const mid = a.clone().lerp(b, 0.5);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(length, WALL_HEIGHT), glass);
    pane.position.copy(mid).setY(WALL_HEIGHT / 2);
    pane.rotation.y = angle;
    const group = new THREE.Group();
    group.add(pane);
    frames = [];
    bar(length, 0.07, 0.07, mid.clone().setY(WALL_HEIGHT), angle);
    bar(length, 0.07, 0.07, mid.clone().setY(0.035), angle);
    const posts = Math.max(1, Math.round(length / 2.1));
    for (let i = 0; i <= posts; i++) bar(0.07, WALL_HEIGHT, 0.07, a.clone().lerp(b, i / posts).setY(WALL_HEIGHT / 2));
    group.add(new THREE.Mesh(mergeGeometries(frames), black));
    scene.add(group);
    return { group, from: a, to: b };
  });
  frames = [];
  for (const gap of [OPENING, ENTRANCE]) {
    bar((gap.x2 - gap.x1) * M, 0.07, 0.07, world({ x: (gap.x1 + gap.x2) / 2, y: gap.y }, WALL_HEIGHT));
  }
  scene.add(new THREE.Mesh(mergeGeometries(frames), black));

  // Strings of warm lights across both rooms.
  const bulbs: number[] = [];
  const string = (from: Point, to: Point) => {
    const n = Math.round((Math.hypot(to.x - from.x, to.y - from.y) * M) / 0.38);
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      const at = world({ x: from.x + (to.x - from.x) * s, y: from.y + (to.y - from.y) * s }, WALL_HEIGHT - Math.sin(s * Math.PI) * 0.3);
      bulbs.push(at.x, at.y, at.z);
    }
  };
  for (let y = BIG_ROOM.y + 50; y < bottom; y += 101) string({ x: bigL, y }, { x: bigR, y });
  for (let y = SMALL_ROOM.y + 60; y < ENTRANCE.y; y += 110) string({ x: smallL, y }, { x: smallR, y });
  const bulbGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(bulbs, 3));
  scene.add(
    new THREE.Points(
      bulbGeometry,
      new THREE.PointsMaterial({ map: glowTexture(), color: 0xffd58a, size: 0.2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    ),
  );

  // Main entrance: a golden frame and a mat.
  const gold = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.3, metalness: 0.6, emissive: 0x6b5220, emissiveIntensity: 0.6 });
  const doorWidth = (ENTRANCE.x2 - ENTRANCE.x1) * M;
  const door = world({ x: (ENTRANCE.x1 + ENTRANCE.x2) / 2, y: ENTRANCE.y });
  const arch = [
    new THREE.BoxGeometry(0.12, WALL_HEIGHT, 0.14).translate(-doorWidth / 2, WALL_HEIGHT / 2, 0),
    new THREE.BoxGeometry(0.12, WALL_HEIGHT, 0.14).translate(doorWidth / 2, WALL_HEIGHT / 2, 0),
    new THREE.BoxGeometry(doorWidth + 0.12, 0.12, 0.14).translate(0, WALL_HEIGHT, 0),
  ];
  const archMesh = new THREE.Mesh(mergeGeometries(arch), gold);
  archMesh.position.copy(door);
  scene.add(archMesh);
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(doorWidth, 1.6), new THREE.MeshStandardMaterial({ color: 0x6d1f2b, roughness: 0.95 }));
  mat.rotation.x = -Math.PI / 2;
  mat.position.copy(door).add(new THREE.Vector3(0, -0.01, 0.85));
  scene.add(mat);
  const sign = label(labels.entrance, font, { fill: '#111014', color: '#D4B876', height: 0.4 });
  sign.position.copy(door).setY(WALL_HEIGHT + 0.4);
  scene.add(sign);

  // DJ booth
  const dj = world(middle(DJ_AREA));
  const booth = new THREE.Mesh(new THREE.BoxGeometry(DJ_AREA.w * M, 1, 0.55), new THREE.MeshStandardMaterial({ color: 0x24222b, roughness: 0.4 }));
  booth.position.copy(dj).setY(0.5);
  booth.castShadow = true;
  const strip = new THREE.Mesh(new THREE.BoxGeometry(DJ_AREA.w * M + 0.02, 0.05, 0.57), new THREE.MeshBasicMaterial({ color: ROYAL_BLUE }));
  strip.position.copy(dj).setY(0.85);
  const djSign = label(labels.dj, font, { fill: '#2F5BD0', color: '#ffffff', height: 0.3 });
  djSign.position.copy(dj).setY(1.5);
  scene.add(booth, strip, djSign);
  return walls;
}

/* ------------------------------------------------------------------- tables */

/** A chair in the room; seat 0 is the couple's own. */
export interface Place {
  chair: Chair;
  seat: number;
}

/** Every table with its number; the chairs are only listed, for `addChairs`. */
export function addTables(scene: THREE.Scene, plan: SeatPlan, font: string, coupleName: string) {
  const mine = new Set(plan.mine?.seats);
  const cloth = new THREE.MeshStandardMaterial({ color: IVORY, roughness: 0.9 });
  const gold = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.35, metalness: 0.5 });
  const flame = new THREE.MeshBasicMaterial({ color: 0xffd27a });

  function addTable(rect: Rect, top: THREE.Texture | null, candles: Point[]) {
    const [w, d] = [rect.w * M, rect.h * M];
    const at = world(middle(rect));
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, TABLE_HEIGHT, d), cloth);
    body.position.copy(at).setY(TABLE_HEIGHT / 2);
    body.castShadow = body.receiveShadow = true;
    scene.add(body);
    if (top) {
      const surface = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: top, roughness: 0.9 }));
      surface.rotation.x = -Math.PI / 2;
      surface.position.copy(at).setY(TABLE_HEIGHT + 0.004);
      surface.receiveShadow = true;
      scene.add(surface);
    }
    for (const c of candles) {
      const base = world(c, TABLE_HEIGHT);
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.16, 12), gold);
      stick.position.copy(base).y += 0.08;
      const fire = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 10), flame);
      fire.scale.y = 1.7;
      fire.position.copy(base).y += 0.2;
      scene.add(stick, fire);
    }
    return body;
  }

  const lawn = terrace(plan.tables);
  if (lawn) {
    const map = tileTexture();
    map.repeat.set((lawn.w * M) / 1.2, (lawn.h * M) / 1.2);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(lawn.w * M, lawn.h * M),
      new THREE.MeshStandardMaterial({ map, color: 0xd8d0c4, roughness: 0.8 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.copy(world(middle(lawn), -0.01));
    floor.receiveShadow = true;
    scene.add(floor);
  }

  const places: Place[] = [];
  const signs = new Map<number, THREE.Sprite>();
  const bodies = new Map<THREE.Object3D, number>();
  for (const table of plan.tables) {
    const spot = tableSpot(table.number);
    if (!spot) continue;
    const isMine = table.number === plan.mine?.table;
    const c = middle(spot);
    const away = spot.turned ? { x: 0, y: 19 } : { x: 19, y: 0 };
    const body = addTable(spot, tableTexture(table, spot, mine, font), [
      { x: c.x - away.x, y: c.y - away.y },
      { x: c.x + away.x, y: c.y + away.y },
    ]);
    const sign = label(String(table.number), font, {
      fill: isMine ? '#F5F2EA' : '#111014',
      color: isMine ? '#111014' : '#F5F2EA',
      height: isMine ? 0.42 : 0.34,
    });
    sign.position.copy(world(c, isMine ? 2.15 : 1.5));
    scene.add(sign);
    signs.set(table.number, sign);
    bodies.set(body, table.number);
    for (let i = 0; i < table.seats; i++) {
      places.push({ chair: chairAt(spot, i, table.seats), seat: table.firstSeat + i });
    }
  }

  // The couple, facing their guests.
  addTable(COUPLE_TABLE, null, [
    { x: COUPLE_TABLE.x + 20, y: COUPLE_TABLE.y + 33 },
    { x: COUPLE_TABLE.x + 100, y: COUPLE_TABLE.y + 33 },
  ]);
  const runner = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.01, COUPLE_TABLE.h * M + 0.02), gold);
  runner.position.copy(world(middle(COUPLE_TABLE), TABLE_HEIGHT + 0.006));
  const coupleSign = label(coupleName, font, { fill: '#D4B876', color: '#111014', height: 0.4 });
  coupleSign.position.copy(world(middle(COUPLE_TABLE), 1.75));
  scene.add(runner, coupleSign);
  for (const x of [COUPLE_TABLE.x + 42, COUPLE_TABLE.x + 78]) {
    places.push({ chair: { x, y: COUPLE_TABLE.y - 6, facing: { x: 0, y: 1 }, edge: 'back', room: 36 }, seat: 0 });
  }

  return { places, signs, bodies };
}

export function addChairs(scene: THREE.Scene, list: Chair[], material: THREE.Material) {
  const mesh = new THREE.InstancedMesh(chairGeometry(), material, list.length);
  const at = new THREE.Object3D();
  list.forEach((c, i) => {
    at.position.copy(world(c));
    at.rotation.y = angleOf(c.facing);
    // Narrower when many share one side of a table, so they don't overlap.
    at.scale.set(Math.min(1, (c.room * M) / 0.44), 1, 1);
    at.updateMatrix();
    mesh.setMatrixAt(i, at.matrix);
  });
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

/** A banquet chair facing +z, its seat centred on the origin. */
function chairGeometry() {
  const w = 0.38;
  const parts = [new THREE.BoxGeometry(w, 0.06, 0.38).translate(0, 0.46, 0), new THREE.BoxGeometry(w, 0.44, 0.04).translate(0, 0.74, -0.18)];
  for (const x of [-1, 1]) for (const z of [-1, 1]) parts.push(new THREE.BoxGeometry(0.035, 0.46, 0.035).translate(x * 0.165, 0.23, z * 0.165));
  return mergeGeometries(parts);
}

/** The table seen from above: its number in the middle and each seat number in front of its chair. */
function tableTexture(table: PlanTable, spot: TableSpot, mine: Set<number>, font: string) {
  const scale = 8;
  const { canvas, ctx } = sheet(spot.w * scale, spot.h * scale);
  ctx.fillStyle = '#F5F2EA';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const size = Math.min(7, 70 / Math.max(table.seats, 10));
  for (let i = 0; i < table.seats; i++) {
    const chair = chairAt(spot, i, table.seats);
    const x = chair.x + chair.facing.x * 13 - spot.x;
    const y = chair.y + chair.facing.y * 13 - spot.y;
    const lit = mine.has(table.firstSeat + i);
    if (lit) {
      ctx.fillStyle = '#E0A526';
      ctx.beginPath();
      ctx.arc(x, y, size * 0.95, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#111014';
    ctx.font = `700 ${size}px ${font}`;
    ctx.fillText(String(table.firstSeat + i), x, y + size * 0.06);
  }
  ctx.fillStyle = '#B08D3F';
  ctx.font = `700 15px ${font}`;
  ctx.fillText(String(table.number), spot.w / 2, spot.h / 2 + 1);
  return texture(canvas);
}

/* --------------------------------------------------------------- the walk */

function createRibbon(points: Point[], total: number) {
  const half = 0.17;
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  points.forEach((p, i) => {
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const side = { x: -(b.y - a.y) / d, y: (b.x - a.x) / d };
    const at = world(p, 0.025);
    positions.push(at.x - side.x * half, at.y, at.z - side.y * half, at.x + side.x * half, at.y, at.z + side.y * half);
    const along = ((i / (points.length - 1)) * total * M) / 0.55;
    uvs.push(0, along, 1, along);
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);

  const { canvas, ctx } = sheet(128, 192);
  ctx.fillStyle = 'rgba(255, 200, 87, 0.3)';
  ctx.fillRect(0, 0, 128, 192);
  ctx.strokeStyle = '#FFD66B';
  ctx.lineWidth = 24;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(26, 120);
  ctx.lineTo(64, 78);
  ctx.lineTo(102, 120);
  ctx.stroke();
  const arrows = texture(canvas);
  arrows.wrapT = THREE.RepeatWrapping;
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ map: arrows, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
  );
  return { mesh, arrows };
}

/** A simple figure, 1.65 m tall, that swings its arms and legs as it walks. */
function createWalker(color: number) {
  const group = new THREE.Group();
  const figure = new THREE.Group();
  group.add(figure);
  const clothes = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: ONYX, roughness: 0.7 });
  const skin = new THREE.MeshStandardMaterial({ color: 0x8a5a3c, roughness: 0.7 });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, y: number, parent: THREE.Object3D = figure) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    parent.add(mesh);
  };
  add(new THREE.CapsuleGeometry(0.17, 0.38, 6, 20), clothes, 1.07);
  add(new THREE.SphereGeometry(0.135, 24, 20), skin, 1.53);
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.34, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.035;
  group.add(shadow);

  const limb = (x: number, y: number, length: number, radius: number, material: THREE.Material) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    add(new THREE.CapsuleGeometry(radius, length, 4, 12), material, -length / 2 - radius, pivot);
    figure.add(pivot);
    return pivot;
  };
  const legs = [limb(-0.085, 0.84, 0.66, 0.07, dark), limb(0.085, 0.84, 0.66, 0.07, dark)];
  const arms = [limb(-0.225, 1.33, 0.42, 0.048, clothes), limb(0.225, 1.33, 0.42, 0.048, clothes)];

  let goal: number | null = null;
  return {
    group,
    turnTo(angle: number) {
      if (goal === null) group.rotation.y = angle;
      goal = angle;
    },
    /** `sitting` goes from 0 (walking) to 1 (seated). */
    stride(phase: number, sitting: number) {
      const swing = Math.sin(phase) * 0.5 * (1 - sitting);
      const forward = (-Math.PI / 2) * sitting;
      legs[0].rotation.x = forward + swing;
      legs[1].rotation.x = forward - swing;
      arms[0].rotation.x = forward * 0.35 - swing;
      arms[1].rotation.x = forward * 0.35 + swing;
      figure.position.y = -0.27 * sitting;
    },
    update(dt: number) {
      if (goal === null) return;
      const diff = Math.atan2(Math.sin(goal - group.rotation.y), Math.cos(goal - group.rotation.y));
      group.rotation.y += diff * (1 - Math.exp(-dt * 9));
    },
  };
}

/* ----------------------------------------------------------------- textures */

function sheet(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext('2d')! };
}

function texture(canvas: HTMLCanvasElement) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

function tileTexture() {
  const { canvas, ctx } = sheet(256, 256);
  ctx.fillStyle = '#8f857a';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#978d81';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillRect(128, 128, 128, 128);
  ctx.strokeStyle = 'rgba(40, 34, 30, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.strokeRect(128, 128, 128, 128);
  const map = texture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

/** Bright at the bottom, gone at the top. */
function fadeTexture() {
  const { canvas, ctx } = sheet(4, 128);
  const gradient = ctx.createLinearGradient(0, 0, 0, 128);
  gradient.addColorStop(0, '#000');
  gradient.addColorStop(1, '#fff');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 4, 128);
  return texture(canvas);
}

function glowTexture() {
  const { canvas, ctx } = sheet(64, 64);
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(0.25, 'rgba(255,255,255,0.7)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return texture(canvas);
}

/** A rounded tag that always faces the camera. `height` is in metres. */
export function label(text: string, font: string, { fill, color, height }: { fill: string; color: string; height: number }) {
  const { canvas, ctx } = sheet(1, 1);
  const face = `700 64px ${font}`;
  ctx.font = face;
  canvas.width = Math.max(108, Math.ceil(ctx.measureText(text).width) + 60);
  canvas.height = 108;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(54, 54, 52, Math.PI / 2, Math.PI * 1.5);
  ctx.arc(canvas.width - 54, 54, 52, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  ctx.font = face;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, 58);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture(canvas), transparent: true, toneMapped: false, fog: false }));
  sprite.scale.set((height * canvas.width) / canvas.height, height, 1);
  return sprite;
}
