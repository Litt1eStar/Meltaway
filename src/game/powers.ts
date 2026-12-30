import { config } from '../config';
import { centroid, type Body } from '../physics/body';
import type { World } from '../physics/world';
import { METAL, INK, LAVA, STORM } from './tiers';

/** The biggest tier that each material removes when it is made. */
const EATS: Record<number, number> = { [INK]: 2, [LAVA]: 4 };

const distance = (a: Body, b: Body): number => {
  const p = centroid(a), q = centroid(b);
  return Math.hypot(p.x - q.x, p.y - q.y);
};

/** Space between the outline of `a` and a round `b`. The new blob still has the long shape of its parents. */
function gap(a: Body, b: Body): number {
  const c = centroid(b);
  let near = Infinity;
  for (let i = 0; i < a.n; i++) near = Math.min(near, Math.hypot(a.pos[2 * i] - c.x, a.pos[2 * i + 1] - c.y));
  return near - b.radius;
}

export interface Power { kind: 'pull' | 'eat' | 'upgrade'; targets: Body[] }

/**
 * What a material does at the moment a merge makes it. The choice is always the nearest or the touching blobs, never random, so players can plan.
 * Flying blobs and blobs that are still melting are left alone.
 */
export function powerOf(made: Body, world: World): Power | null {
  const others = world.bodies
    .filter((b) => b !== made && b.touched && b.melt === 1)
    .map((body) => ({ body, far: distance(made, body) }))
    .sort((a, b) => a.far - b.far);
  let kind: Power['kind'], targets: Body[];
  if (made.tier === METAL) {
    kind = 'pull';
    targets = others.filter((o) => o.body.tier === METAL && o.far < config.pullReach).slice(0, 1).map((o) => o.body);
  } else if (made.tier === INK || made.tier === LAVA) {
    kind = 'eat';
    targets = others.filter((o) => o.body.tier <= EATS[made.tier] && gap(made, o.body) < config.eatReach).map((o) => o.body);
  } else if (made.tier === STORM) {
    kind = 'upgrade';
    targets = others.filter((o) => o.body.tier < STORM - 1).slice(0, 2).map((o) => o.body);
  } else return null;
  return targets.length ? { kind, targets } : null;
}

/** Both blobs get the same push toward each other, shared by weight. */
export function pullTogether(a: Body, b: Body): void {
  const p = centroid(a), q = centroid(b), far = Math.hypot(q.x - p.x, q.y - p.y) || 1, dx = (q.x - p.x) / far, dy = (q.y - p.y) / far;
  const massA = a.n / a.invMass, massB = b.n / b.invMass, total = massA + massB;
  for (const [body, push] of [[a, (config.pullSpeed * massB) / total], [b, (-config.pullSpeed * massA) / total]] as const) {
    // A small hop, so it slides over the floor instead of rubbing on it.
    for (let i = 0; i < body.n; i++) { body.vel[2 * i] += dx * push; body.vel[2 * i + 1] += dy * push + Math.abs(push) * 0.3; }
  }
}
