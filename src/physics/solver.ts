import { config, MOVEMENT } from '../config';
import { polygonArea, type Body } from './body';

/** Move points by their speed, remembering where they started. */
export function integrate(b: Body, h: number, gravity: number): void {
  const { pos, prev, vel, n } = b, fastest = config.maxSpeed ** 2;
  for (let i = 0; i < n; i++) {
    const k = 2 * i;
    let vx = vel[k], vy = vel[k + 1] - gravity * h;
    const speed2 = vx * vx + vy * vy;
    if (speed2 > fastest) { const s = Math.sqrt(fastest / speed2); vx *= s; vy *= s; }
    prev[k] = pos[k];
    prev[k + 1] = pos[k + 1];
    pos[k] += vx * h;
    pos[k + 1] += vy * h;
  }
}

/** The part of an error to fix in one small step so that it behaves like a spring of this frequency. */
const springStep = (hz: number, h: number): number => Math.min(1, (2 * Math.PI * hz * h) ** 2);

const field = new Float32Array(2 * 48);
const bend = new Float32Array(2 * 48);

/**
 * Replace `field` by the change that removes `amount` (0 to 1) of its shortest wrinkles.
 * Taking neighbour differences twice hits short wrinkles about 40 times harder than the overall squash.
 * The changes add up to zero, so the blob itself is not pushed.
 */
function wrinkleChange(n: number, amount: number): void {
  differences(n, field, bend, 1);
  differences(n, bend, field, -amount / 16);
}

/** out = scale * (2 * own - previous neighbour - next neighbour), around the ring. */
function differences(n: number, from: Float32Array, out: Float32Array, scale: number): void {
  const m = 2 * n;
  out[0] = scale * (2 * from[0] - from[m - 2] - from[2]);
  out[1] = scale * (2 * from[1] - from[m - 1] - from[3]);
  for (let k = 2; k < m - 2; k++) out[k] = scale * (2 * from[k] - from[k - 2] - from[k + 2]);
  out[m - 2] = scale * (2 * from[m - 2] - from[m - 4] - from[0]);
  out[m - 1] = scale * (2 * from[m - 1] - from[m - 3] - from[1]);
}

function smoothWrinkles(b: Body, cos: number, sin: number, amount: number): void {
  if (amount === 0) return;
  const { pos, rest, n } = b;
  for (let i = 0; i < n; i++) {
    const rx = rest[2 * i], ry = rest[2 * i + 1];
    field[2 * i] = pos[2 * i] - (cos * rx - sin * ry);
    field[2 * i + 1] = pos[2 * i + 1] - (sin * rx + cos * ry);
  }
  wrinkleChange(n, amount);
  for (let k = 0; k < 2 * n; k++) pos[k] += field[k];
}

