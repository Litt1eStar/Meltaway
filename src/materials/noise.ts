import * as THREE from 'three/webgpu';
import { texture } from 'three/tsl';
import { createRng } from '../game/rng';
import type { Node } from './types';

const SIZE = 256;

/** Smooth random hills that repeat every `cells`, summed over four sizes. From 0 to 1. */
function clouds(seed: number, cells: number): Float32Array {
  const out = new Float32Array(SIZE * SIZE), random = createRng(seed);
  let min = Infinity, max = -Infinity;
  for (let layer = 0, count = cells, height = 1; layer < 4; layer++, count *= 2, height *= 0.5) {
    const grid = Float32Array.from({ length: count * count }, random), ease = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
    for (let j = 0; j < SIZE; j++) {
      const y = (j / SIZE) * count, y0 = Math.floor(y), ty = ease(y - y0), r0 = y0 * count, r1 = ((y0 + 1) % count) * count;
      for (let i = 0; i < SIZE; i++) {
        const x = (i / SIZE) * count, x0 = Math.floor(x), tx = ease(x - x0), x1 = (x0 + 1) % count;
        const a = grid[r0 + x0] + (grid[r0 + x1] - grid[r0 + x0]) * tx, b = grid[r1 + x0] + (grid[r1 + x1] - grid[r1 + x0]) * tx;
        out[j * SIZE + i] += (a + (b - a) * ty) * height;
      }
    }
  }
  for (const v of out) { min = Math.min(min, v); max = Math.max(max, v); }
  return out.map((v) => (v - min) / (max - min));
}

/** Cracked plates: distance to the nearest crack (0 on it), and one random number per plate. */
function plates(seed: number, cells: number): { crack: Float32Array; id: Float32Array } {
  const random = createRng(seed), crack = new Float32Array(SIZE * SIZE), id = new Float32Array(SIZE * SIZE);
  const px = Float32Array.from({ length: cells * cells }, random), py = Float32Array.from({ length: cells * cells }, random), value = Float32Array.from({ length: cells * cells }, random);
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const x = (i / SIZE) * cells, y = (j / SIZE) * cells, cx = Math.floor(x), cy = Math.floor(y);
    let first = 9, second = 9, who = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const k = ((cy + b + cells) % cells) * cells + ((cx + a + cells) % cells);
      const d = Math.hypot(cx + a + px[k] - x, cy + b + py[k] - y);
      if (d < first) { second = first; first = d; who = k; } else if (d < second) second = d;
    }
    crack[j * SIZE + i] = Math.min(1, second - first);
    id[j * SIZE + i] = value[who];
  }
  return { crack, id };
}

const stored = (() => {
  const a = clouds(11, 4), b = clouds(29, 4), p = plates(5, 7), data = new Uint16Array(4 * SIZE * SIZE);
  const layers = [a, b, p.crack, p.id];
  for (let k = 0; k < SIZE * SIZE; k++) for (let c = 0; c < 4; c++) data[4 * k + c] = THREE.DataUtils.toHalfFloat(layers[c][k]);
  const map = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat, THREE.HalfFloatType);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
})();

/**
 * Stored noise, much cheaper than calculating it for every pixel. Repeats every 1 unit.
 * r and g: two different clouds. b: distance to a crack between plates. a: random number of the plate.
 */
export const noise = (at: Node): Node => texture(stored, at);
