import { abs, cos, dot, exp, float, floor, fract, max, mix, pow, sin, smoothstep, time, vec2, vec3 } from 'three/tsl';
import { below, bounce, fresnel, KEY, reflection, softLight, surroundings, through } from './light';
import { noise } from './noise';
import type { Material, Node, Surface } from './types';

/** A place inside the blob in world size, so patterns keep their scale. The seed makes every blob different. */
const place = (s: Surface, depth: number): Node => below(s, depth).mul(s.radius).add(vec2(s.seed.mul(17.3), s.seed.mul(9.1)));
const farSide = (s: Surface): Node => max(dot(s.normal.xy, KEY.xy.negate()), 0);
/** A colour of the rainbow for any number. Repeats every 1. */
const rainbow = (t: Node): Node => cos(vec3(t, t.add(0.33), t.add(0.67)).mul(Math.PI * 2)).mul(0.5).add(0.5);
/** Big soft lamp on a dull surface. `wrap` lets light creep around the edge, as in stone and skin. */
const lit = (s: Surface, wrap: number): Node => max(dot(s.normal, KEY).add(wrap).div(1 + wrap), 0);

/** Light on a dull or milky body: lamp, dim room, and coloured light from the neighbours. */
function body(s: Surface, color: Node, wrap: number): Node {
  const near = surroundings(s), light = pow(lit(s, wrap), 1.4).mul(vec3(1.5, 1.44, 1.36)).add(softLight(s.normal, s.at, 6).mul(0.16)).add(0.035);
  return color.mul(light.mul(float(1).sub(near.a.mul(0.6))).add(near.rgb.mul(0.55)));
}
/** A clear polished skin on top. */
const polish = (s: Surface, c: Node, base: number): Node => mix(c, reflection(s), fresnel(s.normal, base));

/** Jade: light sinks into the stone, scatters between cloudy layers, and comes out at the thin edge. */
export const jade: Material = (s) => {
  const top = place(s, 0.1).mul(0.17), deep = place(s, 0.75).mul(0.15).add(0.4);
  const warp = noise(top).rg.sub(0.5), a = noise(top.mul(1.2).add(warp.mul(0.4))), b = noise(deep.add(warp.mul(0.25)));
  let color: Node = mix(vec3(0.018, 0.12, 0.062), vec3(0.11, 0.36, 0.2), smoothstep(0.2, 0.85, b.r));
  color = mix(color, vec3(0.36, 0.56, 0.42), smoothstep(0.5, 0.95, a.r).mul(0.5));
  // Fine pale threads and a few dark iron specks.
  color = mix(color, vec3(0.6, 0.74, 0.62), smoothstep(0.022, 0, abs(a.g.sub(0.5))).mul(0.28));
  color = color.mul(float(1).sub(smoothstep(0.8, 0.95, noise(top.mul(4.1)).g).mul(0.55)));
  let c = body(s, color, 0.55);
  c = c.add(vec3(0.13, 0.5, 0.2).mul(pow(farSide(s), 2.2)).mul(b.r.mul(0.8).add(0.35)).mul(0.75));
  return polish(s, c, 0.055);
};

/** Pearl: a dull bright core under many clear layers. Colours appear only where the layers are seen at an angle. */
export const pearl: Material = (s) => {
  const flow = noise(place(s, 0.15).mul(0.09).add(time.mul(0.004))).r, tilt = float(1).sub(s.normal.z);
  const layers = rainbow(tilt.mul(1.25).add(flow.mul(0.4)).add(0.02));
  const color = mix(vec3(0.71, 0.655, 0.6), mix(vec3(0.62, 0.56, 0.58), layers, 0.3), smoothstep(0.05, 0.7, tilt));
  let c = body(s, color, 0.35);
  // The lamp appears twice: wide and milky from the deep layers, faint and sharp from the skin.
  const d = bounce(s.normal);
  c = c.add(softLight(d, s.at, 4.5).min(5).mul(mix(vec3(0.9), layers.add(0.25), 0.45)).mul(0.13));
  c = c.add(vec3(0.6, 0.42, 0.46).mul(pow(farSide(s), 2.4)).mul(0.26));
  return polish(s, c, 0.028);
};

