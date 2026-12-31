/** Radius of each tier: every one is 1.235 times the one before. Smaller steps make Aurora easier and runs longer: 1.26 never reached it, 1.23 is too easy. Index 0 is unused so that TIER_RADIUS[1] is tier 1. */
export const TIER_RADIUS = [0, 0.5, 0.618, 0.763, 0.942, 1.163, 1.436, 1.774, 2.191, 2.706, 3.342];
export const TOP_TIER = 10;
/** Materials that do something when they are made. See powers.ts. */
export const METAL = 3, INK = 6, LAVA = 8, STORM = 9;

/** How often each tier is loaded into the launcher, starting at tier 1. */
export const LOAD_WEIGHTS = [4, 3, 2, 1];

/** A random tier for the launcher. Only the first `most` are possible. */
export function pickTier(random: () => number, most = LOAD_WEIGHTS.length): number {
  const weights = LOAD_WEIGHTS.slice(0, most);
  let roll = random() * weights.reduce((a, b) => a + b);
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll < 0) return i + 1;
  }
  return weights.length;
}
