import { abs, cos, dot, exp, floor, fract, max, mix, pow, sin, smoothstep, time, vec2, vec3 } from 'three/tsl';
import { bounce, fresnel, KEY, studio } from './light';
import { noise } from './noise';
import type { Material, Node, Surface } from './types';

/** Place inside the blob in world size. The seed makes every blob different. */
const place = (s: Surface): Node => s.local.mul(s.radius).add(vec2(s.seed.mul(17.3), s.seed.mul(9.1)));
const farSide = (s: Surface): Node => max(dot(s.normal.xy, KEY.xy.negate()), 0);
const lit = (s: Surface): Node => dot(s.normal, KEY).mul(0.5).add(0.5);
/** A colour of the rainbow for any number. Repeats every 1. */
const rainbow = (t: Node): Node => cos(vec3(t, t.add(0.33), t.add(0.67)).mul(Math.PI * 2)).mul(0.5).add(0.5);
/** A soft wave of brightness that runs outward after a hit. */
const wave = (s: Surface): Node => max(sin(s.edge.mul(8).sub(time.mul(16))), 0).mul(s.impact);
/** The same polished top for all of them, so they belong together. */
const polish = (s: Surface, c: Node, base: number, strength: number, r: number, g: number, b: number): Node =>
  c.add(studio(bounce(s.normal)).mul(fresnel(s.normal, base)).mul(strength)).add(vec3(r, g, b).mul(smoothstep(0.86, 1, s.edge)));

/** Jade: cloudy green stone that lets light in around the edge. */
export const jade: Material = (s) => {
  const p = place(s).mul(0.21), warp = noise(p).rg.sub(0.5), cloud = noise(p.mul(1.3).add(warp.mul(0.35)));
  const vein = smoothstep(0.045, 0, abs(cloud.g.sub(0.5)));
  let c: Node = mix(vec3(0.012, 0.15, 0.075), vec3(0.15, 0.5, 0.27), smoothstep(0.2, 0.8, cloud.r));
  c = mix(c, vec3(0.5, 0.78, 0.55), vein.mul(0.32));
  c = c.mul(lit(s).mul(1.15).add(0.2));
  c = c.add(vec3(0.16, 0.62, 0.26).mul(pow(farSide(s), 1.7)).mul(0.75)).add(vec3(0.2, 0.7, 0.35).mul(wave(s)).mul(0.25));
  return polish(s, c, 0.06, 1.25, 0.09, 0.3, 0.15);
};

/** Pearl: warm white with soft pink and green that move with the angle. */
export const pearl: Material = (s) => {
  const flow = noise(place(s).mul(0.1).add(time.mul(0.006))).r;
  const shine = rainbow(s.normal.z.mul(1.25).add(flow.mul(0.55)).add(s.normal.x.mul(0.22)));
  const layer = smoothstep(0.1, 0.95, s.edge);
  let c: Node = mix(vec3(1, 0.88, 0.79), vec3(0.78, 0.66, 0.7).mul(shine.mul(0.75).add(0.5)), layer.mul(0.75).add(0.12));
  c = c.mul(pow(lit(s), 1.7).mul(1.05).add(0.13));
  // Pearls have a wide, milky light instead of a sharp mirror.
  c = c.add(vec3(1, 0.95, 0.92).mul(pow(max(dot(s.normal, KEY), 0), 14)).mul(0.55));
  c = c.add(vec3(0.75, 0.5, 0.62).mul(pow(farSide(s), 2)).mul(0.34)).add(shine.mul(wave(s)).mul(0.2));
  return polish(s, c, 0.03, 0.55, 0.2, 0.15, 0.18);
};