export function keepShape(b: Body, h: number): void {
  const { pos, rest, n } = b;

  // Edges keep their length.
  const edge = 0.5 * springStep(config.edgeHz, h);
  for (let i = 0; i < n; i++) {
    const a = 2 * i, c = i + 1 === n ? 0 : a + 2;
    const dx = pos[c] - pos[a], dy = pos[c + 1] - pos[a + 1], len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-6) continue;
    const rx = rest[c] - rest[a], ry = rest[c + 1] - rest[a + 1];
    const s = (edge * (len - Math.sqrt(rx * rx + ry * ry))) / len;
    pos[a] += dx * s; pos[a + 1] += dy * s;
    pos[c] -= dx * s; pos[c + 1] -= dy * s;
  }

  // The outline returns to its rest shape, turned to the best-fitting angle. Big blobs wobble slower.
  let cx = 0, cy = 0;
  for (let i = 0; i < n; i++) { cx += pos[2 * i]; cy += pos[2 * i + 1]; }
  cx /= n; cy /= n;
  let dot = 0, cross = 0;
  for (let i = 0; i < n; i++) {
    const x = pos[2 * i] - cx, y = pos[2 * i + 1] - cy;
    dot += rest[2 * i] * x + rest[2 * i + 1] * y;
    cross += rest[2 * i] * y - rest[2 * i + 1] * x;
  }
  const len = Math.hypot(dot, cross) || 1;
  const cos = dot / len, sin = cross / len;
  const shape = springStep((config.shapeHz * MOVEMENT[b.tier].spring) / Math.sqrt(b.radius), h);
  for (let i = 0; i < n; i++) {
    const rx = rest[2 * i], ry = rest[2 * i + 1];
    pos[2 * i] += (cx + cos * rx - sin * ry - pos[2 * i]) * shape;
    pos[2 * i + 1] += (cy + sin * rx + cos * ry - pos[2 * i + 1]) * shape;
  }

  smoothWrinkles(b, cos, sin, springStep(b.melt < 1 ? Math.max(config.wrinkleHz, config.meltSmoothHz) : config.wrinkleHz, h));

  // The area stays the same, which makes a squeezed blob bulge.
  let grad = 0;
  for (let k = 0, p = 2 * n - 2; k < 2 * n; p = k, k += 2) {
    const q = k + 2 === 2 * n ? 0 : k + 2, gx = pos[q + 1] - pos[p + 1], gy = pos[p] - pos[q];
    grad += gx * gx + gy * gy;
  }
  if (grad < 1e-9) return;
  const push = (config.areaStiffness * 2 * (b.restArea - polygonArea(pos, n))) / grad;
  // Gradients must come from the old positions, so keep the first and previous point.
  const x0 = pos[0], y0 = pos[1];
  let px = pos[2 * n - 2], py = pos[2 * n - 1];
  for (let i = 0; i < n; i++) {
    const x = pos[2 * i], y = pos[2 * i + 1];
    const qx = i === n - 1 ? x0 : pos[2 * i + 2], qy = i === n - 1 ? y0 : pos[2 * i + 3];
    pos[2 * i] += push * (qy - py);
    pos[2 * i + 1] += push * (px - qx);
    px = x; py = y;
  }
}

/** Turn the movement of this small step into speed, and calm the wobble without slowing the blob itself. Returns the blob's speed. */
export function updateVelocity(b: Body, h: number): number {
  const { pos, prev, vel, n } = b;
  let vx = 0, vy = 0, cx = 0, cy = 0;
  for (let i = 0; i < n; i++) {
    const k = 2 * i;
    vel[k] = (pos[k] - prev[k]) / h;
    vel[k + 1] = (pos[k + 1] - prev[k + 1]) / h;
    vx += vel[k]; vy += vel[k + 1];
    cx += pos[k]; cy += pos[k + 1];
  }
  vx /= n; vy /= n; cx /= n; cy /= n;
  let spin = 0, inertia = 1e-9;
  for (let i = 0; i < n; i++) {
    const x = pos[2 * i] - cx, y = pos[2 * i + 1] - cy;
    spin += x * (vel[2 * i + 1] - vy) - y * (vel[2 * i] - vx);
    inertia += x * x + y * y;
  }
  const w = spin / inertia;
  const keep = Math.exp(-config.wobbleDamping * MOVEMENT[b.tier].damping * h);
  for (let i = 0; i < n; i++) {
    const rx = vx - w * (pos[2 * i + 1] - cy), ry = vy + w * (pos[2 * i] - cx);
    vel[2 * i] = rx + (vel[2 * i] - rx) * keep;
    vel[2 * i + 1] = ry + (vel[2 * i + 1] - ry) * keep;
  }
  if (config.wrinkleFade > 0) {
    for (let i = 0; i < n; i++) {
      // Leave spinning alone: only movement that bends the outline fades.
      field[2 * i] = vel[2 * i] + w * (pos[2 * i + 1] - cy);
      field[2 * i + 1] = vel[2 * i + 1] - w * (pos[2 * i] - cx);
    }
    wrinkleChange(n, 1 - Math.exp(-config.wrinkleFade * h));
    for (let k = 0; k < 2 * n; k++) vel[k] += field[k];
  }
  return Math.hypot(vx, vy);
}
