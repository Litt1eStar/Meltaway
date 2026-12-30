import { TOP_TIER } from './tiers';

/** Points for making `tier`. Each further merge in a chain adds half as much again. Two vanishing top blobs (tier 0) give a big bonus. */
export function mergePoints(tier: number, chain: number): number {
  const base = tier === 0 ? 5 * TOP_TIER * (TOP_TIER + 1) : (tier * (tier + 1)) / 2;
  return Math.round(base * (1 + (chain - 1) * 0.5));
}
