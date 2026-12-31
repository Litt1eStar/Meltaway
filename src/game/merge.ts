import { config } from '../config';
import { centroid, createBody, polygonArea, updateRestMetrics, type Body } from '../physics/body';
import type { World } from '../physics/world';
import { TIER_RADIUS } from './tiers';

const smooth = (t: number): number => t * t * (3 - 2 * t);

function speedOf(b: Body): { x: number; y: number } {
  let x = 0, y = 0;
  for (let i = 0; i < b.n; i++) { x += b.vel[2 * i]; y += b.vel[2 * i + 1]; }
  return { x: x / b.n, y: y / b.n };
}

/** Droplets that collide hard also mix faster. */
export function meltHurry(a: Body, b: Body): number {
  const p = speedOf(a), q = speedOf(b);
  return 1 + Math.hypot(p.x - q.x, p.y - q.y) / config.meltHurrySpeed;
}

/** Distance from (cx, cy) to the farthest point of the outline in direction (dx, dy). 0 if it misses. */
function reachOut(b: Body, cx: number, cy: number, dx: number, dy: number): number {
  let far = 0;
  for (let i = 0, j = b.n - 1; i < b.n; j = i++) {
    const ax = b.pos[2 * j] - cx, ay = b.pos[2 * j + 1] - cy;
    const ex = b.pos[2 * i] - cx - ax, ey = b.pos[2 * i + 1] - cy - ay;
    const cross = dx * ey - dy * ex;
    if (Math.abs(cross) < 1e-12) continue;
    const s = (ax * ey - ay * ex) / cross, t = (ax * dy - ay * dx) / cross;
    if (t >= 0 && t <= 1 && s > far) far = s;
  }
  return far;
}

/**
 * One blob of the next tier whose outline wraps both parents, with a neck between them.
 * Every point is seen directly from the middle, so the outline cannot cross itself.
 */
export function fuse(a: Body, b: Body): Body {
  const tier = a.tier + 1, p = centroid(a), q = centroid(b);
  const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
  const child = createBody(tier, mx, my, TIER_RADIUS[tier]);
  const n = child.n, reach = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const angle = (i / n) * Math.PI * 2, dx = Math.cos(angle), dy = Math.sin(angle);
    reach[i] = Math.max(config.neckSize * a.radius, reachOut(a, mx, my, dx, dy), reachOut(b, mx, my, dx, dy));
  }
  // Fill sharp creases, never cut into the parents.
  for (let pass = 0; pass < 2; pass++) {
    const old = reach.slice();
    for (let i = 0; i < n; i++) reach[i] = Math.max(old[i], (old[(i + n - 1) % n] + 2 * old[i] + old[(i + 1) % n]) / 4);
  }
  for (let i = 0; i < n; i++) {
    const angle = (i / n) * Math.PI * 2;
    const x = mx + Math.cos(angle) * reach[i], y = my + Math.sin(angle) * reach[i];
    child.pos[2 * i] = Math.max(-config.halfWidth, Math.min(config.halfWidth, x));
    child.pos[2 * i + 1] = Math.max(0, y);
  }

  // Each side keeps the speed of its own parent, blended across the neck, so one flows into the other.
  const va = speedOf(a), vb = speedOf(b);
  const axisX = q.x - p.x, axisY = q.y - p.y, length = Math.hypot(axisX, axisY) || 1;
  let sx = 0, sy = 0;
  for (let i = 0; i < n; i++) {
    const along = ((child.pos[2 * i] - mx) * axisX + (child.pos[2 * i + 1] - my) * axisY) / (length * a.radius);
    const side = smooth(Math.max(0, Math.min(1, 0.5 + along / 2)));
    sx += child.vel[2 * i] = va.x + (vb.x - va.x) * side;
    sy += child.vel[2 * i + 1] = va.y + (vb.y - va.y) * side;
  }
  // Then correct the whole blob so that momentum is kept.
  const massA = a.n / a.invMass, massB = b.n / b.invMass, mass = n / child.invMass;
  const fixX = (va.x * massA + vb.x * massB) / mass - sx / n, fixY = (va.y * massA + vb.y * massB) / mass - sy / n;
  for (let i = 0; i < n; i++) { child.vel[2 * i] += fixX; child.vel[2 * i + 1] += fixY; }
  child.prev.set(child.pos);
  child.last.set(child.pos);
  child.touched = true;
  return child;
}

/** The same blob, one tier higher. It starts with the old outline and `Melt` lets it grow. */
export function grow(b: Body): Body {
  const tier = b.tier + 1, c = centroid(b), v = speedOf(b), child = createBody(tier, c.x, c.y, TIER_RADIUS[tier]);
  for (let i = 0; i < child.n; i++) {
    const angle = (i / child.n) * Math.PI * 2, dx = Math.cos(angle), dy = Math.sin(angle), reach = reachOut(b, c.x, c.y, dx, dy) || b.radius;
    child.pos[2 * i] = Math.max(-config.halfWidth, Math.min(config.halfWidth, c.x + dx * reach));
    child.pos[2 * i + 1] = Math.max(0, c.y + dy * reach);
    child.vel[2 * i] = v.x;
    child.vel[2 * i + 1] = v.y;
  }
  child.prev.set(child.pos);
  child.last.set(child.pos);
  child.touched = true;
  return child;
}

