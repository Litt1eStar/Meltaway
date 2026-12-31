import { dot, exp, max, mix, pow, smoothstep, time, vec2, vec3 } from 'three/tsl';
import { bubbles } from './bubbles';
import { fresnel, KEY, reflection, through } from './light';
import { noise } from './noise';
import type { Material } from './types';

/** Water: a clear lens. Nearly everything you see is the world behind and beside it, bent. */
export const water: Material = (still) => {
  // The skin of real water is never perfectly calm.
  const swell = noise(still.local.mul(0.11).add(vec2(still.seed, time.mul(0.013)))).rg.sub(0.5).mul(0.11);
  const s = { ...still, normal: vec3(still.normal.xy.add(swell), still.normal.z).normalize() };
  const { light, path } = through(s, 1.333, 0.035), surface = fresnel(s.normal, 0.021);
  let c = light.add(vec3(0.004, 0.011, 0.016)).mul(exp(vec3(0.27, 0.075, 0.035).mul(path).mul(s.radius.min(0.8).mul(0.7).add(0.55)).negate()));
  // The lamp is focused onto the far inner side.
  const far = max(dot(s.normal.xy, KEY.xy.negate()), 0);
  c = c.add(vec3(0.62, 0.86, 1).mul(pow(far, 3.4)).mul(smoothstep(1, 0.86, s.edge)).mul(1.5));
  c = c.add(bubbles(s, [0.05, 0.034, 0.026], 0.02).mul(vec3(0.75, 0.9, 1)));
  return mix(c, reflection(s), surface);
};