/** Ink: nearly black, with clouds of violet and blue that unfold slowly. */
export const ink: Material = (s) => {
  const p = place(s).mul(0.13), t = time.mul(0.012);
  const first = noise(p.add(vec2(t, t.negate()))).rg.sub(0.5);
  const second = noise(p.mul(1.4).add(first.mul(0.75)).add(vec2(t.negate(), t.mul(0.6))));
  const smoke = pow(second.r, 2.6), thread = smoothstep(0.075, 0, abs(second.g.sub(0.52)));
  let c: Node = vec3(0.006, 0.007, 0.022);
  c = c.add(mix(vec3(0.05, 0.06, 0.5), vec3(0.42, 0.05, 0.55), second.g).mul(smoke).mul(1.25));
  c = c.add(vec3(0.08, 0.32, 0.72).mul(thread).mul(smoke.add(0.12)).mul(0.9));
  c = c.mul(smoothstep(1.05, 0.55, s.edge).mul(0.85).add(0.15)).add(vec3(0.25, 0.15, 0.8).mul(wave(s)).mul(0.3));
  return polish(s, c, 0.07, 1.5, 0.12, 0.13, 0.42);
};

/** Opal: milky stone full of flakes that each flash their own colour. */
export const opal: Material = (s) => {
  const p = place(s).mul(0.115), tilt = s.normal.x.mul(0.9).add(s.normal.y.mul(0.6)).add(time.mul(0.03));
  const big = noise(p), small = noise(p.mul(2.1).add(0.37));
  const flash = (n: Node, sharp: number): Node => rainbow(n.a.mul(2.3).add(tilt)).mul(pow(sin(n.a.mul(31).add(tilt.mul(5.5))).mul(0.5).add(0.5), sharp)).mul(smoothstep(0, 0.12, n.b));
  let c: Node = mix(vec3(0.5, 0.56, 0.66), vec3(0.74, 0.7, 0.76), big.r).mul(lit(s).mul(0.62).add(0.14));
  c = c.add(flash(big, 2.2).mul(0.62)).add(flash(small, 4).mul(0.42));
  c = c.add(vec3(0.95, 0.55, 0.4).mul(pow(farSide(s), 2)).mul(0.36)).add(rainbow(s.edge.add(tilt)).mul(wave(s)).mul(0.35));
  return polish(s, c, 0.05, 1.1, 0.2, 0.24, 0.3);
};

/** Lava: dark plates floating on a glowing melt. A hit makes it flare up. */
export const lava: Material = (s) => {
  const p = place(s).mul(0.085), drift = noise(p.mul(0.8).add(vec2(time.mul(0.004), time.mul(0.007)))).rg.sub(0.5);
  const q = noise(p.add(drift.mul(0.17)).add(vec2(0, time.mul(-0.0035)))), rough = noise(p.mul(3.3)).r;
  const pulse = sin(time.mul(0.9).add(q.a.mul(6))).mul(0.12).add(1).add(s.impact.mul(0.9)).add(wave(s).mul(0.6));
  const heat = exp(q.b.mul(-9.5)).mul(pulse), core = exp(q.b.mul(-34)).mul(pulse);
  let c: Node = mix(vec3(0.035, 0.014, 0.012), vec3(0.12, 0.05, 0.038), rough).mul(lit(s).mul(1.3).add(0.15));
  c = c.add(vec3(1, 0.13, 0.012).mul(heat).mul(1.15)).add(vec3(1, 0.62, 0.16).mul(core).mul(1.25));
  c = c.add(vec3(0.9, 0.12, 0.02).mul(pow(farSide(s), 2)).mul(0.4));
  return polish(s, c, 0.025, 0.6, 0.62, 0.13, 0.02);
};

