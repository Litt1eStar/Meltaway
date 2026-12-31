import * as THREE from 'three/webgpu';
import { dot, float, length, max, mix, smoothstep, sqrt, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import type { Node, Surface } from './types';

const smooth = (from: number, to: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - from) / (to - from))); return t * t * (3 - 2 * t); };
type V3 = [number, number, number];
const unit = (v: V3): V3 => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; };

const ONE_HALF = THREE.DataUtils.toHalfFloat(1);

/** Paint a square picture with values above 1 allowed. (u, v) runs from -1 to 1. */
function paint(size: number, color: (u: number, v: number, out: number[]) => void): THREE.DataTexture {
  const data = new Uint16Array(4 * size * size), c = [0, 0, 0];
  const invSize = 2 / size;
  for (let j = 0, k = 0; j < size; j++) {
    const v = (j + 0.5) * invSize - 1;
    for (let i = 0; i < size; i++, k += 4) {
      color((i + 0.5) * invSize - 1, v, c);
      data[k] = THREE.DataUtils.toHalfFloat(c[0]);
      data[k + 1] = THREE.DataUtils.toHalfFloat(c[1]);
      data[k + 2] = THREE.DataUtils.toHalfFloat(c[2]);
      data[k + 3] = ONE_HALF;
    }
  }
  const map = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.HalfFloatType);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

/** Real studio lights: where they hang, how wide and tall they are, how soft the edge is, and their light. */
const LIGHTS: { at: V3; w: number; h: number; soft: number; color: V3 }[] = [
  { at: [-0.62, 0.78, 0.62], w: 0.42, h: 0.34, soft: 0.06, color: [38, 36, 33] }, // big softbox over the left shoulder
  { at: [0.97, 0.12, 0.3], w: 0.075, h: 0.95, soft: 0.05, color: [13, 14.5, 17] }, // tall strip on the right
  { at: [-0.95, -0.05, -0.32], w: 0.07, h: 0.9, soft: 0.06, color: [10, 9.2, 8.2] }, // rim strip, left and behind
  { at: [0.25, 0.95, -0.55], w: 0.7, h: 0.1, soft: 0.1, color: [7, 7, 7.4] }, // hair light above and behind
  { at: [0.35, -0.75, 0.55], w: 0.55, h: 0.2, soft: 0.25, color: [0.9, 0.84, 0.78] }, // white card low in front
];

const LIGHT_BASIS = LIGHTS.map((l) => {
  const c = unit(l.at);
  const side = unit([c[2], 0, -c[0]]);
  const top: V3 = [c[1] * side[2] - c[2] * side[1], c[2] * side[0] - c[0] * side[2], c[0] * side[1] - c[1] * side[0]];
  return {
    cx: c[0], cy: c[1], cz: c[2],
    sx: side[0], sy: side[1], sz: side[2],
    tx: top[0], ty: top[1], tz: top[2],
    invW: 1 / l.w, invH: 1 / l.h,
    edgeW: 1 + l.soft / l.w, edgeH: 1 + l.soft / l.h,
    r: l.color[0], g: l.color[1], b: l.color[2],
  };
});

function room(dx: number, dy: number, dz: number, out: number[]): void {
  // Dark walls, a lit band where wall and floor meet, black glossy floor.
  const wall = 0.02 + 0.09 * Math.exp(-(dy > 0 ? dy : 0) * 3.2);
  const low = 0.008 + 0.03 * smooth(-0.35, -1, dy);
  const k = smooth(-0.03, 0.02, dy);
  // A large white cloth above fills the upper half with a soft gradient.
  const back = 0.2 * smooth(0.1, -1, dz) + 0.62 * smooth(0.1, 1, dy) * smooth(1, -0.3, Math.abs(dx));
  const v = low + (wall + back - low) * k;
  let r = v, g = v * 1.02, b = v * 1.1;
  for (let i = 0; i < LIGHT_BASIS.length; i++) {
    const l = LIGHT_BASIS[i];
    const facing = dx * l.cx + dy * l.cy + dz * l.cz;
    if (facing <= 0.05) continue;
    const invF = 1 / facing;
    const x = Math.abs((dx * l.sx + dy * l.sy + dz * l.sz) * invF) * l.invW;
    const y = Math.abs((dx * l.tx + dy * l.ty + dz * l.tz) * invF) * l.invH;
    const f = smooth(l.edgeW, 1, x) * smooth(l.edgeH, 1, y);
    if (f === 0) continue;
    // Cloth in front of a lamp is brighter in the middle.
    const d2 = (x * x + y * y) * 0.5;
    const glow = f * (1 - 0.45 * (d2 < 1 ? d2 : 1));
    r += l.r * glow;
    g += l.g * glow;
    b += l.b * glow;
  }
  out[0] = r; out[1] = g; out[2] = b;
}

/** The whole studio in one round picture. Its place (n.x, n.y) holds what a mirror with direction n shows. */
const roomPicture = paint(512, (u, v, out) => {
  const far = Math.sqrt(u * u + v * v), r = far < 1 ? far : 1;
  const x = far > 1 ? u / far : u, y = far > 1 ? v / far : v, z = Math.sqrt(1 - r * r);
  room(2 * z * x, 2 * z * y, 2 * z * z - 1, out);
});

