import { dot, exp, length, max, mix, pow, sin, smoothstep, time, vec2, vec3 } from 'three/tsl';
import { backdrop, bounce, fresnel, KEY, studio } from './light';
import type { Material } from './types';

/** Clear water: bends what is behind it, gathers light on the far side, and ripples when hit. */
export const water: Material = (s) => {
  // Rings run outward after a hit. A very slow swell keeps still water alive.
  const ring = sin(s.edge.mul(19).sub(time.mul(24))).mul(s.impact).mul(smoothstep(0, 0.2, s.edge)).mul(smoothstep(1, 0.8, s.edge));
  const outward = s.normal.xy.div(max(length(s.normal.xy), 1e-3));
  const swell = sin(s.at.x.mul(3.1).add(time.mul(1.3)).add(s.seed.mul(40)))
    .add(sin(s.at.y.mul(3.7).sub(time.mul(1.1)).add(s.seed.mul(17)))).mul(0.018);
  const n = vec3(s.normal.xy.add(outward.mul(ring).mul(0.26)).add(vec2(swell, swell.negate())), s.normal.z).normalize();

  // A ball of water shows the world behind it upside down. Each colour bends a little differently.
  const bend = n.xy.mul(s.radius).mul(-1.9);
  const behind = vec3(
    backdrop(s.at.add(bend.mul(0.94))).r,
    backdrop(s.at.add(bend)).g,
    backdrop(s.at.add(bend.mul(1.07))).b,
  );
  const tint = exp(vec3(1.5, 0.42, 0.16).mul(s.thickness).mul(-0.5));
  let c = behind.mul(2.3).add(vec3(0.008, 0.034, 0.055)).mul(tint);

  // Each ring catches light on the side that faces the lamp.
  c = c.add(vec3(0.3, 0.72, 0.95).mul(max(ring.mul(dot(outward, KEY.xy).add(0.35)), 0)).mul(0.5));

  // Light enters at the top left and collects in a bright crescent on the opposite side.
  const far = max(dot(n.xy, KEY.xy.negate()), 0);
  c = c.add(vec3(0.3, 0.78, 1).mul(pow(far, 2.4)).mul(smoothstep(1, 0.8, s.edge).mul(0.75).add(0.25)).mul(1.15));
  // The near side is darker just inside the edge, which makes the drop look round.
  const near = max(dot(n.xy, KEY.xy), 0);
  c = c.mul(mix(1, 0.42, pow(near, 1.5)));

  c = c.add(studio(bounce(n)).mul(fresnel(n, 0.06)).mul(1.5));
  // Thin bright rim, so it can be read on the dark background.
  return c.add(vec3(0.35, 0.75, 1).mul(smoothstep(0.88, 1, s.edge)).mul(0.34));
};
