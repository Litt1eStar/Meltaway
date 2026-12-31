import { config, MOVEMENT } from '../config';
import type { Body } from './body';

/** Size of the array that `outlineBox` fills. */
export const BOX = 8;

/** Outline limits: minX, minY, maxX, maxY, then centre x and y, largest radius squared, and the angle of point 0. */
export function outlineBox(b: Body, out: Float32Array): void {
  const { pos, n } = b;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, cx = 0, cy = 0, far = 0;
  for (let k = 0; k < 2 * n; k += 2) {
    const x = pos[k], y = pos[k + 1];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    cx += x; cy += y;
  }
  cx /= n; cy /= n;
  for (let k = 0; k < 2 * n; k += 2) {
    const dx = pos[k] - cx, dy = pos[k + 1] - cy, d = dx * dx + dy * dy;
    if (d > far) far = d;
  }
  out[0] = minX; out[1] = minY; out[2] = maxX; out[3] = maxY;
  out[4] = cx; out[5] = cy; out[6] = far; out[7] = Math.atan2(pos[1] - cy, pos[0] - cx);
}

export const boxesTouch = (a: Float32Array, b: Float32Array): boolean =>
  a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/**
 * The latest overlap found by `pushApart`. (nx, ny) is the way the first blob is pushed.
 * `slide` is its speed along the surface, to the left when seen along (nx, ny).
 */
export const hit = { x: 0, y: 0, speed: 0, depth: 0, nx: 0, ny: 0, slide: 0 };

const TURN = Math.PI * 2;
const INV_TURN = 1 / TURN;

