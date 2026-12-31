import { TOP_TIER } from './tiers';

/** Points for making `tier`. Each further merge in a chain adds half as much again. Two vanishing top blobs (tier 0) give a big bonus. */
export function mergePoints(tier: number, chain: number): number {
  const base = tier === 0 ? 5 * TOP_TIER * (TOP_TIER + 1) : (tier * (tier + 1)) / 2;
  return Math.round(base * (1 + (chain - 1) * 0.5));
}

/** How many merges the blobs in the pile still needed to make `tier`. Infinity when there are not enough of them. */
export function mergesMissing(tiers: number[], tier: number): number {
  const left = Array(TOP_TIER + 1).fill(0) as number[];
  for (const t of tiers) left[t]++;
  const need = (t: number): number => {
    if (left[t] > 0) { left[t]--; return 0; }
    return t === 1 ? Infinity : 1 + need(t - 1) + need(t - 1);
  };
  return need(tier);
}