/** Ink dropped in clear water: you look through the liquid at clouds of pigment at three depths. */
export const ink: Material = (s) => {
  const { light, path } = through(s, 1.34), t = time.mul(0.011);
  let c: Node = light.mul(exp(vec3(2.1, 2.3, 1.15).mul(path).negate()));
  const cloudLamp = pow(lit(s, 0.6), 1.2).mul(1.3).add(0.12).toVar();
  const cloud = (depth: number, move: number, tint: Node): void => {
    const p = place(s, depth).mul(0.12).add(depth), bend = noise(p.add(vec2(t.mul(move), t.mul(-0.7)))).rg.sub(0.5), q = noise(p.mul(1.5).add(bend.mul(0.8)).add(vec2(0, t.mul(move))));
    const thick = smoothstep(0.42, 0.85, q.r), silk = smoothstep(0.06, 0, abs(q.g.sub(0.5))).mul(smoothstep(0.3, 0.6, q.r));
    // Pigment hides what is behind it and catches the lamp on its upper side.
    const lamp = cloudLamp.add(q.g.sub(0.5).mul(0.7)).max(0.03);
    c = mix(c, tint.mul(lamp), thick.mul(0.85)).add(tint.mul(silk).mul(lamp).mul(0.75));
  };
  cloud(1.1, 0.6, vec3(0.035, 0.045, 0.3));
  cloud(0.6, -0.9, vec3(0.17, 0.025, 0.34));
  cloud(0.15, 1.2, vec3(0.08, 0.05, 0.42));
  c = c.add(vec3(0.14, 0.1, 0.6).mul(pow(farSide(s), 3)).mul(0.6));
  return polish(s, c, 0.022);
};

/** Black opal: flakes at two depths. Each one flashes a single pure colour, only when it faces the right way. */
export const opal: Material = (s) => {
  const turn = s.normal.x.mul(0.8).add(s.normal.y.mul(0.55)).add(s.at.x.mul(0.05)).add(time.mul(0.02));
  const flakes = (depth: number, scale: number, sharp: number): Node => {
    const p = place(s, depth);
    const n = noise(p.mul(scale).add(depth * 0.31)), facing = pow(sin(n.a.mul(40).add(turn.mul(4.6))).mul(0.5).add(0.5), sharp);
    const grain = noise(p.mul(scale * 5)).r.mul(0.5).add(0.7);
    return mix(rainbow(n.a.mul(2.7).add(turn.mul(0.55))).pow(1.5), vec3(0.45, 0.6, 0.6), 0.16).mul(facing).mul(smoothstep(0, 0.4, n.b)).mul(grain);
  };
  const milk = noise(place(s, 0.3).mul(0.1)).r;
  let c = body(s, mix(vec3(0.03, 0.036, 0.055), vec3(0.16, 0.18, 0.22), smoothstep(0.35, 0.9, milk)), 0.45);
  const lamp = pow(lit(s, 0.7), 1.1).mul(1.2).add(0.2);
  c = c.add(flakes(1, 0.15, 3).mul(lamp).mul(0.42)).add(flakes(0.5, 0.24, 4).mul(lamp).mul(0.5)).add(flakes(0.12, 0.41, 7).mul(lamp).mul(0.6));
  // Milky haze over the deep flakes.
  c = mix(c, vec3(0.3, 0.35, 0.42).mul(lamp), milk.mul(0.26));
  c = c.add(vec3(0.75, 0.36, 0.2).mul(pow(farSide(s), 2.6)).mul(0.3));
  return polish(s, c, 0.034);
};

/** Lava: rough cooled plates with a melt glowing deep between them. A hit makes it flare up. */
export const lava: Material = (s) => {
  const at = place(s, 0).mul(0.085), drift = noise(at.mul(0.8).add(vec2(time.mul(0.004), time.mul(0.007)))).rg.sub(0.5), q = at.add(drift.mul(0.17)).add(vec2(0, time.mul(-0.0035)));
  const plate = noise(q), under = noise(place(s, 0.22).mul(0.085).add(drift.mul(0.17)).add(vec2(0, time.mul(-0.0035))));
  // Relief: compare the height with two places next to it.
  const height = (p: Node, plateB: Node = noise(p).b): Node => noise(p.mul(4.3)).r.mul(0.5).add(noise(p.mul(11)).g.mul(0.22)).add(smoothstep(0, 0.3, plateB).mul(0.9));
  const h = height(q, plate.b), slope = vec2(height(q.add(vec2(0.006, 0))).sub(h), height(q.add(vec2(0, 0.006))).sub(h));
  const rough: Surface = { ...s, normal: vec3(s.normal.xy.sub(slope.mul(1.5)), s.normal.z).normalize() };
  const pulse = sin(time.mul(0.9).add(plate.a.mul(6))).mul(0.12).add(1).add(s.impact.mul(1.1));
  const crust = smoothstep(0.05, 0.2, plate.b);
  let c = body(rough, mix(vec3(0.035, 0.028, 0.026), vec3(0.062, 0.05, 0.046), h.mul(0.6)), 0.1);
  // Cooled lava is a kind of glass, so it shines dully.
  c = c.add(softLight(bounce(rough.normal), s.at, 4).min(6).mul(0.028)).mul(crust);
  // Hot rock goes from deep red through orange to almost white.
  const heat = exp(under.b.mul(-7)).mul(pulse);
  const glow = vec3(heat.mul(1.5), pow(heat, 2.3).mul(0.62), pow(heat, 5.5).mul(0.24)).mul(1.9);
  c = c.add(glow.mul(float(1).sub(crust.mul(0.93)))).add(vec3(0.6, 0.06, 0.008).mul(exp(plate.b.mul(-5))).mul(pulse).mul(0.4));
  return c.add(vec3(0.75, 0.1, 0.015).mul(pow(s.edge, 7)).mul(0.22));
};