/** Big merges take longer, so they feel heavy and do not shove the pile. */
export const meltSeconds = (radius: number): number => config.meltTime * Math.sqrt(radius);

/** Eases a fused blob from its peanut shape to a circle. */
export class Melt {
  private readonly from: Float32Array;
  private readonly to: Float32Array;
  private readonly startArea: number;
  private readonly endArea: number;
  private time = 0;

  /** `hurry` above 1 melts faster. */
  constructor(readonly body: Body, private readonly hurry = 1) {
    const c = centroid(body);
    this.to = body.rest.slice();
    this.endArea = body.restArea;
    this.startArea = polygonArea(body.pos, body.n);
    this.from = body.pos.map((v, k) => v - (k % 2 ? c.y : c.x));
    this.apply(0);
  }

  /** Returns true when finished. */
  advance(dt: number): boolean {
    this.time += dt * this.hurry;
    this.apply(Math.min(1, this.time / meltSeconds(this.body.radius)));
    return this.body.melt === 1;
  }

  private apply(t: number): void {
    const { body, from, to } = this, s = smooth(t);
    body.melt = t;
    for (let k = 0; k < 2 * body.n; k++) body.rest[k] = from[k] + (to[k] - from[k]) * s;
    updateRestMetrics(body);
    body.restArea = this.startArea + (this.endArea - this.startArea) * s;
  }
}

let cxBuf = new Float32Array(64);
let cyBuf = new Float32Array(64);
const facingBuf = new Float32Array(48);

/** Matching blobs that nearly touch lean toward each other, most strongly on the sides that face. Returns how close the closest pair is, 0 to 1. */
export function reachForMatches(world: World, dt: number): number {
  let closest = 0;
  const { bodies } = world, count = bodies.length;
  if (config.reachPull === 0 || count < 2) return closest;
  if (count > cxBuf.length) {
    let cap = cxBuf.length;
    while (cap < count) cap *= 2;
    cxBuf = new Float32Array(cap);
    cyBuf = new Float32Array(cap);
  }
  for (let i = 0; i < count; i++) cxBuf[i] = NaN;
  const gapRatio = config.reachGap, pull = config.reachPull * dt;
  for (let i = 0; i < count; i++) {
    const a = bodies[i];
    if (a.melt < 1) continue;
    const tier = a.tier, ar = a.radius;
    for (let j = i + 1; j < count; j++) {
      const b = bodies[j];
      if (b.tier !== tier || b.melt < 1) continue;
      if (Number.isNaN(cxBuf[i])) {
        const { pos, n } = a, m = 2 * n;
        let sx = 0, sy = 0;
        for (let k = 0; k < m; k += 2) { sx += pos[k]; sy += pos[k + 1]; }
        cxBuf[i] = sx / n; cyBuf[i] = sy / n;
      }
      if (Number.isNaN(cxBuf[j])) {
        const { pos, n } = b, m = 2 * n;
        let sx = 0, sy = 0;
        for (let k = 0; k < m; k += 2) { sx += pos[k]; sy += pos[k + 1]; }
        cxBuf[j] = sx / n; cyBuf[j] = sy / n;
      }
      const px = cxBuf[i], py = cyBuf[i], qx = cxBuf[j], qy = cyBuf[j];
      const dx = qx - px, dy = qy - py;
      const maxFar = ar + b.radius + gapRatio * ar;
      const far2 = dx * dx + dy * dy;
      if (far2 >= maxFar * maxFar || far2 < 1e-12) continue;
      const far = Math.sqrt(far2);
      const near = 1 - (far - ar - b.radius) / (gapRatio * ar);
      if (near <= 0) continue;
      const clamped = near > 1 ? 1 : near;
      if (clamped > closest) closest = clamped;
      const kick = pull * clamped;
      const ux = dx / far, uy = dy / far;
      lean(a, px, py, ux, uy, kick);
      lean(b, qx, qy, -ux, -uy, kick);
    }
  }
  return closest;
}

/** Push a blob so its average speed changes by `kick`, with the facing side moving most. */
function lean(b: Body, cx: number, cy: number, dx: number, dy: number, kick: number): void {
  const { pos, vel, n } = b;
  let total = 0;
  for (let i = 0, k = 0; i < n; i++, k += 2) {
    const dot = (pos[k] - cx) * dx + (pos[k + 1] - cy) * dy;
    const f = dot > 0 ? dot * dot : 0;
    facingBuf[i] = f;
    total += f;
  }
  if (total < 1e-9) return;
  const scale = (kick * n) / total;
  const ux = dx * scale, uy = dy * scale;
  for (let i = 0, k = 0; i < n; i++, k += 2) {
    const f = facingBuf[i];
    if (f > 0) {
      vel[k] += ux * f;
      vel[k + 1] += uy * f;
    }
  }
}