/** Storm: rolling dark clouds with lightning inside. */
export const storm: Material = (s) => {
  const p = place(s).mul(0.075), t = time.mul(0.011);
  const roll = noise(p.add(vec2(t, 0))).rg.sub(0.5), cloud = noise(p.mul(1.7).add(roll.mul(0.4)).add(vec2(t.mul(-1.2), t.mul(0.3))));
  let c: Node = mix(vec3(0.008, 0.012, 0.03), vec3(0.24, 0.29, 0.4), pow(cloud.r, 2.3)).mul(lit(s).mul(1.1).add(0.12));
  // Lightning strikes at random moments, each time in another place. A hit always sets one off.
  const beat = time.mul(0.75).add(s.seed.mul(9)), strike = floor(beat), dice = fract(sin(strike.mul(91.7).add(s.seed.mul(43))).mul(4375.5));
  const flicker = exp(fract(beat).mul(-7)).mul(smoothstep(0.24, 0.28, dice)).mul(sin(time.mul(70)).mul(0.25).add(0.75)).add(s.impact.mul(0.9));
  const path = noise(p.mul(0.9).add(vec2(dice.mul(3.7), dice.mul(1.9)))), bent = path.r.add(cloud.g.sub(0.5).mul(0.12));
  const bolt = exp(abs(bent.sub(0.5)).mul(-48)).mul(smoothstep(0.25, 0.5, path.g));
  c = c.add(vec3(0.62, 0.74, 1).mul(bolt).mul(flicker.add(0.07)).mul(3.4));
  c = c.add(vec3(0.22, 0.27, 0.62).mul(pow(cloud.r, 2)).mul(flicker).mul(1.7));
  c = c.add(vec3(0.16, 0.24, 0.5).mul(pow(farSide(s), 2)).mul(0.6));
  return polish(s, c, 0.05, 1.1, 0.2, 0.28, 0.55);
};

/** Aurora: a small night sky with moving curtains of light. */
export const aurora: Material = (s) => {
  const x = s.local.x.mul(s.radius), y = s.local.y, t = time.mul(0.016);
  const curtain = (offset: number, scale: number, speed: number): Node => {
    const bend = noise(vec2(x.mul(0.055 * scale).add(t.mul(speed)).add(offset), y.mul(0.09).add(t.mul(0.5)))).r.sub(0.5);
    const base = bend.mul(1.7).add(offset - 0.42), high = y.sub(base);
    const rays = noise(vec2(x.mul(0.34).add(bend.mul(1.6)).add(offset), t.mul(speed * 1.5).add(offset))).g;
    // Sharp at the bottom, fading upward.
    return smoothstep(-0.03, 0.06, high).mul(exp(max(high, 0).mul(-2.6))).mul(rays.mul(1.35).add(0.12));
  };
  const a = curtain(0.1, 1, 1), b = curtain(0.45, 1.35, -0.8), up = smoothstep(-0.7, 0.8, y);
  let c: Node = mix(vec3(0.006, 0.02, 0.045), vec3(0.018, 0.012, 0.06), up);
  // Stars: only a few plates have one, in their middle.
  const sky = noise(vec2(x, y.mul(s.radius)).mul(0.2)), twinkle = sin(time.mul(1.7).add(sky.a.mul(60))).mul(0.4).add(0.6);
  c = c.add(vec3(0.8, 0.88, 1).mul(smoothstep(0.78, 0.98, sky.b)).mul(smoothstep(0.35, 0.36, sky.a)).mul(twinkle).mul(0.7));
  c = c.add(mix(vec3(0.05, 0.95, 0.5), vec3(0.4, 0.16, 1), smoothstep(-0.35, 0.6, y)).mul(a).mul(1.25));
  c = c.add(mix(vec3(0.05, 0.72, 0.85), vec3(0.95, 0.2, 0.72), smoothstep(-0.05, 0.85, y)).mul(b).mul(1));
  c = c.mul(smoothstep(1.04, 0.72, s.edge).mul(0.8).add(0.2)).add(vec3(0.1, 0.9, 0.6).mul(wave(s)).mul(0.35));
  c = c.add(vec3(0.05, 0.5, 0.42).mul(pow(farSide(s), 2)).mul(0.55));
  return polish(s, c, 0.05, 1.2, 0.13, 0.52, 0.45);
};