/** Storm: a glass ball with real weather in it. Three layers of cloud, lit from above, with lightning between them. */
export const storm: Material = (s) => {
  const t = time.mul(0.01), beat = time.mul(1.05).add(s.seed.mul(9)), strike = floor(beat), dice = fract(sin(strike.mul(91.7).add(s.seed.mul(43))).mul(4375.5));
  // Lightning strikes at random moments, each time in another place. A hit always sets one off.
  const flicker = exp(fract(beat).mul(-4.6)).mul(smoothstep(0.12, 0.16, dice)).mul(sin(time.mul(70)).mul(0.25).add(0.75)).add(s.impact.mul(0.9));
  let c: Node = through(s, 1.12).light.mul(vec3(0.045, 0.085, 0.2));
  const cloudLit = lit(s, 0.7).mul(0.9).add(0.12).toVar();
  const layer = (depth: number, speed: number, shade: number): void => {
    const p = place(s, depth).mul(0.068).add(depth * 0.37).add(vec2(t.mul(speed), 0)), roll = noise(p).rg.sub(0.5), q = p.mul(1.6).add(roll.mul(0.42));
    const n = noise(q).r, thick = smoothstep(0.34, 0.78, n);
    // A cloud is bright where it is thinner toward the lamp.
    const sun = n.sub(noise(q.add(vec2(-0.028, 0.04))).r).mul(4.2).add(0.42).clamp(0.05, 1.4).mul(cloudLit);
    c = mix(c, vec3(0.055, 0.095, 0.25).mul(sun).mul(shade).add(vec3(0.2, 0.36, 1).mul(flicker).mul(n.mul(n).mul(n)).mul(1.5)), thick.mul(0.86));
  };
  layer(1.1, 0.7, 0.5);
  const p07 = place(s, 0.7);
  const path = noise(p07.mul(0.062).add(vec2(dice.mul(3.7), dice.mul(1.9)))), fine = noise(p07.mul(0.3)).g;
  const bolt = abs(path.r.add(fine.sub(0.5).mul(0.06)).sub(0.5));
  c = c.add(vec3(0.75, 0.84, 1).mul(exp(bolt.mul(-95)).mul(16).add(vec3(0.35, 0.55, 1).mul(exp(bolt.mul(-20)).mul(2.6)))).mul(smoothstep(0.24, 0.45, path.g)).mul(flicker));
  layer(0.6, -1.1, 0.7);
  layer(0.12, 1.5, 1.1);
  return polish(s, c, 0.04);
};

/** Aurora: a crystal ball holding a night sky, with curtains of light at different depths. */
export const aurora: Material = (s) => {
  const t = time.mul(0.016), sky = below(s, 1.25), up = smoothstep(-0.7, 0.9, sky.y);
  let c: Node = mix(vec3(0.004, 0.014, 0.024), vec3(0.006, 0.006, 0.022), up).add(through(s, 1.5).light.mul(0.03));
  const stars = noise(sky.mul(s.radius).mul(0.55).add(s.seed)), twinkle = sin(time.mul(1.7).add(stars.a.mul(60))).mul(0.35).add(0.65);
  c = c.add(vec3(0.85, 0.92, 1).mul(smoothstep(0.86, 0.99, stars.b)).mul(smoothstep(0.55, 0.56, stars.a)).mul(twinkle).mul(1.3));
  const curtain = (depth: number, offset: number, scale: number, speed: number, low: Node, high: Node): void => {
    const p = below(s, depth), x = p.x.mul(s.radius), bend = noise(vec2(x.mul(0.05 * scale).add(t.mul(speed)).add(offset), p.y.mul(0.08).add(t.mul(0.5)))).r.sub(0.5);
    const rise = p.y.sub(bend.mul(1.7).add(offset - 0.45));
    const rays = noise(vec2(x.mul(0.3).add(bend.mul(1.9)).add(offset), t.mul(speed * 1.5).add(offset))).g, fine = noise(vec2(x.mul(1.1).add(bend.mul(5)), offset)).r;
    const light = smoothstep(-0.025, 0.05, rise).mul(exp(max(rise, 0).mul(-2.5))).mul(rays.mul(1.3).mul(fine.mul(0.7).add(0.55)).add(0.06));
    c = c.add(mix(low, high, smoothstep(0, 0.85, rise)).mul(light));
  };
  curtain(1, 0.42, 1.3, -0.8, vec3(0.04, 0.55, 0.5), vec3(0.5, 0.1, 0.5));
  curtain(0.35, 0.08, 1, 1, vec3(0.08, 1.05, 0.48), vec3(0.26, 0.12, 0.8));
  c = c.add(vec3(0.03, 0.3, 0.22).mul(pow(farSide(s), 3)).mul(0.6));
  return polish(s, c, 0.045);
};