function insideOutline(q: Float32Array, n: number, x: number, y: number): boolean {
  let inside = false;
  for (let j = 0, o = n - 1; j < n; o = j++) {
    const ax = q[2 * o], ay = q[2 * o + 1], bx = q[2 * j], by = q[2 * j + 1];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

/** Push the points of `a` out of `b`. Returns whether any point was inside. */
function pushPoints(a: Body, b: Body, boxB: Float32Array, h: number, solve: boolean): boolean {
  const p = a.pos, q = b.pos, pp = a.prev, qp = b.prev, m = b.n, an2 = 2 * a.n;
  const u = a.vel, v = b.vel;
  const bMinX = boxB[0], bMinY = boxB[1], bMaxX = boxB[2], bMaxY = boxB[3];
  const cx = boxB[4], cy = boxB[5], bFar = boxB[6], bAng = boxB[7];
  const aInvMass = a.invMass, bInvMass = b.invMass;
  const friction = (config.friction * (MOVEMENT[a.tier].grip + MOVEMENT[b.tier].grip)) * 0.5;
  const sepStep = config.separateSpeed * h;
  const half = m >> 1;
  let found = false;
  let bestDepth2 = 0;
  for (let k = 0; k < an2; k += 2) {
    const x = p[k], y = p[k + 1];
    if (x < bMinX || x > bMaxX || y < bMinY || y > bMaxY) continue;

    const ox = x - cx, oy = y - cy;
    if (ox * ox + oy * oy > bFar) continue;

    // Outlines are round, so the edge in front of this point can be found by its angle. Start close and walk to it.
    let e = Math.floor(((Math.atan2(oy, ox) - bAng) * INV_TURN + 2) * m) % m, walked = 0;
    for (; walked < m; walked++) {
      const eu = 2 * e, ev = e + 1 === m ? 0 : eu + 2;
      if ((q[eu] - cx) * oy - (q[eu + 1] - cy) * ox < 0) e = e === 0 ? m - 1 : e - 1;
      else if ((q[ev] - cx) * oy - (q[ev + 1] - cy) * ox > 0) e = e + 1 === m ? 0 : e + 1;
      else break;
    }
    const direct = walked < m;
    if (direct) {
      const eu = 2 * e, ev = e + 1 === m ? 0 : eu + 2;
      if ((q[ev] - q[eu]) * (y - q[eu + 1]) - (q[ev + 1] - q[eu + 1]) * (x - q[eu]) <= 0) continue;
    } else if (!insideOutline(q, m, x, y)) continue; // a strongly bent outline: check it the slow way

    if (!solve) return true;

    // The nearest edge is almost always next to the one in front. If it is at the end of the search, look everywhere.
    let best = Infinity, bestJ = 0, bestT = 0, bestO = 0;
    const from = direct ? e : 0;
    for (let o = direct ? -2 : -half, end = -o; o <= end; o++) {
      let start = from + o;
      if (start < 0) start += m; else if (start >= m) start -= m;
      const j = start + 1 === m ? 0 : start + 1;
      const ax = q[2 * start], ay = q[2 * start + 1], ex = q[2 * j] - ax, ey = q[2 * j + 1] - ay;
      let t = ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey + 1e-12);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = ax + ex * t - x, dy = ay + ey * t - y, d = dx * dx + dy * dy;
      if (d < best) { best = d; bestJ = j; bestT = t; bestO = o; }
      if (o === 2 && end === 2 && (bestO === 2 || bestO === -2)) { end = half; o = -half - 1; }
    }

    const j0 = 2 * (bestJ === 0 ? m - 1 : bestJ - 1), j1 = 2 * bestJ, t = bestT, s = 1 - t;
    // Outward direction of the edge. The outline runs counter-clockwise.
    let nx = q[j1 + 1] - q[j0 + 1], ny = q[j0] - q[j1];
    const len = Math.sqrt(nx * nx + ny * ny);
    if (len < 1e-9) continue;
    const invLen = 1 / len;
    nx *= invLen; ny *= invLen;

    // Movement of the point against the edge during this small step.
    const rx = x - pp[k] - (s * (q[j0] - qp[j0]) + t * (q[j1] - qp[j1]));
    const ry = y - pp[k + 1] - (s * (q[j0 + 1] - qp[j0 + 1]) + t * (q[j1 + 1] - qp[j1 + 1]));
    const into = -(rx * nx + ry * ny);
    // Report the speed the blobs had before touching. Steady squeezing in a pile is not an impact.
    const ux = u[k] - s * v[j0] - t * v[j1], uy = u[k + 1] - s * v[j0 + 1] - t * v[j1 + 1];
    const impact = -(ux * nx + uy * ny);
    if (!found || impact > hit.speed) { hit.x = x; hit.y = y; hit.speed = impact; hit.nx = nx; hit.ny = ny; hit.slide = uy * nx - ux * ny; }
    const overlap = Math.sqrt(best);
    if (!found || best > bestDepth2) { bestDepth2 = best; hit.depth = overlap; }
    found = true;

    // Overlap made in this small step is stopped like a real collision.
    // Older overlap is undone by moving the points only: turning it into speed makes piles tremble.
    const depth = into > 0 ? (overlap < into ? overlap : into) : 0;
    const rem = overlap - depth;
    const old = rem < sepStep ? rem : sepStep;
    const invTotal = 1 / (aInvMass + bInvMass * (s * s + t * t));
    const tx = -ny, ty = nx;
    const slide = rx * tx + ry * ty;
    const most = friction * (depth + old);
    const grip = slide < -most ? -most : slide > most ? most : slide;
    const mx = (nx * depth - tx * grip) * invTotal, my = (ny * depth - ty * grip) * invTotal;
    p[k] += mx * aInvMass; p[k + 1] += my * aInvMass;
    const bs = bInvMass * s, bt = bInvMass * t;
    q[j0] -= mx * bs; q[j0 + 1] -= my * bs;
    q[j1] -= mx * bt; q[j1 + 1] -= my * bt;

    if (old > 0) {
      const sx = nx * old * invTotal, sy = ny * old * invTotal;
      const ax = sx * aInvMass, ay = sy * aInvMass;
      p[k] += ax; pp[k] += ax;
      p[k + 1] += ay; pp[k + 1] += ay;
      const q0x = sx * bs, q0y = sy * bs;
      q[j0] -= q0x; qp[j0] -= q0x; q[j0 + 1] -= q0y; qp[j0 + 1] -= q0y;
      const q1x = sx * bt, q1y = sy * bt;
      q[j1] -= q1x; qp[j1] -= q1x; q[j1 + 1] -= q1y; qp[j1 + 1] -= q1y;
    }
  }
  return found;
}

/** Separate two blobs. The strongest hit is left in `hit`. */
export function pushApart(a: Body, b: Body, boxA: Float32Array, boxB: Float32Array, h: number): boolean {
  const first = pushPoints(a, b, boxB, h, true);
  const { x, y, speed, depth, nx, ny, slide } = hit;
  const second = pushPoints(b, a, boxA, h, true);
  if (first && (!second || speed > hit.speed)) { hit.x = x; hit.y = y; hit.speed = speed; hit.nx = nx; hit.ny = ny; hit.slide = slide; }
  // Seen from the other blob, the direction turns around. The sideways speed turns twice, so it stays.
  else if (second) { hit.nx = -hit.nx; hit.ny = -hit.ny; }
  if (first && (!second || depth > hit.depth)) hit.depth = depth;
  return first || second;
}

export const overlaps = (a: Body, b: Body, boxA: Float32Array, boxB: Float32Array): boolean =>
  pushPoints(a, b, boxB, 1, false) || pushPoints(b, a, boxA, 1, false);

/** Zero-allocation `keepInside`. Returns bitmask: 1 = floor, 2 = left wall (-1), 4 = right wall (+1). */
export function keepInsideFast(b: Body): number {
  const { pos, prev, vel, n } = b, m = 2 * n, limit = config.halfWidth, friction = config.friction * MOVEMENT[b.tier].grip;
  let flags = 0;
  hit.speed = 0;
  for (let k = 0; k < m; k += 2) {
    const px = pos[k];
    const absX = px < 0 ? -px : px;
    const over = absX - limit;
    if (over > 0) {
      const sgn = px < 0 ? -1 : 1;
      flags |= sgn < 0 ? 2 : 4;
      const speed = vel[k] * sgn;
      if (speed > hit.speed) { hit.speed = speed; hit.x = sgn * limit; hit.y = pos[k + 1]; hit.nx = -sgn; hit.ny = 0; hit.slide = -sgn * vel[k + 1]; }
      pos[k] = sgn * limit;
      const slide = pos[k + 1] - prev[k + 1];
      const most = friction * over;
      pos[k + 1] -= slide < -most ? -most : slide > most ? most : slide;
    }
    const under = -pos[k + 1];
    if (under > 0) {
      flags |= 1;
      const speed = -vel[k + 1];
      if (speed > hit.speed) { hit.speed = speed; hit.x = pos[k]; hit.y = 0; hit.nx = 0; hit.ny = 1; hit.slide = -vel[k]; }
      pos[k + 1] = 0;
      const slide = pos[k] - prev[k];
      const most = friction * under;
      pos[k] -= slide < -most ? -most : slide > most ? most : slide;
    }
  }
  return flags;
}

/** Keep points inside the container. `wall` is -1 for the left wall, 1 for the right one. The strongest hit is left in `hit`. */
export function keepInside(b: Body): { floor: boolean; wall: number } {
  const flags = keepInsideFast(b);
  return { floor: (flags & 1) !== 0, wall: flags & 4 ? 1 : flags & 2 ? -1 : 0 };
}

/**
 * Take some speed from a blob while it pushes itself away from the floor or a wall.
 * The skin already springs back by itself, so this decides how high it bounces.
 */
export function softenBounce(b: Body, floor: boolean, wall: number, h: number): void {
  const { vel, n } = b, m = 2 * n;
  let vx = 0, vy = 0;
  for (let k = 0; k < m; k += 2) { vx += vel[k]; vy += vel[k + 1]; }
  vx /= n; vy /= n;
  const lose = Math.exp(-(1 - Math.min(0.97, config.wallBounce * MOVEMENT[b.tier].bounce)) * 60 * h * b.invSqrtRadius) - 1;
  const dx = wall !== 0 && vx * wall < 0 ? vx * lose : 0;
  const dy = floor && vy > 0 ? vy * lose : 0;
  if (dx === 0 && dy === 0) return;
  for (let k = 0; k < m; k += 2) { vel[k] += dx; vel[k + 1] += dy; }
}

/** Slide two blobs apart when they overlap so deeply that their outlines no longer know which way is out. */
export function untangle(a: Body, b: Body, boxA: Float32Array, boxB: Float32Array, depth: number, h: number): void {
  let dx = (boxB[0] + boxB[2] - boxA[0] - boxA[2]) * 0.5, dy = (boxB[1] + boxB[3] - boxA[1] - boxA[3]) * 0.5;
  let far = Math.sqrt(dx * dx + dy * dy);
  if (depth < 0.25 * (a.radius < b.radius ? a.radius : b.radius) && far > 0.4 * (a.radius + b.radius)) return;
  if (far < 1e-4) { dx = 0; dy = far = 1; }
  const move = (2 * config.separateSpeed * h) / far;
  const massA = a.n / a.invMass, massB = b.n / b.invMass, partA = massB / (massA + massB);
  const sxa = dx * move * -partA, sya = dy * move * -partA;
  const ap = a.pos, app = a.prev, am = 2 * a.n;
  for (let k = 0; k < am; k += 2) { ap[k] += sxa; app[k] += sxa; ap[k + 1] += sya; app[k + 1] += sya; }
  const sxb = dx * move * (1 - partA), syb = dy * move * (1 - partA);
  const bp = b.pos, bpp = b.prev, bm = 2 * b.n;
  for (let k = 0; k < bm; k += 2) { bp[k] += sxb; bpp[k] += sxb; bp[k + 1] += syb; bpp[k + 1] += syb; }
}
