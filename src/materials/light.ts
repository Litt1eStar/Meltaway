import * as THREE from 'three/webgpu';
import { abs, float, max, mix, smoothstep, texture, vec2, vec3 } from 'three/tsl';
import type { Node } from './types';

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (from: number, to: number, v: number): number => { const t = clamp01((v - from) / (to - from)); return t * t * (3 - 2 * t); };

/** Large soft lights: x, y, size, red, green, blue. */
const GLOWS = [
  [-4.2, 10.5, 4.2, 0.109, 0.052, 0.026],
  [4.6, 6.2, 4.4, 0.045, 0.028, 0.118],
  [-2.6, 0.6, 4, 0.011, 0.086, 0.108],
];
/** Small round lights with a slightly brighter rim, like street lamps out of focus. */
const LAMPS = [
  [-3.3, 9.6, 0.62, 0.03, 0.0186, 0.0108],
  [-1.7, 10.9, 0.36, 0.035, 0.0245, 0.0158],
  [3.4, 7.1, 0.8, 0.0144, 0.012, 0.024],
  [2.1, 5.2, 0.42, 0.0196, 0.0168, 0.028],
  [-3.2, 3.3, 0.7, 0.0088, 0.0198, 0.022],
  [0.3, 2, 0.5, 0.008, 0.018, 0.02],
];

/** Size of the stored backdrop in pixels, and the part of the world it covers. */
const PIXELS = 512, SPAN = 36, MID_Y = 7;

/** The backdrop never changes, so it is calculated once. Doing this for every pixel in every frame was too slow on phones. */
function paintBackdrop(): THREE.DataTexture {
  const data = new Uint16Array(4 * PIXELS * PIXELS), c = [0, 0, 0];
  for (let j = 0, k = 0; j < PIXELS; j++) {
    const y = MID_Y + ((j + 0.5) / PIXELS - 0.5) * SPAN, up = smooth(-2, 15, y);
    for (let i = 0; i < PIXELS; i++, k += 4) {
      const x = ((i + 0.5) / PIXELS - 0.5) * SPAN;
      c[0] = 0.012 + 0.018 * up; c[1] = 0.014 + 0.031 * up; c[2] = 0.032 + 0.068 * up;
      for (const [gx, gy, size, r, g, b] of GLOWS) {
        const f = Math.exp(-((x - gx) ** 2 + (y - gy) ** 2) / (size * size));
        c[0] += r * f; c[1] += g * f; c[2] += b * f;
      }
      for (const [lx, ly, size, r, g, b] of LAMPS) {
        const d = Math.hypot(x - lx, y - ly) / size;
        if (d >= 1) continue;
        const f = smooth(1, 0.72, d) * (smooth(0, 1, d) * 0.5 + 0.5);
        c[0] += r * f; c[1] += g * f; c[2] += b * f;
      }
      for (let n = 0; n < 3; n++) data[k + n] = THREE.DataUtils.toHalfFloat(c[n]);
      data[k + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  const map = new THREE.DataTexture(data, PIXELS, PIXELS, THREE.RGBAFormat, THREE.HalfFloatType);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

const painted = paintBackdrop();

/**
 * The world behind the blobs. Clear materials call this again with a shifted position to bend it,
 * which is sharper and cheaper than reading back the screen.
 */
export const backdrop = (at: Node): Node => texture(painted, at.sub(vec2(0, MID_Y)).div(SPAN).add(0.5)).rgb;

/** Soft-edged rectangle of light. */
const panel = (p: Node, x: number, y: number, w: number, h: number, soft: number): Node => {
  const d = abs(p.sub(vec2(x, y))).sub(vec2(w, h));
  return smoothstep(soft, 0, max(d.x, d.y));
};

/** The photo studio that shiny surfaces reflect: one large window, one tall side light, a cool floor bounce. */
export function studio(direction: Node): Node {
  const p = direction.xy;
  let c: Node = mix(vec3(0.02, 0.022, 0.05), vec3(0.1, 0.12, 0.2), smoothstep(-0.9, 0.9, p.y));
  c = c.add(vec3(1, 0.93, 0.85).mul(panel(p, -0.46, 0.66, 0.24, 0.13, 0.1)).mul(5));
  c = c.add(vec3(0.62, 0.72, 1).mul(panel(p, 0.88, 0.05, 0.035, 0.42, 0.12)).mul(1.6));
  return c.add(vec3(0.15, 0.5, 0.62).mul(smoothstep(-0.55, -1, p.y)).mul(0.9));
}

/** Direction of the view after bouncing off the surface. The viewer always looks straight in. */
export const bounce = (n: Node): Node => vec3(n.xy.mul(n.z).mul(2), n.z.mul(n.z).mul(2).sub(1));

/** How mirror-like a surface becomes toward its edge. */
export const fresnel = (n: Node, base: number): Node => {
  const f = float(1).sub(n.z);
  const f2 = f.mul(f);
  return f2.mul(f2).mul(f).mul(1 - base).add(base);
};

/** Where the main light comes from. */
export const KEY = vec3(-0.45, 0.68, 0.58);
