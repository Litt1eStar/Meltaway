import { config } from '../config';
import type { Body } from './body';
import { BOX, hit, keepInsideFast, outlineBox, pushApart, softenBounce, untangle } from './contacts';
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
  /** Increments whenever bodies change or an active step runs. */
  version: number;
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
  const contactPool: Contact[] = [];
  let poolUsed = 0;
  const found = new Map<number, Contact>();
  let boxCap = 16;
  let boxData = new Float32Array(boxCap * BOX);
  let boxes: Float32Array[] = Array.from({ length: boxCap }, (_, i) => boxData.subarray(i * BOX, (i + 1) * BOX));
  let calmTime = 0;
  /** Seconds the whole pile has been slow, but not yet still. */
  let slowTime = 0;
  let lastSynced = false;

  const ensureBoxes = (count: number): void => {
    if (count <= boxCap) return;
    while (boxCap < count) boxCap *= 2;
    boxData = new Float32Array(boxCap * BOX);
    boxes = Array.from({ length: boxCap }, (_, i) => boxData.subarray(i * BOX, (i + 1) * BOX));
  };

  const record = (a: Body, b: Body | null): void => {
    const key = b ? (a.id < b.id ? a.id * 1e6 + b.id : b.id * 1e6 + a.id) : a.id * 1e6;
    const old = found.get(key);
    if (!old) {
      let c = contactPool[poolUsed];
      if (!c) {
        c = { a, b, x: hit.x, y: hit.y, speed: hit.speed, nx: hit.nx, ny: hit.ny, slide: hit.slide };
        contactPool.push(c);
      } else {
        c.a = a; c.b = b; c.x = hit.x; c.y = hit.y; c.speed = hit.speed; c.nx = hit.nx; c.ny = hit.ny; c.slide = hit.slide;
      }
      poolUsed++;
      found.set(key, c);
      contacts.push(c);
    } else if (hit.speed > old.speed) {
      const turn = a === old.a ? 1 : -1;
      old.x = hit.x; old.y = hit.y; old.speed = hit.speed; old.nx = turn * hit.nx; old.ny = turn * hit.ny; old.slide = hit.slide;
    }
  };

  const smallStep = (h: number): void => {
    const gravity = options.gravity ?? config.gravity;
    const count = bodies.length;
    for (let i = 0; i < count; i++) {
      const b = bodies[i];
      integrate(b, h, gravity);
      keepShape(b, h);
    }

    ensureBoxes(count);
    for (let i = 0; i < count; i++) outlineBox(bodies[i], boxes[i]);
    for (let i = 0; i < count; i++) {
      const boxA = boxes[i];
      const a0 = boxA[0], a1 = boxA[1], a2 = boxA[2], a3 = boxA[3];
      const a = bodies[i];
      for (let j = i + 1; j < count; j++) {
        const boxB = boxes[j];
        if (!(a0 < boxB[2] && boxB[0] < a2 && a1 < boxB[3] && boxB[1] < a3)) continue;
        const b = bodies[j];
        if (!pushApart(a, b, boxA, boxB, h)) continue;
        record(a, b);
        a.touched = b.touched = true;
        untangle(a, b, boxA, boxB, hit.depth, h);
      }
    }

    const contactDamping = options.contactDamping ?? config.contactDamping;
    for (let i = 0; i < count; i++) {
      const b = bodies[i];
      const flags = keepInsideFast(b);
      const floor = (flags & 1) !== 0;
      const wall = flags & 4 ? 1 : flags & 2 ? -1 : 0;
      if (floor) b.touched = true;
      if (flags !== 0) record(b, null);
      const speed = updateVelocity(b, h);
      if (flags !== 0) softenBounce(b, floor, wall, h);

      // Touching blobs lose a little speed, and slow ones lose more, so piles come to rest.
      if (!b.touched || contactDamping === 0) continue;
      const slow = Math.max(0, 1 - speed / config.settleSpeed);
      const drag = Math.exp(-(contactDamping + config.settleDamping * slow * (1 + config.settleGrowth * slowTime)) * h);
      const vel = b.vel, m = 2 * b.n;
      for (let k = 0; k < m; k++) vel[k] *= drag;
    }
  };

  /** Repair blobs that broke, and return the average speed of the fastest blob. */
  const inspect = (needSpeed: boolean): number => {
    let fastest = 0;
    const count = bodies.length;
    for (let i = 0; i < count; i++) {
      const b = bodies[i];
      const { pos, rest, vel, n } = b, m = 2 * n;
      let area2 = 0, cx = 0, cy = 0;
      let px = pos[m - 2], py = pos[m - 1];
      for (let k = 0; k < m; k += 2) {
        const x = pos[k], y = pos[k + 1];
        area2 += px * y - x * py;
        cx += x; cy += y;
        px = x; py = y;
      }
      const area = area2 * 0.5;
      cx /= n; cy /= n;
      let ok = area > 0.25 * b.restArea && area < 4 * b.restArea;
      if (ok) {
        let dot = 0, cross = 0, size = b.restSize;
        const needSize = size === 0;
        for (let k = 0; k < m; k += 2) {
          const x = pos[k] - cx, y = pos[k + 1] - cy, rx = rest[k], ry = rest[k + 1];
          dot += rx * x + ry * y;
          cross += rx * y - ry * x;
          if (needSize) size += rx * rx + ry * ry;
        }
        ok = Math.sqrt(dot * dot + cross * cross) / size > 0.4;
      }
      if (!ok) {
        const sx = b.safeX, sy = b.safeY;
        for (let k = 0; k < m; k += 2) {
          pos[k] = rest[k] + sx;
          pos[k + 1] = rest[k + 1] + sy;
          vel[k] = 0;
          vel[k + 1] = 0;
        }
        b.last.set(pos);
        fastest = Infinity;
        continue;
      }
      b.safeX = cx; b.safeY = cy;
      if (needSpeed) {
        let sum = 0;
        for (let k = 0; k < m; k += 2) {
          const vx = vel[k], vy = vel[k + 1];
          sum += Math.sqrt(vx * vx + vy * vy);
        }
        const avg = sum / n;
        if (avg > fastest) fastest = avg;
      }
    }
    return fastest;
  };

  const world: World = {
    bodies, contacts, asleep: false, version: 0,
    add(body) { bodies.push(body); world.version++; world.wake(); },
    remove(id) {
      const i = bodies.findIndex((b) => b.id === id);
      if (i >= 0) bodies.splice(i, 1);
      world.version++;
      world.wake();
    },
    wake() { world.asleep = false; lastSynced = false; calmTime = slowTime = 0; },
    step() {
      if (world.asleep) {
        if (!lastSynced) {
          for (let i = 0; i < bodies.length; i++) bodies[i].last.set(bodies[i].pos);
          lastSynced = true;
          world.version++;
        }
        return;
      }
      for (let i = 0; i < bodies.length; i++) bodies[i].last.set(bodies[i].pos);
      lastSynced = false;
      contacts.length = 0;
      poolUsed = 0;
      found.clear();
      const dt = 1 / config.stepsPerSecond;
      const sub = dt / config.substeps;
      inspect(false); // a broken blob must not disturb its neighbours
      for (let i = 0; i < config.substeps; i++) smallStep(sub);
      const fastest = inspect(true);
      world.version++;
      calmTime = fastest < config.sleepSpeed ? calmTime + dt : 0;
      // A blob balanced on another can creep for many seconds. Holding on more and more firmly ends that smoothly.
      slowTime = fastest < config.settleSpeed ? slowTime + dt : 0;
      if (calmTime >= config.sleepAfter) {
        world.asleep = true;
        for (let i = 0; i < bodies.length; i++) bodies[i].vel.fill(0);
      }
    },
  };
  return world;
}
