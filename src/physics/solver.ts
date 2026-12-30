import { config } from '../config';
import { polygonArea, type Body } from './body';

/** Move points by their speed, remembering where they started. */
export function integrate(b: Body, h: number, gravity: number): void {
  const { pos, prev, vel, n } = b;
  for (let i = 0; i < n; i++) {
    const k = 2 * i;
    let vx = vel[k], vy = vel[k + 1] - gravity * h;
    const speed = Math.hypot(vx, vy);
    if (speed > config.maxSpeed) { vx *= config.maxSpeed / speed; vy *= config.maxSpeed / speed; }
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
 * Remove `amount` (0 to 1) of the shortest wrinkles from `field`, writing the change to `bend`.
 * Taking neighbour differences twice hits short wrinkles about 40 times harder than the overall squash.
 * The changes add up to zero, so the blob itself is not pushed.
 */
function wrinkleChange(n: number, amount: number): void {
  const m = 2 * n;
  for (let k = 0; k < m; k++) bend[k] = 2 * field[k] - field[(k + m - 2) % m] - field[(k + 2) % m];
  field.set(bend);
  for (let k = 0; k < m; k++) bend[k] = (-amount / 16) * (2 * field[k] - field[(k + m - 2) % m] - field[(k + 2) % m]);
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
  for (let k = 0; k < 2 * n; k++) pos[k] += bend[k];
}

export function keepShape(b: Body, h: number): void {
  const { pos, rest, n } = b;

  // Edges keep their length.
  const edge = 0.5 * springStep(config.edgeHz, h);
  for (let i = 0; i < n; i++) {
    const a = 2 * i, c = 2 * ((i + 1) % n);
    const dx = pos[c] - pos[a], dy = pos[c + 1] - pos[a + 1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;
    const restLen = Math.hypot(rest[c] - rest[a], rest[c + 1] - rest[a + 1]);
    const s = (edge * (len - restLen)) / len;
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
  const shape = springStep(config.shapeHz / Math.sqrt(b.radius), h);
  for (let i = 0; i < n; i++) {
    const rx = rest[2 * i], ry = rest[2 * i + 1];
    pos[2 * i] += (cx + cos * rx - sin * ry - pos[2 * i]) * shape;
    pos[2 * i + 1] += (cy + sin * rx + cos * ry - pos[2 * i + 1]) * shape;
  }

  smoothWrinkles(b, cos, sin, springStep(b.melt < 1 ? Math.max(config.wrinkleHz, config.meltSmoothHz) : config.wrinkleHz, h));

  // The area stays the same, which makes a squeezed blob bulge.
  let grad = 0;
  for (let i = 0; i < n; i++) {
    const p = 2 * ((i + n - 1) % n), q = 2 * ((i + 1) % n);
    grad += (pos[q + 1] - pos[p + 1]) ** 2 + (pos[p] - pos[q]) ** 2;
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
  const keep = Math.exp(-config.wobbleDamping * h);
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
    for (let k = 0; k < 2 * n; k++) vel[k] += bend[k];
  }
  return Math.hypot(vx, vy);
}
