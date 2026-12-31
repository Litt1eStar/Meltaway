import { config, MOVEMENT } from '../config';
import type { Body } from './body';

/** Move points by their speed, remembering where they started. */
export function integrate(b: Body, h: number, gravity: number): void {
  const { pos, prev, vel, n } = b, m = 2 * n, fastest = config.maxSpeed * config.maxSpeed, gh = gravity * h;
  for (let k = 0; k < m; k += 2) {
    let vx = vel[k], vy = vel[k + 1] - gh;
    const speed2 = vx * vx + vy * vy;
    if (speed2 > fastest) { const s = Math.sqrt(fastest / speed2); vx *= s; vy *= s; }
    const px = pos[k], py = pos[k + 1];
    prev[k] = px;
    prev[k + 1] = py;
    pos[k] = px + vx * h;
    pos[k + 1] = py + vy * h;
  }
}

/** The part of an error to fix in one small step so that it behaves like a spring of this frequency. */
const springStep = (hz: number, h: number): number => Math.min(1, (2 * Math.PI * hz * h) ** 2);

const field = new Float32Array(2 * 48);

/**
 * Single-pass 5-tap biharmonic stencil equivalent to two neighbour-difference passes:
 * out[k] += scale * (6 * f[k] - 4 * (f[k-2] + f[k+2]) + (f[k-4] + f[k+4])).
 * Taking neighbour differences twice hits short wrinkles about 40 times harder than the overall squash.
 * The changes add up to zero, so the blob itself is not pushed.
 */
function applyWrinkle(n: number, f: Float32Array, out: Float32Array, scale: number): void {
  const m = 2 * n;
  // Wrapped left boundary: k = 0, 1, 2, 3
  out[0] += scale * (6 * f[0] - 4 * (f[m - 2] + f[2]) + (f[m - 4] + f[4]));
  out[1] += scale * (6 * f[1] - 4 * (f[m - 1] + f[3]) + (f[m - 3] + f[5]));
  out[2] += scale * (6 * f[2] - 4 * (f[0] + f[4]) + (f[m - 2] + f[6]));
  out[3] += scale * (6 * f[3] - 4 * (f[1] + f[5]) + (f[m - 1] + f[7]));
  // Branchless interior: k = 4 .. m - 5
  const end = m - 4;
  for (let k = 4; k < end; k++) {
    out[k] += scale * (6 * f[k] - 4 * (f[k - 2] + f[k + 2]) + (f[k - 4] + f[k + 4]));
  }
  // Wrapped right boundary: k = m - 4 .. m - 1
  out[m - 4] += scale * (6 * f[m - 4] - 4 * (f[m - 6] + f[m - 2]) + (f[m - 8] + f[0]));
  out[m - 3] += scale * (6 * f[m - 3] - 4 * (f[m - 5] + f[m - 1]) + (f[m - 7] + f[1]));
  out[m - 2] += scale * (6 * f[m - 2] - 4 * (f[m - 4] + f[0]) + (f[m - 6] + f[2]));
  out[m - 1] += scale * (6 * f[m - 1] - 4 * (f[m - 3] + f[1]) + (f[m - 5] + f[3]));
}

