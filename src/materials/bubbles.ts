import { exp, dot, float, fract, length, sin, smoothstep, time, vec2 } from 'three/tsl';
import type { Node, Surface } from './types';

/** Air bubbles trapped inside: a dark ring, a bright lower edge, and the lamp as a tiny spark. They rise slowly. */
export function bubbles(s: Surface, sizes: number[], speed: number): Node {
  let sum: Node = float(0);
  sizes.forEach((size, i) => {
    const luck = fract(s.seed.mul(7.31 + i * 3.17).add(i * 0.37)), rise = fract(time.mul(speed * (0.7 + size * 6)).add(luck));
    const at = vec2(luck.sub(0.5).mul(1.1).add(sin(time.mul(0.6).add(luck.mul(30))).mul(0.015)), rise.mul(1.3).sub(0.68));
    const p = s.local.sub(at).div(size), d = length(p), show = smoothstep(0, 0.15, rise).mul(smoothstep(1, 0.8, rise));
    const spark = exp(dot(p.sub(vec2(-0.35, 0.42)), p.sub(vec2(-0.35, 0.42))).mul(-22)).mul(2.2);
    const lens = smoothstep(1, 0.86, d).mul(smoothstep(0.55, 0.95, d)).mul(p.y.mul(-0.5).add(0.45));
    sum = sum.add(spark.add(lens.mul(0.7)).mul(show));
  });
  return sum;
}
