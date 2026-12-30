import { config } from '../config';
import type { Body } from './body';

/** Outline limits: minX, minY, maxX, maxY. */
export function outlineBox(b: Body, out: Float32Array): void {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < b.n; i++) {
    const x = b.pos[2 * i], y = b.pos[2 * i + 1];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  out[0] = minX; out[1] = minY; out[2] = maxX; out[3] = maxY;
}

export const boxesTouch = (a: Float32Array, b: Float32Array): boolean =>
  a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/** The latest overlap found by `pushApart`. */
export const hit = { x: 0, y: 0, speed: 0, depth: 0 };

/** Push the points of `a` out of `b`. Returns whether any point was inside. */
function pushPoints(a: Body, b: Body, boxB: Float32Array, h: number, solve: boolean): boolean {
  const p = a.pos, q = b.pos, pp = a.prev, qp = b.prev, m = b.n;
  let found = false;
  for (let i = 0; i < a.n; i++) {
    const k = 2 * i;
    const x = p[k], y = p[k + 1];
    if (x < boxB[0] || x > boxB[2] || y < boxB[1] || y > boxB[3]) continue;

    let inside = false, best = Infinity, bestJ = 0, bestT = 0;
    for (let j = 0, o = m - 1; j < m; o = j++) {
      const ax = q[2 * o], ay = q[2 * o + 1], bx = q[2 * j], by = q[2 * j + 1];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      const ex = bx - ax, ey = by - ay;
      let t = ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey + 1e-12);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = ax + ex * t - x, dy = ay + ey * t - y;
      const d = dx * dx + dy * dy;
      if (d < best) { best = d; bestJ = j; bestT = t; }
    }
    if (!inside) continue;

    const j0 = 2 * ((bestJ + m - 1) % m), j1 = 2 * bestJ, t = bestT, s = 1 - t;
    // Outward direction of the edge. The outline runs counter-clockwise.
    let nx = q[j1 + 1] - q[j0 + 1], ny = q[j0] - q[j1];
    const len = Math.hypot(nx, ny);
    if (len < 1e-9) continue;
    nx /= len; ny /= len;

    // Movement of the point against the edge during this small step.
    const rx = x - pp[k] - (s * (q[j0] - qp[j0]) + t * (q[j1] - qp[j1]));
    const ry = y - pp[k + 1] - (s * (q[j0 + 1] - qp[j0 + 1]) + t * (q[j1 + 1] - qp[j1 + 1]));
    const speed = -(rx * nx + ry * ny) / h;
    // Report the speed the blobs had before touching. Steady squeezing in a pile is not an impact.
    const u = a.vel, v = b.vel;
    const impact = -((u[k] - s * v[j0] - t * v[j1]) * nx + (u[k + 1] - s * v[j0 + 1] - t * v[j1 + 1]) * ny);
    if (!found || impact > hit.speed) { hit.x = x; hit.y = y; hit.speed = impact; }
    if (!found || best > hit.depth ** 2) hit.depth = Math.sqrt(best);
    found = true;
    if (!solve) return true;

    // Overlap made in this small step is stopped like a real collision.
    // Older overlap is undone by moving the points only: turning it into speed makes piles tremble.
    const overlap = Math.sqrt(best);
    const depth = Math.min(overlap, Math.max(0, speed) * h);
    const old = Math.min(overlap - depth, config.separateSpeed * h);
    const total = a.invMass + b.invMass * (s * s + t * t);
    const tx = -ny, ty = nx;
    const slide = rx * tx + ry * ty;
    const most = config.friction * (depth + old);
    const grip = Math.max(-most, Math.min(most, slide));
    const mx = (nx * depth - tx * grip) / total, my = (ny * depth - ty * grip) / total;
    p[k] += mx * a.invMass; p[k + 1] += my * a.invMass;
    q[j0] -= mx * b.invMass * s; q[j0 + 1] -= my * b.invMass * s;
    q[j1] -= mx * b.invMass * t; q[j1 + 1] -= my * b.invMass * t;

    if (old > 0) {
      const ox = (nx * old) / total, oy = (ny * old) / total;
      p[k] += ox * a.invMass; pp[k] += ox * a.invMass;
      p[k + 1] += oy * a.invMass; pp[k + 1] += oy * a.invMass;
      const w0 = b.invMass * s, w1 = b.invMass * t;
      q[j0] -= ox * w0; qp[j0] -= ox * w0; q[j0 + 1] -= oy * w0; qp[j0 + 1] -= oy * w0;
      q[j1] -= ox * w1; qp[j1] -= ox * w1; q[j1 + 1] -= oy * w1; qp[j1 + 1] -= oy * w1;
    }
  }
  return found;
}

