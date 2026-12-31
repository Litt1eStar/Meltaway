import * as THREE from 'three/webgpu';
import { texture } from 'three/tsl';
import { createRng } from '../game/rng';
import type { Node } from './types';

const SIZE = 256;

/** Smooth random hills that repeat every `cells`, summed over four sizes. From 0 to 1. */
function clouds(seed: number, cells: number): Float32Array {
  const out = new Float32Array(SIZE * SIZE), random = createRng(seed);
  const x0Arr = new Int32Array(SIZE), x1Arr = new Int32Array(SIZE), txArr = new Float32Array(SIZE);
  for (let layer = 0, count = cells, height = 1; layer < 4; layer++, count *= 2, height *= 0.5) {
    const grid = new Float32Array(count * count);
    for (let i = 0; i < grid.length; i++) grid[i] = random();
    const scale = count / SIZE;
    for (let i = 0; i < SIZE; i++) {
      const x = i * scale, ix = Math.floor(x), t = x - ix;
      x0Arr[i] = ix;
      x1Arr[i] = ix + 1 === count ? 0 : ix + 1;
      txArr[i] = t * t * t * (t * (t * 6 - 15) + 10);
    }
    for (let j = 0; j < SIZE; j++) {
      const y = j * scale, y0 = Math.floor(y), t = y - y0;
      const ty = t * t * t * (t * (t * 6 - 15) + 10);
      const r0 = y0 * count, r1 = (y0 + 1 === count ? 0 : y0 + 1) * count;
      const rowOff = j * SIZE;
      for (let i = 0; i < SIZE; i++) {
        const x0 = x0Arr[i], x1 = x1Arr[i], tx = txArr[i];
        const a0 = grid[r0 + x0], a = a0 + (grid[r0 + x1] - a0) * tx;
        const b0 = grid[r1 + x0], b = b0 + (grid[r1 + x1] - b0) * tx;
        out[rowOff + i] += (a + (b - a) * ty) * height;
      }
    }
  }
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < out.length; i++) {
    const v = out[i];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const invSpan = 1 / (max - min);
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - min) * invSpan;
  return out;
}

/** Cracked plates: distance to the nearest crack (0 on it), and one random number per plate. */
function plates(seed: number, cells: number): { crack: Float32Array; id: Float32Array } {
  const random = createRng(seed), len = SIZE * SIZE;
  const crack = new Float32Array(len), id = new Float32Array(len);
  const gLen = cells * cells;
  const px = new Float32Array(gLen), py = new Float32Array(gLen), value = new Float32Array(gLen);
  for (let i = 0; i < gLen; i++) px[i] = random();
  for (let i = 0; i < gLen; i++) py[i] = random();
  for (let i = 0; i < gLen; i++) value[i] = random();
  const scale = cells / SIZE;
  for (let j = 0; j < SIZE; j++) {
    const y = j * scale, cy = Math.floor(y);
    const ry0 = ((cy - 1 + cells) % cells) * cells;
    const ry1 = cy * cells;
    const ry2 = ((cy + 1) % cells) * cells;
    const rowOff = j * SIZE;
    for (let i = 0; i < SIZE; i++) {
      const x = i * scale, cx = Math.floor(x);
      let first2 = 81, second2 = 81, who = 0;
      const rx0 = (cx - 1 + cells) % cells;
      const rx1 = cx;
      const rx2 = (cx + 1) % cells;
      // Unrolled 3x3 Voronoi using squared distances
      for (let b = -1; b <= 1; b++) {
        const ry = b === -1 ? ry0 : b === 0 ? ry1 : ry2;
        const cby = cy + b - y;
        for (let a = -1; a <= 1; a++) {
          const rx = a === -1 ? rx0 : a === 0 ? rx1 : rx2;
          const k = ry + rx;
          const dx = cx + a + px[k] - x, dy = cby + py[k];
          const d2 = dx * dx + dy * dy;
          if (d2 < first2) { second2 = first2; first2 = d2; who = k; }
          else if (d2 < second2) second2 = d2;
        }
      }
      const gap = Math.sqrt(second2) - Math.sqrt(first2);
      const idx = rowOff + i;
      crack[idx] = gap < 1 ? gap : 1;
      id[idx] = value[who];
    }
  }
  return { crack, id };
}

const stored = (() => {
  const a = clouds(11, 4), b = clouds(29, 4), p = plates(5, 7), data = new Uint16Array(4 * SIZE * SIZE);
  const crack = p.crack, pid = p.id, toHalf = THREE.DataUtils.toHalfFloat;
  for (let k = 0, o = 0; k < SIZE * SIZE; k++, o += 4) {
    data[o] = toHalf(a[k]);
    data[o + 1] = toHalf(b[k]);
    data[o + 2] = toHalf(crack[k]);
    data[o + 3] = toHalf(pid[k]);
  }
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
