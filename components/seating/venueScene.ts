// The admin's 3D room: every chair can be clicked, and is blue once its guest
// has arrived. Built from the same parts as the guests' view.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { tableSpot, type PlanTable } from '@/lib/seating';
import { addChairs, addRooms, addTables, createStage, hideWalls, label, middle, overview, world, type RoomLabels } from './seatScene';

const PRESENT = new THREE.Color(0x2463ff);
const EXPECTED = new THREE.Color(0xa7a2ae);

/** A table, or one of the seats at it. */
export interface Pick {
  table: number;
  seat: number | null;
}

export interface VenueScene {
  setPresent(seats: Set<number>): void;
  /** Flies to a table and points at the seat; null shows the whole room. */
  select(pick: Pick | null): void;
  /** Whether the wheel and vertical swipes are left to the page around it. */
  setPageScroll(on: boolean): void;
  dispose(): void;
}

export function createVenueScene(
  container: HTMLElement,
  options: { tables: PlanTable[]; labels: RoomLabels; reducedMotion: boolean; onPick: (pick: Pick) => void },
): VenueScene {
  const font = getComputedStyle(document.body).fontFamily;
  const { renderer, scene, canvas, dispose: disposeStage } = createStage(container);
  const walls = addRooms(scene, font, options.labels);
  const { places, signs, bodies } = addTables(scene, { tables: options.tables, mine: null }, font, options.labels.couple);

  addChairs(
    scene,
    places.filter((p) => !p.seat).map((p) => p.chair),
    new THREE.MeshStandardMaterial({ color: 0xd4b876, roughness: 0.5 }),
  );
  const seats = places.filter((p) => p.seat);
  const tableOf = (seat: number) => options.tables.find((t) => seat >= t.firstSeat && seat < t.firstSeat + t.seats)!.number;
  const chairs = addChairs(
    scene,
    seats.map((p) => p.chair),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 }),
  );
  seats.forEach((_, i) => chairs.setColorAt(i, EXPECTED));

  /* What points at the chosen seat. */
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.3, 0.38, 48),
    new THREE.MeshBasicMaterial({ color: 0xffc94d, side: THREE.DoubleSide, toneMapped: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  scene.add(ring);
  let pin: THREE.Sprite | null = null;
  function removePin() {
    if (!pin) return;
    scene.remove(pin);
    pin.material.map?.dispose();
    pin.material.dispose();
    pin = null;
  }

  /* Camera */
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 120);
  const controls = new OrbitControls(camera, canvas);
  controls.minDistance = 1.5;
  controls.maxDistance = 34;
  controls.maxPolarAngle = Math.PI / 2 - 0.06;

  let selected: Pick | null = null;
  // False once the admin has turned the room by hand.
  let guided = true;

  function goal() {
    const spot = selected && tableSpot(selected.table);
    if (!spot) return overview(camera, options.tables);
    const target = world(middle(spot), 0.6);
    // From the entrance side, so seats read as they do on the plan.
    const away = 5.2 / Math.min(1, camera.aspect);
    return { position: target.clone().add(new THREE.Vector3(0, away * 0.8, away * 0.6)), target };
  }

  function draw() {
    const near = camera.position.distanceTo(controls.target) < 12;
    hideWalls(walls, near, camera.position, controls.target);
    // Up close its number would hang in front of the chairs; it is on the table as well.
    for (const [number, sign] of signs) sign.visible = !(near && number === selected?.table);
    renderer.render(scene, camera);
  }

  // Drawn only when something changes, so an open dashboard doesn't drain a battery.
  let frame = 0;
  let last = 0;
  function wake() {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(step);
  }
  function step(now: number) {
    frame = 0;
    const dt = Math.min(0.1, Math.max(0, now - last) / 1000);
    last = now;
    let moving = false;
    if (guided) {
      const { position, target } = goal();
      const ease = options.reducedMotion ? 1 : 1 - Math.exp(-dt * 5);
      camera.position.lerp(position, ease);
      controls.target.lerp(target, ease);
      moving = camera.position.distanceTo(position) > 0.01 || controls.target.distanceTo(target) > 0.01;
      controls.update();
    }
    draw();
    if (moving && !frame) frame = requestAnimationFrame(step);
  }
  controls.addEventListener('start', () => {
    guided = false;
  });
  controls.addEventListener('change', wake);

  /* Clicking */
  const raycaster = new THREE.Raycaster();
  function pickAt(event: PointerEvent): Pick | null {
    const box = canvas.getBoundingClientRect();
    const at = { x: event.clientX - box.left, y: event.clientY - box.top };
    raycaster.setFromCamera(new THREE.Vector2((at.x / box.width) * 2 - 1, 1 - (at.y / box.height) * 2), camera);
    const hit = raycaster.intersectObjects([chairs, ...bodies.keys()], false)[0];
    if (hit?.object === chairs) {
      const { seat } = seats[hit.instanceId!];
      return { table: tableOf(seat), seat };
    }
    // Chairs are tiny from far away: the closest one counts, if it is close enough to mean it.
    let best: Pick | null = null;
    let reach = hit ? 5 : 16;
    for (const { chair, seat } of seats) {
      const p = world(chair, 0.55).project(camera);
      if (p.z > 1) continue;
      const d = Math.hypot(((p.x + 1) / 2) * box.width - at.x, ((1 - p.y) / 2) * box.height - at.y);
      if (d < reach) {
        reach = d;
        best = { table: tableOf(seat), seat };
      }
    }
    return best ?? (hit ? { table: bodies.get(hit.object)!, seat: null } : null);
  }

  let pressed: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    pressed = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
  });
  canvas.addEventListener('pointerup', (e) => {
    const still = pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 6;
    pressed = null;
    const pick = still && pickAt(e);
    if (pick) options.onPick(pick);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && !e.buttons) canvas.style.cursor = pickAt(e) ? 'pointer' : 'grab';
  });

  const observer = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = container;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    draw();
    wake();
  });

  const { clientWidth, clientHeight } = container;
  camera.aspect = clientWidth / clientHeight || 1;
  const start = goal();
  camera.position.copy(start.position);
  controls.target.copy(start.target);
  controls.update();
  observer.observe(container);

  return {
    setPresent(present) {
      seats.forEach(({ seat }, i) => chairs.setColorAt(i, present.has(seat) ? PRESENT : EXPECTED));
      // Null while nobody has a seat yet.
      if (chairs.instanceColor) chairs.instanceColor.needsUpdate = true;
      wake();
    },
    select(pick) {
      selected = pick;
      guided = true;
      removePin();
      const place = pick?.seat && seats.find((p) => p.seat === pick.seat);
      ring.visible = !!place;
      if (place) {
        ring.position.copy(world(place.chair, 0.03));
        pin = label(String(place.seat), font, { fill: '#FFC94D', color: '#111014', height: 0.3 });
        pin.position.copy(world(place.chair, 1.3));
        pin.renderOrder = 10;
        pin.material.depthTest = false;
        scene.add(pin);
      }
      wake();
    },
    setPageScroll(on) {
      controls.enableZoom = !on;
      canvas.style.touchAction = on ? 'pan-y' : 'none';
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      disposeStage();
    },
  };
}
