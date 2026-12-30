import { dot, max, mix, pow, sin, smoothstep, time, vec3 } from 'three/tsl';
import { bounce, fresnel, KEY, studio } from './light';
import type { Material } from './types';

/** Glossy coloured jelly, for tiers that do not have their own material yet. */
export const placeholder = (r: number, g: number, b: number): Material => (s) => {
  const color = vec3(r, g, b);
  const lit = dot(s.normal, KEY).mul(0.5).add(0.5);
  const body = mix(color.mul(color).mul(0.3), color.mul(1.05), lit.mul(lit));
  const inside = color.mul(pow(max(dot(s.normal.xy, KEY.xy.negate()), 0), 2)).mul(0.55);
  // A soft ring of light runs outward after a hit.
  const ring = max(sin(s.edge.mul(9).sub(time.mul(20))), 0).mul(s.impact).mul(smoothstep(1, 0.7, s.edge)).mul(0.22);
  return body.add(color.mul(ring)).add(inside).add(studio(bounce(s.normal)).mul(fresnel(s.normal, 0.05)).mul(1.4));
};
