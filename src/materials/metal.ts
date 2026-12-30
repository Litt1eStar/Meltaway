import { abs, dot, exp, length, max, mix, sin, smoothstep, time, vec2, vec3 } from 'three/tsl';
import { backdrop, bounce, fresnel, KEY, studio } from './light';
import type { Material, Node } from './types';

/** Liquid metal: a mirror. It has almost no colour of its own, so the reflections and their movement are the look. */
export const metal: Material = (s) => {
  // Tight, quick rings after a hit, and a very slight slow flow at rest.
  const outward = s.normal.xy.div(max(length(s.normal.xy), 1e-3));
  const ring = sin(s.edge.mul(26).sub(time.mul(38))).mul(s.impact).mul(smoothstep(0, 0.2, s.edge)).mul(smoothstep(1, 0.8, s.edge));
  const flow = vec2(
    sin(s.at.y.mul(2.6).add(time.mul(0.8)).add(s.seed.mul(30))),
    sin(s.at.x.mul(2.9).sub(time.mul(0.7)).add(s.seed.mul(50))),
  ).mul(0.035);
  const n = vec3(s.normal.xy.add(outward.mul(ring).mul(0.14)).add(flow), s.normal.z).normalize();

  const view = bounce(n);
  // Reflections depend a little on the place in the container, so they slide when the blob moves.
  const up = view.y.add(s.at.x.mul(0.02)).add(view.x.mul(0.12));
  // A dark room: black floor, crisp bright horizon, wall fading to black, and one more pale band near the ceiling.
  const floor = mix(vec3(0.1, 0.12, 0.14), vec3(0.006, 0.008, 0.012), smoothstep(-0.95, -0.25, up));
  const wall = mix(vec3(0.74, 0.77, 0.82), vec3(0.025, 0.03, 0.042), smoothstep(0.02, 0.5, up));
  let c: Node = mix(floor, wall, smoothstep(-0.02, 0.025, up));
  c = c.add(vec3(0.42, 0.45, 0.5).mul(exp(abs(up.sub(0.82)).mul(-13))));
  // A hint of the stage's coloured lights.
  c = c.add(backdrop(vec2(view.x.mul(6.5), view.y.mul(6).add(6.5))).mul(0.55));

  const lamps = studio(view);
  c = c.add(max(lamps.sub(0.2), 0).mul(0.8));
  // The side away from the light is darker, which keeps it round next to the others.
  c = c.mul(mix(0.62, 1.08, smoothstep(-0.9, 0.7, dot(n, KEY))));
  c = c.add(vec3(0.75, 0.85, 1).mul(fresnel(n, 0)).mul(0.4));
  return c.add(vec3(0.7, 0.8, 1).mul(smoothstep(0.88, 1, s.edge)).mul(0.3));
};
