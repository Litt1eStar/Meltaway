import { dot, exp, max, mix, pow, smoothstep, time, vec3 } from 'three/tsl';
import { bubbles } from './bubbles';
import { fresnel, KEY, reflection, through } from './light';
import { noise } from './noise';
import type { Material } from './types';

/** Honey: a thicker lens that swallows blue and green light, so thin parts are gold and thick parts deep amber. */
export const honey: Material = (s) => {
  const { light, path } = through(s, 1.49, 0.02);
  const depth = path.mul(0.5).mul(s.radius.min(0.8).mul(0.5).add(0.72));
  // Sugar and pollen scatter some of the lamp inside it.
  const haze = noise(s.local.mul(0.16).add(s.seed).add(time.mul(0.002))).r;
  const far = max(dot(s.normal.xy, KEY.xy.negate()), 0), near = max(dot(s.normal.xy, KEY.xy), 0);
  const inner = vec3(1, 0.93, 0.8).mul(pow(far, 1.8).mul(2.3).add(haze.mul(0.3)).add(0.05)).mul(mix(1, 0.55, near));
  let c = light.mul(1.75).add(inner).mul(exp(vec3(0.17, 1.16, 4.8).mul(depth.mul(1.15).add(0.16)).negate()));
  c = c.add(bubbles(s, [0.1, 0.065, 0.045, 0.03], 0.012).mul(vec3(1, 0.7, 0.28)).mul(0.7));
  // The very edge is thin, so it is bright gold.
  c = c.add(vec3(0.9, 0.42, 0.05).mul(smoothstep(0.8, 1, s.edge)).mul(far.mul(0.8).add(0.12)));
  return mix(c, reflection(s), fresnel(s.normal, 0.039));
};
