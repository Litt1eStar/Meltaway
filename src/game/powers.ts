import { config } from '../config';
import { centroid, type Body } from '../physics/body';
import type { World } from '../physics/world';
import { METAL, INK, LAVA, STORM } from './tiers';

/** The biggest tier that each material removes when it is made. */
const EATS: Record<number, number> = { [INK]: 2, [LAVA]: 4 };
/** The biggest tier that a chain of this length clears, whatever the material. Short chains happen by luck, so the reward starts at 5. */
const CHAIN_EATS = [0, 0, 0, 0, 0, 4, 5];

const distance = (a: Body, b: Body): number => {
  const p = centroid(a), q = centroid(b);
  return Math.hypot(p.x - q.x, p.y - q.y);
};

/** Space between the outline of `a` and a round `b`. The new blob still has the long shape of its parents. */
function gap(a: Body, b: Body): number {
  const c = centroid(b), { pos, n } = a, m = 2 * n;
  let near2 = Infinity;
  for (let k = 0; k < m; k += 2) {
    const dx = pos[k] - c.x, dy = pos[k + 1] - c.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < near2) near2 = d2;
  }
  return Math.sqrt(near2) - b.radius;
}

export interface Power { kind: 'pull' | 'eat' | 'upgrade'; targets: Body[]; /** Only possible because of a long chain. */ chained?: boolean }

/**
 * What a material does at the moment a merge makes it. The choice is always the nearest or the touching blobs, never random, so players can plan.
 * Chains of five or more also clear small blobs, from further away. Flying blobs and blobs that are still melting are left alone.
 */
export function powersOf(made: Body, world: World, chain = 1): Power[] {
  const others = world.bodies
    .filter((b) => b !== made && b.touched && b.melt === 1)
    .map((body) => ({ body, far: distance(made, body) }))
    .sort((a, b) => a.far - b.far)
    .map((o) => o.body);
  const list: Power[] = [];
  const eats = Math.max(EATS[made.tier] ?? 0, CHAIN_EATS[Math.min(chain, CHAIN_EATS.length - 1)]), reach = config.eatReach + (chain >= 5 ? config.chainReach : 0);
  list.push({ kind: 'eat', chained: chain >= 5, targets: others.filter((b) => b.tier <= eats && b.tier < made.tier && gap(made, b) < reach) });
  if (made.tier === METAL) list.push({ kind: 'pull', targets: others.filter((b) => b.tier === METAL && distance(made, b) < config.pullReach).slice(0, 1) });
  if (made.tier === STORM) list.push({ kind: 'upgrade', targets: others.filter((b) => b.tier < STORM - 1 && !list[0].targets.includes(b)).slice(0, 1 + chain) });
  return list.filter((p) => p.targets.length > 0);
}

/** Both blobs get the same push toward each other, shared by weight. */
export function pullTogether(a: Body, b: Body): void {
  const p = centroid(a), q = centroid(b);
  const ddx = q.x - p.x, ddy = q.y - p.y;
  const far = Math.sqrt(ddx * ddx + ddy * ddy) || 1, dx = ddx / far, dy = ddy / far;
  const massA = a.n / a.invMass, massB = b.n / b.invMass, total = massA + massB;
  const pushA = (config.pullSpeed * massB) / total;
  const vxA = dx * pushA, vyA = dy * pushA + Math.abs(pushA) * 0.3;
  const aVel = a.vel, am = 2 * a.n;
  for (let k = 0; k < am; k += 2) { aVel[k] += vxA; aVel[k + 1] += vyA; }
  const pushB = (-config.pullSpeed * massA) / total;
  const vxB = dx * pushB, vyB = dy * pushB + Math.abs(pushB) * 0.3;
  const bVel = b.vel, bm = 2 * b.n;
  for (let k = 0; k < bm; k += 2) { bVel[k] += vxB; bVel[k + 1] += vyB; }
}
