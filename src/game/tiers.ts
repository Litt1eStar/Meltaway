/** Radius of each tier. Index 0 is unused so that TIER_RADIUS[1] is tier 1. */
export const TIER_RADIUS = [0, 0.5, 0.63, 0.79, 1.0, 1.26, 1.59, 2.0, 2.52, 3.18, 4.0];
export const TOP_TIER = 10;
/** Materials that do something when they are made. See powers.ts. */
export const METAL = 3, INK = 6, LAVA = 8, STORM = 9;

/** How often each tier is loaded into the launcher, starting at tier 1. */
export const LOAD_WEIGHTS = [4, 3, 2, 1];

export function pickTier(random: () => number): number {
  let roll = random() * LOAD_WEIGHTS.reduce((a, b) => a + b);
  for (let i = 0; i < LOAD_WEIGHTS.length; i++) {
    roll -= LOAD_WEIGHTS[i];
    if (roll < 0) return i + 1;
  }
  return LOAD_WEIGHTS.length;
}
