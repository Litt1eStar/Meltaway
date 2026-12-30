import { abs, dot, exp, float, length, max, mix, smoothstep, vec2, vec3 } from 'three/tsl';
import type { Node } from './types';

const glow = (at: Node, x: number, y: number, size: number): Node => {
  const d = at.sub(vec2(x, y)).div(size);
  return exp(dot(d, d).negate());
};

/** A soft round light with a slightly brighter rim, like a street lamp out of focus. */
const bokeh = (at: Node, x: number, y: number, size: number): Node => {
  const d = length(at.sub(vec2(x, y))).div(size);
  return smoothstep(1, 0.72, d).mul(smoothstep(0, 1, d).mul(0.5).add(0.5));
};

/**
 * The world behind the blobs. Clear materials call this again with a shifted position to bend it,
 * which is sharper and cheaper than reading back the screen.
 */
export function backdrop(at: Node): Node {
  const up = smoothstep(-2, 15, at.y);
  let c: Node = mix(vec3(0.012, 0.014, 0.032), vec3(0.03, 0.045, 0.1), up);
  c = c.add(vec3(0.42, 0.2, 0.1).mul(glow(at, -4.2, 10.5, 4.2)).mul(0.26));
  c = c.add(vec3(0.16, 0.1, 0.42).mul(glow(at, 4.6, 6.2, 4.4)).mul(0.28));
  c = c.add(vec3(0.03, 0.24, 0.3).mul(glow(at, -2.6, 0.6, 4)).mul(0.36));
  c = c.add(vec3(1, 0.62, 0.36).mul(bokeh(at, -3.3, 9.6, 0.62)).mul(0.03));
  c = c.add(vec3(1, 0.7, 0.45).mul(bokeh(at, -1.7, 10.9, 0.36)).mul(0.035));
  c = c.add(vec3(0.6, 0.5, 1).mul(bokeh(at, 3.4, 7.1, 0.8)).mul(0.024));
  c = c.add(vec3(0.7, 0.6, 1).mul(bokeh(at, 2.1, 5.2, 0.42)).mul(0.028));
  c = c.add(vec3(0.4, 0.9, 1).mul(bokeh(at, -3.2, 3.3, 0.7)).mul(0.022));
  return c.add(vec3(0.4, 0.9, 1).mul(bokeh(at, 0.3, 2, 0.5)).mul(0.02));
}

/** Soft-edged rectangle of light. */
const panel = (p: Node, x: number, y: number, w: number, h: number, soft: number): Node => {
  const d = abs(p.sub(vec2(x, y))).sub(vec2(w, h));
  return smoothstep(soft, 0, max(d.x, d.y));
};

/** The photo studio that shiny surfaces reflect: one large window, one tall side light, a cool floor bounce. */
export function studio(direction: Node): Node {
  const p = direction.xy;
  let c: Node = mix(vec3(0.02, 0.022, 0.05), vec3(0.1, 0.12, 0.2), smoothstep(-0.9, 0.9, p.y));
  c = c.add(vec3(1, 0.93, 0.85).mul(panel(p, -0.46, 0.66, 0.24, 0.13, 0.1)).mul(5));
  c = c.add(vec3(0.62, 0.72, 1).mul(panel(p, 0.88, 0.05, 0.035, 0.42, 0.12)).mul(1.6));
  return c.add(vec3(0.15, 0.5, 0.62).mul(smoothstep(-0.55, -1, p.y)).mul(0.9));
}

/** Direction of the view after bouncing off the surface. The viewer always looks straight in. */
export const bounce = (n: Node): Node => vec3(n.xy.mul(n.z).mul(2), n.z.mul(n.z).mul(2).sub(1));

/** How mirror-like a surface becomes toward its edge. */
export const fresnel = (n: Node, base: number): Node => {
  const f = float(1).sub(n.z);
  const f2 = f.mul(f);
  return f2.mul(f2).mul(f).mul(1 - base).add(base);
};

/** Where the main light comes from. */
export const KEY = vec3(-0.45, 0.68, 0.58);
