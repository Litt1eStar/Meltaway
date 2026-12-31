import { MOVEMENT } from '../config';

export interface Body {
  id: number;
  tier: number;
  radius: number;
  n: number;
  /** x0, y0, x1, y1, ... counter-clockwise */
  pos: Float32Array;
  /** Positions at the start of the small step. */
  prev: Float32Array;
  /** Positions at the start of the full step, for smooth drawing. */
  last: Float32Array;
  vel: Float32Array;
  /** Target shape around (0, 0). */
  rest: Float32Array;
  /** Precomputed rest edge lengths, length n. */
  restLen: Float32Array;
  /** Precomputed sum of squared rest vertex distances for fitQuality. */
  restSize: number;
  /** Precomputed 1 / sqrt(radius). */
  invSqrtRadius: number;
  restArea: number;
  /** Per point. */
  invMass: number;
  /** Has hit the floor or another blob. */
  touched: boolean;
  /** 0 when two blobs have just fused, 1 when the new blob is finished. */
  melt: number;
  /** Last good centre, used for recovery. */
  safeX: number;
  safeY: number;
}

let nextId = 1;

export function pointCount(radius: number): number {
  return Math.min(48, Math.max(16, Math.round(16 * Math.pow(radius / 0.5, 0.53))));
}

/** Recompute cached rest edge lengths and rest shape size from `b.rest`. */
export function updateRestMetrics(b: Body): void {
  const { rest, restLen, n } = b;
  let size = 0;
  for (let i = 0; i < n; i++) {
    const a = 2 * i;
    const c = i + 1 === n ? 0 : a + 2;
    const ax = rest[a], ay = rest[a + 1];
    const dx = rest[c] - ax, dy = rest[c + 1] - ay;
    restLen[i] = Math.sqrt(dx * dx + dy * dy);
    size += ax * ax + ay * ay;
  }
  b.restSize = size;
}

export function createBody(tier: number, x: number, y: number, radius: number, density = MOVEMENT[tier].density): Body {
  const n = pointCount(radius);
  const rest = new Float32Array(2 * n);
  const pos = new Float32Array(2 * n);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rx = Math.cos(a) * radius, ry = Math.sin(a) * radius;
    rest[2 * i] = rx;
    rest[2 * i + 1] = ry;
    pos[2 * i] = x + rx;
    pos[2 * i + 1] = y + ry;
  }
  const restArea = polygonArea(rest, n);
  const body: Body = {
    id: nextId++, tier, radius, n, pos, prev: pos.slice(), last: pos.slice(), vel: new Float32Array(2 * n),
    rest, restLen: new Float32Array(n), restSize: 0, invSqrtRadius: 1 / Math.sqrt(radius),
    restArea, invMass: n / (density * restArea), touched: false, melt: 1, safeX: x, safeY: y,
  };
  updateRestMetrics(body);
  return body;
}

export function polygonArea(p: Float32Array, n: number): number {
  const m = 2 * n;
  let sum = 0;
  let px = p[m - 2], py = p[m - 1];
  for (let k = 0; k < m; k += 2) {
    const x = p[k], y = p[k + 1];
    sum += px * y - x * py;
    px = x; py = y;
  }
  return sum * 0.5;
}

export const bodyArea = (b: Body): number => polygonArea(b.pos, b.n);

/** Average of the points. All points of a blob weigh the same, so this is also its centre of mass. */
export function centroid(b: Body): { x: number; y: number } {
  const { pos, n } = b, m = 2 * n;
  let x = 0, y = 0;
  for (let k = 0; k < m; k += 2) { x += pos[k]; y += pos[k + 1]; }
  return { x: x / n, y: y / n };
}

/** 1 for a perfect copy of the rest shape at any angle, near 0 for a tangled or mirrored one. */
export function fitQuality(b: Body): number {
  const { pos, rest, n } = b, m = 2 * n;
  let cx = 0, cy = 0;
  for (let k = 0; k < m; k += 2) { cx += pos[k]; cy += pos[k + 1]; }
  cx /= n; cy /= n;
  let dot = 0, cross = 0, size = b.restSize;
  const needSize = size === 0;
  for (let k = 0; k < m; k += 2) {
    const x = pos[k] - cx, y = pos[k + 1] - cy, rx = rest[k], ry = rest[k + 1];
    dot += rx * x + ry * y;
    cross += rx * y - ry * x;
    if (needSize) size += rx * rx + ry * ry;
  }
  return Math.sqrt(dot * dot + cross * cross) / size;
}
