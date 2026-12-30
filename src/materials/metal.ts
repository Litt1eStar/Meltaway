import { mix, time, vec2, vec3 } from 'three/tsl';
import { fresnel, reflection } from './light';
import { noise } from './noise';
import type { Material } from './types';

/** Liquid metal: a perfect mirror. Everything you see in it is the studio and the blobs around it. */
export const metal: Material = (s) => {
  // A very thin skin wrinkles the mirror a little and drifts slowly.
  const skin = noise(s.local.mul(0.13).add(vec2(s.seed.mul(3), time.mul(0.006)))).rg.sub(0.5).mul(0.13);
  const bent = { ...s, normal: vec3(s.normal.xy.add(skin), s.normal.z).normalize() };
  return reflection(bent, 0).mul(mix(vec3(0.83, 0.835, 0.85), vec3(1), fresnel(bent.normal, 0)));
};
