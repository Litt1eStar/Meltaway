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

export function createBody(tier: number, x: number, y: number, radius: number, density = MOVEMENT[tier].density): Body {
  const n = pointCount(radius);
  const rest = new Float32Array(2 * n);
  const pos = new Float32Array(2 * n);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    rest[2 * i] = Math.cos(a) * radius;
    rest[2 * i + 1] = Math.sin(a) * radius;
    pos[2 * i] = x + rest[2 * i];
    pos[2 * i + 1] = y + rest[2 * i + 1];
  }
  const restArea = polygonArea(rest, n);
  return {
    id: nextId++, tier, radius, n, pos, prev: pos.slice(), last: pos.slice(), vel: new Float32Array(2 * n),
    rest, restArea, invMass: n / (density * restArea), touched: false, melt: 1, safeX: x, safeY: y,
  };
}

export function polygonArea(p: Float32Array, n: number): number {
  let sum = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) sum += p[2 * j] * p[2 * i + 1] - p[2 * i] * p[2 * j + 1];
  return sum / 2;
}

export const bodyArea = (b: Body): number => polygonArea(b.pos, b.n);

/** Average of the points. All points of a blob weigh the same, so this is also its centre of mass. */
export function centroid(b: Body): { x: number; y: number } {
  let x = 0, y = 0;
  for (let i = 0; i < b.n; i++) { x += b.pos[2 * i]; y += b.pos[2 * i + 1]; }
  return { x: x / b.n, y: y / b.n };
}

/** 1 for a perfect copy of the rest shape at any angle, near 0 for a tangled or mirrored one. */
export function fitQuality(b: Body): number {
  const c = centroid(b);
  let dot = 0, cross = 0, size = 0;
  for (let i = 0; i < b.n; i++) {
    const x = b.pos[2 * i] - c.x, y = b.pos[2 * i + 1] - c.y, rx = b.rest[2 * i], ry = b.rest[2 * i + 1];
    dot += rx * x + ry * y;
    cross += rx * y - ry * x;
    size += rx * rx + ry * ry;
  }
  return Math.hypot(dot, cross) / size;
}
