import { dot, exp, float, fract, length, max, mix, pow, sin, smoothstep, time, vec2, vec3 } from 'three/tsl';
import { backdrop, bounce, fresnel, KEY, studio } from './light';
import type { Material, Node, Surface } from './types';

/** A tiny air bubble that rises very slowly through the honey: a thin ring with a spark of light. */
function bubble(s: Surface, index: number, size: number): Node {
  const luck = fract(s.seed.mul(7.31 + index * 3.17).add(index * 0.37));
  const rise = fract(time.mul(0.035).add(luck));
  const at = vec2(luck.sub(0.5).mul(0.9).add(sin(time.mul(0.5).add(luck.mul(30))).mul(0.02)), rise.mul(1.3).sub(0.7));
  const p = s.local.sub(at).div(size), d = length(p);
  const ring = smoothstep(1, 0.82, d).mul(smoothstep(0.45, 0.95, d));
  const spark = exp(dot(p.sub(vec2(-0.35, 0.4)), p.sub(vec2(-0.35, 0.4))).mul(-14));
  // Fade in at the bottom and out at the top.
  return ring.mul(0.5).add(spark.mul(1.2)).mul(smoothstep(0, 0.2, rise)).mul(smoothstep(1, 0.75, rise));
}

/** Honey: thick amber that swallows blue light, glows where light collects, and hides small bubbles. */
export const honey: Material = (s) => {
  const n = s.normal;
  const behind = backdrop(s.at.add(n.xy.mul(s.radius).mul(-1.4)));

  // Light enters at the top left, travels through and gathers at the bottom right.
  const far = max(dot(n.xy, KEY.xy.negate()), 0);
  const inside = float(0.42).add(pow(far, 1.5).mul(1.9)).add(smoothstep(0.6, -0.8, s.local.y).mul(0.3));
  // The more honey light passes, the deeper the amber.
  const depth = s.thickness.mul(0.95).add(0.28);
  const amber = exp(vec3(0.16, 0.95, 3.6).mul(depth).negate());
  let c: Node = vec3(1, 0.86, 0.6).mul(inside).add(behind.mul(1.6)).mul(amber);

  // A hit sends one slow, soft wave of light through it.
  c = c.mul(sin(s.edge.mul(5).sub(time.mul(9))).mul(s.impact).mul(0.22).add(1));
  c = c.add(vec3(1, 0.62, 0.18).mul(bubble(s, 1, 0.13).add(bubble(s, 2, 0.085)).add(bubble(s, 3, 0.06))).mul(0.55));

  // The lit side is a little darker just inside the edge, which makes it look full and round.
  const near = max(dot(n.xy, KEY.xy), 0);
  c = c.mul(mix(1, 0.6, pow(near, 1.6)));
  // Thick, soft sheen, plus the sharp window reflection on top.
  c = c.add(vec3(1, 0.78, 0.42).mul(pow(max(dot(n, KEY), 0), 7)).mul(0.3));
  c = c.add(studio(bounce(n)).mul(fresnel(n, 0.055)).mul(1.4));
  return c.add(vec3(1, 0.55, 0.1).mul(smoothstep(0.84, 1, s.edge)).mul(0.3));
};