/** The camera leans a little with the aim, so highlights slide over every surface. */
export const sway: Node = uniform(new THREE.Vector2());
/** How far the lamps on the left and right are switched on, 0 to 1. */
export const lamps: Node = uniform(new THREE.Vector2(1, 1));
const lit = (d: Node): Node => mix(lamps.x, lamps.y, smoothstep(-0.35, 0.35, d.x));
/** Colour and strength of the light on the wall. */
export const mood: Node = uniform(new THREE.Vector3(1, 1, 1));
/** Place of a direction in the studio picture. The lamps are close, so every blob sees them from a different side. */
const roomPlace = (d: Node, at: Node): Node =>
  d.xy.div(sqrt((max(d.z.add(1), 2e-3) as Node).mul(2))).add(at.sub(vec2(0, 5)).mul(vec2(0.017, 0.012))).add(sway).mul(0.5).add(0.5);
/** Light arriving at a place in the world from any direction. */
export const roomLight = (d: Node, at: Node): Node => texture(roomPicture, roomPlace(d, at)).rgb.mul(lit(d));
/** The same for a rough surface, which mixes light from many directions. `blur` halves the detail with each step. */
export const softLight = (d: Node, at: Node, blur: number): Node => texture(roomPicture, roomPlace(d, at)).level(float(blur)).rgb.mul(lit(d));

/** Part of the world stored in the backdrop. */
const SPAN = 36, MID_Y = 7;
/** Dark paper wall with one soft lamp behind the container. */
const wallPicture = paint(256, (u, v, out) => {
  const x = (u * SPAN) / 2, y = MID_Y + (v * SPAN) / 2;
  const spot = Math.exp(-((x * x) / 42 + (y - 6.6) ** 2 / 52)), warm = Math.exp(-((x + 6) ** 2 / 40 + (y - 1) ** 2 / 26));
  out[0] = 0.0055 + 0.07 * spot ** 1.6 + 0.012 * warm;
  out[1] = 0.006 + 0.072 * spot ** 1.6 + 0.008 * warm;
  out[2] = 0.0085 + 0.082 * spot ** 1.6 + 0.007 * warm;
});
export const backdrop = (at: Node): Node => texture(wallPicture, at.sub(vec2(0, MID_Y)).div(SPAN).add(0.5)).level(float(0)).rgb.mul(mood);

/** Area of the world covered by the reflection picture. */
export const MIRROR = { left: -6, right: 6, bottom: -2, top: 13 };
const empty = new THREE.DataTexture(new Uint8Array(4), 1, 1);
// The filter settings are remembered from this first picture, so they must match the real ones.
empty.magFilter = THREE.LinearFilter;
empty.minFilter = THREE.LinearMipmapLinearFilter;
empty.generateMipmaps = true;
empty.needsUpdate = true;
/** The scene as it looked one frame ago. The renderer changes the picture every frame. rgb: light. a: 1 where a blob is. */
export const mirrorPicture: Node = texture(empty);
/** 1 while drawing the reflection picture itself, 0 while drawing the screen. */
export const forMirror = uniform(0);
/** `blur` 0 is sharp. Each step halves the detail. */
export const mirror = (at: Node, blur: Node | number): Node =>
  mirrorPicture.sample(vec2(
    at.x.sub(MIRROR.left).div(MIRROR.right - MIRROR.left),
    float(MIRROR.top).sub(at.y).div(MIRROR.top - MIRROR.bottom),
  )).level(blur);

/** Direction of the view after bouncing off the surface. The viewer always looks straight in. */
export const bounce = (n: Node): Node => vec3(n.xy.mul(n.z).mul(2), n.z.mul(n.z).mul(2).sub(1));

/** How mirror-like a surface becomes toward its edge. */
export const fresnel = (n: Node, base: number): Node => {
  const f = float(1).sub(n.z);
  const f2 = f.mul(f);
  return f2.mul(f2).mul(f).mul(1 - base).add(base);
};

/**
 * What a ray sees when it leaves the blob sideways: the blobs next to it.
 * `from` is where it leaves, on a ball of size 1. rgb is their light, a is how much of the view they fill.
 */
function neighbours(s: Surface, from: Node, direction: Node, blur: number): Node {
  const side = length(direction.xy), way = direction.xy.div(max(side, 1e-3)), along = dot(from.xy, way);
  // Walk to the edge of this blob and a little further.
  const out = sqrt(max(float(1).sub(dot(from.xy, from.xy)).add(along.mul(along)), 0)).sub(along);
  const place = s.at.add(from.xy.sub(s.normal.xy).add(way.mul(out.add(max(from.z.abs().mul(1.5), 0.06)))).mul(s.radius)).add(way.mul(0.12));
  const seen = mirror(place, from.z.abs().mul(1.6).add(blur));
  return vec4(seen.rgb, seen.a.mul(smoothstep(0.45, 0.95, side)));
}