/** Separate two blobs. The strongest hit is left in `hit`. */
export function pushApart(a: Body, b: Body, boxA: Float32Array, boxB: Float32Array, h: number): boolean {
  const first = pushPoints(a, b, boxB, h, true);
  const { x, y, speed, depth } = hit;
  const second = pushPoints(b, a, boxA, h, true);
  if (first && (!second || speed > hit.speed)) { hit.x = x; hit.y = y; hit.speed = speed; }
  if (first && (!second || depth > hit.depth)) hit.depth = depth;
  return first || second;
}

export const overlaps = (a: Body, b: Body, boxA: Float32Array, boxB: Float32Array): boolean =>
  pushPoints(a, b, boxB, 1, false) || pushPoints(b, a, boxA, 1, false);

/** Keep points inside the container. `wall` is -1 for the left wall, 1 for the right one. The strongest hit is left in `hit`. */
export function keepInside(b: Body): { floor: boolean; wall: number } {
  const { pos, prev, n } = b, limit = config.halfWidth;
  let floor = false, wall = 0;
  hit.speed = 0;
  for (let i = 0; i < n; i++) {
    const k = 2 * i;
    const over = Math.abs(pos[k]) - limit;
    if (over > 0) {
      wall = Math.sign(pos[k]);
      const speed = b.vel[k] * Math.sign(pos[k]);
      if (speed > hit.speed) { hit.speed = speed; hit.x = Math.sign(pos[k]) * limit; hit.y = pos[k + 1]; }
      pos[k] = Math.sign(pos[k]) * limit;
      const slide = pos[k + 1] - prev[k + 1];
      pos[k + 1] -= Math.max(-config.friction * over, Math.min(config.friction * over, slide));
    }
    const under = -pos[k + 1];
    if (under > 0) {
      floor = true;
      const speed = -b.vel[k + 1];
      if (speed > hit.speed) { hit.speed = speed; hit.x = pos[k]; hit.y = 0; }
      pos[k + 1] = 0;
      const slide = pos[k] - prev[k];
      pos[k] -= Math.max(-config.friction * under, Math.min(config.friction * under, slide));
    }
  }
  return { floor, wall };
}

/**
 * Take some speed from a blob while it pushes itself away from the floor or a wall.
 * The skin already springs back by itself, so this decides how high it bounces.
 */
export function softenBounce(b: Body, floor: boolean, wall: number, h: number): void {
  const { vel, n } = b;
  let vx = 0, vy = 0;
  for (let i = 0; i < n; i++) { vx += vel[2 * i]; vy += vel[2 * i + 1]; }
  vx /= n; vy /= n;
  const lose = Math.exp(-(1 - config.wallBounce) * 60 * h / Math.sqrt(b.radius)) - 1;
  const dx = wall !== 0 && vx * wall < 0 ? vx * lose : 0;
  const dy = floor && vy > 0 ? vy * lose : 0;
  if (dx === 0 && dy === 0) return;
  for (let i = 0; i < n; i++) { vel[2 * i] += dx; vel[2 * i + 1] += dy; }
}

/** Slide two blobs apart when they overlap so deeply that their outlines no longer know which way is out. */
export function untangle(a: Body, b: Body, boxA: Float32Array, boxB: Float32Array, depth: number, h: number): void {
  let dx = (boxB[0] + boxB[2] - boxA[0] - boxA[2]) / 2, dy = (boxB[1] + boxB[3] - boxA[1] - boxA[3]) / 2;
  let far = Math.hypot(dx, dy);
  if (depth < 0.25 * Math.min(a.radius, b.radius) && far > 0.4 * (a.radius + b.radius)) return;
  if (far < 1e-4) { dx = 0; dy = far = 1; }
  const move = (2 * config.separateSpeed * h) / far;
  const massA = a.n / a.invMass, massB = b.n / b.invMass, partA = massB / (massA + massB);
  for (const [body, part] of [[a, -partA], [b, 1 - partA]] as const) {
    for (let i = 0; i < body.n; i++) {
      body.pos[2 * i] += dx * move * part; body.prev[2 * i] += dx * move * part;
      body.pos[2 * i + 1] += dy * move * part; body.prev[2 * i + 1] += dy * move * part;
    }
  }
}
