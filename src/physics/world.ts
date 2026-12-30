import { config } from '../config';
import { centroid, fitQuality, polygonArea, type Body } from './body';
import { BOX, boxesTouch, hit, keepInside, outlineBox, pushApart, softenBounce, untangle } from './contacts';
import { integrate, keepShape, updateVelocity } from './solver';

export interface Contact {
  a: Body;
  /** Null for the walls and floor. */
  b: Body | null;
  x: number;
  y: number;
  speed: number;
  /** The way `a` is pushed, and its speed along the surface. See `hit`. */
  nx: number;
  ny: number;
  slide: number;
}

export interface World {
  bodies: Body[];
  /** Strongest contact of each touching pair in the latest step. */
  contacts: Contact[];
  /** True when the whole pile is calm. It then costs nothing until something disturbs it. */
  asleep: boolean;
  add(body: Body): void;
  remove(id: number): void;
  wake(): void;
  /** Move exactly one fixed step forward. */
  step(): void;
}

export interface WorldOptions { gravity?: number; contactDamping?: number }

export function createWorld(options: WorldOptions = {}): World {
  const bodies: Body[] = [];
  const contacts: Contact[] = [];
  const found = new Map<number, Contact>();
  const boxes: Float32Array[] = [];
  let calmTime = 0;
  /** Seconds the whole pile has been slow, but not yet still. */
  let slowTime = 0;

  const record = (a: Body, b: Body | null): void => {
    const key = b ? Math.min(a.id, b.id) * 1e6 + Math.max(a.id, b.id) : a.id * 1e6;
    const old = found.get(key);
    if (!old) {
      const c = { a, b, x: hit.x, y: hit.y, speed: hit.speed, nx: hit.nx, ny: hit.ny, slide: hit.slide };
      found.set(key, c);
      contacts.push(c);
    } else if (hit.speed > old.speed) {
      const turn = a === old.a ? 1 : -1;
      old.x = hit.x; old.y = hit.y; old.speed = hit.speed; old.nx = turn * hit.nx; old.ny = turn * hit.ny; old.slide = hit.slide;
    }
  };

  const smallStep = (h: number): void => {
    const gravity = options.gravity ?? config.gravity;
    for (const b of bodies) { integrate(b, h, gravity); keepShape(b, h); }

    while (boxes.length < bodies.length) boxes.push(new Float32Array(BOX));
    for (let i = 0; i < bodies.length; i++) outlineBox(bodies[i], boxes[i]);
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        if (!boxesTouch(boxes[i], boxes[j])) continue;
        const a = bodies[i], b = bodies[j];
        if (!pushApart(a, b, boxes[i], boxes[j], h)) continue;
        record(a, b);
        a.touched = b.touched = true;
        untangle(a, b, boxes[i], boxes[j], hit.depth, h);
      }
    }

    const contactDamping = options.contactDamping ?? config.contactDamping;
    for (const b of bodies) {
      const { floor, wall } = keepInside(b);
      if (floor) b.touched = true;
      if (floor || wall) record(b, null);
      const speed = updateVelocity(b, h);
      if (floor || wall) softenBounce(b, floor, wall, h);

      // Touching blobs lose a little speed, and slow ones lose more, so piles come to rest.
      if (!b.touched || contactDamping === 0) continue;
      const slow = Math.max(0, 1 - speed / config.settleSpeed);
      const drag = Math.exp(-(contactDamping + config.settleDamping * slow * (1 + config.settleGrowth * slowTime)) * h);
      for (let k = 0; k < 2 * b.n; k++) b.vel[k] *= drag;
    }
  };

  /** Repair blobs that broke, and return the average speed of the fastest blob. */
  const inspect = (): number => {
    let fastest = 0;
    for (const b of bodies) {
      const area = polygonArea(b.pos, b.n);
      if (!(area > 0.25 * b.restArea && area < 4 * b.restArea && fitQuality(b) > 0.4)) {
        for (let k = 0; k < 2 * b.n; k++) {
          b.pos[k] = b.rest[k] + (k % 2 ? b.safeY : b.safeX);
          b.vel[k] = 0;
        }
        b.last.set(b.pos);
        fastest = Infinity;
        continue;
      }
      const c = centroid(b);
      b.safeX = c.x; b.safeY = c.y;
      let sum = 0;
      for (let k = 0; k < 2 * b.n; k += 2) sum += Math.hypot(b.vel[k], b.vel[k + 1]);
      fastest = Math.max(fastest, sum / b.n);
    }
    return fastest;
  };

  const world: World = {
    bodies, contacts, asleep: false,
    add(body) { bodies.push(body); world.wake(); },
    remove(id) {
      const i = bodies.findIndex((b) => b.id === id);
      if (i >= 0) bodies.splice(i, 1);
      world.wake();
    },
    wake() { world.asleep = false; calmTime = slowTime = 0; },
    step() {
      for (const b of bodies) b.last.set(b.pos);
      if (world.asleep) return;
      contacts.length = 0;
      found.clear();
      const dt = 1 / config.stepsPerSecond;
      inspect(); // a broken blob must not disturb its neighbours
      for (let i = 0; i < config.substeps; i++) smallStep(dt / config.substeps);
      const fastest = inspect();
      calmTime = fastest < config.sleepSpeed ? calmTime + dt : 0;
      // A blob balanced on another can creep for many seconds. Holding on more and more firmly ends that smoothly.
      slowTime = fastest < config.settleSpeed ? slowTime + dt : 0;
      if (calmTime >= config.sleepAfter) {
        world.asleep = true;
        for (const b of bodies) b.vel.fill(0);
      }
    },
  };
  return world;
}