/** Specialized `neighbours` when `from === s.normal` (reflection). Avoids subtracting equal vectors and `.abs()`. */
function neighboursFromNormal(s: Surface, direction: Node, blur: number): Node {
  const n = s.normal;
  const side = length(direction.xy), way = direction.xy.div(max(side, 1e-3)), along = dot(n.xy, way);
  const out = sqrt(n.z.mul(n.z).add(along.mul(along))).sub(along);
  const place = s.at.add(way.mul(out.add(max(n.z.mul(1.5), 0.06))).mul(s.radius)).add(way.mul(0.12));
  const seen = mirror(place, n.z.mul(1.6).add(blur));
  return vec4(seen.rgb, seen.a.mul(smoothstep(0.45, 0.95, side)));
}

/** A mirror image of the studio with the neighbours in front of it. */
export function reflection(s: Surface, blur = 0.6, rough = 0): Node {
  const d = bounce(s.normal), near = neighboursFromNormal(s, d, blur);
  return mix(rough ? softLight(d, s.at, rough) : roomLight(d, s.at), near.rgb.div(max(near.a, 0.4)).min(6), near.a);
}

/** Bend the straight-in view ray `(0, 0, -1)` at a surface, by Snell's law. `ratio` is outside over inside. */
const bendView = (n: Node, ratio: number): Node => {
  const c = n.z, k = float(1).sub(float(ratio * ratio).mul(float(1).sub(c.mul(c))));
  const scale = c.mul(ratio).sub(sqrt(max(k, 0)));
  return vec3(n.xy.mul(scale), n.z.mul(scale).sub(ratio));
};

/** Bend a ray at a surface, by Snell's law. `n` points against the ray. `ratio` is outside over inside. */
const bendRay = (d: Node, n: Node, ratio: number): Node => {
  const c = dot(n, d).negate(), k = float(1).sub(float(ratio * ratio).mul(float(1).sub(c.mul(c))));
  return d.mul(ratio).add(n.mul(c.mul(ratio).sub(sqrt(max(k, 0)))));
};

/** Follow a ray into a clear ball and out of its back. `light` is what it reaches, `path` how far it went inside (0 to 2). */
export function through(s: Surface, index: number, rainbow = 0): { light: Node; path: Node } {
  const n = s.normal, inside = bendView(n, 1 / index);
  const path = dot(n, inside).mul(-2), exit = n.add(inside.mul(path));
  const out = bendRay(inside, exit.negate(), index).normalize();
  const near = neighbours(s, exit, out, 0.4);
  // Straight ahead is the lit wall. Photographers hide a bright card behind clear liquids, and so do we.
  // It ends at the table, and a lens turns the world upside down: so the bright part appears low and the dark part high.
  const card = mix(vec3(0.012, 0.013, 0.016), mix(vec3(0.95, 0.97, 1), vec3(0.2, 0.21, 0.235), smoothstep(0.02, 0.8, out.y.add(out.x.mul(0.18)))), smoothstep(-0.2, 0.06, out.y.add(out.x.mul(0.1))));
  // Real liquids bend blue more than red, which puts thin colours on bright edges.
  let lampsLight: Node;
  if (rainbow) {
    const invDenom = float(1).div(sqrt((max(out.z.add(1), 2e-3) as Node).mul(2))).toVar();
    const baseOff = s.at.sub(vec2(0, 5)).mul(vec2(0.017, 0.012)).add(sway).toVar();
    const scaledXY = out.xy.mul(invDenom).toVar();
    const spread = (k: number): Node =>
      texture(roomPicture, scaledXY.mul(k).add(baseOff).mul(0.5).add(0.5)).rgb.mul(mix(lamps.x, lamps.y, smoothstep(-0.35, 0.35, out.x.mul(k))));
    lampsLight = vec3(spread(1 - rainbow).r, spread(1).g, spread(1 + rainbow).b);
  } else {
    lampsLight = roomLight(out, s.at);
  }
  const far = mix(lampsLight.min(9), card, smoothstep(0.1, 0.55, out.z.negate()));
  return { light: mix(far, near.rgb.div(max(near.a, 0.4)).min(6), near.a), path };
}

/** A place below the surface, seen through it. `depth` 0 is the skin, 1 is halfway down. Patterns there slide behind the surface. */
export function below(s: Surface, depth: number): Node {
  if (depth === 0) return s.local;
  const holder = s as Surface & { _shift?: Node };
  if (!holder._shift) {
    const inside = bendView(s.normal, 1 / 1.45);
    holder._shift = inside.xy.div(max(inside.z.negate(), 0.3)).toVar();
  }
  return s.local.add(holder._shift.mul(depth * 0.75)).mul(1 + depth * 0.22);
}

/** Coloured light from the blobs around this one (rgb) and how much they block the studio (a). */
export function surroundings(s: Surface): Node {
  const seen = mirror(s.at.add(s.normal.xy.mul(s.radius.mul(0.45).add(0.25))), 4);
  return vec4(seen.rgb.min(2).mul(seen.a), seen.a).mul(smoothstep(0.35, 1, s.edge));
}

/** Where the main light comes from. */
export const KEY = vec3(-0.45, 0.68, 0.58);