export function keepShape(b: Body, h: number): void {
  const { pos, rest, restLen, n } = b, m = 2 * n;

  // Edges keep their length.
  const edge = 0.5 * springStep(config.edgeHz, h);
  for (let i = 0, a = 0; i < n - 1; i++, a += 2) {
    const c = a + 2;
    const dx = pos[c] - pos[a], dy = pos[c + 1] - pos[a + 1];
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-6) continue;
    const s = (edge * (len - restLen[i])) / len;
    const mx = dx * s, my = dy * s;
    pos[a] += mx; pos[a + 1] += my;
    pos[c] -= mx; pos[c + 1] -= my;
  }
  // Last wrap edge (n - 1 -> 0)
  {
    const a = m - 2;
    const dx = pos[0] - pos[a], dy = pos[1] - pos[a + 1];
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len >= 1e-6) {
      const s = (edge * (len - restLen[n - 1])) / len;
      const mx = dx * s, my = dy * s;
      pos[a] += mx; pos[a + 1] += my;
      pos[0] -= mx; pos[1] -= my;
    }
  }

  // The outline returns to its rest shape, turned to the best-fitting angle. Big blobs wobble slower.
  let cx = 0, cy = 0;
  for (let k = 0; k < m; k += 2) { cx += pos[k]; cy += pos[k + 1]; }
  cx /= n; cy /= n;
  let dot = 0, cross = 0;
  for (let k = 0; k < m; k += 2) {
    const x = pos[k] - cx, y = pos[k + 1] - cy, rx = rest[k], ry = rest[k + 1];
    dot += rx * x + ry * y;
    cross += rx * y - ry * x;
  }
  const len = Math.sqrt(dot * dot + cross * cross) || 1;
  const cos = dot / len, sin = cross / len;
  const shape = springStep(config.shapeHz * MOVEMENT[b.tier].spring * b.invSqrtRadius, h);
  const smoothAmount = springStep(b.melt < 1 ? Math.max(config.wrinkleHz, config.meltSmoothHz) : config.wrinkleHz, h);

  if (smoothAmount !== 0) {
    for (let k = 0; k < m; k += 2) {
      const rx = rest[k], ry = rest[k + 1];
      const tx = cos * rx - sin * ry, ty = sin * rx + cos * ry;
      const px = pos[k] + (cx + tx - pos[k]) * shape;
      const py = pos[k + 1] + (cy + ty - pos[k + 1]) * shape;
      pos[k] = px; pos[k + 1] = py;
      field[k] = px - tx;
      field[k + 1] = py - ty;
    }
    applyWrinkle(n, field, pos, -smoothAmount / 16);
  } else {
    for (let k = 0; k < m; k += 2) {
      const rx = rest[k], ry = rest[k + 1];
      pos[k] += (cx + cos * rx - sin * ry - pos[k]) * shape;
      pos[k + 1] += (cy + sin * rx + cos * ry - pos[k + 1]) * shape;
    }
  }

  // The area stays the same, which makes a squeezed blob bulge. Fuse grad + area in one pass.
  let grad = 0, area2 = 0;
  let px = pos[m - 2], py = pos[m - 1];
  for (let k = 0; k < m; k += 2) {
    const x = pos[k], y = pos[k + 1];
    const q = k + 2 === m ? 0 : k + 2;
    const gx = pos[q + 1] - py, gy = px - pos[q];
    grad += gx * gx + gy * gy;
    area2 += px * y - x * py;
    px = x; py = y;
  }
  if (grad < 1e-9) return;
  const push = (config.areaStiffness * 2 * (b.restArea - area2 * 0.5)) / grad;
  // Gradients must come from the old positions, so keep the first and previous point.
  const x0 = pos[0], y0 = pos[1];
  px = pos[m - 2]; py = pos[m - 1];
  for (let k = 0; k < m - 2; k += 2) {
    const x = pos[k], y = pos[k + 1];
    pos[k] = x + push * (pos[k + 3] - py);
    pos[k + 1] = y + push * (px - pos[k + 2]);
    px = x; py = y;
  }
  pos[m - 2] += push * (y0 - py);
  pos[m - 1] += push * (px - x0);
}

/** Turn the movement of this small step into speed, and calm the wobble without slowing the blob itself. Returns the blob's speed. */
export function updateVelocity(b: Body, h: number): number {
  const { pos, prev, vel, n } = b, m = 2 * n, invH = 1 / h;
  let vx = 0, vy = 0, cx = 0, cy = 0;
  for (let k = 0; k < m; k += 2) {
    const px = pos[k], py = pos[k + 1];
    const ux = (px - prev[k]) * invH, uy = (py - prev[k + 1]) * invH;
    vel[k] = ux; vel[k + 1] = uy;
    vx += ux; vy += uy;
    cx += px; cy += py;
  }
  vx /= n; vy /= n; cx /= n; cy /= n;
  let spin = 0, inertia = 1e-9;
  for (let k = 0; k < m; k += 2) {
    const x = pos[k] - cx, y = pos[k + 1] - cy;
    spin += x * (vel[k + 1] - vy) - y * (vel[k] - vx);
    inertia += x * x + y * y;
  }
  const w = spin / inertia;
  const keep = Math.exp(-config.wobbleDamping * MOVEMENT[b.tier].damping * h);
  if (config.wrinkleFade > 0) {
    for (let k = 0; k < m; k += 2) {
      const wx = w * (pos[k + 1] - cy), wy = w * (pos[k] - cx);
      const rx = vx - wx, ry = vy + wy;
      const nvx = rx + (vel[k] - rx) * keep;
      const nvy = ry + (vel[k + 1] - ry) * keep;
      vel[k] = nvx; vel[k + 1] = nvy;
      // Leave spinning alone: only movement that bends the outline fades.
      field[k] = nvx + wx;
      field[k + 1] = nvy - wy;
    }
    applyWrinkle(n, field, vel, -(1 - Math.exp(-config.wrinkleFade * h)) / 16);
  } else {
    for (let k = 0; k < m; k += 2) {
      const rx = vx - w * (pos[k + 1] - cy), ry = vy + w * (pos[k] - cx);
      vel[k] = rx + (vel[k] - rx) * keep;
      vel[k + 1] = ry + (vel[k + 1] - ry) * keep;
    }
  }
  return Math.sqrt(vx * vx + vy * vy);
}
